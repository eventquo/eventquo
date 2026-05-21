# Partner Program

Build a full Partner system (e.g. "ABC") that links to existing Referrals, publishes branded templates across the app, manages members/students, applies discounts, and can be featured on the home page.

## 1. Super Admin: Partners Module

New route `/super-admin/partners` with list + detail pages.

**Partner record** fields:
- Name, slug, short code (e.g. `ABC`)
- Logo, badge label ("ABC Approved"), badge color
- "What this means" card: title + description + logo (shown next to templates)
- Linked referrer (optional — ties to existing `referrers` table so signups via that referrer auto-link)
- Discount: percent off, duration unit (months / years / lifetime), duration count
- Discount eligibility: `all_referrals` | `active_members_only`
- Student program enabled (bool), student discount fields (free months + then % off for X duration)
- Members portal enabled (bool), Students portal enabled (bool)
- Featured on homepage (bool) + sort order
- Active toggle

**Members tab** (per partner): list of `partner_members` with status `active | inactive`, join date, notes. Manual add by email + bulk CSV import. When a user's email matches an active member, they get the partner discount.

**Students tab** (per partner): `partner_students` with status `registered | enrolled | graduated`, expected/actual graduation date, school cohort, notes. Graduation date reminders surface in partner dashboard.

**Templates tab** (per partner): super admin uploads partner-published templates for each type:
- Event Task Templates
- Agreement Templates
- Message Templates (email + SMS)
- Itinerary Templates

Each gets a `partner_id` and inherits the partner badge.

## 2. Linking an Org to a Partner

Two paths, both supported:
- **Automatic via referral**: when a signup comes through a referrer linked to a partner, the new org is auto-tagged with `partner_id`.
- **Manual**: super admin tags any org with a partner from the org detail page.

Org may have multiple partner links (`org_partners` join table). Discount applies if eligibility rule passes (all-referrals vs. active-member email match).

## 3. Templates in User Settings

For every template settings page (Task Templates, Agreements, Messages, Itineraries):

- Fetch partner templates where `partner_id` is linked to the org (or marked `visible_to_all = true`).
- Render partner templates with a distinctive style: partner badge pill ("ABC Approved"), subtle gradient background, partner brand color border — visually separated from user-created templates.
- Sort partner templates first.
- Right-hand "What is [Badge]?" info card appears when at least one partner template is visible. Uses two-column layout (templates list left, sticky card right, stacks on mobile). Card shows partner logo, title, description from partner record.

Users can clone a partner template into their own list but not edit the original.

## 4. Discount Application

Extend existing subscription/billing flow:
- On checkout / subscription creation, look up org's linked partners.
- Resolve best applicable discount (highest %, respecting eligibility + duration).
- Apply via Stripe coupon (auto-create coupon per partner discount config) or store as `org_discount_override` for manual billing flows.
- Student program: applies free-months grace, then transitions to ongoing partner discount until duration ends.

Super admin can preview & override per-org.

## 5. Homepage Featured Partners

New section on `/` (Index) below an existing band: "Trusted by" or "Partners" strip showing logos for partners where `featured_on_homepage = true`, sorted by `sort_order`. Click → public partner landing page (`/partners/:slug`) with description, badge, and student/member portal CTAs if enabled.

## 6. Visibility flags per template

Each partner template has `visible_to_all` toggle:
- `false` (default): only orgs linked to the partner see it.
- `true`: visible across all orgs (with the badge + info card).

## Technical Details

**New tables**
- `partners` — name, slug, code, logo_url, badge_label, badge_color, info_title, info_description, info_logo_url, referrer_id (nullable FK), discount_percent, discount_unit, discount_count, discount_eligibility, student_program_enabled, student_free_months, student_after_percent, student_after_unit, student_after_count, members_portal_enabled, students_portal_enabled, featured_on_homepage, homepage_sort_order, is_active
- `partner_members` — partner_id, email (lowercased, unique per partner), full_name, status, notes
- `partner_students` — partner_id, email, full_name, status, school, expected_grad_date, actual_grad_date, notes
- `org_partners` — org_id, partner_id, linked_via (`referral` | `manual`), linked_at, unique(org_id, partner_id)

**Schema additions to existing template tables** (`event_task_templates`, `agreement_templates`, `message_templates`, `itinerary_templates`):
- `partner_id uuid null references partners(id) on delete set null`
- `visible_to_all boolean default false`
- Index on `partner_id`

**RLS**
- `partners`, `partner_members`, `partner_students`: super_admin full access; partner-linked org admins read-only on their partner's info.
- `org_partners`: super_admin manage; org admin read for own org.
- Template tables: extend existing SELECT policies with `OR (partner_id IS NOT NULL AND (visible_to_all OR EXISTS (SELECT 1 FROM org_partners WHERE org_id = get_user_org_id() AND partner_id = templates.partner_id)))`. INSERT/UPDATE/DELETE on partner rows restricted to super_admin.

**Functions**
- `get_org_partner_discount(_org_id)` → returns best applicable discount row.
- `link_org_to_partner_via_referral()` trigger on new org creation when `referred_by` matches a referrer linked to a partner.
- `is_active_partner_member(_email, _partner_id)` for eligibility check.

**Frontend**
- `src/pages/super-admin/SuperAdminPartners.tsx` (list) + `SuperAdminPartnerDetail.tsx` (tabs: Overview, Members, Students, Templates, Branding).
- `src/components/partner/PartnerTemplateCard.tsx` — shared styling (gradient + badge).
- `src/components/partner/PartnerInfoCard.tsx` — the right-hand "What is X Approved?" card.
- Update `TaskTemplatesSettings.tsx`, agreements/messages/itinerary template settings to: fetch partner templates, two-column layout when partner templates exist, render `PartnerInfoCard`.
- `src/components/PartnersStrip.tsx` for homepage; mount in `src/pages/Index.tsx`.
- `src/pages/PublicPartner.tsx` at `/partners/:slug`.
- Add nav entry in `SuperAdminLayout.tsx`.

**Migration order**
1. Create `partners`, `partner_members`, `partner_students`, `org_partners` + RLS.
2. Add `partner_id` + `visible_to_all` to four template tables.
3. Add helper functions + referral-link trigger.
4. Build Super Admin Partners UI.
5. Update template settings pages with partner rendering + info card.
6. Add discount resolution to billing/subscription flow.
7. Add homepage strip + public partner page.

## Out of scope (call out for next round)
- Detailed Stripe coupon auto-sync logic — confirm whether to push coupons to Stripe or stay in-app.
- Partner self-service portal (partner-side login to manage own members/students). For now super admin manages everything.
