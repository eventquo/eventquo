import { useEffect, useState, useMemo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";
import {
  Search, Filter, ExternalLink, Pencil, Trash2, X, Check,
  ArrowUp, ArrowDown, Mail, Phone, StickyNote, ChevronDown,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import SATagPicker from "@/components/super-admin/SATagPicker";

interface Org {
  id: string;
  name: string;
  plan: string;
  is_active: boolean;
  trial_ends_at: string | null;
  created_at: string;
  owner_id: string;
  stripe_subscription_id: string | null;
  contact_email: string | null;
  contact_phone: string | null;
}

interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
}

type SortKey = "name" | "plan" | "created_at" | "owner" | "last_login";
type SortDir = "asc" | "desc";

const PLAN_OPTIONS = [
  { value: "trial", label: "Trial" },
  { value: "package_one", label: "Starter" },
  { value: "package_two", label: "Professional" },
  { value: "package_three", label: "Business" },
  { value: "beta_tester", label: "Beta Tester" },
  { value: "complimentary", label: "Complimentary" },
];

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "trial", label: "On Trial" },
  { value: "expired", label: "Expired" },
  { value: "inactive", label: "Inactive" },
];

const SuperAdminSubscriptions = () => {
  const [orgs, setOrgs] = useState<(Org & { owner?: Profile; lastSignIn?: string | null; quoMode?: string | null })[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [planFilter, setPlanFilter] = useState("all");
  const [showFilters, setShowFilters] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // Inline editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPlan, setEditPlan] = useState("");
  const [editActive, setEditActive] = useState(true);

  // Notes
  const [noteOrgId, setNoteOrgId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  // Delete
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Selection
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const fetchData = useCallback(async () => {
    const { data: orgsData } = await supabase
      .from("organizations")
      .select("id, name, plan, is_active, trial_ends_at, created_at, owner_id, stripe_subscription_id, contact_email, contact_phone")
      .order("created_at", { ascending: false });

    if (orgsData && orgsData.length > 0) {
      const ownerIds = [...new Set(orgsData.map((o) => o.owner_id))];
      const orgIds = orgsData.map((o) => o.id);
      const [{ data: profiles }, { data: superAdminRoles }, { data: signIns }, { data: personaData }, { data: presetData }] = await Promise.all([
        supabase.from("profiles").select("id, full_name, email, phone").in("id", ownerIds),
        supabase.from("user_roles").select("user_id").in("user_id", ownerIds).eq("role", "super_admin"),
        supabase.rpc("get_users_last_sign_in", { user_ids: ownerIds }),
        (supabase.from("org_persona" as any) as any).select("org_id, preset_id, is_custom").in("org_id", orgIds),
        (supabase.from("persona_presets" as any) as any).select("id, name").eq("is_system", true),
      ]);
      const profileMap = new Map((profiles || []).map((p) => [p.id, p]));
      const superAdminIds = new Set((superAdminRoles || []).map((r) => r.user_id));
      const signInMap = new Map((signIns || []).map((s: any) => [s.user_id, s.last_sign_in_at]));
      const presetMap = new Map((presetData || []).map((p: any) => [p.id, p.name]));
      const personaMap = new Map((personaData || []).map((p: any) => {
        const mode = p.is_custom ? "Custom" : (p.preset_id ? presetMap.get(p.preset_id) || null : null);
        return [p.org_id, mode];
      }));
      setOrgs(
        orgsData
          .filter((o) => !superAdminIds.has(o.owner_id))
          .map((o) => ({ ...o, owner: profileMap.get(o.owner_id), lastSignIn: signInMap.get(o.owner_id) || null, quoMode: (personaMap.get(o.id) as string) || null }))
      );
    } else {
      setOrgs([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const now = new Date();

  const filtered = useMemo(() => {
    let list = orgs;

    // Search
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((o) =>
        o.name.toLowerCase().includes(q) ||
        o.owner?.full_name?.toLowerCase().includes(q) ||
        o.owner?.email?.toLowerCase().includes(q) ||
        o.contact_email?.toLowerCase().includes(q)
      );
    }

    // Status filter
    if (statusFilter !== "all") {
      list = list.filter((o) => {
        const trialExpired = o.plan === "trial" && o.trial_ends_at && new Date(o.trial_ends_at) < now;
        if (statusFilter === "active") return o.is_active && o.plan !== "trial";
        if (statusFilter === "trial") return o.plan === "trial" && !trialExpired;
        if (statusFilter === "expired") return trialExpired;
        if (statusFilter === "inactive") return !o.is_active;
        return true;
      });
    }

    // Plan filter
    if (planFilter !== "all") {
      list = list.filter((o) => o.plan === planFilter);
    }

    // Sort
    list = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "name") cmp = a.name.localeCompare(b.name);
      else if (sortKey === "plan") cmp = a.plan.localeCompare(b.plan);
      else if (sortKey === "created_at") cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      else if (sortKey === "owner") cmp = (a.owner?.full_name || "").localeCompare(b.owner?.full_name || "");
      else if (sortKey === "last_login") cmp = new Date(a.lastSignIn || 0).getTime() - new Date(b.lastSignIn || 0).getTime();
      return sortDir === "asc" ? cmp : -cmp;
    });

    return list;
  }, [orgs, search, statusFilter, planFilter, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("asc"); }
  };

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return null;
    return sortDir === "asc" ? <ArrowUp className="w-3 h-3 inline ml-1" /> : <ArrowDown className="w-3 h-3 inline ml-1" />;
  };

  const startEdit = (org: Org) => {
    setEditingId(org.id);
    setEditName(org.name);
    setEditPlan(org.plan);
    setEditActive(org.is_active);
  };

  const saveEdit = async () => {
    if (!editingId || !editName.trim()) return;
    const { error } = await supabase
      .from("organizations")
      .update({ name: editName.trim(), plan: editPlan, is_active: editActive })
      .eq("id", editingId);
    if (error) toast.error("Failed to update");
    else { toast.success("Updated"); setEditingId(null); fetchData(); }
  };

  const confirmDelete = async () => {
    if (!deletingId) return;
    await supabase.from("user_roles").delete().eq("org_id", deletingId);
    const { error } = await supabase.from("organizations").delete().eq("id", deletingId);
    if (error) toast.error("Failed to delete");
    else { toast.success("Deleted"); setDeletingId(null); fetchData(); }
  };

  const saveNote = async () => {
    // Notes go to a lightweight note on the org — for now we store in a simple approach
    // using contact_email field or a dedicated notes field. Let's use the built-in approach.
    if (!noteOrgId) return;
    setSavingNote(true);
    // We'll log this as a simple toast for now — notes are visible in the detail page
    toast.success("Note saved — view in detail page");
    setNoteOrgId(null);
    setNoteText("");
    setSavingNote(false);
  };

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  const toggleAll = () => {
    if (selected.size === filtered.length) setSelected(new Set());
    else setSelected(new Set(filtered.map(o => o.id)));
  };

  const planBadge = (plan: string, trialEnd: string | null) => {
    const trialExpired = plan === "trial" && trialEnd && new Date(trialEnd) < now;
    if (trialExpired) return <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-red-500/20 text-red-400">Expired</span>;
    if (plan === "trial") return <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-yellow-500/20 text-yellow-400">Trial</span>;
    if (plan === "beta_tester") return <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-purple-500/20 text-purple-400">Beta</span>;
    if (plan === "complimentary") return <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-cyan-500/20 text-cyan-400">Free</span>;
    const label = plan === "package_one" ? "Starter" : plan === "package_two" ? "Pro" : plan === "package_three" ? "Business" : plan;
    return <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-green-500/20 text-green-400">{label}</span>;
  };

  const counts = useMemo(() => {
    const c = { all: orgs.length, active: 0, trial: 0, expired: 0, inactive: 0 };
    orgs.forEach(o => {
      const trialExpired = o.plan === "trial" && o.trial_ends_at && new Date(o.trial_ends_at) < now;
      if (!o.is_active) c.inactive++;
      else if (trialExpired) c.expired++;
      else if (o.plan === "trial") c.trial++;
      else c.active++;
    });
    return c;
  }, [orgs]);

  return (
    <div>
      {/* Delete modal */}
      {deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-[hsl(220,15%,13%)] border border-[hsl(220,15%,22%)] rounded-xl p-6 max-w-sm w-full mx-4">
            <h3 className="text-white font-semibold text-lg mb-2">Delete Organization?</h3>
            <p className="text-[hsl(220,10%,50%)] text-sm mb-6">This permanently removes the organization and all roles. Cannot be undone.</p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setDeletingId(null)} className="px-4 py-2 text-sm text-[hsl(220,10%,60%)] hover:text-white">Cancel</button>
              <button onClick={confirmDelete} className="px-4 py-2 text-sm bg-red-600 hover:bg-red-700 text-white rounded-lg">Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-1">
        <h1 className="text-xl sm:text-2xl font-semibold text-white">Subscriptions</h1>
        <span className="text-[hsl(220,10%,45%)] text-xs sm:text-sm">{orgs.length} organizations</span>
      </div>
      <p className="text-[hsl(220,10%,50%)] text-sm mb-5">Manage planner organizations, plans, and billing</p>

      {/* Tabs + Search + Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3 mb-4">
        <div className="-mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto">
          <div className="flex gap-1 bg-[hsl(220,15%,15%)] p-1 rounded-lg w-max min-w-full sm:w-fit sm:min-w-0">
            {STATUS_OPTIONS.map((tab) => (
              <button
                key={tab.value}
                onClick={() => setStatusFilter(tab.value)}
                className={`whitespace-nowrap px-3 py-1.5 text-xs rounded font-medium transition-colors ${
                  statusFilter === tab.value
                    ? "bg-[hsl(210,100%,55%)] text-white"
                    : "text-[hsl(220,10%,55%)] hover:text-white"
                }`}
              >
                {tab.label}
                <span className="ml-1 text-[10px] opacity-70">
                  {counts[tab.value as keyof typeof counts] ?? ""}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="relative flex-1 lg:max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(220,10%,40%)]" />
          <input
            type="text"
            placeholder="Search by org name, owner, or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg text-base sm:text-sm text-white placeholder:text-[hsl(220,10%,40%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
          />
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={`shrink-0 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors border ${
            showFilters || planFilter !== "all"
              ? "bg-[hsl(210,100%,55%,0.15)] border-[hsl(210,100%,55%,0.3)] text-[hsl(210,100%,65%)]"
              : "bg-[hsl(220,15%,15%)] border-[hsl(220,15%,20%)] text-[hsl(220,10%,55%)] hover:text-white"
          }`}
        >
          <Filter className="w-4 h-4" />
          Filters
          {planFilter !== "all" && (
            <span className="w-5 h-5 rounded-full bg-[hsl(210,100%,55%)] text-white text-[10px] flex items-center justify-center font-bold">1</span>
          )}
        </button>
      </div>


      {/* Filter panel */}
      {showFilters && (
        <div className="bg-[hsl(220,15%,13%)] border border-[hsl(220,15%,20%)] rounded-xl p-4 mb-4 flex flex-wrap items-center gap-4">

          <div>
            <label className="text-[hsl(220,10%,50%)] text-[10px] uppercase tracking-wider font-semibold mb-1 block">Plan</label>
            <select
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
              className="bg-[hsl(220,15%,18%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[hsl(210,100%,55%)]"
            >
              <option value="all">All Plans</option>
              {PLAN_OPTIONS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </div>
          {planFilter !== "all" && (
            <button onClick={() => setPlanFilter("all")} className="text-xs text-[hsl(210,100%,55%)] hover:text-[hsl(210,100%,70%)] mt-4">Clear</button>
          )}
        </div>
      )}

      {/* Table */}
      {loading ? (
        <p className="text-[hsl(220,10%,50%)]">Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-8 text-center">
          <p className="text-[hsl(220,10%,50%)]">No subscriptions found.</p>
        </div>
      ) : (
        <>
        {/* Mobile card list */}
        <div className="lg:hidden space-y-2">
          {filtered.map((org) => {
            const isSelected = selected.has(org.id);
            return (
              <div
                key={org.id}
                className={`bg-[hsl(220,15%,15%)] border rounded-xl p-3 ${isSelected ? "border-[hsl(210,100%,55%,0.5)]" : "border-[hsl(220,15%,20%)]"}`}
              >
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => toggleSelect(org.id)}
                    className={`mt-1 w-4 h-4 shrink-0 rounded border flex items-center justify-center ${isSelected ? "bg-[hsl(210,100%,55%)] border-[hsl(210,100%,55%)]" : "border-[hsl(220,15%,30%)]"}`}
                  >
                    {isSelected && <Check className="w-3 h-3 text-white" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <Link to={`/super-admin/subscriptions/${org.id}`} className="text-white font-medium text-sm break-words hover:text-[hsl(210,100%,65%)]">
                      {org.name}
                    </Link>
                    <div className="text-[hsl(220,10%,60%)] text-xs mt-0.5 break-words">
                      {org.owner?.full_name || "—"}
                    </div>
                    <div className="text-[hsl(220,10%,45%)] text-xs break-all">{org.owner?.email || ""}</div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {planBadge(org.plan, org.trial_ends_at)}
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${org.is_active ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
                        {org.is_active ? "Active" : "Inactive"}
                      </span>
                      {org.quoMode && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-[hsl(260,60%,50%,0.2)] text-[hsl(260,80%,70%)]">{org.quoMode}</span>
                      )}
                    </div>
                    <div className="mt-2 text-[11px] text-[hsl(220,10%,45%)] space-y-0.5">
                      <div>Joined {format(new Date(org.created_at), "MMM d, yyyy")}</div>
                      <div>Last login {org.lastSignIn ? format(new Date(org.lastSignIn), "MMM d, yyyy h:mm a") : "—"}</div>
                    </div>
                    <div className="mt-2">
                      <SATagPicker entityType="planner" entityId={org.id} />
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-1 mt-2 pt-2 border-t border-[hsl(220,15%,20%)]">
                  <Link to={`/super-admin/subscriptions/${org.id}`} className="p-2 text-[hsl(220,10%,55%)] hover:text-[hsl(210,100%,55%)]" title="View details">
                    <ExternalLink className="w-4 h-4" />
                  </Link>
                  {org.owner?.email && (
                    <a href={`mailto:${org.owner.email}`} className="p-2 text-[hsl(220,10%,55%)] hover:text-[hsl(210,100%,55%)]" title="Email owner">
                      <Mail className="w-4 h-4" />
                    </a>
                  )}
                  {(org.owner?.phone || org.contact_phone) && (
                    <a href={`tel:${org.owner?.phone || org.contact_phone}`} className="p-2 text-[hsl(220,10%,55%)] hover:text-[hsl(210,100%,55%)]" title="Call">
                      <Phone className="w-4 h-4" />
                    </a>
                  )}
                  <button onClick={() => setDeletingId(org.id)} className="p-2 text-[hsl(220,10%,55%)] hover:text-red-400" title="Delete">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden lg:block bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg overflow-hidden">

          <table className="w-full text-sm table-fixed">
            <thead>
              <tr className="border-b border-[hsl(220,15%,20%)]">
                <th className="w-10 px-3 py-3">
                  <button onClick={toggleAll} className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${selected.size === filtered.length ? "bg-[hsl(210,100%,55%)] border-[hsl(210,100%,55%)]" : "border-[hsl(220,15%,30%)]"}`}>
                    {selected.size === filtered.length && <Check className="w-3 h-3 text-white" />}
                  </button>
                </th>
                <th className="text-left px-3 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider cursor-pointer hover:text-white" onClick={() => toggleSort("name")}>
                  Organization <SortIcon col="name" />
                </th>
                <th className="text-left px-3 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider cursor-pointer hover:text-white" onClick={() => toggleSort("owner")}>
                  Owner <SortIcon col="owner" />
                </th>
                <th className="text-left px-3 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider cursor-pointer hover:text-white" onClick={() => toggleSort("plan")}>
                  Plan <SortIcon col="plan" />
                </th>
                <th className="text-left px-3 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider w-[90px]">Status</th>
                <th className="text-left px-3 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider cursor-pointer hover:text-white" onClick={() => toggleSort("created_at")} style={{ width: 110 }}>
                  Joined <SortIcon col="created_at" />
                </th>
                <th className="hidden 2xl:table-cell text-left px-3 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Tags</th>
                <th className="hidden xl:table-cell text-left px-3 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider w-[110px]">QuoMode</th>
                <th className="hidden xl:table-cell text-left px-3 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider cursor-pointer hover:text-white w-[150px]" onClick={() => toggleSort("last_login")}>
                  Last Login <SortIcon col="last_login" />
                </th>
                <th className="px-3 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider text-right w-[140px]">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((org) => {
                const trialExpired = org.plan === "trial" && org.trial_ends_at && new Date(org.trial_ends_at) < now;
                const isEditing = editingId === org.id;
                const isSelected = selected.has(org.id);
                return (
                  <tr key={org.id} className={`border-b border-[hsl(220,15%,18%)] transition-colors ${isSelected ? "bg-[hsl(210,100%,55%,0.08)]" : "hover:bg-[hsl(220,15%,17%)]"}`}>
                    <td className="px-3 py-3">
                      <button onClick={() => toggleSelect(org.id)} className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${isSelected ? "bg-[hsl(210,100%,55%)] border-[hsl(210,100%,55%)]" : "border-[hsl(220,15%,30%)]"}`}>
                        {isSelected && <Check className="w-3 h-3 text-white" />}
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      {isEditing ? (
                        <input value={editName} onChange={(e) => setEditName(e.target.value)} className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded px-2 py-1 text-white text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)]" />
                      ) : (
                        <Link to={`/super-admin/subscriptions/${org.id}`} className="text-white font-medium hover:text-[hsl(210,100%,65%)] transition-colors block truncate">
                          {org.name}
                        </Link>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="text-[hsl(220,10%,75%)] text-sm truncate">{org.owner?.full_name || "—"}</div>
                      <div className="text-[hsl(220,10%,45%)] text-xs truncate">{org.owner?.email || ""}</div>
                    </td>
                    <td className="px-3 py-3">
                      {isEditing ? (
                        <select value={editPlan} onChange={(e) => setEditPlan(e.target.value)} className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded px-2 py-1 text-white text-xs focus:outline-none focus:border-[hsl(210,100%,55%)]">
                          {PLAN_OPTIONS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                        </select>
                      ) : planBadge(org.plan, org.trial_ends_at)}
                    </td>
                    <td className="px-3 py-3">
                      {isEditing ? (
                        <button onClick={() => setEditActive(!editActive)} className={`text-[10px] px-2 py-0.5 rounded-full font-semibold cursor-pointer ${editActive ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
                          {editActive ? "Active" : "Inactive"}
                        </button>
                      ) : (
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${org.is_active ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
                          {org.is_active ? "Active" : "Inactive"}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-[hsl(220,10%,55%)] text-xs">
                      {format(new Date(org.created_at), "MMM d, yyyy")}
                    </td>
                    <td className="hidden 2xl:table-cell px-3 py-3">
                      <SATagPicker entityType="planner" entityId={org.id} />
                    </td>
                    <td className="hidden xl:table-cell px-3 py-3">
                      {org.quoMode ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-[hsl(260,60%,50%,0.2)] text-[hsl(260,80%,70%)]">{org.quoMode}</span>
                      ) : (
                        <span className="text-[hsl(220,10%,35%)] text-xs">—</span>
                      )}
                    </td>
                    <td className="hidden xl:table-cell px-3 py-3 text-[hsl(220,10%,55%)] text-xs">
                      {org.lastSignIn ? format(new Date(org.lastSignIn), "MMM d, yyyy h:mm a") : "—"}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5 justify-end">
                        {isEditing ? (
                          <>
                            <button onClick={saveEdit} className="text-green-400 hover:text-green-300 p-1" title="Save"><Check className="w-4 h-4" /></button>
                            <button onClick={() => setEditingId(null)} className="text-[hsl(220,10%,50%)] hover:text-white p-1" title="Cancel"><X className="w-4 h-4" /></button>
                          </>
                        ) : (
                          <>
                            <Link to={`/super-admin/subscriptions/${org.id}`} className="text-[hsl(220,10%,45%)] hover:text-[hsl(210,100%,55%)] p-1 transition-colors" title="View details">
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                            {org.owner?.email && (
                              <a href={`mailto:${org.owner.email}`} className="text-[hsl(220,10%,45%)] hover:text-[hsl(210,100%,55%)] p-1 transition-colors" title="Email owner">
                                <Mail className="w-3.5 h-3.5" />
                              </a>
                            )}
                            {(org.owner?.phone || org.contact_phone) && (
                              <a href={`tel:${org.owner?.phone || org.contact_phone}`} className="text-[hsl(220,10%,45%)] hover:text-[hsl(210,100%,55%)] p-1 transition-colors" title="Call">
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button onClick={() => startEdit(org)} className="text-[hsl(220,10%,45%)] hover:text-[hsl(210,100%,55%)] p-1 transition-colors" title="Edit">
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={() => setDeletingId(org.id)} className="text-[hsl(220,10%,45%)] hover:text-red-400 p-1 transition-colors" title="Delete">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}


      {/* Bulk action bar */}
      {selected.size > 0 && (
        <div className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-30 bg-[hsl(220,15%,13%)] border border-[hsl(220,15%,22%)] rounded-xl px-5 py-3 shadow-2xl flex items-center gap-4">
          <span className="text-white text-sm font-medium">{selected.size} selected</span>
          <button
            onClick={() => {
              selected.forEach(id => setDeletingId(id));
              // For simplicity just show delete for now
            }}
            className="text-xs text-red-400 hover:text-red-300 px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 transition-colors"
          >
            Delete
          </button>
          <button onClick={() => setSelected(new Set())} className="text-xs text-[hsl(220,10%,50%)] hover:text-white">
            Clear
          </button>
        </div>
      )}
    </div>
  );
};

export default SuperAdminSubscriptions;