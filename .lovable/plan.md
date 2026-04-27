## Goal

Make the **AI Generate Report** in Accounting → Reports fluent in US, Canadian, and Australian tax forms so a planner can ask for country-specific reports (e.g. "Generate my GST/HST return for Q1", "BAS for last quarter", "Schedule C summary for 2024") and get a properly structured output.

## What changes

### 1. Country setting on the organization

Add a `tax_country` column to `organizations` (values: `US`, `CA`, `AU`, with default `US`). This is the single source of truth for which tax framework the AI uses.

Also expose a small selector in **Admin → Settings → Billing/Taxes** so the user can switch their country once. Default detection: if `tax_label` already contains "GST", "HST", "PST", or "BAS", auto-suggest CA or AU on first load.

### 2. Teach the edge function the three tax frameworks

Update `supabase/functions/ai-accounting-report/index.ts` so the system prompt is country-aware. The function will:

- Read `organizations.tax_country` for the caller's org
- Inject a country-specific knowledge block into the system prompt
- Add country-specific sample report templates
- Return the same structured `generate_report` tool call as today (no breaking changes to the UI)

The knowledge block covers, per country:

**United States (`US`)**
- Schedule C (Form 1040) — Profit or Loss from Business: gross receipts, returns, COGS, expense categories matching IRS lines (advertising, car/truck, contract labor, depreciation, insurance, legal, office, rent, supplies, travel, meals at 50%, utilities, wages)
- Form 1099-NEC summary (vendor payments ≥ $600 to non-corporations)
- Quarterly estimated tax summary (Form 1040-ES periods)
- Sales tax collected by state (where applicable)
- W-2 / payroll summaries (where applicable)

**Canada (`CA`)**
- T2125 — Statement of Business or Professional Activities (CRA line items: gross sales, returns, GST/HST collected, COGS, expense categories matching CRA lines 8521–9270)
- GST/HST Return (GST34): line 101 (sales), 103 (GST/HST collected), 106 (ITCs), 109 (net tax)
- PST/QST breakdown for BC, SK, MB, QC where applicable
- T4A summary for contractors paid ≥ $500
- Quarterly instalment summary

**Australia (`AU`)**
- BAS (Business Activity Statement): G1 (total sales), 1A (GST on sales), G11 (capital purchases), 1B (GST on purchases), W1/W2 (PAYG withholding)
- IAS (Instalment Activity Statement) where relevant
- Profit & Loss aligned to ATO categories
- TPAR (Taxable Payments Annual Report) for contractor payments in eligible industries
- Quarterly PAYG instalments

The AI is instructed to:
- Use the country's currency formatting and tax terminology (HST vs Sales Tax vs GST)
- Map the org's existing `expense_categories` to the closest official line item where possible
- Add a `notes` section describing which lines were estimated vs. directly mapped, and a disclaimer that the report is a draft for accountant review

### 3. Country-aware sample prompts in the dialog

Update `AiAccountingReportDialog.tsx` to:
- Fetch the org's `tax_country` and show **only the relevant sample prompts** for that country
- Add a small country chip (e.g. "🇨🇦 Canada — CRA-aware") above the textarea so the user knows the AI is tuned for their jurisdiction
- Allow a one-click country override for the current report (e.g. a Canadian planner running a US client report)

Sample prompt sets:

- **US:** "Schedule C summary for 2024", "1099-NEC vendors over $600 last year", "Sales tax collected by state — Q1 2025", "Quarterly estimated tax — Q1 2025"
- **CA:** "T2125 summary for 2024", "GST/HST return for Q1 2025", "Contractor T4A summary for 2024", "ITCs claimable this quarter"
- **AU:** "BAS for Q1 2025 (G1, 1A, 1B, W1)", "P&L aligned to ATO categories — FY24/25", "TPAR contractors for 2024/25", "PAYG instalment summary"

## Out of scope

- No actual e-filing or direct CRA/IRS/ATO submission. Output stays as PDF/CSV draft for the accountant.
- No multi-currency conversion; the report uses the org's existing `currency` setting.
- No new payroll/withholding data capture — payroll-dependent lines (W-2, T4, PAYG W1) are computed only from data already in the system, with notes when fields are missing.

## Files

**Migration**
- New: `organizations.tax_country` text column with check constraint (`'US' | 'CA' | 'AU'`), default `'US'`

**Edge function**
- `supabase/functions/ai-accounting-report/index.ts` — fetch `tax_country`, inject country-specific system prompt block, expand schema description

**UI**
- `src/components/admin/AiAccountingReportDialog.tsx` — country chip, country-aware sample prompts, optional override
- `src/pages/admin/AdminSettings.tsx` (or the existing Taxes/Billing settings section) — add country selector

## Technical notes

- The country knowledge block is hardcoded in the edge function (no extra DB tables, no AI training needed) — it's purely additional context in the system prompt.
- Keep using `google/gemini-2.5-flash` with the `generate_report` tool call so the existing PDF/CSV export keeps working unchanged.
- `notes` field in the report is the natural place for the AI to surface caveats like "Line 8810 (Office expenses) mapped from your 'Office Supplies' and 'Software' categories" or "PAYG W1 not available — no payroll data found".
