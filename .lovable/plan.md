# Multi-Brand QuoModes (top-tier only)

Let Business-tier orgs run multiple QuoModes side-by-side in one CRM (e.g. Planner + Officiant + DJ). All enabled modes are active simultaneously — sidebar, modules, and event tabs are the **union** of every enabled preset. Up to **1 primary + 2 additional brands** (3 total).

## 1. Data

Migration on `org_persona`:
- Add `extra_preset_ids uuid[] not null default '{}'` (max 2 ids; enforce via trigger that also blocks duplicates of `preset_id`).
- No new RLS; existing org-scoped policies cover it.

## 2. Hook: `useOrgPersona`

- Fetch `extra_preset_ids` and resolve each to a `PersonaPreset`.
- New derived field `brands: PersonaPreset[]` = `[primaryPreset, ...extraPresets]`.
- `config` becomes the **union** across all brands:
  - `modules`, `eventTabs`, `sidebar` → deduped union
  - `hiddenCards` → intersection (a card is only hidden when every brand hides it)
  - `presetName` → primary's name (kept for existing topbar/Paradigm checks)
  - `presetColor` → primary's color
- New mutations:
  - `addBrand(presetId)` — appends to `extra_preset_ids` (rejects if length ≥ 2, duplicate, or tier check fails).
  - `removeBrand(presetId)` — removes from array.
  - `selectPreset` unchanged (sets primary) but **clears `extra_preset_ids`** when the new primary conflicts.
- Custom mode (`is_custom`) disables the additional-brand UI (extras are preset-only).

## 3. Topbar (`AdminLayout.tsx`)

Replace the single avatar-ring color with a small **brand strip** beside the user avatar (desktop sidebar footer + mobile header):
- Shows a colored chip per active brand (icon + name, primary first).
- A trailing `+` chip opens a popover to add another brand from the preset list (only system presets not already enabled). Disabled with an "Upgrade to Business" tooltip when tier < `package_three` and not on trial.
- Clicking an extra chip opens a mini menu with "Remove brand".
- Collapsed sidebar: shows stacked dots in each brand color instead of full chips.

Tier gate: `currentLevel >= TIER_LEVEL.package_three || subscription.onTrial || role === "super_admin" || hasOverride("all_modules")`. Reuse the same logic as `UpgradeGate`.

## 4. PersonaSettings page

Below the preset grid, add an **"Additional Brands"** section (Business-only, with `UpgradeGate` wrapper when locked):
- Shows currently selected extras as removable chips.
- "Add brand" button → dialog listing remaining system presets, disabled when 2 already chosen.
- Helper text: "Combine multiple QuoModes in one CRM. Sidebar, modules, and event tabs from every brand will appear together."

## 5. Pricing table (`AdminBilling.tsx`)

In the `package_three` (Business) tier `features` array, add:
- `"Up to 2 Additional Brands"`

And add to the `excluded` arrays of `package_one` and `package_two`:
- `"Multiple brands in one CRM (up to 2 additional)"`

## 6. Technical details

- `useOrgPersona` resolveConfig: when `brands.length > 1`, compute union; preserve `presetName`/`presetColor` from primary so existing references (`presetName !== "Paradigm"`, avatar ring) keep working.
- `AdminLayout` sidebar filter at line 286 already keys off `personaConfig.presetName` + `isSidebarItemEnabled`; union-based `config.sidebar` keeps that working with no other changes.
- Prefetch presets in the topbar popover via the same `useOrgPersona().presets` list (already fetched).
- New types in `useOrgPersona.ts`: `extra_preset_ids: string[]` on `OrgPersona`.
- Validate tier server-side via a `SECURITY DEFINER` function `set_extra_brands(_org_id, _ids uuid[])` that checks the org's subscription tier (or trial) before writing — prevents bypass via direct table writes.

## Out of scope

- Per-event brand assignment (option 3 from clarifying questions).
- Custom personas as extras.
- Reordering brands.
