import { Link } from "react-router-dom";
import { useAuth, PLAN_TIERS } from "@/hooks/useAuth";
import { Users, CalendarCheck, AlertTriangle, ArrowUpRight } from "lucide-react";

interface UsageLimitsProps {
  contactCount: number;
  eventCount: number;
}

const UsageLimits = ({ contactCount, eventCount }: UsageLimitsProps) => {
  const { subscription } = useAuth();

  if (subscription.loading) return null;

  const tier = subscription.tier ? PLAN_TIERS[subscription.tier] : (subscription.onTrial ? PLAN_TIERS.package_one : null);
  if (!tier) return null;

  const tierName = subscription.tier ? tier.name : "Free Trial";
  const contactLimit = tier.contacts;
  const eventLimit = tier.events;
  const isUnlimited = contactLimit === -1;

  const contactPct = isUnlimited ? 0 : Math.min((contactCount / contactLimit) * 100, 100);
  const eventPct = isUnlimited ? 0 : Math.min((eventCount / eventLimit) * 100, 100);
  const contactWarning = !isUnlimited && contactPct >= 75;
  const eventWarning = !isUnlimited && eventPct >= 75;
  const anyWarning = contactWarning || eventWarning;

  return (
    <div className={`bg-background border rounded-sm p-5 ${anyWarning ? "border-destructive/50" : "border-border"}`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
          {anyWarning && <AlertTriangle className="w-4 h-4 text-destructive" />}
          Plan Usage — {tierName}
        </h3>
        <Link
          to="/admin/billing"
          className="text-xs font-sans font-semibold text-accent hover:underline flex items-center gap-1"
        >
          Upgrade <ArrowUpRight className="w-3 h-3" />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-6">
        {/* Contacts (clients + vendors combined) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-sm font-sans text-foreground flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-muted-foreground" /> Contacts
            </span>
            <span className={`text-sm font-semibold font-sans ${contactWarning ? "text-destructive" : "text-foreground"}`}>
              {contactCount}{isUnlimited ? "" : `/${contactLimit}`}
            </span>
          </div>
          <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                contactPct >= 100 ? "bg-destructive" : contactWarning ? "bg-amber-500" : "bg-accent"
              }`}
              style={{ width: `${contactPct}%` }}
            />
          </div>
          {contactWarning && (
            <p className="text-xs text-destructive mt-1.5 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              {contactPct >= 100 ? "Limit reached!" : "Approaching limit"} —{" "}
              <Link to="/admin/billing" className="underline hover:no-underline font-semibold">
                upgrade now
              </Link>
            </p>
          )}
        </div>

        {/* Events */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-sm font-sans text-foreground flex items-center gap-1.5">
              <CalendarCheck className="w-3.5 h-3.5 text-muted-foreground" /> Events
            </span>
            <span className={`text-sm font-semibold font-sans ${eventWarning ? "text-destructive" : "text-foreground"}`}>
              {eventCount}{isUnlimited ? "" : `/${eventLimit}`}
            </span>
          </div>
          <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                eventPct >= 100 ? "bg-destructive" : eventWarning ? "bg-amber-500" : "bg-accent"
              }`}
              style={{ width: `${eventPct}%` }}
            />
          </div>
          {eventWarning && (
            <p className="text-xs text-destructive mt-1.5 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              {eventPct >= 100 ? "Limit reached!" : "Approaching limit"} —{" "}
              <Link to="/admin/billing" className="underline hover:no-underline font-semibold">
                upgrade now
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default UsageLimits;
