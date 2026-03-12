import { useCallback } from "react";
import { Columns3, GripVertical, Eye, EyeOff, ArrowUp, ArrowDown } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import type { ColumnDef, GroupByOption, SortConfig, ColumnWidths } from "@/components/admin/TableViewSettings";
import TableViewSettings from "@/components/admin/TableViewSettings";

export interface SectionDef {
  key: string;
  label: string;
  description?: string;
}

interface CrmSectionSettingsProps {
  // Column visibility
  columns: ColumnDef[];
  visibleColumns: string[];
  onVisibleColumnsChange: (cols: string[]) => void;
  // Group / sort / views
  groupByOptions?: GroupByOption[];
  groupBy: string | null;
  onGroupByChange: (key: string | null) => void;
  sort?: SortConfig | null;
  onSortChange?: (sort: SortConfig | null) => void;
  columnWidths?: ColumnWidths;
  onColumnWidthsChange?: (widths: ColumnWidths) => void;
  section: string;
  activeViewId?: string | null;
  onActiveViewIdChange?: (id: string | null) => void;
  // Section visibility/ordering
  sectionDefs?: SectionDef[];
  visibleSections?: string[];
  onVisibleSectionsChange?: (keys: string[]) => void;
  sectionOrder?: string[];
  onSectionOrderChange?: (keys: string[]) => void;
}

const CrmSectionSettings = ({
  columns,
  visibleColumns,
  onVisibleColumnsChange,
  groupByOptions,
  groupBy,
  onGroupByChange,
  sort,
  onSortChange,
  columnWidths,
  onColumnWidthsChange,
  section,
  activeViewId,
  onActiveViewIdChange,
  sectionDefs = [],
  visibleSections = [],
  onVisibleSectionsChange,
  sectionOrder = [],
  onSectionOrderChange,
}: CrmSectionSettingsProps) => {
  const toggleColumn = (key: string) => {
    if (visibleColumns.includes(key)) {
      if (visibleColumns.length <= 1) return;
      onVisibleColumnsChange(visibleColumns.filter(c => c !== key));
    } else {
      onVisibleColumnsChange([...visibleColumns, key]);
    }
  };

  const toggleSection = (key: string) => {
    if (!onVisibleSectionsChange) return;
    if (visibleSections.includes(key)) {
      onVisibleSectionsChange(visibleSections.filter(k => k !== key));
    } else {
      onVisibleSectionsChange([...visibleSections, key]);
    }
  };

  const moveSection = useCallback((index: number, direction: "up" | "down") => {
    if (!onSectionOrderChange) return;
    const ordered = [...sectionOrder];
    const newIdx = direction === "up" ? index - 1 : index + 1;
    if (newIdx < 0 || newIdx >= ordered.length) return;
    [ordered[index], ordered[newIdx]] = [ordered[newIdx], ordered[index]];
    onSectionOrderChange(ordered);
  }, [sectionOrder, onSectionOrderChange]);

  const orderedSectionDefs = sectionOrder.length > 0
    ? sectionOrder.map(key => sectionDefs.find(s => s.key === key)).filter(Boolean) as SectionDef[]
    : sectionDefs;

  return (
    <div className="max-w-2xl mx-auto py-6 space-y-8">
      {/* Page Sections */}
      {sectionDefs.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-foreground mb-1">Page Sections</h2>
          <p className="text-xs text-muted-foreground mb-4">Show, hide, and reorder the sections on this page.</p>
          <div className="rounded-lg border border-border bg-card divide-y divide-border">
            {orderedSectionDefs.map((sec, idx) => (
              <div key={sec.key} className="flex items-center gap-3 px-4 py-3">
                <div className="flex flex-col gap-0.5">
                  <button
                    onClick={() => moveSection(idx, "up")}
                    disabled={idx === 0}
                    className="text-muted-foreground hover:text-foreground disabled:opacity-20 transition-colors"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => moveSection(idx, "down")}
                    disabled={idx === orderedSectionDefs.length - 1}
                    className="text-muted-foreground hover:text-foreground disabled:opacity-20 transition-colors"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">{sec.label}</p>
                  {sec.description && <p className="text-xs text-muted-foreground">{sec.description}</p>}
                </div>
                <Switch
                  checked={visibleSections.includes(sec.key)}
                  onCheckedChange={() => toggleSection(sec.key)}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Column Visibility */}
      <div>
        <h2 className="text-sm font-semibold text-foreground mb-1 flex items-center gap-2">
          <Columns3 className="w-4 h-4" /> Table Columns
        </h2>
        <p className="text-xs text-muted-foreground mb-4">Choose which columns are visible in the data table.</p>
        <div className="rounded-lg border border-border bg-card divide-y divide-border">
          {columns.map(col => (
            <label key={col.key} className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-muted/50 transition-colors">
              <Checkbox
                checked={visibleColumns.includes(col.key)}
                onCheckedChange={() => toggleColumn(col.key)}
                className="w-4 h-4"
              />
              <span className="text-sm text-foreground flex-1">{col.label}</span>
              {visibleColumns.includes(col.key)
                ? <Eye className="w-3.5 h-3.5 text-primary" />
                : <EyeOff className="w-3.5 h-3.5 text-muted-foreground/40" />
              }
            </label>
          ))}
        </div>
      </div>

      {/* View Settings (sort, group, saved views) */}
      <div>
        <h2 className="text-sm font-semibold text-foreground mb-1">View Settings</h2>
        <p className="text-xs text-muted-foreground mb-4">Manage sorting, grouping, and saved views.</p>
        <div className="rounded-lg border border-border bg-card p-4">
          <TableViewSettings
            columns={columns}
            visibleColumns={visibleColumns}
            onVisibleColumnsChange={onVisibleColumnsChange}
            groupByOptions={groupByOptions}
            groupBy={groupBy}
            onGroupByChange={onGroupByChange}
            sort={sort}
            onSortChange={onSortChange}
            columnWidths={columnWidths}
            onColumnWidthsChange={onColumnWidthsChange}
            section={section}
            activeViewId={activeViewId}
            onActiveViewIdChange={onActiveViewIdChange}
          />
        </div>
      </div>
    </div>
  );
};

export default CrmSectionSettings;
