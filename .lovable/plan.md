## Problem

1. The signature flow has a hidden two-step trap: after drawing, you must click **Adopt and Sign**, then click the big **Adopt & Sign Agreement** button. Skipping the first one silently blocks Continue with no obvious reason.
2. Some signers prefer to type their name in a script font instead of drawing.

## Fix

### 1. Remove the redundant "Adopt and Sign" step on the pad

`SignaturePad` will auto-emit the signature as soon as the user lifts their pen / mouse. No more inner "Adopt and Sign" button — the only adoption step is the final **Adopt & Sign Agreement** button at the bottom (which is what users expect).

- Remove the `Adopt and Sign` button and the `adopted` gate inside `SignaturePad`.
- Keep the **Clear** link so they can redraw.
- Strokes are emitted on `pointerup` automatically via the existing `onChange` path (the `showAdoptButton={false}` branch already does this — make it the default).
- Live status under the pad: shows "Sign here" when empty → "Signature captured ✓" once they've drawn something, so it's obvious the wizard now has their signature.

### 2. Add Type / Draw toggle

Two-tab toggle above the pad: **Draw** (default) | **Type**.

- **Draw**: existing canvas pad.
- **Type**: a single text input where they type their full name. As they type, it renders in a handwriting-style font (`font-family: 'Caveat', 'Dancing Script', cursive` — Caveat is already Google-Fonts friendly; we'll add it to `index.html` link tag). On change, the typed signature is rasterized to a PNG via an offscreen canvas (same data shape as drawn), so the rest of the pipeline (`signature_data`, `signature_method`, audit trail) is unchanged.
- `signature_method` sent to `lookup-booking` becomes `"drawn"` or `"typed"` so the audit trail captures which method was used (legally both are valid e-signatures under ESIGN/PIPEDA).

### 3. Tighten the legal consent copy

The current consent text says "By drawing my signature and clicking Adopt and Sign…". Update to: "By signing above (drawn or typed) and clicking Adopt & Sign Agreement, I agree…". Keeps ESIGN / PIPEDA language intact.

### 4. Clearer blocked-Continue feedback (small bonus)

When a user tries to advance from Agreement without signing or accepting consent, show an inline red helper line under the Adopt button: "Please sign and accept the consent to continue." Right now the button just stays disabled with no explanation.

## Files touched

- `src/components/SignaturePad.tsx` — remove inner adopt step, auto-emit on stroke end, status label.
- `src/components/SignatureInput.tsx` *(new)* — wraps `SignaturePad` + typed mode + Draw/Type tabs, single `onChange(dataUrl, method)` API.
- `src/pages/BookingWizard.tsx` — swap `SignaturePad` usages for `SignatureInput`, track `signatureMethod` per signer, send it on submit, update consent text, add inline helper.
- `index.html` — add Google Fonts link for Caveat (handwriting font for typed signatures).

No database or edge-function changes required — payload shape stays the same.
