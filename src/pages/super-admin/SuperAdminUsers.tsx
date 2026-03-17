import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Search, Send, Loader2, CheckCircle, XCircle, Building2 } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface UserProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  created_at: string;
  roles: { role: string; org_id: string | null }[];
  orgName: string | null;
  emailConfirmed: boolean;
  lastSignIn: string | null;
}

const SuperAdminUsers = () => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [resending, setResending] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "no_role" | "unverified">("all");

  const fetchData = async () => {
    setLoading(true);

    // Fetch all profiles
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, email, created_at")
      .order("created_at", { ascending: false })
      .limit(5000);

    if (!profiles || profiles.length === 0) {
      setUsers([]);
      setLoading(false);
      return;
    }

    const userIds = profiles.map((p) => p.id);

    // Fetch roles and orgs in parallel
    const [{ data: roles }, { data: orgs }] = await Promise.all([
      supabase
        .from("user_roles")
        .select("user_id, role, org_id")
        .in("user_id", userIds),
      supabase.from("organizations").select("id, name"),
    ]);

    const orgMap = new Map((orgs || []).map((o) => [o.id, o.name]));
    const roleMap = new Map<string, { role: string; org_id: string | null }[]>();
    for (const r of roles || []) {
      if (!roleMap.has(r.user_id)) roleMap.set(r.user_id, []);
      roleMap.get(r.user_id)!.push({ role: r.role, org_id: r.org_id });
    }

    // Check email confirmation via auth — we can't directly query auth.users,
    // so we check if the user has email_confirmed_at by looking at whether
    // they have any role (as setup-account runs post-verification).
    // Users without roles are likely unverified.
    const mapped: UserProfile[] = profiles.map((p) => {
      const userRoles = roleMap.get(p.id) || [];
      const adminRole = userRoles.find((r) => r.role === "admin" && r.org_id);
      const orgName = adminRole?.org_id ? orgMap.get(adminRole.org_id) || null : null;
      return {
        id: p.id,
        full_name: p.full_name,
        email: p.email,
        created_at: p.created_at,
        roles: userRoles,
        orgName,
        emailConfirmed: userRoles.length > 0,
      };
    });

    setUsers(mapped);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const resendVerification = async (email: string, userId: string) => {
    setResending(userId);
    try {
      const { data, error } = await supabase.functions.invoke("resend-verification", {
        body: { email },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Verification email resent to ${email}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to resend verification");
    }
    setResending(null);
  };

  const filtered = users.filter((u) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      u.email?.toLowerCase().includes(q) ||
      u.full_name?.toLowerCase().includes(q) ||
      u.orgName?.toLowerCase().includes(q);

    if (!matchesSearch) return false;

    if (filter === "no_role") return u.roles.length === 0;
    if (filter === "unverified") return !u.emailConfirmed;
    return true;
  });

  const roleBadge = (role: string) => {
    const colors: Record<string, string> = {
      super_admin: "bg-indigo-500/20 text-indigo-300",
      admin: "bg-blue-500/20 text-blue-300",
      client: "bg-emerald-500/20 text-emerald-300",
      vendor: "bg-amber-500/20 text-amber-300",
      staff: "bg-purple-500/20 text-purple-300",
    };
    return colors[role] || "bg-gray-500/20 text-gray-300";
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="w-6 h-6 animate-spin text-[hsl(210,100%,55%)]" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-white">Registered Users</h1>
          <p className="text-sm text-[hsl(220,10%,55%)] mt-1">
            {users.length} total · {users.filter((u) => u.roles.length === 0).length} without roles
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(220,10%,45%)]" />
            <Input
              placeholder="Search users..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 w-64 bg-[hsl(220,15%,15%)] border-[hsl(220,15%,22%)] text-white placeholder:text-[hsl(220,10%,40%)]"
            />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-4">
        {(["all", "no_role", "unverified"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
              filter === f
                ? "bg-[hsl(210,100%,55%,0.2)] text-[hsl(210,100%,65%)]"
                : "bg-[hsl(220,15%,15%)] text-[hsl(220,10%,55%)] hover:bg-[hsl(220,15%,20%)]"
            }`}
          >
            {f === "all" ? "All Users" : f === "no_role" ? "No Role" : "Unverified"}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="rounded-lg border border-[hsl(220,15%,20%)] overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-[hsl(220,15%,13%)] text-[hsl(220,10%,50%)] text-xs uppercase tracking-wider">
              <th className="text-left px-4 py-3 font-medium">User</th>
              <th className="text-left px-4 py-3 font-medium">Roles</th>
              <th className="text-left px-4 py-3 font-medium">Organization</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              <th className="text-left px-4 py-3 font-medium">Registered</th>
              <th className="text-right px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[hsl(220,15%,18%)]">
            {filtered.map((u) => (
              <tr
                key={u.id}
                className="bg-[hsl(220,15%,11%)] hover:bg-[hsl(220,15%,14%)] transition-colors"
              >
                <td className="px-4 py-3">
                  <p className="text-white font-medium text-sm">
                    {u.full_name || "—"}
                  </p>
                  <p className="text-[hsl(220,10%,50%)] text-xs">{u.email}</p>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {u.roles.length > 0 ? (
                      u.roles.map((r, i) => (
                        <span
                          key={i}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${roleBadge(r.role)}`}
                        >
                          {r.role.replace("_", " ")}
                        </span>
                      ))
                    ) : (
                      <span className="text-[hsl(220,10%,40%)] text-xs italic">
                        None
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3">
                  {u.orgName ? (
                    <div className="flex items-center gap-1.5 text-[hsl(220,10%,70%)] text-xs">
                      <Building2 className="w-3.5 h-3.5" />
                      {u.orgName}
                    </div>
                  ) : (
                    <span className="text-[hsl(220,10%,40%)] text-xs">—</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {u.emailConfirmed ? (
                    <div className="flex items-center gap-1.5 text-emerald-400 text-xs">
                      <CheckCircle className="w-3.5 h-3.5" />
                      Verified
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-amber-400 text-xs">
                      <XCircle className="w-3.5 h-3.5" />
                      Unverified
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-[hsl(220,10%,55%)] text-xs">
                  {format(new Date(u.created_at), "MMM d, yyyy")}
                </td>
                <td className="px-4 py-3 text-right">
                  {!u.emailConfirmed && u.email && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => resendVerification(u.email!, u.id)}
                      disabled={resending === u.id}
                      className="text-[hsl(210,100%,55%)] hover:text-[hsl(210,100%,70%)] hover:bg-[hsl(210,100%,55%,0.1)] text-xs gap-1.5"
                    >
                      {resending === u.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      Resend
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="text-center py-12 text-[hsl(220,10%,40%)]"
                >
                  No users found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default SuperAdminUsers;
