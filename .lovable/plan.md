

# Itinerary Redesign: Time Blocks + Categorized Vendors

## Overview

Restructure the itinerary from a flat list of items into a **two-level hierarchy**:

1. **Time Blocks** (user-named phases like "Pre Ceremony", "Ceremony", "Reception") -- each has a start time, end time, and a **location** (venue)
2. **Block Events** (individual vendor assignments within each block) -- e.g., "Photographer arrives", "Makeup starts"

Vendors will be categorized as either **Locations** (venues where things happen) or **Services** (people/companies that come to a location).

Everything displays chronologically as a visual day planner.

---

## Database Changes

### 1. Add `vendor_type` column to `vendors` table
- New column: `vendor_type TEXT DEFAULT 'service'` (values: `'location'` or `'service'`)
- Existing vendors default to `'service'`

### 2. Create `itinerary_blocks` table
| Column | Type | Notes |
|---|---|---|
| id | uuid (PK) | |
| trip_id | uuid (FK) | |
| title | text | e.g., "Pre Ceremony", "Reception" |
| start_time | time | |
| end_time | time | |
| item_date | date | nullable, auto-set for single-day events |
| location_vendor_id | uuid (FK to vendors) | nullable, the venue for this block |
| location_name | text | fallback if no vendor selected |
| sort_order | integer | |
| created_at / updated_at | timestamps | |

RLS: Same pattern as `itinerary_items` -- admins manage via org, clients view own, vendors view assigned.

### 3. Create `block_events` table
| Column | Type | Notes |
|---|---|---|
| id | uuid (PK) | |
| block_id | uuid (FK to itinerary_blocks) | |
| vendor_id | uuid (FK to vendors) | nullable, the service vendor |
| title | text | e.g., "Photographer Arrives" |
| description | text | nullable |
| start_time | time | nullable, time within the block |
| sort_order | integer | |
| cost | numeric | nullable |
| notes | text | nullable |
| confirmation_number | text | nullable |
| created_at / updated_at | timestamps | |

RLS: Access derived through block_id -> itinerary_blocks -> trip_id -> trips.

### 4. Keep existing `itinerary_items` table
The old table stays for backward compatibility and existing features (notes, communications, markup). No data loss.

---

## Vendor Selector Updates

### Admin Vendors page (`AdminVendors.tsx`)
- Add a `vendor_type` toggle/badge: **Location** or **Service**
- Show the type in the vendor list

### Vendor selector in itinerary forms
- When selecting a **block location**: filter vendors to `vendor_type = 'location'`
- When adding a **block event vendor**: filter vendors to `vendor_type = 'service'`

---

## Admin Itinerary UI Redesign (`AdminTripDetail.tsx`)

Replace the current flat item list with:

### Day Planner View
```text
+---------------------------------------------+
| + Add Time Block                             |
+---------------------------------------------+
| 08:00 - 10:00  PRE CEREMONY                 |
| Location: Sparkling Hill Resort              |
|  +----------------------------------------+ |
|  | 08:00  Makeup Artist arrives   [Artist] | |
|  | 08:30  Photographer arrives    [Photo]  | |
|  | 09:00  Hair Stylist arrives    [Stylist]| |
|  | + Add Event                             | |
|  +----------------------------------------+ |
+---------------------------------------------+
| 10:30 - 11:30  CEREMONY                     |
| Location: Vineyard Chapel                   |
|  +----------------------------------------+ |
|  | 10:30  Officiant arrives      [Rev. X]  | |
|  | 10:45  Musician begins        [Band]    | |
|  | + Add Event                             | |
|  +----------------------------------------+ |
+---------------------------------------------+
```

- Blocks are displayed chronologically by start_time
- Each block shows its time range, title, and location
- Events inside each block are listed chronologically
- Inline add/edit for both blocks and events
- Vendor name shown as a badge next to each event

---

## Vendor Portal View (`VendorEventDetail.tsx`)

Update to match the new structure:
- Show time blocks with the vendor's assigned events highlighted
- Same chronological layout

---

## Files to Create/Modify

| File | Action |
|---|---|
| Database migration | Create `itinerary_blocks`, `block_events` tables; add `vendor_type` to `vendors` |
| `src/pages/admin/AdminTripDetail.tsx` | Replace itinerary section with block-based UI |
| `src/pages/admin/AdminVendors.tsx` | Add vendor_type toggle |
| `src/pages/admin/AdminVendorDetail.tsx` | Show/edit vendor_type |
| `src/pages/VendorEventDetail.tsx` | Update to block-based display |
| `src/integrations/supabase/types.ts` | Auto-updated after migration |

---

## What stays the same
- Trip header, cover photo, contacts, management fee, files, updates sections remain unchanged
- Existing markup/cost tracking moves to block_events
- The old `itinerary_items` table is preserved (can be migrated or phased out later)

