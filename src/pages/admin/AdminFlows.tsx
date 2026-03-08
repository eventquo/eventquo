import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Workflow, Users, Building2, Calendar, UserPlus, ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Flow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  trigger_entity: string;
  trigger_event: string;
  contact_count: number;
  created_at: string;
  updated_at: string;
}

const TRIGGER_LABELS = {
  created: "Created",
  tag_added: "Tag Added",
  event_date: "Event Date",
  type_changed: "Type Changed",
};

const ENTITY_CONFIG = {
  contact: { icon: Users, label: "Contacts", color: "text-blue-500" },
  vendor: { icon: Building2, label: "Vendors", color: "text-purple-500" },
  event: { icon: Calendar, label: "Events", color: "text-green-500" },
  staff: { icon: UserPlus, label: "Staff", color: "text-orange-500" },
};

const AdminFlows = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [flows, setFlows] = useState<Flow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchFlows = async () => {
    const { data, error } = await (supabase.from("flows") as any).select("*").order("created_at", { ascending: false });
    if (error) { toast.error("Failed to load flows"); setLoading(false); return; }
    setFlows((data as Flow[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchFlows(); }, []);

  const handleCreateFlow = async () => {
    const { data: roleData } = await supabase.from("user_roles").select("org_id").eq("user_id", user!.id).eq("role", "admin" as any).limit(1);
    const orgId = roleData && roleData.length > 0 ? roleData[0].org_id : null;
    
    const { data, error } = await (supabase.from("flows") as any).insert({
      name: "Untitled Flow",
      description: "",
      status: "draft",
      trigger_entity: "contact",
      trigger_event: "created",
      org_id: orgId,
    }).select("id").single();

    if (error) { toast.error("Failed to create flow"); return; }
    if (data?.id) navigate(`/admin/flows/${data.id}`);
  };

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>;

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-serif font-medium text-foreground">Task Flows</h1>
          <p className="text-sm text-muted-foreground mt-1">Automate follow-ups and reminders</p>
        </div>
        <Button onClick={handleCreateFlow} className="gap-2">
          <Plus className="w-4 h-4" /> New Flow
        </Button>
      </div>

      {flows.length === 0 ? (
        <div className="bg-background border border-border rounded-sm p-12 text-center">
          <Workflow className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground text-sm mb-4">No flows created yet</p>
          <Button onClick={handleCreateFlow} variant="outline" className="gap-2">
            <Plus className="w-4 h-4" /> Create your first flow
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {flows.map(flow => {
            const entityConfig = ENTITY_CONFIG[flow.trigger_entity as keyof typeof ENTITY_CONFIG];
            const EntityIcon = entityConfig.icon;
            
            return (
              <Card
                key={flow.id}
                className="cursor-pointer hover:border-primary/40 transition-colors group"
                onClick={() => navigate(`/admin/flows/${flow.id}`)}
              >
                <CardContent className="p-6">
                  <div className="flex items-start gap-4">
                    <div className={cn("p-3 rounded-lg bg-muted shrink-0")}>
                      <EntityIcon className={cn("w-6 h-6", entityConfig.color)} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start gap-2 mb-2">
                        <h3 className="text-base font-semibold text-foreground flex-1">{flow.name}</h3>
                        <Badge variant={flow.status === "live" ? "default" : "outline"} className="shrink-0">
                          {flow.status === "live" ? "Live" : "Draft"}
                        </Badge>
                      </div>
                      {flow.description && (
                        <p className="text-sm text-muted-foreground mb-3 line-clamp-2">{flow.description}</p>
                      )}
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{entityConfig.label}</span>
                        <span>→</span>
                        <span>{TRIGGER_LABELS[flow.trigger_event as keyof typeof TRIGGER_LABELS]}</span>
                      </div>
                      {flow.contact_count > 0 && (
                        <p className="text-xs text-muted-foreground mt-2">
                          {flow.contact_count} enrolled
                        </p>
                      )}
                    </div>
                    <ArrowRight className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AdminFlows;
