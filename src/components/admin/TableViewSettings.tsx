import { useState, useEffect } from "react";
import { Columns3, Group, BookmarkPlus, Bookmark, Trash2, Star, ArrowUpDown, ArrowUp, ArrowDown, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface ColumnDef {
  key: string;
  label: string;
  defaultVisible?: boolean;
  sortable?: boolean;
}

export interface GroupByOption {
  key: string;
  label: string;
}

export interface SortConfig {
  key: string;
  direction: "asc" | "desc";
}

export interface ColumnWidths {
  [key: string]: number;
}

export interface SavedView {
  id: string;
  name: string;
  is_default: boolean;
  config: {
    visibleColumns: string[];
    groupBy: string | null;
    sort?: SortConfig | null;
    columnWidths?: ColumnWidths;
  };
}

interface TableViewSettingsProps {
  columns: ColumnDef[];
  visibleColumns: string[];
  onVisibleColumnsChange: (cols: string[]) => void;
  groupByOptions?: GroupByOption[];
  groupBy: string | null;
  onGroupByChange: (key: string | null) => void;
  sort?: SortConfig | null;
  onSortChange?: (sort: SortConfig | null) => void;
  columnWidths?: ColumnWidths;
  onColumnWidthsChange?: (widths: ColumnWidths) => void;
  section: string;
  dark?: boolean;
  activeViewId?: string | null;
  onActiveViewIdChange?: (id: string | null) => void;
}

const fetchViews = async (section: string): Promise<SavedView[]> => {
  const { data } = await (supabase.from("saved_filters" as any) as any)
    .select("id, name, filters, is_default")
    .eq("section", `${section}_view`)
    .order("created_at", { ascending: true });
  if (!data) return [];
  return data.map((d: any) => ({
    id: d.id,
    name: d.name,
    is_default: d.is_default ?? false,
    config: d.filters || { visibleColumns: [], groupBy: null, sort: null, columnWidths: {} },
  }));
};

/** Call this on page mount to auto-apply the default saved view for a section. */
export const applyDefaultView = async (
  section: string,
  onVisibleColumnsChange: (cols: string[]) => void,
  onGroupByChange: (key: string | null) => void,
  onSortChange?: (sort: SortConfig | null) => void,
  onColumnWidthsChange?: (widths: ColumnWidths) => void,
  onActiveViewIdChange?: (id: string | null) => void,
) => {
  const views = await fetchViews(section);
  const def = views.find(v => v.is_default);
  if (def) {
    if (def.config.visibleColumns?.length > 0) onVisibleColumnsChange(def.config.visibleColumns);
    onGroupByChange(def.config.groupBy ?? null);
    if (onSortChange) onSortChange(def.config.sort ?? null);
    if (onColumnWidthsChange && def.config.columnWidths) onColumnWidthsChange(def.config.columnWidths);
    if (onActiveViewIdChange) onActiveViewIdChange(def.id);
  }
};

const TableViewSettings = ({
  columns,
  visibleColumns,
  onVisibleColumnsChange,
  groupByOptions = [],
  groupBy,
  onGroupByChange,
  sort,
  onSortChange,
  columnWidths,
  onColumnWidthsChange,
  section,
  dark = false,
  activeViewId,
  onActiveViewIdChange,
}: TableViewSettingsProps) => {
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [saveName, setSaveName] = useState("");
  const [showSave, setShowSave] = useState(false);
  const [saving, setSaving] = useState(false);

  const bg = dark ? "bg-[hsl(220,15%,15%)] border-[hsl(220,15%,22%)]" : "";
  const text = dark ? "text-white" : "text-foreground";
  const mutedText = dark ? "text-[hsl(220,10%,55%)]" : "text-muted-foreground";

  const sortableColumns = columns.filter(c => c.sortable !== false);

  const reloadViews = async () => {
    const views = await fetchViews(section);
    setSavedViews(views);
  };

  useEffect(() => {
    reloadViews();
  }, [section]);

  const activeView = activeViewId ? savedViews.find(v => v.id === activeViewId) : null;

  const toggleColumn = (key: string) => {
    if (visibleColumns.includes(key)) {
      if (visibleColumns.length <= 1) return;
      onVisibleColumnsChange(visibleColumns.filter(c => c !== key));
    } else {
      onVisibleColumnsChange([...visibleColumns, key]);
    }
  };

  const handleSortChange = (key: string) => {
    if (!onSortChange) return;
    if (sort?.key === key) {
      // Cycle: asc -> desc -> none
      if (sort.direction === "asc") {
        onSortChange({ key, direction: "desc" });
      } else {
        onSortChange(null);
      }
    } else {
      onSortChange({ key, direction: "asc" });
    }
  };

  const handleSaveView = async () => {
    if (!saveName.trim()) return;
    setSaving(true);
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    let orgId: string | null = null;
    const { data: roleData } = await supabase.from("user_roles").select("org_id").eq("user_id", userId!).limit(1);
    if (roleData && roleData.length > 0) orgId = roleData[0].org_id;

    const { data, error } = await (supabase.from("saved_filters" as any) as any).insert({
      name: saveName.trim(),
      section: `${section}_view`,
      filters: { visibleColumns, groupBy, sort, columnWidths },
      org_id: orgId,
      created_by: userId,
      is_default: false,
    }).select("id").single();
    setSaving(false);
    if (error) { toast.error("Failed to save view"); return; }
    toast.success("View saved");
    setSaveName("");
    setShowSave(false);
    await reloadViews();
    if (onActiveViewIdChange && data?.id) onActiveViewIdChange(data.id);
  };

  const handleUpdateView = async (viewId: string) => {
    setSaving(true);
    const { error } = await (supabase.from("saved_filters" as any) as any)
      .update({ filters: { visibleColumns, groupBy, sort, columnWidths } })
      .eq("id", viewId);
    setSaving(false);
    if (error) { toast.error("Failed to update view"); return; }
    toast.success("View updated");
    await reloadViews();
  };

  const loadView = (view: SavedView) => {
    if (view.config.visibleColumns?.length > 0) {
      onVisibleColumnsChange(view.config.visibleColumns);
    }
    onGroupByChange(view.config.groupBy || null);
    if (onSortChange) {
      onSortChange(view.config.sort || null);
    }
    if (onColumnWidthsChange && view.config.columnWidths) {
      onColumnWidthsChange(view.config.columnWidths);
    }
    if (onActiveViewIdChange) {
      onActiveViewIdChange(view.id);
    }
    toast.success(`Loaded view: ${view.name}`);
  };

  const deleteView = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await (supabase.from("saved_filters" as any) as any).delete().eq("id", id);
    setSavedViews(prev => prev.filter(v => v.id !== id));
    toast.success("View deleted");
  };

  const setDefaultView = async (view: SavedView, e: React.MouseEvent) => {
    e.stopPropagation();
    // If already default, unset it
    if (view.is_default) {
      await (supabase.from("saved_filters" as any) as any)
        .update({ is_default: false })
        .eq("id", view.id);
      toast.success("Default view removed");
    } else {
      // Clear all defaults for this section first, then set this one
      await (supabase.from("saved_filters" as any) as any)
        .update({ is_default: false })
        .eq("section", `${section}_view`);
      await (supabase.from("saved_filters" as any) as any)
        .update({ is_default: true })
        .eq("id", view.id);
      toast.success(`"${view.name}" set as default view`);
    }
    await reloadViews();
  };

  const defaultView = savedViews.find(v => v.is_default);
  const sortLabel = sort ? columns.find(c => c.key === sort.key)?.label : null;

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {/* Column Visibility */}
      <Popover>
        <PopoverTrigger asChild>
          <Button size="sm" variant="outline" className="gap-1.5 text-xs px-2.5 sm:px-3">
            <Columns3 className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Columns</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className={`w-52 p-3 ${bg}`} align="start">
          <p className={`text-xs font-semibold uppercase tracking-wider ${mutedText} mb-2`}>Show / Hide Columns</p>
          <div className="space-y-1.5">
            {columns.map(col => (
              <label key={col.key} className={`flex items-center gap-2 text-sm ${text} cursor-pointer hover:opacity-80`}>
                <Checkbox
                  checked={visibleColumns.includes(col.key)}
                  onCheckedChange={() => toggleColumn(col.key)}
                  className="w-4 h-4"
                />
                {col.label}
              </label>
            ))}
          </div>
        </PopoverContent>
      </Popover>

      {/* Sort By */}
      {onSortChange && sortableColumns.length > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <Button size="sm" variant="outline" className={`gap-1.5 text-xs px-2.5 sm:px-3 ${sort ? "border-primary/40 text-primary" : ""}`}>
              {sort ? (
                sort.direction === "asc" ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />
              ) : (
                <ArrowUpDown className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{sort ? `Sort: ${sortLabel}` : "Sort"}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent className={`w-52 p-3 ${bg}`} align="start">
            <p className={`text-xs font-semibold uppercase tracking-wider ${mutedText} mb-2`}>Sort By</p>
            <div className="space-y-1">
              <button
                onClick={() => onSortChange(null)}
                className={`w-full text-left px-2 py-1.5 rounded text-sm transition-colors ${!sort ? "bg-primary/10 text-primary" : `${text} hover:bg-muted/50`}`}
              >
                Default
              </button>
              {sortableColumns.map(col => {
                const isActive = sort?.key === col.key;
                return (
                  <button
                    key={col.key}
                    onClick={() => handleSortChange(col.key)}
                    className={`w-full text-left px-2 py-1.5 rounded text-sm transition-colors flex items-center justify-between ${isActive ? "bg-primary/10 text-primary" : `${text} hover:bg-muted/50`}`}
                  >
                    <span>{col.label}</span>
                    {isActive && (
                      <span className="text-[10px] font-semibold uppercase tracking-wider">
                        {sort?.direction === "asc" ? "A→Z" : "Z→A"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>
      )}

      {/* Group By */}
      {groupByOptions.length > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <Button size="sm" variant="outline" className="gap-1.5 text-xs px-2.5 sm:px-3">
              <Group className="w-3.5 h-3.5" /> <span className="hidden sm:inline">{groupBy ? `Grouped: ${groupByOptions.find(g => g.key === groupBy)?.label}` : "Group By"}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent className={`w-48 p-3 ${bg}`} align="start">
            <p className={`text-xs font-semibold uppercase tracking-wider ${mutedText} mb-2`}>Group By</p>
            <div className="space-y-1">
              <button
                onClick={() => onGroupByChange(null)}
                className={`w-full text-left px-2 py-1.5 rounded text-sm transition-colors ${!groupBy ? "bg-accent/10 text-accent" : `${text} hover:bg-muted/50`}`}
              >
                None
              </button>
              {groupByOptions.map(opt => (
                <button
                  key={opt.key}
                  onClick={() => onGroupByChange(opt.key)}
                  className={`w-full text-left px-2 py-1.5 rounded text-sm transition-colors ${groupBy === opt.key ? "bg-accent/10 text-accent" : `${text} hover:bg-muted/50`}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      )}

      {/* Saved Views */}
      <Popover>
        <PopoverTrigger asChild>
          <Button size="sm" variant="outline" className={`gap-1.5 text-xs px-2.5 sm:px-3 ${defaultView ? "border-accent/40 text-accent" : ""}`}>
            {defaultView ? <Star className="w-3.5 h-3.5 fill-accent text-accent" /> : <Bookmark className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{defaultView ? defaultView.name : `Views${savedViews.length > 0 ? ` (${savedViews.length})` : ""}`}</span>
            {savedViews.length > 0 && <span className="sm:hidden text-[10px] font-semibold">{savedViews.length}</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent className={`w-60 p-3 ${bg}`} align="start">
          <p className={`text-xs font-semibold uppercase tracking-wider ${mutedText} mb-2`}>Saved Views</p>
          {savedViews.length === 0 && !showSave && (
            <p className={`text-xs ${mutedText} mb-2`}>No saved views yet.</p>
          )}
          {savedViews.length > 0 && (
            <div className="space-y-1 mb-3 max-h-44 overflow-y-auto">
              {savedViews.map(view => (
                <div key={view.id} className="flex items-center gap-1 group">
                  <button
                    onClick={() => loadView(view)}
                    className={`flex-1 text-left px-2 py-1.5 rounded text-sm transition-colors truncate ${activeViewId === view.id ? "bg-primary/10 font-medium text-primary" : view.is_default ? "font-medium text-accent" : `${text} hover:bg-muted/50`}`}
                  >
                    {view.name}
                    {view.is_default && <span className="ml-1.5 text-[10px] font-sans font-semibold tracking-widest uppercase text-accent/70">default</span>}
                  </button>
                  {/* Update view */}
                  {activeViewId === view.id && (
                    <button
                      onClick={(e) => { e.stopPropagation(); handleUpdateView(view.id); }}
                      title="Update view with current settings"
                      className="p-1 text-primary hover:text-primary/80 transition-all"
                    >
                      <Save className="w-3 h-3" />
                    </button>
                  )}
                  {/* Set default star */}
                  <button
                    onClick={(e) => setDefaultView(view, e)}
                    title={view.is_default ? "Remove default" : "Set as default"}
                    className={`p-1 transition-all ${view.is_default ? "text-accent opacity-100" : "opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-accent"}`}
                  >
                    <Star className={`w-3 h-3 ${view.is_default ? "fill-accent" : ""}`} />
                  </button>
                  {/* Delete */}
                  <button
                    onClick={(e) => deleteView(view.id, e)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-destructive transition-all"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {savedViews.length > 0 && <div className={`border-t border-border mb-2`} />}
          {showSave ? (
            <div className="flex gap-1.5">
              <Input
                placeholder="View name…"
                value={saveName}
                onChange={e => setSaveName(e.target.value)}
                className="h-8 text-xs"
                onKeyDown={e => e.key === "Enter" && handleSaveView()}
              />
              <Button size="sm" onClick={handleSaveView} disabled={saving || !saveName.trim()} className="h-8 px-2">
                Save
              </Button>
            </div>
          ) : (
            <button
              onClick={() => setShowSave(true)}
              className="flex items-center gap-1.5 text-xs text-accent hover:text-accent/80 transition-colors"
            >
              <BookmarkPlus className="w-3.5 h-3.5" /> Save Current View
            </button>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
};

export default TableViewSettings;
