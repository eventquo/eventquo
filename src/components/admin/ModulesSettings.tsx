import { useOrgModules, ALL_MODULE_KEYS, MODULE_META } from "@/hooks/useOrgModules";
import { Switch } from "@/components/ui/switch";
import { CalendarCheck, Building2, Workflow, CheckSquare, UserPlus, Receipt, Package, Clock, Megaphone } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

const MODULE_ICONS: Record<string, React.ElementType> = {
  events: CalendarCheck,
  vendors: Building2,
  task_flows: Workflow,
  todos: CheckSquare,
  staff: UserPlus,
  expenses: Receipt,
  rentals: Package,
  appointments: Clock,
  newsletters: Megaphone,
};

const ModulesSettings = () => {
  const { modules, loading, toggleModule } = useOrgModules();

  if (loading) {
    return (
      <div>
        <AdminPageHeader title="Modules" subtitle="Choose which modules are active for your workspace." />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 rounded-lg bg-muted animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <AdminPageHeader title="Modules" subtitle="Choose which modules are active for your workspace. Disabled modules are hidden from navigation and dashboard." />

      <div className="rounded-lg border border-border bg-card divide-y divide-border">
        {ALL_MODULE_KEYS.map((key) => {
          const meta = MODULE_META[key];
          const Icon = MODULE_ICONS[key];
          return (
            <div
              key={key}
              className="flex items-center gap-3.5 px-4 py-3.5"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Icon className="h-[18px] w-[18px]" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">{meta.label}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{meta.description}</p>
              </div>
              <Switch
                checked={modules[key]}
                onCheckedChange={(checked) => toggleModule(key, checked)}
              />
            </div>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground mt-4">
        Disabling a module hides it from navigation and the dashboard. Your data is preserved and will reappear when re-enabled.
      </p>
    </div>
  );
};

export default ModulesSettings;
