

## Make Webhook Free + Rename Email Button

Two small edits to `src/components/admin/forms/UseYourOwnForm.tsx`:

### 1. Webhook source — make it free
- Remove the `1` Quo badge from the "Add Webhook Source" button (the `<Zap />` chip).
- In `handleAddSource`, skip the `deductQuos("form_source_add", 1)` call when `channel === "webhook"`. Email path keeps the 1‑Quo charge.

### 2. Rename the Email button
- Change label from **"Add Email Source"** → **"Use the Email Setup Wizard"** with a small subtitle line **"30‑second setup"** under the button (or as a muted helper inside the button row).
- Keep the 1‑Quo badge on this one.
- Keep the existing `Mail` icon and dashed outline style.

### Notes
- No DB or edge function changes — purely a UI + client‑side deduction tweak.
- The webhook flow already opens the wizard on click; that behavior is unchanged.

