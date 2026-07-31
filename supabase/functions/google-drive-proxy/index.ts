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
      const rawSubfolders = folderRes.ok ? (folderData.files || []) : [];

      // Fetch first image thumbnail for each subfolder (parallel)
      const subfolders = await Promise.all(rawSubfolders.map(async (sf: any) => {
        try {
          const thumbQ = `'${sf.id}' in parents and mimeType contains 'image/' and trashed=false`;
          const thumbUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(thumbQ)}&fields=files(thumbnailLink)&pageSize=1&orderBy=name`;
          const thumbRes = await fetch(thumbUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
          const thumbData = await thumbRes.json();
          const firstThumb = thumbData.files?.[0]?.thumbnailLink?.replace("=s220", "=s400") || null;
          return { id: sf.id, name: sf.name, thumbnailUrl: firstThumb };
        } catch {
          return { id: sf.id, name: sf.name, thumbnailUrl: null };
        }
      }));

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
        subfolders,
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

    if (action === "list_all_contents") {
      if (!folder_id) throw new Error("folder_id required");

      // Fetch subfolders
      const folderQ = `'${folder_id}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`;
      const folderUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(folderQ)}&fields=files(id,name)&pageSize=100&orderBy=name`;
      const folderRes = await fetch(folderUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
      const folderData = await folderRes.json();
      const subfolders = folderRes.ok ? (folderData.files || []).map((f: any) => ({ id: f.id, name: f.name })) : [];

      // Fetch ALL files (not just images)
      const fileQ = `'${folder_id}' in parents and mimeType!='application/vnd.google-apps.folder' and trashed=false`;
      let fileUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(fileQ)}&fields=nextPageToken,files(id,name,mimeType,size,modifiedTime,webContentLink,webViewLink)&pageSize=100&orderBy=name`;
      if (page_token) fileUrl += `&pageToken=${page_token}`;
      const res = await fetch(fileUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Failed to list files");
      return new Response(JSON.stringify({
        subfolders,
        files: (data.files || []).map((f: any) => ({
          id: f.id,
          name: f.name,
          mimeType: f.mimeType,
          size: parseInt(f.size || "0", 10),
          modifiedTime: f.modifiedTime || null,
          downloadUrl: f.webContentLink || null,
          webViewLink: f.webViewLink || null,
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

    if (action === "create_folder") {
      const folderName = body.folder_name;
      const parentId = folder_id;
      if (!folderName) throw new Error("folder_name required");

      const metadata: Record<string, any> = {
        name: folderName,
        mimeType: "application/vnd.google-apps.folder",
      };
      if (parentId) metadata.parents = [parentId];

      const res = await fetch("https://www.googleapis.com/drive/v3/files", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(metadata),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403) throw new Error("Insufficient permissions. Please disconnect and reconnect Google Drive in Settings.");
        throw new Error(data.error?.message || "Failed to create folder");
      }
      return new Response(JSON.stringify({ id: data.id, name: data.name }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "upload_file") {
      if (!uploadFile) throw new Error("No file provided");
      if (!folder_id) throw new Error("folder_id required");

      // Use multipart upload to Google Drive
      const metadata = JSON.stringify({
        name: uploadFileName,
        parents: [folder_id],
      });

      const boundary = "----LovableBoundary" + Date.now();
      const bodyParts = [
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
        `--${boundary}\r\nContent-Type: ${uploadMimeType}\r\n\r\n`,
      ];

      const encoder = new TextEncoder();
      const part1 = encoder.encode(bodyParts[0]);
      const part2 = encoder.encode(bodyParts[1]);
      const ending = encoder.encode(`\r\n--${boundary}--`);

      const fullBody = new Uint8Array(part1.length + part2.length + uploadFile.length + ending.length);
      fullBody.set(part1, 0);
      fullBody.set(part2, part1.length);
      fullBody.set(uploadFile, part1.length + part2.length);
      fullBody.set(ending, part1.length + part2.length + uploadFile.length);

      const res = await fetch(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,thumbnailLink",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": `multipart/related; boundary=${boundary}`,
          },
          body: fullBody,
        }
      );
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403) throw new Error("Insufficient permissions. Please disconnect and reconnect Google Drive in Settings.");
        throw new Error(data.error?.message || "Failed to upload file");
      }
      return new Response(JSON.stringify({ id: data.id, name: data.name }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete_files") {
      const fileIds: string[] = body.file_ids;
      if (!fileIds || fileIds.length === 0) throw new Error("file_ids required");
      const errors: string[] = [];
      for (const fid of fileIds) {
        const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fid}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!r.ok) {
          const errData = await r.json().catch(() => ({}));
          const reason = errData?.error?.message || `status ${r.status}`;
          console.error(`Delete failed for ${fid}: ${reason}`);
          if (r.status === 403) throw new Error(`Insufficient permissions. Please disconnect and reconnect Google Drive.`);
          errors.push(fid);
        }
      }
      return new Response(JSON.stringify({ success: true, deleted: fileIds.length - errors.length, failed: errors.length }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "move_file") {
      const fileId = body.file_id;
      const newParentId = body.new_parent_id;
      const oldParentId = body.old_parent_id;
      if (!fileId || !newParentId) throw new Error("file_id and new_parent_id required");
      const params = new URLSearchParams({ addParents: newParentId, fields: "id,parents" });
      if (oldParentId) params.set("removeParents", oldParentId);
      const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?${params}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error?.message || "Failed to move file");
      return new Response(JSON.stringify({ success: true, id: data.id }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "rename_folder" || action === "rename_file") {
      const fileId = body.file_id || body.folder_id;
      const newName = body.new_name;
      if (!fileId || !newName) throw new Error("file_id/folder_id and new_name required");
      const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error?.message || "Failed to rename");
      return new Response(JSON.stringify({ success: true, id: data.id, name: data.name }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete_folder") {
      const fid = body.folder_id;
      if (!fid) throw new Error("folder_id required");
      const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fid}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!r.ok && r.status !== 204) {
        const errData = await r.json().catch(() => ({}));
        throw new Error(errData?.error?.message || "Failed to delete folder");
      }
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "get_folder_thumbnail") {
      if (!folder_id) throw new Error("folder_id required");
      // Recursively find the first image in this folder or its subfolders (max depth 3)
      const findFirstImage = async (fid: string, depth: number): Promise<string | null> => {
        if (depth > 3) return null;
        // Check for direct images first
        const imgQ = `'${fid}' in parents and mimeType contains 'image/' and trashed=false`;
        const imgUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(imgQ)}&fields=files(thumbnailLink)&pageSize=1&orderBy=name`;
        const imgRes = await fetch(imgUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
        const imgData = await imgRes.json();
        if (imgData.files?.[0]?.thumbnailLink) {
          return imgData.files[0].thumbnailLink.replace("=s220", "=s400");
        }
        // No images, check subfolders
        const sfQ = `'${fid}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`;
        const sfUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(sfQ)}&fields=files(id)&pageSize=5&orderBy=name`;
        const sfRes = await fetch(sfUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
        const sfData = await sfRes.json();
        for (const sf of (sfData.files || [])) {
          const thumb = await findFirstImage(sf.id, depth + 1);
          if (thumb) return thumb;
        }
        return null;
      };
      const thumbnailUrl = await findFirstImage(folder_id, 0);
      // Also count total images recursively
      const countImages = async (fid: string, depth: number): Promise<number> => {
        if (depth > 3) return 0;
        const cntQ = `'${fid}' in parents and mimeType contains 'image/' and trashed=false`;
        const cntUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(cntQ)}&fields=files(id)&pageSize=1000`;
        const cntRes = await fetch(cntUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
        const cntData = await cntRes.json();
        let total = (cntData.files || []).length;
        const sfQ2 = `'${fid}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`;
        const sfUrl2 = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(sfQ2)}&fields=files(id)&pageSize=100`;
        const sfRes2 = await fetch(sfUrl2, { headers: { Authorization: `Bearer ${accessToken}` } });
        const sfData2 = await sfRes2.json();
        for (const sf of (sfData2.files || [])) {
          total += await countImages(sf.id, depth + 1);
        }
        return total;
      };
      const imageCount = await countImages(folder_id, 0);
      return new Response(JSON.stringify({ thumbnailUrl, imageCount }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "ensure_templates_folder") {
      let folderId = conn.templates_folder_id as string | null;
      // Verify still exists
      if (folderId) {
        const v = await fetch(`https://www.googleapis.com/drive/v3/files/${folderId}?fields=id,trashed`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const vd = await v.json().catch(() => ({}));
        if (!v.ok || vd.trashed) folderId = null;
      }
      if (!folderId) {
        const q = "name='Templates' and mimeType='application/vnd.google-apps.folder' and trashed=false and 'root' in parents";
        const sUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1`;
        const sRes = await fetch(sUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
        const sData = await sRes.json();
        if (sRes.ok && sData.files?.[0]) {
          folderId = sData.files[0].id;
        } else {
          const cRes = await fetch("https://www.googleapis.com/drive/v3/files", {
            method: "POST",
            headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
            body: JSON.stringify({ name: "Templates", mimeType: "application/vnd.google-apps.folder" }),
          });
          const cData = await cRes.json();
          if (!cRes.ok) throw new Error(cData.error?.message || "Failed to create Templates folder");
          folderId = cData.id;
        }
        await supabase.from("google_drive_connections").update({ templates_folder_id: folderId }).eq("id", conn.id);
      }
      return new Response(JSON.stringify({ folder_id: folderId }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "create_doc") {
      const name = body.name;
      const docType = body.doc_type;
      const parentId = body.folder_id;
      if (!name || !docType || !parentId) throw new Error("name, doc_type, folder_id required");
      const mimeType = docType === "sheet"
        ? "application/vnd.google-apps.spreadsheet"
        : "application/vnd.google-apps.document";
      const res = await fetch("https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,webViewLink", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ name, mimeType, parents: [parentId] }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403) throw new Error("Insufficient permissions. Please disconnect and reconnect Google Drive in Settings.");
        throw new Error(data.error?.message || "Failed to create document");
      }
      return new Response(JSON.stringify({ id: data.id, name: data.name, mimeType: data.mimeType, webViewLink: data.webViewLink }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "copy_file") {
      const fileId = body.file_id;
      const name = body.name;
      const parentId = body.folder_id;
      if (!fileId || !name || !parentId) throw new Error("file_id, name, folder_id required");
      const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/copy?fields=id,name,mimeType,webViewLink`, {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ name, parents: [parentId] }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403) throw new Error("Insufficient permissions. Please disconnect and reconnect Google Drive in Settings.");
        throw new Error(data.error?.message || "Failed to copy template");
      }
      return new Response(JSON.stringify({ id: data.id, name: data.name, mimeType: data.mimeType, webViewLink: data.webViewLink }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "share_folder") {
      const emailsRaw: unknown = body.emails;
      const role: string = (body.role as string) || "writer"; // writer | commenter | reader
      const notify: boolean = body.notify === true; // default false (silent)
      if (!folder_id) throw new Error("folder_id is required");
      if (!Array.isArray(emailsRaw)) throw new Error("emails must be an array");
      const emails: string[] = (emailsRaw as unknown[])
        .filter((e): e is string => typeof e === "string")
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.length > 0 && e.includes("@"));
      const unique = Array.from(new Set(emails));

      const results: { email: string; ok: boolean; error?: string }[] = [];
      for (const email of unique) {
        try {
          const r = await fetch(
            `https://www.googleapis.com/drive/v3/files/${folder_id}/permissions?sendNotificationEmail=${notify ? "true" : "false"}&supportsAllDrives=true`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
              body: JSON.stringify({ type: "user", role, emailAddress: email }),
            },
          );
          if (r.ok) {
            results.push({ email, ok: true });
          } else {
            const text = await r.text();
            // Treat duplicate / already-exists as success (idempotent re-share)
            if (r.status === 400 && /already|duplicate/i.test(text)) {
              results.push({ email, ok: true });
            } else {
              results.push({ email, ok: false, error: `HTTP ${r.status}: ${text.slice(0, 200)}` });
            }
          }
        } catch (err: any) {
          results.push({ email, ok: false, error: err?.message || String(err) });
        }
      }

      const sharedCount = results.filter((r) => r.ok).length;
      return new Response(JSON.stringify({ success: true, shared: sharedCount, total: unique.length, results }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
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
    console.error("[google-drive-proxy] Error:", e?.message, e?.stack);
    // Return 200 so supabase-js client can read the error body via data.error
    // (non-2xx responses surface only as a generic "Non 2XX" message)
    return new Response(JSON.stringify({ error: e.message || String(e) }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
