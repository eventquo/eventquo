## Goal
Rework the Staff module so staff are managed as records inside the module (not user accounts), and scheduling becomes a calendar-first, drag-and-drop experience. Existing user-based staff and event assignments are preserved. Open Shifts stays.

## Database (one migration)
1. **`staff_members`** — standalone staff records
   - `id`, `org_id`, `name`, `email` (nullable), `phone`, `position`, `hourly_rate`, `color` (for calendar chip), `notes`, `is_active`, `linked_user_id` (nullable — set when migrated from a user-based staff, or later invited)
   - RLS: org admins full access; staff role can read own org
   - GRANTs + updated_at trigger
2. **`staff_shifts`** — calendar entries
   - `id`, `org_id`, `staff_member_id`, `shift_date`, `start_time`, `end_time`, `title`, `notes`, `trip_id` (nullable), `block_id` (nullable), `color`
   - RLS same pattern
3. **Backfill**: insert a `staff_members` row for every current `user_roles.role='staff'` (name/email from profiles, position/rate/phone from `staff_profiles`), with `linked_user_id` set. Convert existing `staff_assignments` blocks into `staff_shifts` entries (date + times pulled from `itinerary_blocks`) so history shows in the new calendar.

## UI

### Roster tab (`/admin/staff`)
- Replace user-role-driven table with `staff_members` CRUD.
- Add "New staff member" dialog (name, email, phone, position, rate, color, notes).
- Inline edit + delete. Badge if `linked_user_id` (has portal login).

### Schedule tab — new drag-drop calendar
- Weekly view (Mon–Sun), navigable prev/next/today; toggle to month grid.
- Left rail: list of staff members (chip color, click to filter).
- Time-block cells per day. Drag a staff chip onto a day/time to open a quick-add popover (start/end, title, optional event link, notes). Drag existing shift to move; resize handle for duration.
- Shift click → edit dialog with optional `trip_id` selector.

### Open Shifts panel
- Kept as-is on the schedule page.

## Files
- Migration (new tables + backfill)
- `src/pages/admin/AdminStaff.tsx` — swap data source to `staff_members` + `staff_shifts`
- `src/components/admin/staff/StaffRosterTable.tsx` — rewrite for standalone records
- `src/components/admin/staff/StaffMemberDialog.tsx` — new create/edit dialog
- `src/components/admin/staff/StaffScheduleCalendar.tsx` — new drag-drop calendar (replaces `StaffScheduleView.tsx`, which is deleted)
- `src/components/admin/staff/StaffShiftDialog.tsx` — new shift editor
- `OpenShiftsPanel.tsx` unchanged

## Technical notes
- Use HTML5 drag-and-drop (no new deps) with a lightweight time-slot grid; touch fallback via long-press action menu.
- Schedule reads only `staff_shifts` going forward. `staff_assignments` still updates when admins link a shift to a block, but is not required.
- Standalone staff have no `auth.users` link → RLS uses `org_id = get_user_org_id()`.
- Existing "Preview as staff" and Open Shifts flows keep working because `linked_user_id` bridges legacy records.

## Out of scope
- Inviting standalone staff to a portal (mentioned as future path, not built now).
- Timesheets/payroll changes.
