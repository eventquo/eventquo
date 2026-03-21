import { Mail, AlertTriangle, Ban } from "lucide-react";
import { DAILY_EMAIL_LIMIT } from "@/hooks/usePlanLimits";

interface UsageLimitsProps {
  emailsSentToday?: number;
}

const UsageLimits = ({ emailsSentToday = 0 }: UsageLimitsProps) => {
  const emailPct = Math.min((emailsSentToday / DAILY_EMAIL_LIMIT) * 100, 100);
  const emailOver = emailsSentToday >= DAILY_EMAIL_LIMIT;
  const emailWarning = emailPct >= 75;

  return (
    <div className={`rounded-xl border bg-card p-5 ${emailOver ? "border-destructive/50" : emailWarning ? "border-amber-500/50" : ""}`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
          {emailOver && <Ban className="w-4 h-4 text-destructive" />}
          Email Usage
        </h3>
      </div>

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
                <strong>Daily Sending Limit Reached.</strong> To protect your account from being flagged as spam, Google Workspace strictly limits connected accounts to 2,000 outgoing emails per rolling 24-hour period. You can resume sending messages tomorrow.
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
    </div>
  );
};

export default UsageLimits;
