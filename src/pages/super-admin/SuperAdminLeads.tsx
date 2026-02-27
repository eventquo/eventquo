import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Search } from "lucide-react";
import { format } from "date-fns";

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

  useEffect(() => {
    const fetchLeads = async () => {
      // Get all profiles, then check which have an org (admin role)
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
    fetchLeads();
  }, []);

  const filtered = leads.filter((l) => {
    const q = search.toLowerCase();
    return (
      l.full_name?.toLowerCase().includes(q) ||
      l.email?.toLowerCase().includes(q)
    );
  });

  const inquiries = filtered.filter((l) => !l.hasOrg);
  const converted = filtered.filter((l) => l.hasOrg);

  return (
    <div>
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
          {/* Inquiries */}
          <div>
            <h2 className="text-xs uppercase tracking-wider text-yellow-400 font-semibold mb-3">
              Inquiries ({inquiries.length})
            </h2>
            {inquiries.length === 0 ? (
              <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-6 text-center">
                <p className="text-[hsl(220,10%,50%)]">No pending inquiries.</p>
              </div>
            ) : (
              <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[hsl(220,15%,20%)]">
                      <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Name</th>
                      <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Email</th>
                      <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Signed Up</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inquiries.map((l) => (
                      <tr key={l.id} className="border-b border-[hsl(220,15%,18%)] hover:bg-[hsl(220,15%,17%)]">
                        <td className="px-4 py-3 text-white">{l.full_name || "—"}</td>
                        <td className="px-4 py-3 text-[hsl(220,10%,60%)]">{l.email || "—"}</td>
                        <td className="px-4 py-3 text-[hsl(220,10%,55%)]">{format(new Date(l.created_at), "MMM d, yyyy")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Converted */}
          <div>
            <h2 className="text-xs uppercase tracking-wider text-green-400 font-semibold mb-3">
              Converted ({converted.length})
            </h2>
            {converted.length === 0 ? (
              <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-6 text-center">
                <p className="text-[hsl(220,10%,50%)]">No converted leads yet.</p>
              </div>
            ) : (
              <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[hsl(220,15%,20%)]">
                      <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Name</th>
                      <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Email</th>
                      <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Signed Up</th>
                    </tr>
                  </thead>
                  <tbody>
                    {converted.map((l) => (
                      <tr key={l.id} className="border-b border-[hsl(220,15%,18%)] hover:bg-[hsl(220,15%,17%)]">
                        <td className="px-4 py-3 text-white">{l.full_name || "—"}</td>
                        <td className="px-4 py-3 text-[hsl(220,10%,60%)]">{l.email || "—"}</td>
                        <td className="px-4 py-3 text-[hsl(220,10%,55%)]">{format(new Date(l.created_at), "MMM d, yyyy")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SuperAdminLeads;
