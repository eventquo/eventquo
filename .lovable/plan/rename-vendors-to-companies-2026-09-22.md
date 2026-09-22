# Rename Vendors to Companies

## Scope
- Replace the existing lightweight Companies area with the current vendor-management experience.
- Change all customer-visible “Vendor/Vendors” wording to “Company/Companies” throughout the app.
- Move admin pages from `/admin/vendors` to `/admin/companies` and the external portal from `/vendor-portal` to `/company-portal`.
- Keep old vendor URLs working as redirects so saved links, invitations, and emails do not break.
- Remove the old contact-group Companies pages from navigation and routing.

## Implementation
1. **Routes and navigation**
   - Point `/admin/companies` and its detail URL to the rebranded vendor directory and detail pages.
   - Add redirects from `/admin/vendors/*` to the matching `/admin/companies/*` location.
   - Rename the portal URLs to `/company-portal/*`, with matching redirects from every old `/vendor-portal/*` URL.
   - Update links, redirects after sign-in, preview links, prefetching, menus, and breadcrumbs.

2. **Wording across the app**
   - Update headings, buttons, empty states, filters, imports, activity and analytics labels, event views, messages, invitations, support, settings, onboarding, flows, forms, reports, and public-facing copy.
   - Rename visible role text from Vendor to Company while retaining the underlying role value for compatibility.
   - Rename visible module labels and descriptions to Companies while retaining internal module keys.

3. **Safe compatibility boundary**
   - Keep existing database tables, role values, function names, and internal identifiers based on `vendor` unchanged. This avoids breaking stored data, permissions, invitations, and integrations.
   - Stop exposing the previous contact-group Companies screens, but leave their stored records untouched.

4. **Verification**
   - Search for remaining customer-visible Vendor wording and old URLs.
   - Verify admin Companies navigation, company detail links, company portal navigation, and legacy redirects on desktop and mobile.
   - Confirm the app builds cleanly and has no new browser errors.

## Technical details
- React page/component filenames may remain vendor-based internally where renaming adds risk without changing what users see.
- Dynamic route parameter names and database fields such as `vendorId`, `vendor_id`, and `vendors` remain internal compatibility identifiers.
- Existing `/admin/companies/:companyId` links for the removed lightweight Companies area will now resolve in the new Companies module; no data deletion or database migration is included.
