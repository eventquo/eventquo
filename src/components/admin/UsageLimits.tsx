import { invokeTwilio } from "@/lib/invokeTwilio";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Mail, AlertTriangle, Ban, Phone, ExternalLink, Zap } from "lucide-react";
import { DAILY_EMAIL_LIMIT } from "@/hooks/usePlanLimits";
import { useQuos } from "@/hooks/useQuos";

import QuoTopUpModal from "@/components/admin/QuoTopUpModal";

interface UsageLimitsProps {
  emailsSentToday?: number;
}

const UsageLimits = ({ emailsSentToday = 0 }: UsageLimitsProps) => {
  const emailPct = Math.min((emailsSentToday / DAILY_EMAIL_LIMIT) * 100, 100);
  const emailOver = emailsSentToday >= DAILY_EMAIL_LIMIT;
  const emailWarning = emailPct >= 75;
  const { balance, isUnlimited, loading: quosLoading, refreshBalance } = useQuos();
  const [showTopUp, setShowTopUp] = useState(false);

  const [twilioBalance, setTwilioBalance] = useState<string | null>(null);
  const [twilioCurrency, setTwilioCurrency] = useState("USD");
  const [twilioConnected, setTwilioConnected] = useState(false);

  useEffect(() => {
    const check = async () => {
      try {
        const { data } = await invokeTwilio("manage-twilio-connection", {
          body: { action: "check" },
        });
        if (data?.connected && data?.balance != null) {
          setTwilioConnected(true);
          setTwilioBalance(data.balance);
          setTwilioCurrency(data.currency || "USD");
        }
      } catch {
        // no twilio connected
      }
    };
    check();
  }, []);

  // Handle quos_purchased URL param
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const purchased = params.get("quos_purchased");
    if (purchased) {
      const amount = parseInt(purchased);
      if (amount > 0) {
        supabase.functions.invoke("fulfill-quos", { body: { quos_amount: amount } }).then(() => {
          refreshBalance();
        });
      }
      // Clean up URL
      const url = new URL(window.location.href);
      url.searchParams.delete("quos_purchased");
      url.searchParams.delete("quos_cancelled");
      window.history.replaceState({}, "", url.pathname);
    }
  }, []);

  const balanceNum = twilioBalance != null ? parseFloat(twilioBalance) : null;
  const twilioEmpty = balanceNum != null && balanceNum <= 0;
  const twilioLow = balanceNum != null && balanceNum > 0 && balanceNum < 5;

  const monthlyPct = Math.min((balance.monthly_quos / 50) * 100, 100);
  const quosLow = balance.monthly_quos <= 10 && balance.monthly_quos > 0;
  const quosEmpty = balance.monthly_quos === 0;

  return (
    <div className={`rounded-xl border bg-card p-5 ${emailOver ? "border-destructive/50" : emailWarning ? "border-amber-500/50" : ""}`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground">
          Usage
        </h3>
      </div>

      <div className="grid gap-6 grid-cols-1 sm:grid-cols-3">
        {/* Email usage */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-sm font-sans text-foreground flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-muted-foreground" /> Emails Today
            </span>
            <span className={`text-sm font-semibold font-sans ${emailOver ? "text-destructive" : emailWarning ? "text-amber-500" : "text-foreground"}`}>
              {emailsSentToday.toLocaleString()}/{DAILY_EMAIL_LIMIT.toLocaleString()}
            </span>
          </div>
          <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                emailOver ? "bg-destructive" : emailWarning ? "bg-amber-500" : "bg-primary"
              }`}
              style={{ width: `${Math.min(emailPct, 100)}%` }}
            />
          </div>
          {emailOver && (
            <div className="mt-3 p-3 rounded-lg bg-destructive/5 border border-destructive/20">
              <p className="text-xs text-destructive font-medium flex items-start gap-2">
                <Ban className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  <strong>Daily Sending Limit Reached.</strong> This limit is enforced by your connected email provider (Gmail, Outlook, etc.) to protect your domain's reputation and deliverability. Most providers cap connected accounts at around 2,000 outgoing emails per rolling 24-hour period. You can resume sending messages tomorrow.
                </span>
              </p>
            </div>
          )}
          {!emailOver && emailWarning && (
            <p className="text-xs text-amber-600 mt-1.5 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              Approaching daily email limit
            </p>
          )}
        </div>

        {/* Twilio credits */}
        {twilioConnected && balanceNum != null && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-sm font-sans text-foreground flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-muted-foreground" /> Twilio Credits
              </span>
              <span className={`text-sm font-semibold font-sans ${twilioEmpty ? "text-destructive" : twilioLow ? "text-amber-500" : "text-foreground"}`}>
                {twilioCurrency === "USD" ? "$" : ""}{balanceNum.toFixed(2)}
              </span>
            </div>
            <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  twilioEmpty ? "bg-destructive" : twilioLow ? "bg-amber-500" : "bg-accent"
                }`}
                style={{ width: `${Math.min(Math.max((balanceNum / 50) * 100, twilioEmpty ? 0 : 3), 100)}%` }}
              />
            </div>
            {twilioEmpty && (
              <div className="mt-3 p-3 rounded-lg bg-destructive/5 border border-destructive/20">
                <p className="text-xs text-destructive font-medium">
                  <strong>Out of Credits!</strong> Your Twilio balance is currently empty. Please add funds directly to your connected Twilio account to resume sending messages and making calls at wholesale rates.
                </p>
                <a
                  href="https://console.twilio.com/us1/billing/manage-billing/billing-overview"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                >
                  Add Twilio Credits <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
            {!twilioEmpty && twilioLow && (
              <div className="mt-2 flex items-center justify-between">
                <p className="text-xs text-amber-600 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  Low Twilio balance
                </p>
                <a
                  href="https://console.twilio.com/us1/billing/manage-billing/billing-overview"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                >
                  Top Up <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>
        )}

        {/* AI Quos */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-sm font-sans text-foreground flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-purple-500" /> AI Quos
            </span>
            <div className="flex items-center gap-2">
              {isUnlimited ? (
                <span className="text-sm font-semibold font-sans text-purple-600 dark:text-purple-400 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5" /> Unlimited
                </span>
              ) : (
                <>
                  <span className={`text-sm font-semibold font-sans ${quosEmpty ? "text-destructive" : quosLow ? "text-amber-500" : "text-foreground"}`}>
                    {balance.monthly_quos}/50
                  </span>
                  <button
                    onClick={() => setShowTopUp(true)}
                    className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:text-white hover:bg-gradient-to-r hover:from-purple-600 hover:to-blue-600 px-2.5 py-1 rounded-md transition-all duration-200 flex items-center gap-1"
                  >
                    <Zap className="w-3 h-3" /> Top Up
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all bg-gradient-to-r from-purple-500 to-blue-500"
              style={{ width: `${isUnlimited ? 100 : monthlyPct}%` }}
            />
          </div>
          {!isUnlimited && balance.top_up_quos > 0 && (
            <p className="text-xs text-muted-foreground mt-1.5 flex items-center gap-1">
              <Zap className="w-3 h-3 text-purple-400" />
              + {balance.top_up_quos} top-up Quos available
            </p>
          )}
          {!isUnlimited && quosEmpty && (
            <p className="text-xs text-destructive mt-1.5">Monthly Quos exhausted</p>
          )}
          {!isUnlimited && !quosEmpty && quosLow && (
            <p className="text-xs text-amber-600 mt-1.5 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              Running low on monthly Quos
            </p>
          )}
        </div>
      </div>

      <QuoTopUpModal open={showTopUp} onOpenChange={setShowTopUp} onPurchaseComplete={refreshBalance} />
    </div>
  );
};

export default UsageLimits;
