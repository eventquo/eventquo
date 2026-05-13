## Goal

Make the Vendor CSV import handle every column in the Planning Pod export (`Vendor Name, Category, Tags, Rating, Lead Source, Primary Contact, Email, Phone, Address`) and improve the upload step with instructions, an example CSV, and a downloadable template.

## CSV columns → vendor fields

| CSV column | Destination |
|---|---|
| Vendor Name | `vendors.name` (required) |
| Category | `vendors.category` |
| Tags | comma-split into `vendor_tags` (already supported by `tagConfig`, just needs a "Tags" mapping) |
| Rating | `vendors.google_rating` (numeric, label as "Rating") |
| Lead Source | new column `vendors.lead_source` |
| Primary Contact | new column `vendors.primary_contact` |
| Email | `vendors.email` |
| Phone | `vendors.phone` |
| Address | `vendors.address` |

## Database migration

Add two text columns to `public.vendors`:
- `lead_source text`
- `primary_contact text`

(`google_rating numeric` already exists and will be reused for Rating.)

## Code changes

### 1. `src/pages/admin/AdminVendors.tsx`
Expand `fieldMappings` passed to `<CsvImportDialog>`:
```
name (required), primary_contact, email, phone, category,
lead_source, google_rating (label "Rating"),
website, address, hours, notes
```
Tags continue to flow through `tagConfig`.

### 2. `src/components/admin/CsvImportDialog.tsx`
Enhance the upload step (and only this step) with:

- A short instructions block:
  - First row must be headers
  - Required columns marked with *
  - Tags can be comma-separated in a single "Tags" column
  - Duplicates are matched by email
- A collapsible "Show example" panel rendering a small `<table>` preview of 2–3 sample rows (passed in via a new optional `exampleCsv` prop: `{ headers: string[]; rows: string[][] }`).
- A "Download template CSV" button that builds a Blob from `exampleCsv` and triggers a download (uses the existing Blob-download pattern).
- Also auto-map "Vendor Name" → `name` and "Rating" → `google_rating` by adding a small alias table to the existing auto-map loop, so headers like "Vendor Name" or "Primary Contact" snap to the right field automatically.

Add the new props to the interface and forward them; behavior is unchanged when `exampleCsv` is omitted (clients import dialog stays as-is unless we pass one).

### 3. Pass an `exampleCsv` from `AdminVendors.tsx`
Sample headers and 2 rows mirroring the Planning Pod format so users can download a working template.

## Out of scope
- No changes to the mapping/import/duplicate logic itself.
- No changes to clients import (unless we later choose to pass an example there too).
- Rating value isn't validated beyond what the existing numeric coercion does.
