import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { formatPhone, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Search, Trash2, Star, Upload, MapPin, HandHeart, Filter, Users, Building2, Check, ArrowUp, ArrowDown, Package, ChevronDown, ChevronRight } from "lucide-react";
import SectionTabBar, { type SectionTab } from "@/components/admin/SectionTabBar";
import VendorsAnalytics from "@/components/admin/analytics/VendorsAnalytics";
import VendorsActivity from "@/components/admin/activity/VendorsActivity";
import CrmSectionSettings, { type SectionDef } from "@/components/admin/CrmSectionSettings";
import { useCrmSectionLayout } from "@/hooks/useCrmSectionLayout";

import { useAuth } from "@/hooks/useAuth";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import CsvImportDialog from "@/components/admin/CsvImportDialog";
import { Badge } from "@/components/ui/badge";
import FilterSidebar, { FilterFieldConfig, FilterValues } from "@/components/admin/FilterSidebar";
import BulkActionBar from "@/components/admin/BulkActionBar";
import TableViewSettings, { ColumnDef, GroupByOption, SortConfig, ColumnWidths } from "@/components/admin/TableViewSettings";
import { useCrmViewSettings } from "@/hooks/useCrmViewSettings";
import { icons } from "lucide-react";
import { useCustomFieldFilters } from "@/hooks/useCustomFieldFilters";

interface Vendor {
  id: string;
  name: string;
  category: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  notes: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  hours: string | null;
  google_rating: number | null;
  vendor_type: string;
  has_portal_access: boolean;
  created_at: string;
}

interface VendorCategory {
  id: string;
  name: string;
  icon: string;
  color: string;
}

const LucideIcon = ({ name, ...props }: { name: string; className?: string; style?: React.CSSProperties }) => {
  const pascalName = name
    .split("-")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join("");
  const IconComponent = (icons as any)[pascalName];
  if (!IconComponent) return <Package {...props} />;
  return <IconComponent {...props} />;
};

const ALL_COLUMNS: ColumnDef[] = [
  { key: "name", label: "Name", defaultVisible: true, sortable: true },
  { key: "type", label: "Type", defaultVisible: true, sortable: true },
  { key: "category", label: "Category", defaultVisible: true, sortable: true },
  { key: "email", label: "Email", defaultVisible: true, sortable: true },
  { key: "phone", label: "Phone", defaultVisible: true, sortable: false },
  { key: "address", label: "Address", sortable: true },
  { key: "rating", label: "Rating", sortable: true },
  { key: "portal", label: "Portal Access", sortable: true },
];

const GROUP_BY_OPTIONS: GroupByOption[] = [
  { key: "vendor_type", label: "Type" },
  { key: "category", label: "Category" },
  { key: "has_portal_access", label: "Portal Access" },
];

const DEFAULT_VISIBLE = ALL_COLUMNS.filter(c => c.defaultVisible).map(c => c.key);

const AdminVendors = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const { user } = useAuth();
  
  const { filterFields: cfFilterFields, matchesCustomFilters } = useCustomFieldFilters("vendor");
  const [sectionTab, setSectionTab] = useState<SectionTab>("main");
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<FilterValues>({});
  const [form, setForm] = useState({ name: "", category: "", phone: "", email: "", website: "", notes: "", address: "", latitude: "", longitude: "", hours: "", google_rating: "", vendor_type: "service", instagram: "", facebook: "", x_handle: "", linkedin: "", tiktok: "" });
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [allTags, setAllTags] = useState<{ id: string; name: string; color: string }[]>([]);
  const [vendorTagMap, setVendorTagMap] = useState<Record<string, string[]>>({});
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [vendorCategories, setVendorCategories] = useState<VendorCategory[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // View settings (auto-persisted to localStorage)
  const { visibleColumns, groupBy, sort, columnWidths, setVisibleColumns, setGroupBy, setSort, setColumnWidths } = useCrmViewSettings("vendors", DEFAULT_VISIBLE);

  const VENDOR_SECTIONS: SectionDef[] = [
    { key: "stat_cards", label: "Stat Cards", description: "Overview metrics at the top of the page" },
    { key: "search_bar", label: "Search & View Settings", description: "Quick search and table configuration" },
    { key: "data_table", label: "Data Table", description: "The main vendors table" },
  ];
  const { visibleSections, allSectionKeys, setVisibleSections, setSectionOrder } = useCrmSectionLayout("vendors", ["stat_cards", "search_bar", "data_table"]);

  // Column resize
  const resizingRef = useRef<{ key: string; startX: number; startWidth: number } | null>(null);
  const colWidthOf = useCallback((key: string, def: number) => columnWidths[key] ?? def, [columnWidths]);
  const startResize = useCallback((e: React.MouseEvent, key: string, def: number) => {
    e.preventDefault();
    e.stopPropagation();
    const startWidth = colWidthOf(key, def);
    resizingRef.current = { key, startX: e.clientX, startWidth };
    const onMove = (ev: MouseEvent) => {
      if (!resizingRef.current) return;
      const delta = ev.clientX - resizingRef.current.startX;
      const newWidth = Math.max(60, resizingRef.current.startWidth + delta);
      setColumnWidths(prev => ({ ...prev, [resizingRef.current!.key]: newWidth }));
    };
    const onUp = () => {
      resizingRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [colWidthOf]);

  const fetchVendors = async () => {
    if (!orgId) return;
    setLoading(true);
    const [{ data }, { data: tags }, { data: vt }, { data: cats }] = await Promise.all([
      supabase.from("vendors").select("*").eq("org_id", orgId).order("name"),
      supabase.from("tags" as any).select("id, name, color").order("name") as any,
      supabase.from("vendor_tags" as any).select("vendor_id, tag_id") as any,
      supabase.from("vendor_categories" as any).select("id, name, icon, color").eq("org_id", orgId).order("sort_order") as any,
    ]);
    setVendors((data as Vendor[]) || []);
    setAllTags((tags as any[]) || []);
    setVendorCategories((cats as VendorCategory[]) || []);
    const map: Record<string, string[]> = {};
    for (const row of (vt || []) as any[]) {
      if (!map[row.vendor_id]) map[row.vendor_id] = [];
      map[row.vendor_id].push(row.tag_id);
    }
    setVendorTagMap(map);
    setLoading(false);
  };

  useEffect(() => { if (!orgLoading && orgId) fetchVendors(); }, [orgId, orgLoading]);

  // Auto-load saved filter from URL param
  const [searchParams] = useSearchParams();
  useEffect(() => {
    const filterId = searchParams.get("filter");
    if (!filterId) return;
    (async () => {
      const { data } = await supabase
        .from("saved_filters")
        .select("filters, name")
        .eq("id", filterId)
        .maybeSingle();
      if (data) {
        setFilters((data as any).filters || {});
        toast.success(`Loaded "${(data as any).name}"`);
      }
    })();
  }, [searchParams]);


  const resetForm = () => setForm({ name: "", category: "", phone: "", email: "", website: "", notes: "", address: "", latitude: "", longitude: "", hours: "", google_rating: "", vendor_type: "service", instagram: "", facebook: "", x_handle: "", linkedin: "", tiktok: "" });

  const addVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await supabase.from("vendors").insert({
      name: form.name.trim(),
      category: form.category.trim() || null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      website: form.website.trim() || null,
      notes: form.notes.trim() || null,
      address: form.address.trim() || null,
      latitude: form.latitude ? parseFloat(form.latitude) : null,
      longitude: form.longitude ? parseFloat(form.longitude) : null,
      hours: form.hours.trim() || null,
      google_rating: form.google_rating ? parseFloat(form.google_rating) : null,
      vendor_type: form.vendor_type,
      instagram: form.instagram.trim() || null,
      facebook: form.facebook.trim() || null,
      x_handle: form.x_handle.trim() || null,
      linkedin: form.linkedin.trim() || null,
      tiktok: form.tiktok.trim() || null,
    } as any);
    setSaving(false);
    setShowAdd(false);
    resetForm();
    fetchVendors();
    toast.success("Vendor added");
  };

  const deleteVendor = async (id: string) => {
    if (!window.confirm("Delete this vendor?")) return;
    await supabase.from("vendors").delete().eq("id", id);
    fetchVendors();
    toast.success("Vendor deleted");
  };

  const bulkDelete = async () => {
    const count = selectedIds.size;
    if (!window.confirm(`Delete ${count} selected vendor${count > 1 ? "s" : ""} and all associated data?`)) return;
    const ids = Array.from(selectedIds);
    for (let i = 0; i < ids.length; i += 50) {
      await supabase.from("vendors").delete().in("id", ids.slice(i, i + 50));
    }
    setSelectedIds(new Set());
    toast.success(`Deleted ${count} vendors`);
    fetchVendors();
  };

  // Build dynamic category options from data
  const categoryOptions = useMemo(() => {
    if (vendorCategories.length > 0) {
      return vendorCategories.map(c => ({ value: c.name, label: c.name }));
    }
    const cats = new Set(vendors.map((v) => v.category).filter(Boolean) as string[]);
    return Array.from(cats).sort().map(c => ({ value: c, label: c }));
  }, [vendors, vendorCategories]);

  const filterFields: FilterFieldConfig[] = useMemo(() => [
    {
      key: "vendor_type",
      label: "Type",
      type: "select",
      options: [
        { value: "service", label: "Service" },
        { value: "location", label: "Location" },
      ],
    },
    ...(categoryOptions.length > 0 ? [{
      key: "category",
      label: "Category",
      type: "select" as const,
      options: categoryOptions,
    }] : []),
    { key: "name", label: "Name", type: "text" as const, placeholder: "Search by name…" },
    { key: "email", label: "Email", type: "text" as const, placeholder: "Search by email…" },
    { key: "phone", label: "Phone", type: "text" as const, placeholder: "Search by phone…" },
    { key: "address", label: "Address", type: "text" as const, placeholder: "Search by address…" },
    { key: "google_rating", label: "Google Rating", type: "number-range" as const },
    { key: "has_portal_access", label: "Portal Access", type: "boolean" as const },
    ...(allTags.length > 0 ? [{
      key: "tags",
      label: "Tags",
      type: "searchable-multi-select" as const,
      placeholder: "Search tags…",
      options: allTags.map(t => ({ value: t.id, label: t.name })),
    }] : []),
    ...cfFilterFields,
  ], [categoryOptions, allTags, cfFilterFields]);

  const activeFilterCount = Object.values(filters).filter(v => v !== "" && v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0) && !(typeof v === "object" && !Array.isArray(v) && !v.from && !v.to && !v.min && !v.max)).length;

  const filtered = useMemo(() => {
    let result = vendors.filter((v) => {
      if (search) {
        const q = search.toLowerCase();
        const matchesSearch = v.name.toLowerCase().includes(q) ||
          (v.address || "").toLowerCase().includes(q) ||
          (v.email || "").toLowerCase().includes(q) ||
          (v.category || "").toLowerCase().includes(q);
        if (!matchesSearch) return false;
      }
      if (filters.vendor_type && v.vendor_type !== filters.vendor_type) return false;
      if (filters.category && v.category !== filters.category) return false;
      if (filters.name && !v.name.toLowerCase().includes(filters.name.toLowerCase())) return false;
      if (filters.email && !(v.email?.toLowerCase().includes(filters.email.toLowerCase()))) return false;
      if (filters.phone && !(v.phone?.includes(filters.phone))) return false;
      if (filters.address && !(v.address?.toLowerCase().includes(filters.address.toLowerCase()))) return false;
      if (filters.google_rating?.min && (v.google_rating === null || v.google_rating < Number(filters.google_rating.min))) return false;
      if (filters.google_rating?.max && (v.google_rating === null || v.google_rating > Number(filters.google_rating.max))) return false;
      if (filters.has_portal_access === "true" && !v.has_portal_access) return false;
      if (filters.has_portal_access === "false" && v.has_portal_access) return false;
      const selectedTags: string[] = Array.isArray(filters.tags) ? filters.tags : [];
      if (selectedTags.length > 0) {
        const vTags = vendorTagMap[v.id] || [];
        if (!selectedTags.some(t => vTags.includes(t))) return false;
      }
      if (!matchesCustomFilters(v.id, filters)) return false;
      return true;
    });

    if (sort) {
      result = [...result].sort((a, b) => {
        let aVal: any, bVal: any;
        switch (sort.key) {
          case "name": aVal = a.name.toLowerCase(); bVal = b.name.toLowerCase(); break;
          case "type": aVal = a.vendor_type; bVal = b.vendor_type; break;
          case "category": aVal = (a.category || "").toLowerCase(); bVal = (b.category || "").toLowerCase(); break;
          case "email": aVal = (a.email || "").toLowerCase(); bVal = (b.email || "").toLowerCase(); break;
          case "address": aVal = (a.address || "").toLowerCase(); bVal = (b.address || "").toLowerCase(); break;
          case "rating": aVal = a.google_rating ?? -1; bVal = b.google_rating ?? -1; break;
          case "portal": aVal = a.has_portal_access ? 1 : 0; bVal = b.has_portal_access ? 1 : 0; break;
          default: return 0;
        }
        if (aVal < bVal) return sort.direction === "asc" ? -1 : 1;
        if (aVal > bVal) return sort.direction === "asc" ? 1 : -1;
        return 0;
      });
    }

    return result;
  }, [vendors, search, filters, vendorTagMap, sort, matchesCustomFilters]);

  // Grouping
  const getGroupValue = (v: Vendor, key: string): string => {
    switch (key) {
      case "vendor_type": return v.vendor_type === "location" ? "Location" : "Service";
      case "category": return v.category || "Uncategorized";
      case "has_portal_access": return v.has_portal_access ? "Portal Access" : "No Portal Access";
      default: return "Other";
    }
  };

  const groupedData = useMemo(() => {
    if (!groupBy) return null;
    const groups: Record<string, Vendor[]> = {};
    for (const v of filtered) {
      const key = getGroupValue(v, groupBy);
      if (!groups[key]) groups[key] = [];
      groups[key].push(v);
    }
    return Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered, groupBy]);

  // Selection
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };
  const allSelected = filtered.length > 0 && filtered.every(v => selectedIds.has(v.id));
  const toggleSelectAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(filtered.map(v => v.id)));
  };
  const toggleSelectGroup = (groupVendors: Vendor[]) => {
    const groupIds = groupVendors.map(v => v.id);
    const allGroupSelected = groupIds.every(id => selectedIds.has(id));
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (allGroupSelected) groupIds.forEach(id => next.delete(id));
      else groupIds.forEach(id => next.add(id));
      return next;
    });
  };

  const selectedVendors = filtered.filter(v => selectedIds.has(v.id));
  const selectedEmails = selectedVendors.map(v => v.email).filter(Boolean) as string[];

  const isCol = (key: string) => visibleColumns.includes(key);

  const handleHeaderSort = (key: string) => {
    const col = ALL_COLUMNS.find(c => c.key === key);
    if (!col?.sortable) return;
    if (sort?.key === key) {
      setSort(sort.direction === "asc" ? { key, direction: "desc" } : null);
    } else {
      setSort({ key, direction: "asc" });
    }
  };

  const renderSortIcon = (key: string) => {
    const col = ALL_COLUMNS.find(c => c.key === key);
    if (!col?.sortable) return null;
    if (sort?.key === key) {
      return sort.direction === "asc" ? <ArrowUp className="w-3 h-3 text-primary" /> : <ArrowDown className="w-3 h-3 text-primary" />;
    }
    return null;
  };

  const getCategoryConfig = (categoryName: string | null) => {
    if (!categoryName) return null;
    return vendorCategories.find(c => c.name === categoryName);
  };

  const renderRow = (v: Vendor) => {
    const isSelected = selectedIds.has(v.id);
    const catConfig = getCategoryConfig(v.category);
    const catColor = catConfig?.color || "#6b7280";
    const catIcon = catConfig?.icon || "package";

    return (
      <tr key={v.id} className={`border-b border-border last:border-0 hover:bg-muted/50 transition-colors ${isSelected ? "bg-primary/5" : ""}`}>
        <td className="px-3 py-3">
          <button
            onClick={() => toggleSelect(v.id)}
            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold transition-all shrink-0 ${isSelected ? "bg-primary text-primary-foreground" : ""}`}
            style={isSelected ? undefined : { backgroundColor: `${catColor}20`, color: catColor }}
          >
            {isSelected ? <Check className="w-4 h-4" /> : <LucideIcon name={catIcon} className="w-4 h-4" />}
          </button>
        </td>
        {isCol("name") && (
          <td className="px-4 py-3">
            <Link to={`/admin/vendors/${v.id}`} className="font-sans font-medium text-foreground hover:text-accent transition-colors">
              {v.name}
            </Link>
          </td>
        )}
        {isCol("type") && (
          <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
            <Badge variant={v.vendor_type === "location" ? "default" : "secondary"} className="text-[10px] gap-1">
              {v.vendor_type === "location" ? <><MapPin className="w-3 h-3" /> Location</> : <><HandHeart className="w-3 h-3" /> Service</>}
            </Badge>
          </td>
        )}
        {isCol("category") && (
          <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
            {catConfig ? (
              <span className="text-xs font-sans font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full inline-flex items-center gap-1" style={{ backgroundColor: `${catColor}20`, color: catColor }}>
                <LucideIcon name={catIcon} className="w-3 h-3" />
                {v.category}
              </span>
            ) : (
              v.category || "—"
            )}
          </td>
        )}
        {isCol("email") && <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{v.email || "—"}</td>}
        {isCol("phone") && <td className="px-4 py-3 text-muted-foreground hidden md:table-cell whitespace-nowrap min-w-[140px]">{v.phone ? formatPhone(v.phone) : "—"}</td>}
        {isCol("address") && <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{v.address || "—"}</td>}
        {isCol("rating") && (
          <td className="px-4 py-3 hidden md:table-cell">
            {v.google_rating ? (
              <span className="flex items-center gap-1 text-foreground">
                <Star className="w-3.5 h-3.5 text-yellow-500 fill-yellow-500" />
                {v.google_rating}
              </span>
            ) : <span className="text-muted-foreground">—</span>}
          </td>
        )}
        {isCol("portal") && (
          <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
            <span className={`text-xs font-semibold ${v.has_portal_access ? "text-green-600" : "text-muted-foreground"}`}>
              {v.has_portal_access ? "Yes" : "No"}
            </span>
          </td>
        )}
        <td className="px-2 py-3">
          <button onClick={() => deleteVendor(v.id)} className="text-muted-foreground hover:text-destructive transition-colors">
            <Trash2 className="w-4 h-4" />
          </button>
        </td>
      </tr>
    );
  };

  const renderResizeHandle = (key: string, defaultWidth: number) => (
    <span
      onMouseDown={(e) => startResize(e, key, defaultWidth)}
      className="absolute right-0 top-0 h-full w-2 cursor-col-resize flex items-center justify-center group/rh hover:bg-primary/20 transition-colors"
      onClick={e => e.stopPropagation()}
    >
      <span className="w-px h-4 bg-border group-hover/rh:bg-primary transition-colors" />
    </span>
  );

  const thStyle = (key: string, defaultWidth: number) => ({
    width: colWidthOf(key, defaultWidth),
    minWidth: colWidthOf(key, defaultWidth),
    maxWidth: colWidthOf(key, defaultWidth),
    position: "relative" as const,
  });

  const renderTableHeader = (groupVendors?: Vendor[]) => {
    const scopedVendors = groupVendors || filtered;
    const scopedAllSelected = scopedVendors.length > 0 && scopedVendors.every(v => selectedIds.has(v.id));
    const handleToggle = groupVendors ? () => toggleSelectGroup(groupVendors) : toggleSelectAll;
    return (
      <thead>
        <tr className="border-b border-border bg-muted">
          <th className="px-3 py-3" style={{ width: 52, minWidth: 52 }}>
            <button
              onClick={handleToggle}
              title={scopedAllSelected ? "Deselect all" : "Select all"}
              className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ml-1 ${
                scopedAllSelected ? "bg-primary text-primary-foreground" : "border-2 border-muted-foreground/30 text-muted-foreground hover:border-primary/50 hover:text-primary"
              }`}
            >
              <Check className="w-3 h-3" />
            </button>
          </th>
          {isCol("name") && (
            <th
              style={thStyle("name", 180)}
              className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground overflow-hidden", ALL_COLUMNS.find(c => c.key === "name")?.sortable && "cursor-pointer hover:text-foreground select-none")}
              onClick={() => handleHeaderSort("name")}
            >
              <span className="flex items-center gap-1.5 pr-2">Name {renderSortIcon("name")}</span>
              {renderResizeHandle("name", 180)}
            </th>
          )}
          {isCol("type") && (
            <th
              style={thStyle("type", 110)}
              className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden", ALL_COLUMNS.find(c => c.key === "type")?.sortable && "cursor-pointer hover:text-foreground select-none")}
              onClick={() => handleHeaderSort("type")}
            >
              <span className="flex items-center gap-1.5 pr-2">Type {renderSortIcon("type")}</span>
              {renderResizeHandle("type", 110)}
            </th>
          )}
          {isCol("category") && (
            <th
              style={thStyle("category", 140)}
              className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden", ALL_COLUMNS.find(c => c.key === "category")?.sortable && "cursor-pointer hover:text-foreground select-none")}
              onClick={() => handleHeaderSort("category")}
            >
              <span className="flex items-center gap-1.5 pr-2">Category {renderSortIcon("category")}</span>
              {renderResizeHandle("category", 140)}
            </th>
          )}
          {isCol("email") && (
            <th
              style={thStyle("email", 200)}
              className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden", ALL_COLUMNS.find(c => c.key === "email")?.sortable && "cursor-pointer hover:text-foreground select-none")}
              onClick={() => handleHeaderSort("email")}
            >
              <span className="flex items-center gap-1.5 pr-2">Email {renderSortIcon("email")}</span>
              {renderResizeHandle("email", 200)}
            </th>
          )}
          {isCol("phone") && (
            <th style={thStyle("phone", 150)} className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden">
              <span className="pr-2">Phone</span>
              {renderResizeHandle("phone", 150)}
            </th>
          )}
          {isCol("address") && (
            <th
              style={thStyle("address", 180)}
              className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden", ALL_COLUMNS.find(c => c.key === "address")?.sortable && "cursor-pointer hover:text-foreground select-none")}
              onClick={() => handleHeaderSort("address")}
            >
              <span className="flex items-center gap-1.5 pr-2">Address {renderSortIcon("address")}</span>
              {renderResizeHandle("address", 180)}
            </th>
          )}
          {isCol("rating") && (
            <th
              style={thStyle("rating", 100)}
              className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden", ALL_COLUMNS.find(c => c.key === "rating")?.sortable && "cursor-pointer hover:text-foreground select-none")}
              onClick={() => handleHeaderSort("rating")}
            >
              <span className="flex items-center gap-1.5 pr-2">Rating {renderSortIcon("rating")}</span>
              {renderResizeHandle("rating", 100)}
            </th>
          )}
          {isCol("portal") && (
            <th
              style={thStyle("portal", 110)}
              className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden", ALL_COLUMNS.find(c => c.key === "portal")?.sortable && "cursor-pointer hover:text-foreground select-none")}
              onClick={() => handleHeaderSort("portal")}
            >
              <span className="flex items-center gap-1.5 pr-2">Portal {renderSortIcon("portal")}</span>
              {renderResizeHandle("portal", 110)}
            </th>
          )}
          <th className="w-10"></th>
        </tr>
      </thead>
    );
  };

  return (
    <div>
      <AdminPageHeader
        title="Vendors"
        tabs={<SectionTabBar activeTab={sectionTab} onTabChange={setSectionTab} mainLabel="Vendors" mainIcon={Building2} />}
      >
        {sectionTab === "main" && <>
          <Button onClick={() => setShowFilters(true)} size="sm" variant="ghost" aria-label="Filters" className="gap-2 relative text-muted-foreground hover:text-foreground hover:bg-muted/50 px-2 sm:px-3">
            <Filter className="w-4 h-4" /> <span className="hidden sm:inline">Filters</span>
            {activeFilterCount > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-gradient-to-br from-violet-500 to-purple-600 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                {activeFilterCount}
              </span>
            )}
          </Button>
          <Button onClick={() => setShowImport(true)} size="sm" variant="ghost" aria-label="Import" className="hidden sm:inline-flex gap-2 text-muted-foreground hover:text-foreground hover:bg-muted/50">
            <Upload className="w-4 h-4" /> Import
          </Button>
          <Button onClick={() => { resetForm(); setShowAdd(true); }} size="sm" aria-label="Add Vendor" className="gap-2 bg-gradient-to-r from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70 shadow-md hover:shadow-lg transition-all px-2 sm:px-3">
            <Plus className="w-4 h-4" /> <span className="hidden sm:inline">Add Vendor</span>
          </Button>
        </>}
      </AdminPageHeader>
      {sectionTab === "analytics" && <VendorsAnalytics />}
      {sectionTab === "activity" && <VendorsActivity />}
      {sectionTab === "settings" && (
        <CrmSectionSettings
          columns={ALL_COLUMNS}
          visibleColumns={visibleColumns}
          onVisibleColumnsChange={setVisibleColumns}
          groupByOptions={GROUP_BY_OPTIONS}
          groupBy={groupBy}
          onGroupByChange={setGroupBy}
          sort={sort}
          onSortChange={setSort}
          columnWidths={columnWidths}
          onColumnWidthsChange={setColumnWidths}
          section="vendors"
          sectionDefs={VENDOR_SECTIONS}
          visibleSections={visibleSections}
          onVisibleSectionsChange={setVisibleSections}
          sectionOrder={allSectionKeys}
          onSectionOrderChange={setSectionOrder}
        />
      )}
      {sectionTab === "main" && <>

      {/* Stat cards */}
      {visibleSections.includes("stat_cards") && (
      <div className="grid grid-cols-3 gap-4 mb-6">
        {[
          { label: "Total Vendors", value: vendors.length, icon: Users, filterKey: null, filterVal: null, iconBg: "bg-icon-sky", iconColor: "text-primary" },
          { label: "Services", value: vendors.filter(v => v.vendor_type === "service").length, icon: HandHeart, filterKey: "vendor_type", filterVal: "service", iconBg: "bg-icon-rose", iconColor: "text-primary" },
          { label: "Locations", value: vendors.filter(v => v.vendor_type === "location").length, icon: Building2, filterKey: "vendor_type", filterVal: "location", iconBg: "bg-icon-champagne", iconColor: "text-icon-taupe" },
        ].map((stat) => {
          const isActive = stat.filterKey ? filters[stat.filterKey] === stat.filterVal : !filters.vendor_type;
          return (
            <button
              key={stat.label}
              onClick={() => {
                if (stat.filterKey) {
                  if (filters[stat.filterKey] === stat.filterVal) {
                    const next = { ...filters };
                    delete next[stat.filterKey];
                    setFilters(next);
                  } else {
                    setFilters({ ...filters, [stat.filterKey]: stat.filterVal });
                  }
                } else {
                  setFilters({});
                }
              }}
              className={cn("rounded-xl border bg-card p-5 text-left transition-all hover:shadow-md group", isActive && "border-primary/40 bg-primary/5")}
            >
              <div className="flex items-center justify-between mb-3">
                <div className={`w-10 h-10 rounded-xl ${stat.iconBg} flex items-center justify-center`}>
                  <stat.icon className={`w-5 h-5 ${stat.iconColor}`} />
                </div>
              </div>
              <p className="text-2xl font-semibold text-foreground">{stat.value}</p>
              <p className="text-xs tracking-widest uppercase text-muted-foreground mt-1">{stat.label}</p>
            </button>
          );
        })}
      </div>
      )}

      {visibleSections.includes("search_bar") && (
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Quick search…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
        </div>
        <TableViewSettings
          columns={ALL_COLUMNS}
          visibleColumns={visibleColumns}
          onVisibleColumnsChange={setVisibleColumns}
          groupByOptions={GROUP_BY_OPTIONS}
          groupBy={groupBy}
          onGroupByChange={setGroupBy}
          sort={sort}
          onSortChange={setSort}
          columnWidths={columnWidths}
          onColumnWidthsChange={setColumnWidths}
          section="vendors"
        />
      </div>
      )}

      {activeFilterCount > 0 && (
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <span className="text-xs text-muted-foreground font-sans">Active filters:</span>
          {filters.vendor_type && (
            <span className="px-2 py-0.5 text-[10px] font-sans font-semibold tracking-widest uppercase bg-accent/10 text-accent border border-accent/20 rounded-full">
              Type: {filters.vendor_type}
            </span>
          )}
          {filters.category && (
            <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">
              Category: {filters.category}
            </span>
          )}
          {filters.name && (
            <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">
              Name: {filters.name}
            </span>
          )}
          <button onClick={() => setFilters({})} className="text-xs text-muted-foreground hover:text-foreground transition-colors underline">
            Clear all
          </button>
        </div>
      )}

      {visibleSections.includes("data_table") && (
      <>
      {loading ? (
        <p className="text-muted-foreground text-sm">Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="text-muted-foreground text-sm">No vendors found.</p>
      ) : groupedData ? (
        <div className="space-y-4">
          {groupedData.map(([groupLabel, groupVendors]) => {
            const isCollapsed = collapsedGroups.has(groupLabel);
            return (
              <div key={groupLabel}>
                <button
                  onClick={() => setCollapsedGroups(prev => {
                    const next = new Set(prev);
                    next.has(groupLabel) ? next.delete(groupLabel) : next.add(groupLabel);
                    return next;
                  })}
                  className="flex items-center gap-2 mb-2 group cursor-pointer"
                >
                  {isCollapsed ? <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
                  <span className="text-xs font-sans font-semibold tracking-widest uppercase text-accent">{groupLabel}</span>
                  <span className="text-xs text-muted-foreground">({groupVendors.length})</span>
                </button>
                {!isCollapsed && (
                  <div className="bg-background border border-border rounded-xl overflow-x-auto">
                    <table className="text-sm table-fixed" style={{ minWidth: "100%" }}>
                      {renderTableHeader(groupVendors)}
                      <tbody>{groupVendors.map(renderRow)}</tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-background border border-border rounded-xl overflow-x-auto">
          <table className="text-sm table-fixed" style={{ minWidth: "100%" }}>
            {renderTableHeader()}
            <tbody>{filtered.map(renderRow)}</tbody>
          </table>
        </div>
      )}
      </>
      )}

      <BulkActionBar
        selectedCount={selectedIds.size}
        totalCount={filtered.length}
        onSelectAll={() => setSelectedIds(new Set(filtered.map(v => v.id)))}
        onClearSelection={() => setSelectedIds(new Set())}
        selectedEmails={selectedEmails}
        selectedIds={Array.from(selectedIds)}
        tags={allTags.map(t => ({ id: t.id, name: t.name, color: t.color || "#6b7280" }))}
        tagConfig={{ table: "vendor_tags", fkColumn: "vendor_id" }}
        csvData={selectedVendors.map(v => ({
          "Name": v.name, "Category": v.category || "", "Email": v.email || "",
          "Phone": v.phone || "", "Address": v.address || "", "Type": v.vendor_type,
          "Rating": v.google_rating?.toString() || "", "Notes": v.notes || "",
        }))}
        csvFilename="vendors-export.csv"
        onTagsAdded={fetchVendors}
        userId={user?.id || ""}
        onEmailSent={fetchVendors}
        onDeleteSelected={bulkDelete}
      />

      {/* Add Vendor Dialog - Full Height */}
      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent>
          <DialogHeader><DialogTitle className="font-serif">Add Vendor</DialogTitle></DialogHeader>
          <form onSubmit={addVendor} className="space-y-4 flex-1">
            <Input placeholder="Name *" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="Latitude" type="number" step="any" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} />
              <Input placeholder="Longitude" type="number" step="any" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} />
            </div>
            {vendorCategories.length > 0 ? (
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {vendorCategories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.name}>
                      <span className="flex items-center gap-2">
                        <LucideIcon name={cat.icon} className="w-3.5 h-3.5" style={{ color: cat.color }} />
                        {cat.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            )}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Vendor Type</label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setForm({ ...form, vendor_type: "service" })} className={`flex-1 px-3 py-2 text-sm rounded-md border transition-colors ${form.vendor_type === "service" ? "bg-accent text-accent-foreground border-accent" : "bg-background text-muted-foreground border-border"}`}>
                  <HandHeart className="w-3.5 h-3.5 inline mr-1.5" />Service
                </button>
                <button type="button" onClick={() => setForm({ ...form, vendor_type: "location" })} className={`flex-1 px-3 py-2 text-sm rounded-md border transition-colors ${form.vendor_type === "location" ? "bg-accent text-accent-foreground border-accent" : "bg-background text-muted-foreground border-border"}`}>
                  <MapPin className="w-3.5 h-3.5 inline mr-1.5" />Location
                </button>
              </div>
            </div>
            <Input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Input placeholder="Website" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
            <Input placeholder="Hours (e.g. Mon-Fri 9am-5pm)" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} />
            <Input placeholder="Google Reviews Rating (e.g. 4.5)" type="number" step="0.1" min="0" max="5" value={form.google_rating} onChange={(e) => setForm({ ...form, google_rating: e.target.value })} />
            <div className="pt-2 border-t border-border">
              <label className="text-xs text-muted-foreground mb-1.5 block font-semibold tracking-wider uppercase">Social Handles</label>
              <div className="grid grid-cols-2 gap-2">
                <Input placeholder="Instagram" value={form.instagram} onChange={(e) => setForm({ ...form, instagram: e.target.value })} />
                <Input placeholder="Facebook" value={form.facebook} onChange={(e) => setForm({ ...form, facebook: e.target.value })} />
                <Input placeholder="X (Twitter)" value={form.x_handle} onChange={(e) => setForm({ ...form, x_handle: e.target.value })} />
                <Input placeholder="LinkedIn" value={form.linkedin} onChange={(e) => setForm({ ...form, linkedin: e.target.value })} />
                <Input placeholder="TikTok" value={form.tiktok} onChange={(e) => setForm({ ...form, tiktok: e.target.value })} />
              </div>
            </div>
            <Textarea placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={3} />
            <Button type="submit" disabled={saving} className="w-full">{saving ? "Saving…" : "Add Vendor"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <CsvImportDialog
        open={showImport}
        onOpenChange={setShowImport}
        onImported={fetchVendors}
        table="vendors"
        title="Import Vendors from CSV"
        instructions={[
          "Rating accepts numbers from 0 to 5 (e.g. 4.5).",
          "Lead Source and Primary Contact are saved on the vendor record.",
        ]}
        exampleCsv={{
          filename: "vendors-template.csv",
          headers: ["Vendor Name","Category","Tags","Rating","Lead Source","Primary Contact","Email","Phone","Address"],
          rows: [
            ["Ace of Events","Event Planners","Corporate, Premium","5","Referral","Ani","ani@aceofevents.com","555-0123",""],
            ["Bright Event Rentals","Rentals","Furniture, Linens","5","Trade Show","John Doe","jdoe@brightrentals.com","555-1111","101 Rental Road"],
            ["Creative Cakes","Bakery","Dessert","5","Instagram","Betty Baker","betty@creativecakes.com","555-4444","303 Sugar Lane"],
          ],
        }}
        fieldMappings={[
          { dbColumn: "name", label: "Name", required: true, aliases: ["Vendor Name", "Company", "Business Name"] },
          { dbColumn: "primary_contact", label: "Primary Contact", aliases: ["Contact", "Contact Name"] },
          { dbColumn: "email", label: "Email" },
          { dbColumn: "phone", label: "Phone" },
          { dbColumn: "category", label: "Category" },
          { dbColumn: "lead_source", label: "Lead Source", aliases: ["Source"] },
          { dbColumn: "google_rating", label: "Rating", aliases: ["Stars", "Score"] },
          { dbColumn: "website", label: "Website" },
          { dbColumn: "address", label: "Address" },
          { dbColumn: "hours", label: "Hours" },
          { dbColumn: "notes", label: "Notes" },
        ]}
        tagConfig={{
          tagTable: "tags",
          junctionTable: "vendor_tags",
          fkColumn: "vendor_id",
          createExtras: async () => {
            const { data } = await supabase.rpc("get_user_org_id");
            return { org_id: data as string, color: "#6b7280" };
          },
        }}
      />
      <FilterSidebar
        open={showFilters}
        onOpenChange={setShowFilters}
        section="vendors"
        fields={filterFields}
        filters={filters}
        onFiltersChange={setFilters}
        matchingCount={filtered.length}
      />
      </>}
    </div>
  );
};

export default AdminVendors;
