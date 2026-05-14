## Goal

Add Google Drive **template management** in Settings, plus a **Create Document** modal in Event/Contact Files tabs that supports both blank docs and copying from templates.

## Infrastructure context

- Drive is connected per-org via `google_drive_connections` (no per-user tokens). Templates folder must therefore be **org-scoped**, not profile-scoped.
- All Drive API calls go through `supabase/functions/google-drive-proxy/index.ts` (already handles token refresh, list, create_folder, upload, etc.). We extend this proxy rather than calling googleapis directly from the client.
- Event/Contact Files UI lives in `EventFilesStorage.tsx` / `ContactFilesStorage.tsx`. Both already track `currentFolderId` and call the proxy.

## Part 1 — Backend changes

**Migration:** add column to `google_drive_connections`:
- `templates_folder_id text null`

**Extend `google-drive-proxy`** with three new actions:

1. `ensure_templates_folder` — Search root for a folder named `Templates` (`name='Templates' and mimeType='application/vnd.google-apps.folder' and trashed=false and 'root' in parents`). If missing, create it. Save the resulting id to `google_drive_connections.templates_folder_id`. Returns `{ folder_id }`.
2. `create_doc` — body: `{ folder_id, name, doc_type: 'doc' | 'sheet' }`. POST to `https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink` with mimeType `application/vnd.google-apps.document` or `application/vnd.google-apps.spreadsheet` and `parents: [folder_id]`. Returns `{ id, name, webViewLink }`.
3. `copy_file` — body: `{ file_id, name, folder_id }`. POST to `https://www.googleapis.com/drive/v3/files/{file_id}/copy?fields=id,name,webViewLink` with `{ name, parents: [folder_id] }`. Returns `{ id, name, webViewLink }`.
4. Extend `list_all_contents` response file objects to include `webViewLink` (already useful for opening Google Docs/Sheets that have no `webContentLink`).

## Part 2 — Settings: Template Manager

New component `src/components/admin/TemplateManagerSettings.tsx`, mounted in `AdminSettings.tsx` under the existing Connections / Integrations area (next to `GoogleDriveConnectionCard`).

- On mount: read `google_drive_connections` for the org. If not connected, render a "Connect Google Drive first" empty state.
- If connected and `templates_folder_id` is null, call `ensure_templates_folder` once to populate it.
- Render a slimmed-down file manager (visually consistent with `EventFilesStorage`) hardcoded to that folder id: list files (no nested folder navigation needed initially), upload, rename, delete — reusing existing proxy actions.
- "Create New Template" button opens a small dialog with: Template Name input + radio for "Google Doc" / "Google Sheet". On submit calls `create_doc`, opens `webViewLink` in a new tab (`window.open(url, '_blank')`), refreshes the list.

## Part 3 — Event / Contact Files: Create Document modal

New shared component `src/components/admin/CreateDriveDocumentDialog.tsx` used by both `EventFilesStorage.tsx` and `ContactFilesStorage.tsx`.

Props: `{ open, onOpenChange, orgId, destinationFolderId, onCreated }`.

**Step 1 — Choice screen:** two large buttons — "Start from Blank" and "Start from a Template" (disabled with helper text if `templates_folder_id` is null).

**Step 2A — Blank:**
- Auto-focused "Document Name" text input
- Toggle/segmented control: Google Doc / Google Sheet
- Create button → loading state → `create_doc` against `destinationFolderId` → on success: close, clear state, call `onCreated()` to refresh, `window.open(webViewLink, '_blank')`.

**Step 2B — Template:**
- On entering this step, fetch `list_all_contents` for `templates_folder_id` (filter to Google Doc/Sheet mime types).
- Dropdown of templates (shows name + a doc/sheet icon).
- Auto-focused "New Document Name" input.
- Create button → loading → `copy_file` with selected template id, name, and `destinationFolderId` → on success: close, clear, refresh, open `webViewLink`.

**Wiring in Event/Contact Files components:** add a "New Document" button next to the existing Upload / New Folder buttons in the toolbar. Disabled until `currentFolderId` exists. Opens the new dialog with `destinationFolderId={currentFolderId}`. `onCreated` re-runs `loadFolderContents(currentFolderId)`.

## Files touched

- `supabase/migrations/<new>.sql` — add `templates_folder_id` column
- `supabase/functions/google-drive-proxy/index.ts` — add 3 actions + webViewLink in list response
- `src/components/admin/TemplateManagerSettings.tsx` — new
- `src/components/admin/CreateDriveDocumentDialog.tsx` — new
- `src/pages/admin/AdminSettings.tsx` — mount the template manager
- `src/components/admin/EventFilesStorage.tsx` — add toolbar button + dialog
- `src/components/admin/ContactFilesStorage.tsx` — add toolbar button + dialog

## Out of scope

- Subfolder management inside the Templates folder (single flat folder).
- Per-user Drive tokens (org-level only, matching current architecture).
- Template variable interpolation / merge fields (just a raw copy).
