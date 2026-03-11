import { Users, BarChart3, Clock, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type SectionTab = "main" | "analytics" | "activity" | "settings";

interface Props {
  activeTab: SectionTab;
  onTabChange: (tab: SectionTab) => void;
  mainLabel?: string;
  mainIcon?: React.ElementType;
}

const tabs: { key: SectionTab; label: string; icon: React.ElementType }[] = [
  { key: "main", label: "CRM", icon: Users },
  { key: "analytics", label: "Analytics", icon: BarChart3 },
  { key: "activity", label: "Activity", icon: Clock },
  { key: "settings", label: "Settings", icon: Settings2 },
];

const SectionTabBar = ({ activeTab, onTabChange, mainLabel, mainIcon }: Props) => {
  const resolvedTabs = tabs.map(t =>
    t.key === "main" && (mainLabel || mainIcon)
      ? { ...t, label: mainLabel || t.label, icon: mainIcon || t.icon }
      : t
  );

  return (
    <div className="flex justify-center pb-4 pt-1">
      <div className="inline-flex items-center gap-1 rounded-full bg-muted/80 border border-border/50 p-1 shadow-sm backdrop-blur-sm">
        {resolvedTabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => onTabChange(key)}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all",
              activeTab === key
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

export default SectionTabBar;
