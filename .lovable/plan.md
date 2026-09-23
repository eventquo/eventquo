# Rich Messaging (RCS) for the Texting Module

Upgrade the texting module so messages can go out as RCS — branded name and logo, read receipts, tappable buttons, rich cards and full-quality photos — with automatic fallback to plain text messages when the recipient can't receive RCS.

## Honest assessment first

The code work is moderate; the gating factor is approval, not engineering.

- Each business must be registered with Google as a verified sender and approved by carriers. That is a document-and-wait process (commonly 2-6 weeks per brand, per region) handled outside the app. Until a business is approved, everything keeps working exactly as it does today.
- RCS reaches Android users on supporting carriers. iPhones and older Android devices fall back to plain text permanently, so the existing texting path can never be removed.
- Group messaging is not available in business RCS today — it is one-to-one only. Sending the same message to many people stays as individual conversations. This plan keeps bulk sending as it is and does not promise group threads.
- Everything still runs on each customer's own Twilio account — the same credentials and phone number they connect today. The rich sender is registered inside their Twilio account, and their Twilio account is billed for the messages. Nothing moves to a shared or EventQuo-owned account.

## What users will see

1. **Settings → a new Rich Messaging section.** Upload logo, banner, brand colour, business description, website, contact details, privacy policy link. Submit for verification, then a clear status: Not started / Under review / Approved / Rejected with the reason.
2. **Conversations look richer.** Approved businesses send with their name and logo showing on the recipient's phone, and the thread shows Delivered / Read instead of just Sent.
3. **A small badge per message** showing whether it went out as rich or plain text, so nothing is mysterious.
4. **Compose gains optional extras:** up to three tappable reply buttons (e.g. Confirm, Reschedule, Call us), and a card with an image, title, description and buttons. Sent to a non-RCS phone, these collapse to a sensible text version automatically.
5. **Button taps come back into the thread** as the visitor's reply, so staff see a normal conversation.
6. **Photos and files** sent to RCS recipients go at full quality instead of being compressed.

## Build outline

**Phase 1 — foundation (no visible change, safe to ship first)**
- Store per-business rich-messaging state: agent identifier, brand assets, verification status, approved regions.
- Before each send, check whether the destination can receive rich messages; cache the answer per number for a period.
- Route sends through rich messaging when both the sender is approved and the recipient supports it; otherwise use today's path unchanged.
- Record on each message which channel was actually used, plus delivered/read timestamps.

**Phase 2 — status and branding**
- Handle the extra delivery events (delivered, read, failed-and-retried-as-text) and reflect them in the thread.
- Settings screen for brand assets and verification submission/status.

**Phase 3 — rich composing**
- Quick-reply buttons and rich cards in the composer and in message templates, each with a required plain-text fallback.
- Inbound handling for button taps and card actions.
- Carousels and high-resolution media.

## Technical notes

- Sending stays in the existing `send-sms` function: add a capability lookup (Twilio Lookups `line_type_intelligence` / RCS capability), and when eligible send with the org's RCS agent as the sender (`From` = agent, or a Messaging Service with RCS enabled and SMS fallback configured) using Twilio Content Templates for cards and quick replies. Twilio's own fallback on a Messaging Service handles the silent downgrade, which is preferable to doing it ourselves.
- Inbound stays in `twilio-sms-webhook`: it must also accept RCS payloads (button postback payloads, read events) and continue to resolve the org by destination and the contact by number.
- Schema: extend `org_twilio_connections` (or a new `org_rcs_agents` table) with agent SID, brand fields and verification status; extend `sms_log` with `channel` (`sms` | `mms` | `rcs`), `delivered_at`, `read_at`, and a JSON column for structured content and button payloads. RLS scoped by `org_id` as everywhere else.
- Capability cache table keyed by phone number with a TTL, to avoid a Lookups call per message (Lookups is billed per request).
- All existing text sends must remain byte-identical in behaviour when a business has no approved agent.

## Out of scope

- Group RCS threads (not supported by the platform).
- Automating Google/carrier brand verification — submission is assisted, approval is external.
