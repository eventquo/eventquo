import { Link } from "react-router-dom";
import { useAuth, PLAN_TIERS, OVERAGE_RATES } from "@/hooks/useAuth";
import { Users, CalendarCheck, AlertTriangle, ArrowUpRight, DollarSign, Mail } from "lucide-react";
import { DAILY_EMAIL_LIMIT } from "@/hooks/usePlanLimits";

interface UsageLimitsProps {
  contactCount: number;
  eventCount: number;
  emailsSentToday?: number;
}

const UsageLimits = ({ contactCount, eventCount, emailsSentToday = 0 }: UsageLimitsProps) => {
  const { subscription } = useAuth();

  if (subscription.loading) return null;

  const tier = subscription.tier ? PLAN_TIERS[subscription.tier] : (subscription.onTrial ? PLAN_TIERS.package_one : null);
  if (!tier) return null;

  const tierName = subscription.tier ? tier.name : "Free Trial";
  const contactLimit = tier.contacts;
  const eventLimit = tier.events;

  const contactPct = Math.min((contactCount / contactLimit) * 100, 100);
  const eventPct = Math.min((eventCount / eventLimit) * 100, 100);
  const emailPct = Math.min((emailsSentToday / DAILY_EMAIL_LIMIT) * 100, 100);
  const contactOver = Math.max(0, contactCount - contactLimit);
  const eventOver = Math.max(0, eventCount - eventLimit);
  const emailOver = emailsSentToday >= DAILY_EMAIL_LIMIT;
  const contactWarning = contactPct >= 75;
  const eventWarning = eventPct >= 75;
  const emailWarning = emailPct >= 75;
  const anyOverage = contactOver > 0 || eventOver > 0 || emailOver;
  const anyWarning = contactWarning || eventWarning || emailWarning;

  return (
    <div className={`rounded-xl border bg-card p-5 ${anyOverage ? "border-destructive/50" : anyWarning ? "border-amber-500/50" : ""}`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
          {anyOverage && <AlertTriangle className="w-4 h-4 text-destructive" />}
          Plan Usage — {tierName}
        </h3>
        <Link
          to="/admin/billing"
          className="text-xs font-sans font-semibold text-primary hover:underline flex items-center gap-1"
        >
          Upgrade <ArrowUpRight className="w-3 h-3" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        {/* Contacts */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-sm font-sans text-foreground flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-muted-foreground" /> Contacts
            </span>
            <span className={`text-sm font-semibold font-sans ${contactOver > 0 ? "text-destructive" : contactWarning ? "text-amber-500" : "text-foreground"}`}>
              {contactCount}/{contactLimit}
            </span>
          </div>
          <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                contactOver > 0 ? "bg-destructive" : contactWarning ? "bg-amber-500" : "bg-primary"
              }`}
              style={{ width: `${Math.min(contactPct, 100)}%` }}
            />
          </div>
          {contactOver > 0 && (
            <p className="text-xs text-destructive mt-1.5 flex items-center gap-1">
              <DollarSign className="w-3 h-3" />
              {contactOver} over limit · ${(contactOver * OVERAGE_RATES.contact).toFixed(2)} overage charge —{" "}
              <Link to="/admin/billing" className="underline hover:no-underline font-semibold">
                upgrade to avoid charges
              </Link>
            </p>
          )}
          {!contactOver && contactWarning && (
            <p className="text-xs text-amber-600 mt-1.5 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              Approaching limit — overages billed at ${OVERAGE_RATES.contact.toFixed(2)}/contact
            </p>
          )}
        </div>

        {/* Events */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-sm font-sans text-foreground flex items-center gap-1.5">
              <CalendarCheck className="w-3.5 h-3.5 text-muted-foreground" /> Events
            </span>
            <span className={`text-sm font-semibold font-sans ${eventOver > 0 ? "text-destructive" : eventWarning ? "text-amber-500" : "text-foreground"}`}>
              {eventCount}/{eventLimit}
            </span>
          </div>
          <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                eventOver > 0 ? "bg-destructive" : eventWarning ? "bg-amber-500" : "bg-primary"
              }`}
              style={{ width: `${Math.min(eventPct, 100)}%` }}
            />
          </div>
          {eventOver > 0 && (
            <p className="text-xs text-destructive mt-1.5 flex items-center gap-1">
              <DollarSign className="w-3 h-3" />
              {eventOver} over limit · ${(eventOver * OVERAGE_RATES.event).toFixed(2)} overage charge —{" "}
              <Link to="/admin/billing" className="underline hover:no-underline font-semibold">
                upgrade to avoid charges
              </Link>
            </p>
          )}
          {!eventOver && eventWarning && (
            <p className="text-xs text-amber-600 mt-1.5 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              Approaching limit — overages billed at ${OVERAGE_RATES.event.toFixed(2)}/event
            </p>
          )}
        </div>

        {/* Emails Today */}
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
            <p className="text-xs text-destructive mt-1.5 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              Daily limit reached — emails will resume tomorrow
            </p>
          )}
          {!emailOver && emailWarning && (
            <p className="text-xs text-amber-600 mt-1.5 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              Approaching daily email limit
            </p>
          )}
        </div>
      </div>

      {(contactOver > 0 || eventOver > 0) && (
        <div className="mt-4 p-3 rounded-lg bg-destructive/5 border border-destructive/20">
          <p className="text-xs text-destructive font-medium">
            ⚠️ You are over your plan limits. Overage charges will be billed at the end of your billing cycle.{" "}
            <Link to="/admin/billing" className="underline font-semibold">Upgrade now</Link> to increase your limits and avoid extra charges.
          </p>
        </div>
      )}
    </div>
  );
};

export default UsageLimits;
