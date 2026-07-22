
## Newsletters Module

Add a new `newsletters` module available on **Professional** (`package_two`) and **Business** (`package_three`) tiers. Users curate contact lists (saved or from tags/filters), design in the existing Email Builder (with QuoAI), then Send Now, Schedule, or set a Recurring cadence.

### Data model (migration)

New tables in `public`, all `org_id`-scoped, RLS + GRANTs per project rules:

- `newsletter_lists` — `id, org_id, name, description, source_type ('manual'|'tag'|'filter'), source_config jsonb, contact_count int, created_by, created_at, updated_at`.
- `newsletter_list_members` — `id, list_id, contact_id (clients.id), added_at`; unique `(list_id, contact_id)`. Only used for `manual` and materialized `tag`/`filter` seeds.
- `newsletters` — `id, org_id, name, subject, preview_text, builder_data jsonb, from_name, from_email, reply_to, list_ids uuid[], status ('draft'|'scheduled'|'sending'|'sent'|'paused'|'failed'), schedule_type ('now'|'once'|'recurring'), scheduled_at timestamptz, timezone text, recurrence jsonb (`{freq:'weekly'|'monthly', interval, byweekday[], bymonthday, endsAt}`), next_run_at, last_run_at, batch_id (fk email_batches), created_by, timestamps`.
- `newsletter_runs` — `id, newsletter_id, batch_id, run_at, recipient_count, status`; history for recurring sends.

Trigger to auto-refresh `contact_count` on list_members changes.

### Backend (edge functions)

- `send-newsletter` — resolves list_ids → unique contact recipients (respects unsubscribes/suppression), materializes an `email_batches` row + `email_batch_recipients` reusing existing `BulkEmailDialog` / batch pipeline, sets `newsletters.batch_id`, updates status.
- `process-newsletter-schedule` — pg_cron every minute; picks `status IN ('scheduled')` with `next_run_at <= now()` (or recurring due), calls `send-newsletter`, computes next occurrence for recurring using `recurrence` + `timezone`, updates `next_run_at`/`last_run_at`, inserts `newsletter_runs`.
- pg_cron schedule installed via `supabase--insert` (contains service key + project URL, not migration).

### Frontend

New module registered:
- `useOrgModules.ts`: add `newsletters` key + META (label "Newsletters", desc "Curated contact lists + branded broadcasts").
- `OrgModulesCard.tsx` + `ModulesSettings.tsx`: add icon (Mail/Megaphone).
- `DEFAULT_ENABLED.newsletters = false` (opt-in).

Nav + route (wrapped in `UpgradeGate minTier="package_two"` and `useOrgModules` gate):
- `/admin/newsletters` — list of newsletters (Draft/Scheduled/Sent tabs, statuses, next run, quick actions).
- `/admin/newsletters/lists` — manage saved lists (create/rename/delete, add contacts from CRM picker, or "Seed from tag/filter" which snapshots current matches into `list_members`; option to "keep synced" toggle re-materializes at send time).
- `/admin/newsletters/:id` — editor: name, subject, preview, from/reply-to, recipients (multi-select lists + inline tag/filter chips), Email Builder canvas (reuse `EmailBuilder.tsx` + QuoAI button), and a **Delivery** panel:
  - Send Now
  - Schedule once (date + time + timezone via shadcn DatePicker)
  - Recurring: weekly (weekday checkboxes) or monthly (day-of-month), interval, end date
  - Preview email dialog (iframe) + "Send test to me"

Reuses `renderToHtml`, `EmailTemplatePicker`, unsubscribe footer injection, and the batch delivery path (so analytics land in existing `AdminBatchReport`). Each `newsletter_runs.batch_id` links straight to the batch report.

### Tier gating

- Route + module toggle gated by `UpgradeGate minTier="package_two"`.
- Super-admin `all_modules` override continues to bypass.
- `OrgModulesCard` shows a small "Pro+" chip next to Newsletters when the org tier is below Professional.

### Out of scope

- A/B testing, drip sequences (Task Flows already covers automation), open/click heatmaps beyond what BatchReport shows, per-recipient personalization tokens beyond existing `EMAIL_TOKENS`.

### Files touched

- New: migration; `src/pages/admin/AdminNewsletters.tsx`, `AdminNewsletterEditor.tsx`, `AdminNewsletterLists.tsx`; `src/components/admin/newsletters/*` (RecipientPicker, ListManagerDialog, ScheduleCard, RecurrenceEditor); `supabase/functions/send-newsletter/index.ts`, `supabase/functions/process-newsletter-schedule/index.ts`.
- Edited: `src/hooks/useOrgModules.ts`, `src/components/admin/ModulesSettings.tsx`, `src/components/super-admin/OrgModulesCard.tsx`, `src/App.tsx` (routes), `src/components/admin/AdminLayout.tsx` (sidebar entry), dashboard nav if applicable.
