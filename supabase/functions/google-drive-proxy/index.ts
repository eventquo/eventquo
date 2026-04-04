import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function refreshAccessToken(refreshToken: string): Promise<{ access_token: string; expires_in: number }> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: Deno.env.get("GOOGLE_CLIENT_ID")!,
      client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error_description || "Token refresh failed");
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing auth");

    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: authError } = await supabaseUser.auth.getUser();
    if (authError || !user) throw new Error("Unauthorized");

    // Check content type to handle multipart uploads vs JSON
    const contentType = req.headers.get("content-type") || "";
    let body: any;
    let uploadFile: Uint8Array | null = null;
    let uploadFileName = "";
    let uploadMimeType = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      body = {
        action: formData.get("action") as string,
        org_id: formData.get("org_id") as string,
        folder_id: formData.get("folder_id") as string,
      };
      const file = formData.get("file") as File | null;
      if (file) {
        uploadFile = new Uint8Array(await file.arrayBuffer());
        uploadFileName = file.name;
        uploadMimeType = file.type;
      }
    } else {
      body = await req.json();
    }

    const { action, org_id, folder_id, page_token } = body;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Get connection
    const { data: conn, error: connErr } = await supabase
      .from("google_drive_connections")
      .select("*")
      .eq("org_id", org_id)
      .single();

    if (connErr || !conn) throw new Error("Google Drive not connected for this organization");

    // Check if token needs refresh
    let accessToken = conn.access_token;
    if (new Date(conn.token_expires_at) < new Date(Date.now() + 60000)) {
      const refreshed = await refreshAccessToken(conn.refresh_token);
      accessToken = refreshed.access_token;
      const newExpiry = new Date(Date.now() + refreshed.expires_in * 1000).toISOString();
      await supabase
        .from("google_drive_connections")
        .update({ access_token: accessToken, token_expires_at: newExpiry })
        .eq("id", conn.id);
    }

    if (action === "list_folders") {
      const q = "mimeType='application/vnd.google-apps.folder' and trashed=false";
      const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=100&orderBy=name`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Failed to list folders");
      return new Response(JSON.stringify({ folders: data.files || [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "list_contents" || action === "list_files") {
      if (!folder_id) throw new Error("folder_id required");

      // Fetch subfolders
      const folderQ = `'${folder_id}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`;
      const folderUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(folderQ)}&fields=files(id,name)&pageSize=100&orderBy=name`;
      const folderRes = await fetch(folderUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const folderData = await folderRes.json();
      const subfolders = folderRes.ok ? (folderData.files || []) : [];

      // Fetch images
      const imageQ = `'${folder_id}' in parents and mimeType contains 'image/' and trashed=false`;
      let imageUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(imageQ)}&fields=nextPageToken,files(id,name,mimeType,thumbnailLink,webContentLink,imageMediaMetadata)&pageSize=50&orderBy=name`;
      if (page_token) imageUrl += `&pageToken=${page_token}`;
      const res = await fetch(imageUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Failed to list files");
      return new Response(JSON.stringify({
        subfolders: subfolders.map((f: any) => ({ id: f.id, name: f.name })),
        files: (data.files || []).map((f: any) => ({
          id: f.id,
          name: f.name,
          mimeType: f.mimeType,
          thumbnailUrl: f.thumbnailLink?.replace("=s220", "=s800") || null,
          downloadUrl: f.webContentLink || null,
          width: f.imageMediaMetadata?.width,
          height: f.imageMediaMetadata?.height,
        })),
        nextPageToken: data.nextPageToken || null,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "get_download_url") {
      const fileId = body.file_id;
      if (!fileId) throw new Error("file_id required");
      // Return a short-lived auth'd URL
      const url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) throw new Error("Failed to fetch file");
      const blob = await res.blob();
      return new Response(blob, {
        headers: {
          ...corsHeaders,
          "Content-Type": res.headers.get("Content-Type") || "application/octet-stream",
          "Content-Disposition": `attachment; filename="${body.file_name || "download"}"`,
        },
      });
    }

    if (action === "disconnect") {
      await supabase.from("google_drive_connections").delete().eq("org_id", org_id);
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error(`Unknown action: ${action}`);
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
