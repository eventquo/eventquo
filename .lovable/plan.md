# Canceled plan status

Add a "Canceled" account state that applies itself automatically, deactivates the account, and marks the person as Lost in the EventQuo CRM.

## What happens

1. An account is set to Canceled when:
   - a paid subscription that was cancelled reaches the end of its paid period, or
   - a trial ends and no payment was ever made.
2. When that happens the account is:
   - marked with the plan "Canceled",
   - switched to inactive (loses access, sees the locked-out overlay),
   - matched by owner email in the EventQuo CRM and the contact is switched to the **Lost** type.
3. If the owner resumes or pays again, the account flips back to its real plan, becomes active again, and the CRM contact is moved off Lost (back to the type that matches their plan).

Until the paid period ends, nothing changes: the account still shows its plan with a "Cancelling on <date>" note.

## Where it shows up

- Super Admin > Planners: a grey "Canceled" badge, and "Canceled" is selectable when editing a planner manually.
- Super Admin > Billing and Subscribers: Canceled accounts are grouped and excluded from active/MRR counts.
- Super Admin > Overview: canceled accounts no longer count as active subscribers.

## Technical notes

- `organizations.plan` gains the value `canceled`; add `canceled_at` and keep `cancellation_reason` if present. Migration only adds columns, no destructive change.
- `check-subscription`: when Stripe reports no active/trialing subscription (or status `canceled`), and when the trial end date has passed with no subscription, update the org to `plan = 'canceled'`, `is_active = false`, `canceled_at = now()`, and call the shared CRM helper. Recovery path resets plan/is_active on the next successful check.
- New shared helper `supabase/functions/_shared/crm-lifecycle.ts`: looks up the client row in the EventQuo org (`59a972be-…`) by owner email and sets `client_type` to `lost` (or back to `current`/`warm_leads` on reactivation). The `lost` type already exists for that org.
- New scheduled function `sync-canceled-accounts` (daily cron) sweeps orgs whose Stripe subscription has ended or whose `trial_ends_at` is in the past and still marked trial, applying the same transition — this is what makes it "auto update" without the user logging in.
- Super Admin UI: add `canceled` to the plan select and badge map in `SuperAdminPlanners.tsx`; treat `canceled` as non-active in `SuperAdminBilling.tsx`, `StripeSubscribersTab.tsx`, and the overview counts.
- Manual edits in Super Admin to the Canceled plan run the same CRM + deactivation logic.
