# Files & Folders Manager — Implementation Plan

Replace the current Google Drive/Dropbox file UI for Events and Contacts with a Supabase-backed file manager featuring folders, drag-and-drop, list/grid views, and per-file client visibility. Add a read-only Client Portal Files page.

## 1. Database (migration)

New bucket `event-contact-files` (private).

New tables (both with `org_id`, RLS by `org_id = get_user_org_id()`):

`file_folders`
- `name` text
- `event_id` uuid nullable (FK trips)
- `contact_id` uuid nullable (FK clients)
- check: exactly one of event_id/contact_id set
- `created_by` uuid

`managed_files`
- `folder_id` uuid nullable → file_folders (null = root)
- `event_id` uuid nullable, `contact_id` uuid nullable (mirror of folder scope)
- `name` text, `storage_path` text, `mime_type` text, `size_bigint` int8
- `is_client_visible` boolean default false
- `uploaded_by` uuid

Storage RLS: org members can CRUD objects under `{org_id}/...`. Clients can SELECT objects whose row in `managed_files` has `is_client_visible = true` and links to one of their trips (via existing `client_has_trip_access`).

Add helper SQL function `client_can_see_file(file_id uuid)` for storage policy.

## 2. Shared component: `FileManager.tsx`

Single new component used by both Event and Contact tabs. Props: `{ scope: "event" | "contact", entityId, entityName }`.

Layout: 2-column flex.

### Left sidebar (~250px)
- "All Files" (root) row
- List of folders fetched for this entity
- "+ New Folder" button → small inline dialog
- Hover row → 3-dot menu → Rename (inline input) / Delete (confirm dialog; sets child files folder_id=null then deletes folder)
- Each row is a `react-dnd`/native HTML5 drop target accepting file items

### Main area
- Header bar: breadcrumb (entity name › folder), List/Grid toggle (Lucide List/Grid icons, stored in component state), Sort dropdown (Name A-Z, Z-A, Newest, Oldest), Upload button
- File items rendered draggable (`draggable` attr + dataTransfer with file id)
- List view: row with icon, name, size, modified, "Visible to Client" Switch, download, delete
- Grid view: thumbnail card (image preview via signed URL when image; icon otherwise) with same actions footer
- On drop into sidebar folder: optimistic update of `folder_id`, toast, refetch
- Switch toggle calls update on `is_client_visible`

Upload: `supabase.storage.from('event-contact-files').upload()` to `{org_id}/{scope}/{entityId}/{uuid}-{filename}`, then insert `managed_files` row.

Download: signed URL via `createSignedUrl`, blob download pattern (per memory).

## 3. Wire into existing tabs

- `EventFilesStorage.tsx` → render `<FileManager scope="event" entityId={tripId} entityName={…} />` (replace existing Drive/Dropbox UI)
- `ContactFilesStorage.tsx` → same with `scope="contact"`
- Old Drive/Dropbox code removed from these two files (Drive integration in Settings stays — only the Files tabs change)

## 4. Hide Gallery in Planner persona

In `useOrgPersona.ts`, expose `isPlannerMode` = `config.presetName === "Planner"` or `presetName === null` with no custom override (i.e., default planner). Actually: treat "Planner" preset as planner mode.

In `AdminTripDetail.tsx` and `AdminClientDetail.tsx`, conditionally hide the Gallery tab/section when `isPlannerMode === true`. Other personas (PhotoQuo etc.) still show it.

## 5. Client Portal Files page

- New route `/client/files` → `src/pages/client/ClientFiles.tsx`
- Add nav entry to `ClientPortalSidebar.tsx`
- Fetches folders + `managed_files` for the client's accessible trips where `is_client_visible = true`
- Same 2-column layout, but read-only: no upload, no toggle, no rename/delete, no drag-drop. Download only.
- Folders with zero visible files are hidden.

## 6. Out of scope

- Bulk select / multi-file move (single-file DnD only this pass)
- File previews beyond thumbnail for images
- Versioning, comments, sharing links
- Migrating existing Drive files into the new system (fresh start)

## Files touched

New:
- `supabase/migrations/<timestamp>_files_folders.sql`
- `src/components/admin/FileManager.tsx`
- `src/pages/client/ClientFiles.tsx`

Edited:
- `src/components/admin/EventFilesStorage.tsx`
- `src/components/admin/ContactFilesStorage.tsx`
- `src/hooks/useOrgPersona.ts` (add `isPlannerMode`)
- `src/pages/admin/AdminTripDetail.tsx` (hide Gallery if planner)
- `src/pages/admin/AdminClientDetail.tsx` (hide Gallery if planner)
- `src/components/client/ClientPortalSidebar.tsx` (Files entry)
- `src/App.tsx` (route)
