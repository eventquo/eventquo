import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";
import { Search, ExternalLink, Pencil, Trash2, X, Check } from "lucide-react";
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
}

interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
}

const SuperAdminPlanners = () => {
  const [orgs, setOrgs] = useState<(Org & { owner?: Profile })[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPlan, setEditPlan] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchData = async () => {
    const { data: orgsData } = await supabase
      .from("organizations")
      .select("*")
      .order("created_at", { ascending: false });

    if (orgsData && orgsData.length > 0) {
      const ownerIds = [...new Set(orgsData.map((o) => o.owner_id))];
      
      // Fetch profiles and super admin roles in parallel
      const [{ data: profiles }, { data: superAdminRoles }] = await Promise.all([
        supabase.from("profiles").select("id, full_name, email").in("id", ownerIds),
        supabase.from("user_roles").select("user_id").in("user_id", ownerIds).eq("role", "super_admin"),
      ]);

      const profileMap = new Map((profiles || []).map((p) => [p.id, p]));
      const superAdminIds = new Set((superAdminRoles || []).map((r) => r.user_id));
      
      // Filter out organizations owned by super admins
      setOrgs(
        orgsData
          .filter((o) => !superAdminIds.has(o.owner_id))
          .map((o) => ({ ...o, owner: profileMap.get(o.owner_id) }))
      );
    } else {
      setOrgs([]);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const startEdit = (org: Org) => {
    setEditingId(org.id);
    setEditName(org.name);
    setEditPlan(org.plan);
    setEditActive(org.is_active);
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const saveEdit = async () => {
    if (!editingId || !editName.trim()) return;
    const cancelingNow = editPlan === "canceled";
    const { error } = await supabase
      .from("organizations")
      .update(
        cancelingNow
          ? { name: editName.trim() } // plan/is_active handled by the cancel flow below
          : { name: editName.trim(), plan: editPlan, is_active: editActive }
      )
      .eq("id", editingId);

    if (error) {
      toast.error("Failed to update: " + error.message);
      return;
    }

    if (cancelingNow) {
      // Deactivate + mark the CRM contact as Lost
      const { error: fnErr } = await supabase.functions.invoke("sync-canceled-accounts", {
        body: { org_id: editingId, force: true },
      });
      if (fnErr) toast.error("Saved, but CRM update failed: " + fnErr.message);
      else toast.success("Planner canceled and contact marked Lost");
    } else {
      toast.success("Planner updated");
    }

    setEditingId(null);
    fetchData();
  };

  const confirmDelete = async () => {
    if (!deletingId) return;
    // Delete org roles, then org
    const { error: rolesErr } = await supabase.from("user_roles").delete().eq("org_id", deletingId);
    if (rolesErr) {
      toast.error("Failed to remove roles: " + rolesErr.message);
      return;
    }
    const { error } = await supabase.from("organizations").delete().eq("id", deletingId);
    if (error) {
      toast.error("Failed to delete: " + error.message);
    } else {
      toast.success("Planner deleted");
      setDeletingId(null);
      fetchData();
    }
  };

  const filtered = orgs.filter((o) => {
    const q = search.toLowerCase();
    return (
      o.name.toLowerCase().includes(q) ||
      o.owner?.full_name?.toLowerCase().includes(q) ||
      o.owner?.email?.toLowerCase().includes(q)
    );
  });

  const planBadge = (plan: string, trialEnd: string | null) => {
    if (plan === "canceled") {
      return (
        <span className="text-xs px-2 py-0.5 rounded font-semibold bg-[hsl(220,10%,30%)] text-[hsl(220,10%,75%)]">
          Canceled
        </span>
      );
    }
    if (plan === "trial") {
      const expired = trialEnd && new Date(trialEnd) < new Date();
      return (
        <span className={`text-xs px-2 py-0.5 rounded font-semibold ${expired ? "bg-red-500/20 text-red-400" : "bg-yellow-500/20 text-yellow-400"}`}>
          {expired ? "Trial Expired" : "Trial"}
        </span>
      );
    }
    if (plan === "beta_tester") {
      return (
        <span className="text-xs px-2 py-0.5 rounded font-semibold bg-purple-500/20 text-purple-400">
          Beta Tester
        </span>
      );
    }
    return (
      <span className="text-xs px-2 py-0.5 rounded font-semibold bg-green-500/20 text-green-400">
        {plan}
      </span>
    );
  };

  return (
    <div>
      {/* Delete confirmation modal */}
      {deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-[hsl(220,15%,13%)] border border-[hsl(220,15%,22%)] rounded-xl p-6 max-w-sm w-full mx-4">
            <h3 className="text-white font-semibold text-lg mb-2">Delete Planner?</h3>
            <p className="text-[hsl(220,10%,50%)] text-sm mb-6">
              This will permanently delete the organization and remove all associated roles. This action cannot be undone.
            </p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setDeletingId(null)} className="px-4 py-2 text-sm text-[hsl(220,10%,60%)] hover:text-white transition-colors">
                Cancel
              </button>
              <button onClick={confirmDelete} className="px-4 py-2 text-sm bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-white">Planners</h1>
          <p className="text-[hsl(220,10%,50%)] text-sm">Manage registered event planners</p>
        </div>
      </div>

      <div className="relative mb-4 sm:max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(220,10%,40%)]" />
        <input
          type="text"
          placeholder="Search planners…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg text-base sm:text-sm text-white placeholder:text-[hsl(220,10%,40%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
        />
      </div>

      {loading ? (
        <p className="text-[hsl(220,10%,50%)]">Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-8 text-center">
          <p className="text-[hsl(220,10%,50%)]">No planners found.</p>
        </div>
      ) : (
        <>
        {/* Mobile card list */}
        <div className="lg:hidden space-y-2">
          {filtered.map((org) => (
            <div key={org.id} className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-white font-medium text-sm break-words">{org.name}</div>
                  <div className="text-[hsl(220,10%,60%)] text-xs mt-0.5 break-words">{org.owner?.full_name || "—"}</div>
                  <div className="text-[hsl(220,10%,45%)] text-xs break-all">{org.owner?.email || ""}</div>
                </div>
                <Link to={`/super-admin/planners/${org.id}`} className="p-2 -m-1 text-[hsl(210,100%,55%)]" title="View details">
                  <ExternalLink className="w-4 h-4" />
                </Link>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {planBadge(org.plan, org.trial_ends_at)}
                <span className={`text-xs px-2 py-0.5 rounded font-semibold ${org.is_active ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
                  {org.is_active ? "Active" : "Inactive"}
                </span>
                <span className="text-[11px] text-[hsl(220,10%,45%)]">Joined {format(new Date(org.created_at), "MMM d, yyyy")}</span>
              </div>
              <div className="mt-2"><SATagPicker entityType="planner" entityId={org.id} /></div>
              <div className="flex items-center justify-end gap-1 mt-2 pt-2 border-t border-[hsl(220,15%,20%)]">
                <button onClick={() => startEdit(org)} className="p-2 text-[hsl(220,10%,55%)] hover:text-[hsl(210,100%,55%)]" title="Edit">
                  <Pencil className="w-4 h-4" />
                </button>
                <button onClick={() => setDeletingId(org.id)} className="p-2 text-[hsl(220,10%,55%)] hover:text-red-400" title="Delete">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden lg:block bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg overflow-x-auto">
           <table className="w-full text-sm min-w-[800px]">
            <thead>
              <tr className="border-b border-[hsl(220,15%,20%)]">
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Organization</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Owner</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Plan</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Joined</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Status</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Tags</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((org) => (
                <tr key={org.id} className="border-b border-[hsl(220,15%,18%)] hover:bg-[hsl(220,15%,17%)] transition-colors">
                  <td className="px-4 py-3">
                    {editingId === org.id ? (
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded px-2 py-1 text-white text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)]"
                      />
                    ) : (
                      <span className="text-white font-medium">{org.name}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-[hsl(220,10%,75%)]">{org.owner?.full_name || "—"}</div>
                    <div className="text-[hsl(220,10%,45%)] text-xs">{org.owner?.email || ""}</div>
                  </td>
                  <td className="px-4 py-3">
                    {editingId === org.id ? (
                      <select
                        value={editPlan}
                        onChange={(e) => setEditPlan(e.target.value)}
                        className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded px-2 py-1 text-white text-sm focus:outline-none focus:border-[hsl(210,100%,55%)]"
                      >
                        <option value="trial">Trial</option>
                        <option value="package_one">Starter</option>
                        <option value="package_two">Professional</option>
                        <option value="package_three">Business</option>
                        <option value="beta_tester">Beta Tester</option>
                        <option value="complimentary">Complimentary</option>
                        <option value="canceled">Canceled</option>
                      </select>
                    ) : (
                      planBadge(org.plan, org.trial_ends_at)
                    )}
                  </td>
                  <td className="px-4 py-3 text-[hsl(220,10%,55%)]">
                    {format(new Date(org.created_at), "MMM d, yyyy")}
                  </td>
                  <td className="px-4 py-3">
                    {editingId === org.id ? (
                      <button
                        onClick={() => setEditActive(!editActive)}
                        className={`text-xs px-2 py-0.5 rounded font-semibold cursor-pointer ${editActive ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}
                      >
                        {editActive ? "Active" : "Inactive"}
                      </button>
                    ) : (
                      <span className={`text-xs px-2 py-0.5 rounded font-semibold ${org.is_active ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
                        {org.is_active ? "Active" : "Inactive"}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <SATagPicker entityType="planner" entityId={org.id} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {editingId === org.id ? (
                        <>
                          <button onClick={saveEdit} className="text-green-400 hover:text-green-300 transition-colors" title="Save">
                            <Check className="w-4 h-4" />
                          </button>
                          <button onClick={cancelEdit} className="text-[hsl(220,10%,50%)] hover:text-white transition-colors" title="Cancel">
                            <X className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <Link
                            to={`/super-admin/planners/${org.id}`}
                            className="text-[hsl(210,100%,55%)] hover:text-[hsl(210,100%,70%)] transition-colors"
                            title="View details"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </Link>
                          <button
                            onClick={() => startEdit(org)}
                            className="text-[hsl(220,10%,45%)] hover:text-[hsl(210,100%,55%)] transition-colors"
                            title="Edit"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeletingId(org.id)}
                            className="text-[hsl(220,10%,45%)] hover:text-red-400 transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
};

export default SuperAdminPlanners;
