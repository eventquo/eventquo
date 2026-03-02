import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Search, Pencil, Trash2, Check, X } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

interface Lead {
  id: string;
  full_name: string | null;
  email: string | null;
  created_at: string;
  hasOrg: boolean;
}

const SuperAdminLeads = () => {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchLeads = async () => {
    const [profilesRes, rolesRes] = await Promise.all([
      supabase.from("profiles").select("id, full_name, email, created_at").order("created_at", { ascending: false }),
      supabase.from("user_roles").select("user_id").eq("role", "admin"),
    ]);

    const adminUserIds = new Set((rolesRes.data || []).map((r) => r.user_id));
    const allProfiles = profilesRes.data || [];

    setLeads(
      allProfiles.map((p) => ({
        id: p.id,
        full_name: p.full_name,
        email: p.email,
        created_at: p.created_at,
        hasOrg: adminUserIds.has(p.id),
      }))
    );
    setLoading(false);
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  const startEdit = (lead: Lead) => {
    setEditingId(lead.id);
    setEditName(lead.full_name || "");
    setEditEmail(lead.email || "");
  };

  const cancelEdit = () => setEditingId(null);

  const saveEdit = async () => {
    if (!editingId) return;
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: editName.trim() || null, email: editEmail.trim() || null })
      .eq("id", editingId);

    if (error) {
      toast.error("Failed to update: " + error.message);
    } else {
      toast.success("Lead updated");
      setEditingId(null);
      fetchLeads();
    }
  };

  const confirmDelete = async () => {
    if (!deletingId) return;
    // Remove roles, then profile
    await supabase.from("user_roles").delete().eq("user_id", deletingId);
    const { error } = await supabase.from("profiles").delete().eq("id", deletingId);
    if (error) {
      toast.error("Failed to delete: " + error.message);
    } else {
      toast.success("Lead deleted");
      setDeletingId(null);
      fetchLeads();
    }
  };

  const filtered = leads.filter((l) => {
    const q = search.toLowerCase();
    return (
      l.full_name?.toLowerCase().includes(q) ||
      l.email?.toLowerCase().includes(q)
    );
  });

  const inquiries = filtered.filter((l) => !l.hasOrg);
  const converted = filtered.filter((l) => l.hasOrg);

  const renderTable = (items: Lead[], label: string, colorClass: string) => (
    <div>
      <h2 className={`text-xs uppercase tracking-wider ${colorClass} font-semibold mb-3`}>
        {label} ({items.length})
      </h2>
      {items.length === 0 ? (
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-6 text-center">
          <p className="text-[hsl(220,10%,50%)]">No {label.toLowerCase()} found.</p>
        </div>
      ) : (
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[hsl(220,15%,20%)]">
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Name</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Email</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Signed Up</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {items.map((l) => (
                <tr key={l.id} className="border-b border-[hsl(220,15%,18%)] hover:bg-[hsl(220,15%,17%)]">
                  <td className="px-4 py-3">
                    {editingId === l.id ? (
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Full name"
                        className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded px-2 py-1 text-white text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)]"
                      />
                    ) : (
                      <span className="text-white">{l.full_name || "—"}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {editingId === l.id ? (
                      <input
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        placeholder="Email"
                        className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded px-2 py-1 text-[hsl(220,10%,60%)] text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)]"
                      />
                    ) : (
                      <span className="text-[hsl(220,10%,60%)]">{l.email || "—"}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[hsl(220,10%,55%)]">{format(new Date(l.created_at), "MMM d, yyyy")}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {editingId === l.id ? (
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
                          <button onClick={() => startEdit(l)} className="text-[hsl(220,10%,45%)] hover:text-[hsl(210,100%,55%)] transition-colors" title="Edit">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button onClick={() => setDeletingId(l.id)} className="text-[hsl(220,10%,45%)] hover:text-red-400 transition-colors" title="Delete">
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
      )}
    </div>
  );

  return (
    <div>
      {/* Delete confirmation modal */}
      {deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-[hsl(220,15%,13%)] border border-[hsl(220,15%,22%)] rounded-xl p-6 max-w-sm w-full mx-4">
            <h3 className="text-white font-semibold text-lg mb-2">Delete Lead?</h3>
            <p className="text-[hsl(220,10%,50%)] text-sm mb-6">
              This will permanently delete this user's profile and associated roles. This action cannot be undone.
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

      <h1 className="text-2xl font-semibold text-white mb-1">Leads & Inquiries</h1>
      <p className="text-[hsl(220,10%,50%)] text-sm mb-6">Track users who signed up but haven't created an organization yet</p>

      <div className="relative mb-6 max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(220,10%,40%)]" />
        <input
          type="text"
          placeholder="Search by name or email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg text-sm text-white placeholder:text-[hsl(220,10%,40%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
        />
      </div>

      {loading ? (
        <p className="text-[hsl(220,10%,50%)]">Loading…</p>
      ) : (
        <div className="space-y-8">
          {renderTable(inquiries, "Inquiries", "text-yellow-400")}
          {renderTable(converted, "Converted", "text-green-400")}
        </div>
      )}
    </div>
  );
};

export default SuperAdminLeads;
