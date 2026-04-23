# EventQuo Migrator — Chrome Extension

Auto-pilot data migration from competing CRMs (HoneyBook, Dubsado, Aisle Planner, 17hats) into your EventQuo account.

## Install (one-time, ~1 minute)

1. **Download** the ZIP from your EventQuo admin → CRM Migration page (or unzip what you already have).
2. Open **`chrome://extensions`** in Chrome (also works in Edge, Brave, Arc, Opera).
3. Toggle **Developer mode** on (top-right corner).
4. Click **Load unpacked** and select this folder (the one with `manifest.json`).
5. Pin the extension via the puzzle-piece icon for easy access.

## Use it

1. In EventQuo, go to **Admin → CRM Migration** and click **Generate Connection Token**. Copy it.
2. Click the EventQuo Migrator icon in Chrome, paste the token, and click **Connect**. The dot turns green.
3. Open your old CRM and navigate to the **contact list** page.
4. Hit **Start Migration** in the popup. The extension will walk through every contact, scrape the fields, and ship them to EventQuo for AI-powered field mapping.
5. Back in the EventQuo dashboard, watch the live progress feed and click **Approve all mapped** when you're happy.

## Notes

- Only use this with CRMs you have a paid account in — you're moving your own data.
- The extension throttles to about 1 record / sec to stay polite.
- If you close the tab mid-run, just reload the contact list and click Start again.
