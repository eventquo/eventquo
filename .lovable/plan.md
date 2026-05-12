# Smart CSV Import — Unknown Column Mapping

## Behavior

1. User pastes/uploads a CSV in the **Import Guests from CSV** dialog (Guest List section).
2. Parser identifies the standard columns (`name`, `email`, `category`, `rsvp`, `notes`, `mailing_address`) plus any column whose header already matches an existing custom guest field (`event_guest_fields.field_name`, case-insensitive).
3. If any **unrecognized** headers remain, instead of importing immediately, show a **"Unrecognized Columns"** step before the insert.
4. For each unrecognized column, the user picks one of three actions:
   - **Map to existing custom field** — pick from a dropdown of the event's current `event_guest_fields`.
   - **Create new custom field** — inline form: field name (prefilled with CSV header), type (`text` or `select`), options (comma-separated, only when `select`).
   - **Skip** (column ignored).
5. On confirm:
   - Any "create new" fields are inserted into `event_guest_fields` first, then the in-memory field list is refreshed.
   - The CSV rows are inserted into `event_guests`, with mapped/new column values written into `custom_fields` JSONB, keyed by the chosen field's `field_name`.
6. Toast summarizes: `N guests imported, M new fields created`.

## UX details

- Mapping step lives inside the existing CSV dialog (replaces the textarea view with a "Review columns" view; "Back" returns to paste step).
- A small preview shows up to 3 sample values per unknown column so the user can decide type/options.
- If no unknown columns are found, behavior is unchanged (direct import).
- If the user only has standard columns mapped and one or more rows have empty values for a custom field, that's fine — value just isn't written.

## Technical scope

**File edited:** `src/components/admin/GuestListSection.tsx` only.

**Parsing changes (`handleCsvImport`):**
- Build a per-row parts array up front (already done).
- Extend the header-to-key matcher to also match against existing `fields[].field_name` (case-insensitive). Track which headers landed in standard slots, which mapped to existing custom fields, and which are unmatched.
- If `unmatched.length > 0`, stop the insert flow and open a new mapping sub-state (`csvStep: "map"`) with parsed `rows` + `unmatched` columns + sample values held in component state.
- Otherwise continue straight to insert (current behavior, plus writing already-mapped custom field values).

**New state:**
- `csvStep: "paste" | "map"`
- `pendingRows`: parsed rows (with raw `parts` array kept) waiting for mapping decision
- `unknownCols`: `Array<{ header: string; index: number; samples: string[] }>`
- `colDecisions`: `Record<string, { action: "skip" | "existing" | "new"; existingFieldId?: string; newName?: string; newType?: "text" | "select"; newOptions?: string }>`

**New handler `confirmCsvMapping`:**
1. For decisions with `action: "new"`, insert into `event_guest_fields` (one batch) and capture returned rows so we know the canonical `field_name`.
2. Build a final `customColMap: Record<colIndex, fieldName>` combining existing-mapping + new-field results.
3. Walk `pendingRows`, populate `custom_fields[fieldName]` from `parts[colIndex]` for every row.
4. Insert into `event_guests` (existing logic).
5. `fetchFields()` + `fetchGuests()`, reset CSV state, close dialog.

**No database migration required** — `event_guest_fields` and `event_guests.custom_fields` already exist and are used elsewhere in the same file.

## Edge cases

- Header that is already an existing custom field name → auto-mapped, never shown in the unknown list.
- Empty / whitespace-only headers → ignored silently.
- Duplicate headers in CSV → only the first occurrence is mappable; later duplicates are ignored.
- "Create new" with a name that collides with an existing field name → reuse the existing field instead of creating a duplicate.
- User cancels the mapping dialog → no rows inserted, no fields created.
