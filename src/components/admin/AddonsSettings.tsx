import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, Loader2, Zap, ListChecks, LayoutGrid, ExternalLink, Eye, Phone } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

interface AddonStatus {
  active: boolean;
  cancelled: boolean;
  current_period_end: string | null;
  subscription_id: string | null;
}

interface AddonDef {
  key: string;
  name: string;
  description: string;
  price: string;
  icon: React.ElementType;
  features: string[];
}

const AVAILABLE_ADDONS: AddonDef[] = [
  {
    key: "communication_hub",
    name: "Communication Hub",
    description: "Integrated calling, SMS messaging, and automated marketing flows — all powered by your own Twilio account and phone numbers.",
    price: "$7.99/mo",
    icon: Phone,
    features: [
      "Send SMS directly from contact & event pages",
      "Click-to-call dialer with activity logging",
      "Automated SMS flows with merge tags",
      "Full communication activity log",
    ],
  },
  {
    key: "event_todos",
    name: "Event To-Do List",
    description: "Create event-specific tasks assigned to contacts associated with the event. Stay on top of everything that needs done and know who's responsible.",
    price: "$5.99/mo",
    icon: ListChecks,
    features: [
      "Create tasks linked to specific events",
      "Assign tasks to event contacts",
      "Track task status and due dates",
      "Priority levels and overdue alerts",
    ],
  },
  {
    key: "event_seating",
    name: "Seating Chart Planner",
    description: "Design professional, to-scale floor plans with drag-and-drop tables, ceremony layouts, and guest seat assignments — all inside your event workspace.",
    price: "$7.99/mo",
    icon: LayoutGrid,
    features: [
      "Drag-and-drop table & seat builder",
      "Venue room templates from your vendors",
      "Guest name-to-seat assignments",
      "High-res branded export with legends",
    ],
  },
  {
    key: "design_review",
    name: "Design Review",
    description: "Upload proofs for albums, stationery, décor mockups, and more. Clients comment on each page, approve designs, and you get a clear audit trail before ordering.",
    price: "$5.99/mo",
    icon: Eye,
    features: [
      "Upload multi-page proof sets per event",
      "Per-page client commenting & approval",
      "Email alerts on new comments",
      "Full approval audit trail for ordering",
    ],
  },
];

const AddonsSettings = () => {
  const { subscription } = useAuth();
  const [searchParams] = useSearchParams();
  const [addonStatuses, setAddonStatuses] = useState<Record<string, AddonStatus>>({});
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchAddonStatus = async () => {
    try {
      const { data, error } = await supabase.functions.invoke("check-addon");
      if (error) throw error;
      if (data?.addons && Object.keys(data.addons).length > 0) {
        setAddonStatuses(data.addons);
        setLoading(false);
        return;
      }
    } catch (e) {
      console.error("Failed to check add-ons via edge function:", e);
    }

    // Fallback: check org_addons table directly
    try {
      const { data: orgAddonRows } = await (supabase.from("org_addons" as any) as any)
        .select("addon_key, is_active, cancelled_at, stripe_subscription_id")
        .eq("is_active", true);

      const fallback: Record<string, AddonStatus> = {};
      (orgAddonRows || []).forEach((row: any) => {
        fallback[row.addon_key] = {
          active: row.is_active,
          cancelled: !!row.cancelled_at,
          current_period_end: null,
          subscription_id: row.stripe_subscription_id,
        };
      });
      setAddonStatuses(fallback);
    } catch (e2) {
      console.error("Fallback org_addons check failed:", e2);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAddonStatus();
  }, []);

  useEffect(() => {
    if (searchParams.get("addon_success") === "true") {
      toast.success("Add-on activated successfully!");
      fetchAddonStatus();
    }
  }, [searchParams]);

  const handleSubscribe = async (addonKey: string) => {
    setActionLoading(addonKey);
    try {
      const { data, error } = await supabase.functions.invoke("addon-checkout", {
        body: { addonKey, action: "subscribe" },
      });
      if (error) throw error;
      if (data?.url) window.open(data.url, "_blank");
    } catch (e: any) {
      toast.error(e.message || "Failed to start checkout");
    }
    setActionLoading(null);
  };

  const handleCancel = async (addonKey: string) => {
    setActionLoading(addonKey);
    try {
      const { data, error } = await supabase.functions.invoke("addon-checkout", {
        body: { addonKey, action: "cancel" },
      });
      if (error) throw error;
      toast.success(data?.message || "Add-on cancelled");
      await fetchAddonStatus();
    } catch (e: any) {
      toast.error(e.message || "Failed to cancel add-on");
    }
    setActionLoading(null);
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">Add-ons</h1>
      </div>
      <p className="text-sm text-muted-foreground mb-8">
        Extend your plan with powerful add-on features billed separately from your base subscription.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {AVAILABLE_ADDONS.map((addon) => {
          const status = addonStatuses[addon.key];
          const isActive = status?.active && !status?.cancelled;
          const isCancelled = status?.active && status?.cancelled;
          const IconComp = addon.icon;

          return (
            <div
              key={addon.key}
              className={`bg-background border rounded-xl p-6 ${
                isActive ? "border-accent ring-1 ring-accent/20" : "border-border"
              }`}
            >
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-accent/10 text-accent">
                  <IconComp className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="text-base font-serif font-medium text-foreground">{addon.name}</h3>
                    {isActive && (
                      <span className="text-[10px] font-sans font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-accent/10 text-accent">
                        Active
                      </span>
                    )}
                    {isCancelled && (
                      <span className="text-[10px] font-sans font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-destructive/10 text-destructive">
                        Cancelling
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground mb-4">{addon.description}</p>

                  <ul className="space-y-1.5 mb-5">
                    {addon.features.map((f) => (
                      <li key={f} className="flex items-center gap-2 text-sm text-foreground">
                        <CheckCircle2 className="w-3.5 h-3.5 text-accent shrink-0" />
                        {f}
                      </li>
                    ))}
                  </ul>

                  <div className="flex items-center gap-4">
                    <span className="text-lg font-serif font-semibold text-foreground">{addon.price}</span>

                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                    ) : isActive ? (
                      <div className="flex items-center gap-3">
                        <span className="px-4 py-2 bg-accent/10 text-accent text-xs font-sans font-semibold tracking-widest uppercase rounded-sm flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Added to Plan
                        </span>
                        <button
                          onClick={() => handleCancel(addon.key)}
                          disabled={actionLoading === addon.key}
                          className="text-[11px] text-muted-foreground hover:text-destructive underline underline-offset-2 transition-colors disabled:opacity-50"
                        >
                          {actionLoading === addon.key ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            "Remove from plan"
                          )}
                        </button>
                      </div>
                    ) : isCancelled ? (
                      <p className="text-xs text-muted-foreground">
                        Access until {status?.current_period_end ? new Date(status.current_period_end).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "end of period"}
                      </p>
                    ) : (
                      <button
                        onClick={() => handleSubscribe(addon.key)}
                        disabled={actionLoading === addon.key}
                        className="px-5 py-2 bg-accent text-accent-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors disabled:opacity-50 flex items-center gap-2"
                      >
                        {actionLoading === addon.key ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <>
                            <Zap className="w-3.5 h-3.5" /> Add to Plan
                          </>
                        )}
                      </button>
                    )}
                  </div>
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
