import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Search, Send, Loader2, CheckCircle, XCircle, Building2, Pencil, Trash2, Shield, Ban, ShieldOff, Power } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface UserProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  created_at: string;
  roles: { role: string; org_id: string | null }[];
  orgName: string | null;
  hasOrganization: boolean;
  emailConfirmed: boolean;
  lastSignIn: string | null;
  status: string;
}

const SuperAdminUsers = () => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [resending, setResending] = useState<string | null>(null);
  const [sendingSetupReminders, setSendingSetupReminders] = useState(false);
  const [filter, setFilter] = useState<"all" | "no_role" | "unverified" | "inactive">("all");

  // Edit state
  const [editUser, setEditUser] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [saving, setSaving] = useState(false);

  // Delete state
  const [deleteUser, setDeleteUser] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Role editing state
  const [editRoles, setEditRoles] = useState<string[]>([]);
  const [savingRoles, setSavingRoles] = useState(false);

  // Action state
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const ALL_ROLES = ["super_admin", "admin", "client", "vendor", "staff"] as const;

  const fetchData = async () => {
    setLoading(true);

    const { data: authUsers } = await supabase.rpc("get_all_auth_users");

    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, status")
      .limit(5000);

    if (!authUsers || authUsers.length === 0) {
      setUsers([]);
      setLoading(false);
      return;
    }

    const profileMap = new Map((profiles || []).map((p: any) => [p.id, { name: p.full_name, status: p.status || "active" }]));
    const userIds = authUsers.map((u) => u.id);

    const [{ data: roles }, { data: orgs }] = await Promise.all([
      supabase
        .from("user_roles")
        .select("user_id, role, org_id")
        .in("user_id", userIds),
      supabase.from("organizations").select("id, name, owner_id"),
    ]);

    const orgMap = new Map((orgs || []).map((o) => [o.id, o.name]));
    const roleMap = new Map<string, { role: string; org_id: string | null }[]>();
    for (const r of roles || []) {
      if (!roleMap.has(r.user_id)) roleMap.set(r.user_id, []);
      roleMap.get(r.user_id)!.push({ role: r.role, org_id: r.org_id });
    }

    const mapped: UserProfile[] = authUsers.map((u) => {
      const userRoles = roleMap.get(u.id) || [];
      const adminRole = userRoles.find((r) => r.role === "admin" && r.org_id);
      const ownedOrg = (orgs || []).find((o) => o.owner_id === u.id);
      const orgName = adminRole?.org_id
        ? orgMap.get(adminRole.org_id) || null
        : ownedOrg?.name || null;
      const profile = profileMap.get(u.id);
      return {
        id: u.id,
        full_name: profile?.name || null,
        email: u.email,
        created_at: u.created_at,
        roles: userRoles,
        orgName,
        hasOrganization: Boolean(adminRole?.org_id || ownedOrg),
        emailConfirmed: !!u.email_confirmed_at,
        lastSignIn: u.last_sign_in_at,
        status: profile?.status || "active",
      };
    });

    setUsers(mapped);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const setupReminderCount = users.filter((u) =>
    u.emailConfirmed && u.roles.length === 0 && !u.hasOrganization && u.status === "active"
  ).length;

  const sendSetupReminders = async () => {
    if (setupReminderCount === 0) {
      toast.info("Everyone has finished setting up their account");
      return;
    }
    if (!window.confirm(`Send a secure account-setup reminder to ${setupReminderCount} ${setupReminderCount === 1 ? "person" : "people"}?`)) return;

    setSendingSetupReminders(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-setup-reminders", {
        body: { confirm: true },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      if (data?.sent > 0) {
        toast.success(`${data.sent} setup ${data.sent === 1 ? "reminder" : "reminders"} queued for delivery`);
      } else {
        toast.info("No new reminders needed right now");
      }
      if (data?.failed > 0) {
        toast.error(`${data.failed} ${data.failed === 1 ? "reminder" : "reminders"} could not be queued`);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to send setup reminders");
    }
    setSendingSetupReminders(false);
  };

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

  const openEdit = (u: UserProfile) => {
    setEditUser(u);
    setEditName(u.full_name || "");
    setEditEmail(u.email || "");
    setEditRoles(u.roles.map((r) => r.role));
  };

  const handleSaveRoles = async () => {
    if (!editUser) return;
    const currentRoles = editUser.roles.map((r) => r.role);
    const toAdd = editRoles.filter((r) => !currentRoles.includes(r));
    const toRemove = currentRoles.filter((r) => !editRoles.includes(r));
    if (toAdd.length === 0 && toRemove.length === 0) return;

    setSavingRoles(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-auth-user", {
        body: {
          action: "manage_roles",
          userId: editUser.id,
          roles: { add: toAdd, remove: toRemove },
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Roles updated");
      fetchData();
      setEditUser({ ...editUser, roles: editRoles.map((r) => ({ role: r, org_id: null })) });
    } catch (err: any) {
      toast.error(err.message || "Failed to update roles");
    }
    setSavingRoles(false);
  };

  const handleSave = async () => {
    if (!editUser) return;
    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-auth-user", {
        body: {
          action: "update",
          userId: editUser.id,
          email: editEmail !== editUser.email ? editEmail : undefined,
          fullName: editName !== editUser.full_name ? editName : undefined,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("User updated");
      setEditUser(null);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to update user");
    }
    setSaving(false);
  };

  const handleResendFromEdit = async () => {
    if (!editUser || !editEmail) return;
    setSaving(true);
    try {
      const emailChanged = editEmail !== editUser.email;
      const nameChanged = editName !== editUser.full_name;

      if (emailChanged || nameChanged) {
        const { data, error } = await supabase.functions.invoke("manage-auth-user", {
          body: {
            action: "update",
            userId: editUser.id,
            email: emailChanged ? editEmail : undefined,
            fullName: nameChanged ? editName : undefined,
          },
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
      }

      const { data, error } = await supabase.functions.invoke("resend-verification", {
        body: { email: editEmail },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast.success(`Changes saved & verification resent to ${editEmail}`);
      setEditUser(null);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to save & resend");
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteUser) return;
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-auth-user", {
        body: { action: "delete", userId: deleteUser.id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`User ${deleteUser.email || deleteUser.id} deleted`);
      setDeleteUser(null);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete user");
    }
    setDeleting(false);
  };

  const handleSetStatus = async (userId: string, status: string, label: string) => {
    if (!window.confirm(`Are you sure you want to ${label.toLowerCase()} this user?`)) return;
    setActionLoading(userId);
    try {
      const { data, error } = await supabase.functions.invoke("manage-auth-user", {
        body: { action: "set_status", userId, status },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`User ${label.toLowerCase()}d`);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || `Failed to ${label.toLowerCase()}`);
    }
    setActionLoading(null);
  };

  const handleRevokeAccess = async (userId: string) => {
    if (!window.confirm("Revoke all access? This will remove all roles, deactivate the account, and prevent login.")) return;
    setActionLoading(userId);
    try {
      const { data, error } = await supabase.functions.invoke("manage-auth-user", {
        body: { action: "revoke_access", userId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Access revoked");
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to revoke access");
    }
    setActionLoading(null);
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
    if (filter === "inactive") return u.status !== "active";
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

  const statusBadge = (status: string) => {
    switch (status) {
      case "active":
        return "bg-emerald-500/20 text-emerald-300";
      case "inactive":
        return "bg-gray-500/20 text-gray-400";
      case "suspended":
        return "bg-red-500/20 text-red-300";
      default:
        return "bg-gray-500/20 text-gray-400";
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="w-6 h-6 animate-spin text-[hsl(210,100%,55%)]" />
      </div>
    );
  }

  const renderActions = (u: typeof users[number]) => (
                  <div className="flex items-center justify-end gap-1">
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
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openEdit(u)}
                      className="text-[hsl(220,10%,55%)] hover:text-white hover:bg-[hsl(220,15%,20%)] text-xs gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>

                    {/* Actions dropdown */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={actionLoading === u.id}
                          className="text-[hsl(220,10%,55%)] hover:text-white hover:bg-[hsl(220,15%,20%)] text-xs px-2"
                        >
                          {actionLoading === u.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <span className="text-lg leading-none">⋮</span>
                          )}
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="bg-[hsl(220,15%,13%)] border-[hsl(220,15%,22%)] text-white min-w-[180px]">
                        {u.status === "active" ? (
                          <DropdownMenuItem
                            onClick={() => handleSetStatus(u.id, "inactive", "Deactivate")}
                            className="text-amber-400 hover:text-amber-300 focus:text-amber-300 focus:bg-amber-500/10 gap-2 cursor-pointer"
                          >
                            <Power className="w-3.5 h-3.5" />
                            Deactivate
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            onClick={() => handleSetStatus(u.id, "active", "Reactivate")}
                            className="text-emerald-400 hover:text-emerald-300 focus:text-emerald-300 focus:bg-emerald-500/10 gap-2 cursor-pointer"
                          >
                            <Power className="w-3.5 h-3.5" />
                            Reactivate
                          </DropdownMenuItem>
                        )}
                        {u.status !== "suspended" && (
                          <DropdownMenuItem
                            onClick={() => handleSetStatus(u.id, "suspended", "Suspend")}
                            className="text-orange-400 hover:text-orange-300 focus:text-orange-300 focus:bg-orange-500/10 gap-2 cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Suspend
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={() => handleRevokeAccess(u.id)}
                          className="text-red-400 hover:text-red-300 focus:text-red-300 focus:bg-red-500/10 gap-2 cursor-pointer"
                        >
                          <ShieldOff className="w-3.5 h-3.5" />
                          Revoke All Access
                        </DropdownMenuItem>
                        <DropdownMenuSeparator className="bg-[hsl(220,15%,22%)]" />
                        <DropdownMenuItem
                          onClick={() => setDeleteUser(u)}
                          className="text-red-500 hover:text-red-400 focus:text-red-400 focus:bg-red-500/10 gap-2 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete Permanently
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
  );

  return (
    <div>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-white">Registered Users</h1>
          <p className="text-sm text-[hsl(220,10%,55%)] mt-1">
            {users.length} total · {users.filter((u) => u.roles.length === 0).length} without roles · {users.filter((u) => u.status !== "active").length} inactive
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
          {setupReminderCount > 0 && (
            <Button
              variant="outline"
              onClick={sendSetupReminders}
              disabled={sendingSetupReminders}
              className="w-full sm:w-auto border-[hsl(210,100%,55%,0.35)] bg-[hsl(210,100%,55%,0.1)] text-[hsl(210,100%,65%)] hover:bg-[hsl(210,100%,55%,0.2)] hover:text-[hsl(210,100%,75%)]"
            >
              {sendingSetupReminders ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Email setup reminders ({setupReminderCount})
            </Button>
          )}
          <div className="relative w-full sm:w-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(220,10%,45%)]" />
            <Input
              placeholder="Search users..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 w-full sm:w-64 text-base sm:text-sm bg-[hsl(220,15%,15%)] border-[hsl(220,15%,22%)] text-white placeholder:text-[hsl(220,10%,40%)]"
            />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-4 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
        {(["all", "no_role", "unverified", "inactive"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
              filter === f
                ? "bg-[hsl(210,100%,55%,0.2)] text-[hsl(210,100%,65%)]"
                : "bg-[hsl(220,15%,15%)] text-[hsl(220,10%,55%)] hover:bg-[hsl(220,15%,20%)]"
            } whitespace-nowrap`}
          >
            {f === "all" ? "All Users" : f === "no_role" ? "No Role" : f === "unverified" ? "Unverified" : "Inactive / Suspended"}
          </button>
        ))}
      </div>

      {/* Mobile card list */}
      <div className="lg:hidden space-y-2">
        {filtered.length === 0 && (
          <div className="text-center py-12 text-[hsl(220,10%,40%)] bg-[hsl(220,15%,13%)] rounded-xl border border-[hsl(220,15%,20%)]">No users found</div>
        )}
        {filtered.map((u) => (
          <div key={u.id} className={`rounded-xl border border-[hsl(220,15%,20%)] p-3 ${u.status !== "active" ? "bg-[hsl(220,15%,9%)]" : "bg-[hsl(220,15%,13%)]"}`}>
            <div className="min-w-0">
              <p className="text-white font-medium text-sm break-words">{u.full_name || "—"}</p>
              <p className="text-[hsl(220,10%,50%)] text-xs break-all">{u.email}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${statusBadge(u.status)}`}>
                {u.status === "active" ? <CheckCircle className="w-3 h-3" /> : u.status === "suspended" ? <Ban className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                {u.status}
              </span>
              {u.roles.map((r, i) => (
                <span key={i} className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${roleBadge(r.role)}`}>
                  {r.role.replace("_", " ")}
                </span>
              ))}
              {u.roles.length === 0 && <span className="text-[hsl(220,10%,40%)] text-xs italic">No role</span>}
              {u.emailConfirmed ? (
                <span className="text-emerald-400 text-[10px]">Email verified</span>
              ) : (
                <span className="text-amber-400 text-[10px]">Unverified</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[11px] text-[hsl(220,10%,50%)]">
              {u.orgName && (
                <span className="inline-flex items-center gap-1"><Building2 className="w-3 h-3" />{u.orgName}</span>
              )}
              <span>Registered {format(new Date(u.created_at), "MMM d, yyyy")}</span>
            </div>
            <div className="mt-2 pt-2 border-t border-[hsl(220,15%,20%)]">
              {renderActions(u)}
            </div>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="hidden lg:block rounded-lg border border-[hsl(220,15%,20%)] overflow-hidden">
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
                className={`hover:bg-[hsl(220,15%,14%)] transition-colors ${u.status !== "active" ? "bg-[hsl(220,15%,9%)] opacity-75" : "bg-[hsl(220,15%,11%)]"}`}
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
                  <div className="flex flex-col gap-1">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider w-fit ${statusBadge(u.status)}`}>
                      {u.status === "active" ? <CheckCircle className="w-3 h-3" /> : u.status === "suspended" ? <Ban className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      {u.status}
                    </span>
                    {u.emailConfirmed ? (
                      <span className="text-emerald-400 text-[10px]">Email verified</span>
                    ) : (
                      <span className="text-amber-400 text-[10px]">Unverified</span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 text-[hsl(220,10%,55%)] text-xs">
                  {format(new Date(u.created_at), "MMM d, yyyy")}
                </td>
                <td className="px-4 py-3 text-right">
                  {renderActions(u)}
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

      {/* Edit Dialog */}
      <Dialog open={!!editUser} onOpenChange={(open) => !open && setEditUser(null)}>
        <DialogContent className="bg-[hsl(220,15%,13%)] border-[hsl(220,15%,22%)] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit User</DialogTitle>
            <DialogDescription className="text-[hsl(220,10%,50%)]">
              Update user details. Save & Resend will also send a new verification email.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label className="text-[hsl(220,10%,70%)]">Full Name</Label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="bg-[hsl(220,15%,15%)] border-[hsl(220,15%,22%)] text-white"
                placeholder="Full name"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[hsl(220,10%,70%)]">Email</Label>
              <Input
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="bg-[hsl(220,15%,15%)] border-[hsl(220,15%,22%)] text-white"
                placeholder="Email address"
                type="email"
              />
            </div>
            {/* Role Management */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[hsl(220,10%,70%)] flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  Roles
                </Label>
                {(() => {
                  const currentRoles = editUser?.roles.map((r) => r.role) || [];
                  const hasChanges = editRoles.length !== currentRoles.length || editRoles.some((r) => !currentRoles.includes(r));
                  return hasChanges ? (
                    <Button
                      size="sm"
                      onClick={handleSaveRoles}
                      disabled={savingRoles}
                      className="h-6 px-2 text-[10px] bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white"
                    >
                      {savingRoles ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : null}
                      Apply
                    </Button>
                  ) : null;
                })()}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ALL_ROLES.map((role) => (
                  <label
                    key={role}
                    className="flex items-center gap-2 rounded-md px-2.5 py-2 cursor-pointer transition-colors bg-[hsl(220,15%,15%)] hover:bg-[hsl(220,15%,18%)] border border-[hsl(220,15%,22%)]"
                  >
                    <Checkbox
                      checked={editRoles.includes(role)}
                      onCheckedChange={(checked) => {
                        setEditRoles((prev) =>
                          checked ? [...prev, role] : prev.filter((r) => r !== role)
                        );
                      }}
                      className="border-[hsl(220,15%,30%)] data-[state=checked]:bg-[hsl(210,100%,55%)] data-[state=checked]:border-[hsl(210,100%,55%)]"
                    />
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${roleBadge(role)}`}>
                      {role.replace("_", " ")}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter className="flex gap-2 sm:gap-2">
            <Button
              variant="outline"
              onClick={handleSave}
              disabled={saving}
              className="border-[hsl(220,15%,22%)] bg-[hsl(220,15%,18%)] text-[hsl(220,10%,70%)] hover:bg-[hsl(220,15%,22%)] hover:text-white"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              Save
            </Button>
            <Button
              onClick={handleResendFromEdit}
              disabled={saving || !editEmail}
              className="bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Send className="w-4 h-4 mr-1" />}
              Save & Resend
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteUser} onOpenChange={(open) => !open && setDeleteUser(null)}>
        <DialogContent className="bg-[hsl(220,15%,13%)] border-[hsl(220,15%,22%)] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete User</DialogTitle>
            <DialogDescription className="text-[hsl(220,10%,50%)]">
              This will permanently delete the user account, roles, and profile. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <div className="rounded-lg bg-red-500/10 border border-red-500/20 p-3 space-y-1">
              <p className="text-sm text-white font-medium">{deleteUser?.full_name || "No name"}</p>
              <p className="text-xs text-[hsl(220,10%,55%)]">{deleteUser?.email}</p>
              {deleteUser?.roles && deleteUser.roles.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {deleteUser.roles.map((r, i) => (
                    <span key={i} className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${roleBadge(r.role)}`}>
                      {r.role.replace("_", " ")}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteUser(null)}
              className="border-[hsl(220,15%,22%)] bg-[hsl(220,15%,18%)] text-[hsl(220,10%,70%)] hover:bg-[hsl(220,15%,22%)] hover:text-white"
            >
              Cancel
            </Button>
            <Button
              onClick={handleDelete}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {deleting ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Trash2 className="w-4 h-4 mr-1" />}
              Delete User
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SuperAdminUsers;
