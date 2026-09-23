import { Link } from "react-router-dom";
import { useAuth, PLAN_TIERS } from "@/hooks/useAuth";
import { CheckCircle2, Lock, ListChecks, LayoutGrid, Eye, Phone, ArrowUpRight } from "lucide-react";

const TIER_LEVEL: Record<string, number> = {
  package_one: 1,
  package_two: 2,
  package_three: 3,
};

interface FeatureDef {
  key: string;
  name: string;
  description: string;
  icon: React.ElementType;
  minTier: string;
  minTierName: string;
  highlights: string[];
}

const FEATURES: FeatureDef[] = [
  {
    key: "communication_hub",
    name: "Unified Omnichannel Inbox",
    description: "Integrated calling, messaging, and automated marketing flows — all powered by your own Twilio account and phone numbers.",
    icon: Phone,
    minTier: "package_two",
    minTierName: "Professional",
    highlights: [
      "Send messages directly from contact & event pages",
      "Click-to-call dialer with activity logging",
      "Automated message flows with merge tags",
      "Full communication activity log",
    ],
  },
  {
    key: "event_seating",
    name: "CAD Seating Planner & Floorplans",
    description: "Design professional, to-scale floor plans with drag-and-drop tables, ceremony layouts, and guest seat assignments — all inside your event workspace.",
    icon: LayoutGrid,
    minTier: "package_two",
    minTierName: "Professional",
    highlights: [
      "Drag-and-drop table & seat builder",
      "VIP, Wheelchair, and Children labels",
      "Guest name-to-seat assignments",
      "High-res branded export with legends",
    ],
  },
  {
    key: "design_review",
    name: "Time-Stamped Design Approvals",
    description: "Upload proofs for albums, stationery, décor mockups, and more. Clients comment on each page, approve designs, and you get a clear audit trail before ordering.",
    icon: Eye,
    minTier: "package_two",
    minTierName: "Professional",
    highlights: [
      "Upload multi-page proof sets per event",
      "Per-page client commenting & approval",
      "Email alerts on new comments",
      "Full approval audit trail for ordering",
    ],
  },
  {
    key: "event_todos",
    name: "Client Portal & To-Do Lists",
    description: "Create event-specific tasks assigned to contacts associated with the event. Stay on top of everything that needs done and know who's responsible.",
    icon: ListChecks,
    minTier: "package_one",
    minTierName: "Starter",
    highlights: [
      "Create tasks linked to specific events",
      "Assign tasks to event contacts",
      "Track task status and due dates",
      "Priority levels and overdue alerts",
    ],
  },
];

const AddonsSettings = () => {
  const { subscription } = useAuth();

  const currentLevel = subscription.onTrial
    ? TIER_LEVEL.package_three
    : subscription.tier ? (TIER_LEVEL[subscription.tier] ?? 0) : 0;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">Premium Features</h1>
      </div>
      <p className="text-sm text-muted-foreground mb-8">
        Premium features are included with your plan tier — no separate purchases needed. Upgrade your plan to unlock more capabilities.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {FEATURES.map((feature) => {
          const requiredLevel = TIER_LEVEL[feature.minTier] ?? 0;
          const isUnlocked = currentLevel >= requiredLevel;
          const IconComp = feature.icon;

          return (
            <div
              key={feature.key}
              className={`bg-background border rounded-xl p-6 ${
                isUnlocked ? "border-accent ring-1 ring-accent/20" : "border-border"
              }`}
            >
              <div className="flex items-start gap-4">
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md ${isUnlocked ? "bg-accent/10 text-accent" : "bg-muted text-muted-foreground"}`}>
                  <IconComp className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="text-base font-serif font-medium text-foreground">{feature.name}</h3>
                    {isUnlocked ? (
                      <span className="text-[10px] font-sans font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-accent/10 text-accent">
                        Included
                      </span>
                    ) : (
                      <span className="text-[10px] font-sans font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                        {feature.minTierName}+
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground mb-4">{feature.description}</p>

                  <ul className="space-y-1.5 mb-5">
                    {feature.highlights.map((f) => (
                      <li key={f} className="flex items-center gap-2 text-sm text-foreground">
                        <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${isUnlocked ? "text-accent" : "text-muted-foreground/40"}`} />
                        <span className={isUnlocked ? "" : "text-muted-foreground"}>{f}</span>
                      </li>
                    ))}
                  </ul>

                  {isUnlocked ? (
                    <span className="px-4 py-2 bg-accent/10 text-accent text-xs font-sans font-semibold tracking-widest uppercase rounded-sm inline-flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Included in Your Plan
                    </span>
                  ) : (
                    <Link
                      to="/admin/billing"
                      className="inline-flex items-center gap-2 px-5 py-2 bg-accent text-accent-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5" /> Upgrade to {feature.minTierName}
                      <ArrowUpRight className="w-3 h-3" />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default AddonsSettings;
