import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function refreshAccessToken(refreshToken: string): Promise<{ access_token: string; expires_in: number }> {
  const res = await fetch("https://api.dropboxapi.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: Deno.env.get("DROPBOX_APP_KEY")!,
      client_secret: Deno.env.get("DROPBOX_APP_SECRET")!,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error_description || "Token refresh failed");
  return data;
}

async function dbxPost(url: string, accessToken: string, body: any = null) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };
  const res = await fetch(url, {
    method: "POST",
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 409 && data?.error?.[".tag"] === "path" && data?.error?.path?.[".tag"] === "not_found") {
      throw new Error("Folder not found in Dropbox");
    }
    throw new Error(data?.error_summary || data?.error_description || `Dropbox API error ${res.status}`);
  }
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

    // Handle multipart (upload) vs JSON
    const contentType = req.headers.get("content-type") || "";
    let body: any;
    let uploadFile: Uint8Array | null = null;
    let uploadFileName = "";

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
      }
    } else {
      body = await req.json();
    }

    const { action, org_id, folder_id, page_token } = body;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Authorization: caller must belong to the requested org (or be super_admin)
    if (!org_id) throw new Error("org_id is required");
    const { data: callerRoles } = await supabase
      .from("user_roles")
      .select("org_id, role")
      .eq("user_id", user.id);
    const allowed = (callerRoles || []).some(
      (r: any) => r.role === "super_admin" || (r.org_id === org_id && ["admin", "staff"].includes(r.role))
    );
    if (!allowed) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: conn, error: connErr } = await supabase
      .from("dropbox_connections")
      .select("*")
      .eq("org_id", org_id)
      .single();

    if (connErr || !conn) throw new Error("Dropbox not connected for this organization");

    // Refresh token if needed
    let accessToken = conn.access_token;
    if (new Date(conn.token_expires_at) < new Date(Date.now() + 60000)) {
      const refreshed = await refreshAccessToken(conn.refresh_token);
      accessToken = refreshed.access_token;
      const newExpiry = new Date(Date.now() + refreshed.expires_in * 1000).toISOString();
      await supabase
        .from("dropbox_connections")
        .update({ access_token: accessToken, token_expires_at: newExpiry })
        .eq("id", conn.id);
    }

    // ---- list_folders: list root-level folders ----
    if (action === "list_folders") {
      const data = await dbxPost("https://api.dropboxapi.com/2/files/list_folder", accessToken, {
        path: "",
        recursive: false,
        include_deleted: false,
      });
      const folders = (data.entries || [])
        .filter((e: any) => e[".tag"] === "folder")
        .map((e: any) => ({ id: e.path_lower, name: e.name }));
      return new Response(JSON.stringify({ folders }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- list_contents: subfolders + images in a folder ----
    if (action === "list_contents" || action === "list_files") {
      if (!folder_id) throw new Error("folder_id required");

      let entries: any[] = [];
      let cursor = page_token || null;
      let hasMore = true;

      if (cursor) {
        const data = await dbxPost("https://api.dropboxapi.com/2/files/list_folder/continue", accessToken, { cursor });
        entries = data.entries || [];
        hasMore = data.has_more;
        cursor = data.cursor;
      } else {
        const data = await dbxPost("https://api.dropboxapi.com/2/files/list_folder", accessToken, {
          path: folder_id,
          recursive: false,
          include_deleted: false,
          include_media_info: true,
          limit: 200,
        });
        entries = data.entries || [];
        hasMore = data.has_more;
        cursor = data.cursor;
      }

      const subfolders = entries
        .filter((e: any) => e[".tag"] === "folder")
        .map((e: any) => ({ id: e.path_lower, name: e.name, thumbnailUrl: null }));

      const imageExts = [".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".tiff", ".heic"];
      const imageEntries = entries.filter((e: any) => {
        if (e[".tag"] !== "file") return false;
        const name = (e.name || "").toLowerCase();
        return imageExts.some(ext => name.endsWith(ext));
      });

      // Get thumbnails in batch (max 25 per call)
      const files: any[] = [];
      for (let i = 0; i < imageEntries.length; i += 25) {
        const batch = imageEntries.slice(i, i + 25);
        try {
          const thumbEntries = batch.map((e: any) => ({
            path: e.path_lower,
            format: "jpeg",
            size: "w640h480",
            mode: "bestfit",
          }));
          const thumbRes = await fetch("https://content.dropboxapi.com/2/files/get_thumbnail_batch", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ entries: thumbEntries }),
          });
          const thumbData = await thumbRes.json();
          const thumbEntryResults = thumbData.entries || [];

          for (let j = 0; j < batch.length; j++) {
            const e = batch[j];
            const thumb = thumbEntryResults[j];
            const thumbnailBase64 = thumb?.[".tag"] === "success" ? thumb.thumbnail : null;
            const mediaInfo = e.media_info?.metadata;
            files.push({
              id: e.id,
              name: e.name,
              mimeType: `image/${e.name.split('.').pop()?.toLowerCase() || 'jpeg'}`,
              thumbnailUrl: thumbnailBase64 ? `data:image/jpeg;base64,${thumbnailBase64}` : null,
              downloadUrl: null,
              path_lower: e.path_lower,
              width: mediaInfo?.dimensions?.width,
              height: mediaInfo?.dimensions?.height,
            });
          }
        } catch {
          // Fallback: add without thumbnails
          for (const e of batch) {
            files.push({
              id: e.id,
              name: e.name,
              mimeType: `image/${e.name.split('.').pop()?.toLowerCase() || 'jpeg'}`,
              thumbnailUrl: null,
              downloadUrl: null,
              path_lower: e.path_lower,
            });
          }
        }
      }

      return new Response(JSON.stringify({
        subfolders,
        files,
        nextPageToken: hasMore ? cursor : null,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- list_all_contents: all file types ----
    if (action === "list_all_contents") {
      if (!folder_id) throw new Error("folder_id required");

      let entries: any[] = [];
      let cursor = page_token || null;
      let hasMore = true;

      if (cursor) {
        const data = await dbxPost("https://api.dropboxapi.com/2/files/list_folder/continue", accessToken, { cursor });
        entries = data.entries || [];
        hasMore = data.has_more;
        cursor = data.cursor;
      } else {
        const data = await dbxPost("https://api.dropboxapi.com/2/files/list_folder", accessToken, {
          path: folder_id,
          recursive: false,
          include_deleted: false,
          limit: 200,
        });
        entries = data.entries || [];
        hasMore = data.has_more;
        cursor = data.cursor;
      }

      const subfolders = entries
        .filter((e: any) => e[".tag"] === "folder")
        .map((e: any) => ({ id: e.path_lower, name: e.name }));

      const files = entries
        .filter((e: any) => e[".tag"] === "file")
        .map((e: any) => ({
          id: e.id,
          name: e.name,
          mimeType: "application/octet-stream",
          size: e.size || 0,
          modifiedTime: e.server_modified || null,
          downloadUrl: null,
          path_lower: e.path_lower,
        }));

      return new Response(JSON.stringify({
        subfolders,
        files,
        nextPageToken: hasMore ? cursor : null,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- get_folder_thumbnail: first image + count ----
    if (action === "get_folder_thumbnail") {
      if (!folder_id) throw new Error("folder_id required");

      const imageExts = [".jpg", ".jpeg", ".png", ".gif", ".webp"];
      let thumbnailUrl: string | null = null;
      let imageCount = 0;

      const countFolder = async (path: string, depth: number): Promise<void> => {
        if (depth > 3) return;
        try {
          const data = await dbxPost("https://api.dropboxapi.com/2/files/list_folder", accessToken, {
            path,
            recursive: false,
            include_deleted: false,
            include_media_info: true,
            limit: 2000,
          });
          const entries = data.entries || [];
          const images = entries.filter((e: any) => {
            if (e[".tag"] !== "file") return false;
            return imageExts.some(ext => (e.name || "").toLowerCase().endsWith(ext));
          });
          imageCount += images.length;

          // Get first thumbnail
          if (!thumbnailUrl && images.length > 0) {
            try {
              const thumbRes = await fetch("https://content.dropboxapi.com/2/files/get_thumbnail_batch", {
                method: "POST",
                headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
                body: JSON.stringify({
                  entries: [{ path: images[0].path_lower, format: "jpeg", size: "w256h256", mode: "bestfit" }],
                }),
              });
              const thumbData = await thumbRes.json();
              if (thumbData.entries?.[0]?.[".tag"] === "success") {
                thumbnailUrl = `data:image/jpeg;base64,${thumbData.entries[0].thumbnail}`;
              }
            } catch { /* ignore */ }
          }

          // Recurse into subfolders
          const subs = entries.filter((e: any) => e[".tag"] === "folder");
          for (const sf of subs) {
            await countFolder(sf.path_lower, depth + 1);
          }
        } catch { /* ignore */ }
      };

      await countFolder(folder_id, 0);

      return new Response(JSON.stringify({ thumbnailUrl, imageCount }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- get_download_url: download a file ----
    if (action === "get_download_url") {
      const filePath = body.file_path || body.file_id;
      if (!filePath) throw new Error("file_path or file_id required");

      // For Dropbox we need to use the path. If file_id starts with "id:", use that.
      const downloadArg = filePath.startsWith("id:") ? { path: filePath } : { path: filePath };

      const res = await fetch("https://content.dropboxapi.com/2/files/download", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Dropbox-API-Arg": JSON.stringify(downloadArg),
        },
      });
      if (!res.ok) throw new Error("Failed to download file from Dropbox");
      const blob = await res.blob();
      return new Response(blob, {
        headers: {
          ...corsHeaders,
          "Content-Type": res.headers.get("Content-Type") || "application/octet-stream",
          "Content-Disposition": `attachment; filename="${body.file_name || "download"}"`,
        },
      });
    }

    // ---- create_folder ----
    if (action === "create_folder") {
      const folderName = body.folder_name;
      if (!folderName) throw new Error("folder_name required");
      const parentPath = folder_id || "";
      const fullPath = parentPath ? `${parentPath}/${folderName}` : `/${folderName}`;

      const data = await dbxPost("https://api.dropboxapi.com/2/files/create_folder_v2", accessToken, {
        path: fullPath,
        autorename: false,
      });

      return new Response(JSON.stringify({
        id: data.metadata.path_lower,
        name: data.metadata.name,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- upload_file ----
    if (action === "upload_file") {
      if (!uploadFile) throw new Error("No file provided");
      if (!folder_id) throw new Error("folder_id required");

      const uploadPath = `${folder_id}/${uploadFileName}`;

      const res = await fetch("https://content.dropboxapi.com/2/files/upload", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Dropbox-API-Arg": JSON.stringify({
            path: uploadPath,
            mode: "add",
            autorename: true,
            mute: false,
          }),
          "Content-Type": "application/octet-stream",
        },
        body: uploadFile,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error_summary || "Failed to upload file");

      return new Response(JSON.stringify({ id: data.id, name: data.name }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- delete_files ----
    if (action === "delete_files") {
      const filePaths: string[] = body.file_paths || body.file_ids || [];
      if (filePaths.length === 0) throw new Error("file_paths required");

      const entries = filePaths.map(p => ({ path: p }));
      // Batch delete (max 1000)
      const data = await dbxPost("https://api.dropboxapi.com/2/files/delete_batch", accessToken, { entries });

      return new Response(JSON.stringify({ success: true, deleted: filePaths.length, failed: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- move_file ----
    if (action === "move_file") {
      const fromPath = body.file_path || body.file_id;
      const toFolder = body.new_parent_id; // dropbox folder path
      const fileName = body.file_name;
      if (!fromPath || !toFolder || !fileName) throw new Error("file_path, new_parent_id, file_name required");
      const toPath = `${toFolder.replace(/\/$/, "")}/${fileName}`;
      const data = await dbxPost("https://api.dropboxapi.com/2/files/move_v2", accessToken, {
        from_path: fromPath, to_path: toPath, allow_shared_folder: false, autorename: true, allow_ownership_transfer: false,
      });
      return new Response(JSON.stringify({ success: true, id: data.metadata?.path_lower }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- rename_folder / rename_file ----
    if (action === "rename_folder" || action === "rename_file") {
      const fromPath = body.folder_id || body.file_path || body.file_id;
      const newName = body.new_name;
      if (!fromPath || !newName) throw new Error("path and new_name required");
      const parent = fromPath.replace(/\/[^/]+$/, "");
      const toPath = `${parent}/${newName}`;
      const data = await dbxPost("https://api.dropboxapi.com/2/files/move_v2", accessToken, {
        from_path: fromPath, to_path: toPath, autorename: false,
      });
      return new Response(JSON.stringify({ success: true, id: data.metadata?.path_lower, name: data.metadata?.name }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- delete_folder ----
    if (action === "delete_folder") {
      const path = body.folder_id;
      if (!path) throw new Error("folder_id required");
      await dbxPost("https://api.dropboxapi.com/2/files/delete_v2", accessToken, { path });
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- disconnect ----
    if (action === "disconnect") {
      await supabase.from("dropbox_connections").delete().eq("org_id", org_id);
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error(`Unknown action: ${action}`);
  } catch (e) {
    console.error("Dropbox proxy error:", e);
    return new Response(JSON.stringify({ error: e.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
