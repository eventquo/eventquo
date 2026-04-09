
## Vendor-Contact Linking

### 1. Database: `vendor_contacts` junction table
- `vendor_id` → vendors, `client_id` → clients, `is_primary` boolean
- RLS: admin users in same org can CRUD
- Auto-match: when vendor name matches a contact's `company_name`, suggest linking

### 2. Vendor Detail Page — Linked Contacts Card
- New card showing all linked contacts with avatars, names, roles
- "Link Contact" button opens search dialog (like Companies module)
- Auto-suggest contacts whose `company_name` matches the vendor name
- Unlink option per contact

### 3. Unified Timeline
- Fetch `client_comments`, appointments, payments from all linked contacts
- Display in single chronological feed with contact name badge on each entry
- Reuse existing timeline patterns from Companies module

### 4. Email Compose Update
- When composing email from vendor detail, auto-populate TO field with all linked contacts' emails
- Single email with all contacts in TO field

### 5. Files touched
- New migration: `vendor_contacts` table + RLS
- `AdminVendorDetail.tsx`: Add linked contacts card, unified timeline, update email compose
- New component: `VendorLinkedContacts.tsx`
- New component: `VendorUnifiedTimeline.tsx`
