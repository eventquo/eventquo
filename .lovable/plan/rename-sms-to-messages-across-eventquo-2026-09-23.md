# Rename SMS to Messages Across EventQuo

Replace customer-visible **SMS** wording with **Message** or **Messages** throughout the platform, while keeping the underlying texting service and existing data unchanged.

## What will change

1. **Navigation and conversation screens**
   - Rename visible SMS tabs, filters, headings, badges, empty states, buttons, and notifications to Message/Messages.
   - Keep the broader Conversations area intact; only the SMS channel wording changes.
   - Use natural grammar by context, such as **Send message**, **New message**, **Bulk messages**, and **Message sent**.

2. **Contact and bulk actions**
   - Replace actions such as **SMS All**, **Bulk SMS**, and **Send SMS** with **Message All**, **Bulk Messages**, and **Send Message(s)**.
   - Update success, failure, progress, warning, and timeline text to use Message/Messages.

3. **Flows, reminders, templates, and automations**
   - Rename visible SMS action labels and descriptions in the flow builder, automated reminders, message templates, and marketing automation screens.
   - Preserve existing saved action values so current flows continue to run without migration or interruption.

4. **Settings, onboarding, billing, and usage**
   - Update customer-facing descriptions for Twilio connections, Communication Hub, onboarding, add-ons, usage limits, and billing.
   - Keep **Twilio** named where it explains the connected provider, while referring to the user feature as messaging.
   - Where carrier pricing or protocol distinctions matter, use clear wording such as **text message (SMS)** once rather than removing necessary technical context.

5. **Admin and portal experiences**
   - Apply the wording consistently in regular admin, Super Admin, client-facing, company-facing, and setup experiences.
   - Update browser notifications and generated task labels so users see **New message** rather than **New SMS**.

## URLs and compatibility

- The primary admin page already uses `/admin/conversations`, so no SMS-specific admin URL needs changing.
- Existing `/client/messages` and `/company-portal/messages` addresses remain valid.
- Internal `sms:` phone links remain unchanged because browsers and phones require that protocol.

## Technical details

- Keep internal channel values, TypeScript identifiers, database tables/columns, function names, webhook names, and Twilio payload fields using `sms`/`mms`; renaming them would add risk without changing what users see.
- Update AI instructions that generate user-visible flow names and descriptions, but retain the internal `auto_sms` action type.
- Review all visible strings rather than doing a blind replacement, so singular/plural wording remains natural and technical errors remain diagnostically accurate.
- Verify the main Conversations page, bulk messaging, flow builder, settings/onboarding, and notification text after the rename.
