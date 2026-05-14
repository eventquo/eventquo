## Goal

Realign the three plan tiers (Starter CA$29, Professional CA$49, Business CA$99) so the marketing site, the tier definitions, and the in-app gates all match the new spec — with project caps, seat caps, blurred analytics previews, and a "visible but locked" Task Flow Automations dashboard on Professional.

---

## 1. Update tier definitions (`src/hooks/useAuth.tsx` `PLAN_TIERS`)

Adjust the metadata used everywhere downstream:

- `package_one` (Starter) → `users: 1`, add `max_active_projects: 3`, features: `flows: false`, `staff: false`, `branding: false`, `analytics: false`, `seating: false`, `vendor_portals: false`, `messages: false`.
- `package_two` (Professional) → `users: 3`, `max_active_projects: Infinity`, features: `flows: false` (visible-but-locked handled in UI), `seating: true`, `vendor_portals: true`, `messages: true`, `analytics: false`, `branding: false`, `staff: false`.
- `package_three` (Business) → `users: 10` (was 5), `max_active_projects: Infinity`, all features true incl. `flows`, `analytics`, `branding`, `staff`.

No price changes (29 / 49 / 99) — already correct.

## 2. Marketing pages

### `src/pages/Index.tsx` — `tierData`
Rewrite the bullet lists per the new spec:

- Starter: "Up to 3 active projects", "1 team seat", "Client portal & to-dos", "Booking links & payments", "Email sync".
- Professional: "Unlimited projects", "3 team seats", "CAD Seating Planner", "Vendor Portals", "Omnichannel Inbox", "Powered by EventQuo branding".
- Business: "Unlimited projects", "10 team seats", "Task Flow Automations", "Advanced Analytics in every module", "Custom branding & domain (white-label)", "Priority support".

### `src/pages/Pricing.tsx` — `featureRows`
Update rows to reflect the new gates:

- "Active Projects": `["3", "Unlimited", "Unlimited"]`
- "Team Seats": `["1", "3", "10"]`
- "CAD Seating Planner": `[false, true, true]`
- "Omnichannel Inbox": `[false, true, true]`
- "Vendor Portals": `[false, true, true]`
- "Task Flow Automations": `[false, false, true]` (moved out of Pro)
- "Advanced Analytics in every module": `[false, false, true]`
- "Custom Branding & White-Label": `[false, false, true]`
- "Custom Domain Mapping": `[false, false, true]`
- "Powered by EventQuo on client portals": `[true, true, false]` (removed only on Business)

`src/pages/Services.tsx` already mirrors `Pricing.tsx` — apply the same row edits there.

## 3. In-app gates

### a) Project cap (Starter = 3 active projects)
- New helper `useProjectCap()` in `src/hooks/usePlanLimits.ts` that returns `{ activeCount, cap, isAtCap }` by counting `trips` where `org_id = orgId` and `status` not in (`archived`, `cancelled`, `completed`).
- In `src/components/admin/AddTripDialog.tsx` and any "Create Project / Create Event" entry point on the dashboard, when `isAtCap` is true: disable the CTA, show a tooltip "Starter limit reached — upgrade for unlimited projects", and route to `/admin/billing` on click.

### b) Team seat cap (1 / 3 / 10)
- In `src/components/admin/TeamSettings.tsx`, fetch active admin/staff `user_roles` count for the org plus pending invites. Compare against `PLAN_TIERS[tier].users`.
- When at cap: disable the Invite form, show inline message "Seat limit reached for your plan ({n}/{cap}). Upgrade to add more seats." with a link to billing.

### c) Task Flow Automations — visible-but-locked on Pro
- Change `src/pages/admin/AdminFlows.tsx` `<UpgradeGate minTier="package_two" …>` → `minTier="package_three"`.
- Keep the route reachable from the sidebar for Pro users (no nav hiding) so they see the page, then `UpgradeGate` renders the lock screen. Update `UpgradeGate` copy for this case to: *"Unlock Business Tier to put your agency on autopilot — Triggers, conditional logic, and auto-reminders."*
- Add an optional `urgencyMessage` prop to `UpgradeGate` so each gated screen can pass tailored copy.

### d) Analytics tabs (Business only)
- Audit existing "Analytics" tabs (Leads, Projects, Payments, Tasks). For each: wrap the tab content in `<UpgradeGate minTier="package_three" featureName="Advanced Analytics" upgradeMessage="Upgrade to Business to access deep-dive performance metrics across every module.">`.
- For lower tiers, instead of fully hiding the tab: render a blurred placeholder (`filter blur-sm pointer-events-none`) of a stock chart with an overlay CTA "Unlock Analytics — Business Tier". Add a small reusable `<BlurredAnalyticsPreview />` in `src/components/admin/`.

### e) White-label / Custom domain (Business only)
- `AdminSettings.tsx`: `company` already has `minTier: "package_three"` ✓. Add `minTier: "package_three"` to any "Custom Domain" / "Custom CSS" sub-settings if not gated.
- Confirm `branding` feature flag in `useAuth.tsx` stays Business only.

### f) Seating Planner & Vendor Portals (Pro+)
- Verify `UpgradeGate minTier="package_two"` on the Seating Planner route and Vendor Portal admin pages. Add gates where missing (`AdminFloorPlan.tsx`, vendor portal management).

## 4. "Powered by EventQuo" branding on client portals

- In `src/components/client/ClientLayout.tsx` (and vendor/staff equivalents if relevant), read the org's tier. If tier ≠ `package_three` and no `all_modules` override, force-render the "Powered by EventQuo" footer badge regardless of org branding settings. Business orgs may hide it via existing branding settings.

## 5. Upgrade modal urgency copy

- Update `UpgradeGate` default messages:
  - To Pro: *"Upgrade to Professional to unlock Seating Planner, Vendor Portals, and the Omnichannel Inbox — just CA$49/mo."*
  - To Business: *"Unlock Business Tier to put your agency on autopilot and access deep-dive performance metrics — CA$99/mo."*
- Pricing in copy uses `getUserCurrencySymbol()` for CA / US.

---

## Files touched

- `src/hooks/useAuth.tsx`
- `src/hooks/usePlanLimits.ts` (new `useProjectCap`)
- `src/pages/Index.tsx`
- `src/pages/Pricing.tsx`
- `src/pages/Services.tsx`
- `src/components/admin/UpgradeGate.tsx`
- `src/components/admin/TeamSettings.tsx`
- `src/components/admin/AddTripDialog.tsx`
- `src/pages/admin/AdminFlows.tsx`
- `src/pages/admin/AdminSettings.tsx` (verify gates)
- New `src/components/admin/BlurredAnalyticsPreview.tsx`
- Analytics tab consumers (Leads / Projects / Payments / Tasks pages — wrapped)
- `src/components/client/ClientLayout.tsx` (branding badge enforcement)

## Out of scope

- No DB / backend changes — caps are enforced client-side using existing `trips` and `user_roles` data. (Server-side enforcement can be a follow-up if you want.)
- No Stripe price ID changes.
- No new analytics implementation — only the gating + blurred placeholder for non-Business tiers.

Confirm and I'll implement.
