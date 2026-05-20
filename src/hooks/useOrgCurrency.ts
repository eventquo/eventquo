import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";

export type CurrencyCode = "USD" | "CAD" | "AUD" | "AED";

export const JURISDICTION_TO_CURRENCY: Record<string, CurrencyCode> = {
  US: "USD",
  CA: "CAD",
  AU: "AUD",
  AE: "AED",
};

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: "$",
  CAD: "$",
  AUD: "$",
  AED: "د.إ",
};

const DEFAULT: CurrencyCode = "USD";

export function formatMoney(
  amount: number | string | null | undefined,
  currency: CurrencyCode = DEFAULT,
  opts?: { showCode?: boolean }
): string {
  const n = Number(amount || 0);
  const showCode = opts?.showCode ?? true;
  try {
    const formatter = new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      currencyDisplay: currency === "AED" ? "code" : "symbol",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const formatted = formatter.format(n);
    if (showCode && currency !== "AED" && !formatted.includes(currency)) {
      return `${formatted} ${currency}`;
    }
    return formatted;
  } catch {
    return `${CURRENCY_SYMBOLS[currency] || "$"}${n.toFixed(2)} ${currency}`;
  }
}

/**
 * Returns the active organization's invoice currency.
 * Falls back to USD until loaded.
 */
export function useOrgCurrency() {
  const { orgId } = useOrgId();
  const [currency, setCurrency] = useState<CurrencyCode>(DEFAULT);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    (async () => {
      const { data } = await (supabase
        .from("organizations") as any)
        .select("currency, tax_country")
        .eq("id", orgId)
        .maybeSingle();
      if (cancelled) return;
      // Tax jurisdiction is the source of truth — currency is derived from it.
      // Fall back to the stored `currency` column only if jurisdiction isn't set.
      const raw = JURISDICTION_TO_CURRENCY[data?.tax_country as string]
        || (data?.currency as string | null)?.toUpperCase()
        || DEFAULT;
      const code = (["USD", "CAD", "AUD", "AED"].includes(raw) ? raw : DEFAULT) as CurrencyCode;
      setCurrency(code);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [orgId]);

  const symbol = CURRENCY_SYMBOLS[currency];
  return {
    currency,
    symbol,
    loading,
    format: (amount: number | string | null | undefined, opts?: { showCode?: boolean }) =>
      formatMoney(amount, currency, opts),
  };
}
