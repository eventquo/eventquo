## Goal

When you click into a contact and then come back (via the **Contacts** back button at the top of the detail page, or after **deleting** the contact), the contact list should look exactly the way you left it — same filters, same search, same section tab, same scroll position, same collapsed groups, same AI search results.

## What's persisted today vs. what's lost

Already persisted in `localStorage` via `useCrmViewSettings("contacts", …)`:
- Visible columns, group-by, sort direction, column widths ✅

Lost every time you visit a contact and come back ❌:
- Search box text
- Active filters (status, tags, area code, date range, custom fields, etc.)
- Section tab (Main / Companies / Pipeline)
- AI search filter + summary
- Collapsed group state
- Scroll position in the list

## Fix

Persist the missing bits in `localStorage` under a single key (`eq-crm-list-state-contacts`), restore on mount, save on every change. This is the same pattern already used by `useCrmViewSettings`, just extended to the rest of the list state.

### State to persist

```text
{
  search: string,
  filters: FilterValues,
  sectionTab: "main" | "companies" | "pipeline",
  collapsedGroups: string[],          // Set serialized as array
  aiFilterIds: string[] | null,
  aiSummary: string,
  scrollY: number
}
```

Scroll position is captured on the `Link` click that opens a contact (and on unmount as a safety net) so it's accurate even if the user scrolled far down a long list.

### Restoration trigger

Restore once on mount of `AdminClients`. After the clients data finishes loading, if a saved `scrollY` exists, scroll back to it on the next paint and then clear just the scroll value (so a fresh navigation to `/admin/clients` from the sidebar doesn't unexpectedly jump down — only round-trips from a contact detail restore scroll).

To distinguish "came back from a detail page" vs. "fresh visit from sidebar":
- Save a `lastDetailVisitAt` timestamp when navigating into a contact.
- On `AdminClients` mount, restore filters/search/section/AI/collapsed groups **always** (these are sticky like sort already is), but only restore **scroll** if `lastDetailVisitAt` is within the last 5 minutes, then clear it.

This keeps filters sticky long-term (which matches the user's request — "I don't have to keep re-adding my filters") while keeping scroll restoration tied specifically to the back-from-detail flow.

### Where the changes go

1. **New hook** `src/hooks/useCrmListState.ts` — generic, takes a section key (`"contacts"`), returns `{ search, setSearch, filters, setFilters, sectionTab, setSectionTab, collapsedGroups, setCollapsedGroups, aiFilterIds, setAiFilterIds, aiSummary, setAiSummary, captureScroll, restoreScrollIfReturning, markEnteringDetail }`. Mirrors `useCrmViewSettings` storage pattern.

2. **`src/pages/admin/AdminClients.tsx`** — replace the existing `useState` calls for `search`, `filters`, `sectionTab`, `collapsedGroups`, `aiFilterIds`, `aiSummary` with the values from `useCrmListState("contacts")`. Wrap the contact-row `Link` `onClick` to call `markEnteringDetail()` (records timestamp + current `window.scrollY`). After clients finish loading, call `restoreScrollIfReturning()`.

3. **`src/pages/admin/AdminClientDetail.tsx`** — no changes needed; the existing `backTo="/admin/clients"` link and the post-delete `navigate("/admin/clients")` already land on the list, which will now self-restore.

4. Built so the same hook can later be reused for Vendors/Events lists if desired (not in scope now).

### Edge cases handled

- "Clear filters" / X chips still work — they update state, which writes through to storage immediately.
- Switching section tabs (Main → Companies) is preserved.
- A "Reset view" affordance isn't needed; clearing search + filters from the UI already empties stored values.
- If localStorage is unavailable (private mode), falls back to in-memory state, same as `useCrmViewSettings`.
- Saved-filter URL param (`?filter=…`) still overrides on load (existing behavior preserved).

## Out of scope

- Persisting state for Vendors, Events, or other lists (can be added later by reusing the new hook).
- Cross-device sync (localStorage is per-browser, matching the existing CRM view settings pattern).
