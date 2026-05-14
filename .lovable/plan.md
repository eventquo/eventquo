## Files Tab Revamp — Drive/Dropbox Backed

Keep Google Drive and Dropbox as the actual file storage. EventQuo only stores **metadata** (folder structure, client-visibility flag, file→folder mapping). No file bytes ever live in Supabase storage.

### Storage model

- **Files**: continue to live in the user's connected Google Drive or Dropbox account. Upload, download, delete all go through the existing Drive/Dropbox APIs.
- **Supabase metadata only**:
  - `file_folders` — virtual folders shown in the sidebar (id, name, event_id/contact_id, org_id, parent_id nullable, created_at). These are EventQuo-side only; they are not created in Drive/Dropbox.
  - `file_metadata` — one row per Drive/Dropbox file the user has organized in EventQuo (id, org_id, event_id/contact_id, provider `'google_drive'|'dropbox'`, provider_file_id, name cache, mime cache, folder_id nullable, is_client_visible bool default false, created_at). Rows are created lazily the first time a file is moved into a folder or toggled visible-to-client.
- Files not yet touched in EventQuo just show up in the default "All Files" view straight from the provider listing (no metadata row needed).

### UI — `FileManager.tsx` (replaces current Drive/Dropbox tab content)

```text
┌────────────┬──────────────────────────────────────────┐
│ Folders    │  [Upload] [List|Grid] [Sort ▾]           │
│ All Files  │ ──────────────────────────────────────── │
│ + New      │  name      visible-to-client  modified ⋮ │
│ ▸ Contracts│  ...                                     │
│ ▸ Photos   │                                          │
└────────────┴──────────────────────────────────────────┘
```

- **Left sidebar (250px)**: "All Files" + virtual folders from `file_folders`. New folder button. Per-folder 3-dot menu: rename, delete (delete only clears metadata; files stay in Drive/Dropbox at their original location and reappear under "All Files"). Folders are drop targets.
- **Main area**:
  - List / Grid toggle (thumbnails when provider exposes them, generic icon otherwise).
  - Sort dropdown: Name, Modified, Size, Type.
  - Upload button → uploads through existing Drive/Dropbox upload path; if a folder is selected, the new file is auto-tagged to that folder in `file_metadata`.
  - Each row: name, size, modified, **"Visible to Client" switch** (writes/upserts a `file_metadata` row), download, delete (delete from provider + metadata row).
  - Drag a row onto a sidebar folder → upserts `file_metadata.folder_id`. No provider-side move.

### Planner vs Client Portal

- **Planner**: full CRUD on folders, files, and the visibility toggle. Hide the **Gallery** tab when `useOrgPersona().isPlannerMode` is true.
- **Client Portal `/client/files`** (new route, sidebar entry in `ClientPortalSidebar.tsx`): read-only file manager that lists only Drive/Dropbox files whose `file_metadata.is_client_visible = true` for that event/contact. Folder sidebar still shown for navigation. Download allowed; no upload, rename, delete, move, or toggle.

### Wiring

- `EventFilesStorage.tsx` and `ContactFilesStorage.tsx`: replace current browser UI with `<FileManager scope="event"|"contact" id={...} provider={connectedProvider} />`. Provider detection unchanged.
- `App.tsx`: add `/client/files` route → `ClientFiles.tsx`.
- `ClientPortalSidebar.tsx`: add Files entry.
- `useOrgPersona.ts`: expose `isPlannerMode` (already used elsewhere) for hiding Gallery.

### Out of scope

- Two-way folder sync with Drive/Dropbox (folders are EventQuo-only).
- Multi-select / bulk move, previews beyond provider thumbnails, versioning, comments, share links.

### Files

- New: migration (`file_folders`, `file_metadata` + RLS by org_id), `src/components/files/FileManager.tsx`, `src/pages/client/ClientFiles.tsx`.
- Edited: `EventFilesStorage.tsx`, `ContactFilesStorage.tsx`, `useOrgPersona.ts`, `AdminTripDetail.tsx`, `AdminClientDetail.tsx`, `ClientPortalSidebar.tsx`, `App.tsx`.
