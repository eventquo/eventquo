import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, PLAN_TIERS } from "@/hooks/useAuth";
import { useOrgOverrides } from "@/hooks/useOrgOverrides";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Send, Trash2, UserPlus, Shield, Clock, Users, RotateCw, Eye, Power, ShieldOff, Ban } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface AdminInvite {
  id: string;
  email: string;
  status: string;
  created_at: string;
  invite_role: string;
}

interface TeamMember {
  user_id: string;
  email: string;
  role: string;
  status: string;
}

const TeamSettings = () => {
  const { user, subscription } = useAuth();
  const { has: hasOverride } = useOrgOverrides();
  const [invites, setInvites] = useState<AdminInvite[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<string>("admin");
  const [sending, setSending] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchData = async () => {
    if (!user) return;

    const { data: roleData } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (!roleData?.org_id) {
      setLoading(false);
      return;
    }

    // Fetch pending invites
    const { data: inviteData } = await supabase
      .from("admin_invites")
      .select("*")
      .eq("org_id", roleData.org_id)
      .order("created_at", { ascending: false });

    setInvites((inviteData as AdminInvite[]) || []);

    // Fetch current team members (admins + staff in the same org)
    const { data: roleMembers } = await supabase
      .from("user_roles")
      .select("user_id, role")
      .eq("org_id", roleData.org_id)
      .in("role", ["admin", "staff"] as any[]);

    if (roleMembers && roleMembers.length > 0) {
      const userIds = roleMembers.map((r) => r.user_id);
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, email, status")
        .in("id", userIds);

      setMembers(
        (profiles || []).map((p: any) => ({
          user_id: p.id,
          email: p.email || "Unknown",
          role: roleMembers.find(r => r.user_id === p.id)?.role || "admin",
          status: p.status || "active",
        }))
      );
    }

    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, [user]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !user) return;
    setSending(true);

    try {
      const { error } = await supabase.functions.invoke("invite-admin", {
        body: { email: email.trim(), invite_role: inviteRole },
      });
      if (error) throw error;
      toast.success(`${inviteRole === "staff" ? "Staff" : "Admin"} invite sent to ${email}`);
      setEmail("");
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to send invite");
    }
    setSending(false);
  };

  const cancelInvite = async (id: string) => {
    await supabase.from("admin_invites").delete().eq("id", id);
    toast.success("Invite cancelled");
    fetchData();
  };

  const resendInvite = async (invite: AdminInvite) => {
    setSending(true);
    try {
      const { error } = await supabase.functions.invoke("invite-admin", {
        body: { email: invite.email, invite_role: invite.invite_role },
      });
      if (error) throw error;
      toast.success(`Invite resent to ${invite.email}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to resend invite");
    }
    setSending(false);
  };

  const handleSetStatus = async (userId: string, status: string, label: string) => {
    if (!window.confirm(`Are you sure you want to ${label.toLowerCase()} this team member?`)) return;
    setActionLoading(userId);
    try {
      const { data, error } = await supabase.functions.invoke("manage-auth-user", {
        body: { action: "set_status", userId, status },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Team member ${label.toLowerCase()}d`);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || `Failed to ${label.toLowerCase()}`);
    }
    setActionLoading(null);
  };

  const handleRevokeAccess = async (userId: string) => {
    if (!window.confirm("Revoke all access? This will remove their roles from your organization and prevent login.")) return;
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

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const adminMembers = members.filter(m => m.role === "admin");
  const staffMembers = members.filter(m => m.role === "staff");

  const unlimitedUsers = hasOverride("unlimited_users");
  const tier = subscription.tier ? PLAN_TIERS[subscription.tier] : null;
  const userLimit = unlimitedUsers ? Infinity : (tier?.users ?? 1);
  const totalMembers = members.length;
  const pendingCount = invites.filter(i => i.status === "pending").length;
  const atLimit = !unlimitedUsers && (totalMembers + pendingCount) >= userLimit;

  const statusIndicator = (status: string) => {
    if (status === "active") return null;
    const color = status === "suspended" ? "text-red-400 bg-red-500/10" : "text-amber-400 bg-amber-500/10";
    return (
      <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${color}`}>
        {status}
      </span>
    );
  };

  const renderMemberActions = (m: TeamMember) => {
    if (m.user_id === user?.id) {
      return <span className="text-xs text-muted-foreground bg-background px-2 py-0.5 rounded">You</span>;
    }

    return (
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
        {m.role === "staff" && (
          <Link
            to={`/admin/staff/preview?user=${m.user_id}&name=${encodeURIComponent(m.email)}`}
          >
            <Button size="sm" variant="ghost" className="gap-1.5 text-xs">
              <Eye className="w-3.5 h-3.5" />
            </Button>
          </Link>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="sm"
              variant="ghost"
              disabled={actionLoading === m.user_id}
              className="text-xs px-2"
            >
              {actionLoading === m.user_id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <span className="text-lg leading-none">⋮</span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[170px]">
            {m.status === "active" ? (
              <DropdownMenuItem
                onClick={() => handleSetStatus(m.user_id, "inactive", "Deactivate")}
                className="gap-2 cursor-pointer text-amber-600"
              >
                <Power className="w-3.5 h-3.5" />
                Deactivate
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                onClick={() => handleSetStatus(m.user_id, "active", "Reactivate")}
                className="gap-2 cursor-pointer text-emerald-600"
              >
                <Power className="w-3.5 h-3.5" />
                Reactivate
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onClick={() => handleRevokeAccess(m.user_id)}
              className="gap-2 cursor-pointer text-destructive"
            >
              <ShieldOff className="w-3.5 h-3.5" />
              Revoke Access
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  };

  return (
    <div className="max-w-xl">
      <h2 className="text-lg font-serif font-medium text-foreground mb-1">Team Members</h2>
      <p className="text-sm text-muted-foreground mb-4">
        Invite team members as Admins (full access) or Staff (event logistics only, no billing).
      </p>

      <div className="rounded-lg border border-border bg-muted/30 p-4 mb-6">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-foreground">
            {totalMembers}{unlimitedUsers ? "" : ` / ${userLimit}`} users
          </span>
          {!unlimitedUsers && atLimit && (
            <span className="text-xs font-medium text-accent">+ Add more users</span>
          )}
        </div>
        {!unlimitedUsers && (
          <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full transition-all bg-accent"
              style={{ width: `${Math.min((totalMembers / userLimit) * 100, 100)}%` }}
            />
          </div>
        )}
        <p className="text-xs text-muted-foreground mt-2">
          {unlimitedUsers
            ? "Unlimited users enabled for your organization."
            : `Your plan includes ${userLimit} user${userLimit > 1 ? "s" : ""}. Additional users are $10/month each.`}
        </p>
      </div>

      {/* Invite Form */}
      <form onSubmit={handleInvite} className="flex gap-3 mb-3">
        <Input
          type="email"
          placeholder="team@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          disabled={atLimit}
          className="flex-1"
        />
        <Select value={inviteRole} onValueChange={setInviteRole} disabled={atLimit}>
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="admin">Admin</SelectItem>
            <SelectItem value="staff">Staff</SelectItem>
          </SelectContent>
        </Select>
        <Button type="submit" disabled={sending || atLimit} className="gap-2">
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          Invite
        </Button>
      </form>
      {atLimit && !unlimitedUsers && (
        <div className="mb-8 rounded-md border border-accent/40 bg-accent/10 p-3 text-sm text-foreground">
          Seat limit reached for your plan ({totalMembers + pendingCount}/{userLimit}).{" "}
          <Link to="/admin/billing" className="font-semibold text-accent hover:underline">
            Upgrade your plan
          </Link>{" "}
          to add more team seats.
        </div>
      )}
      {!atLimit && <div className="mb-8" />}

      {/* Admin Members */}
      <div className="mb-8">
        <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-3 flex items-center gap-2">
          <Shield className="w-4 h-4" /> Admins
        </h3>
        <div className="space-y-2">
          {adminMembers.map((m) => (
            <div key={m.user_id} className="flex items-center justify-between bg-muted rounded-sm px-4 py-3 group">
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${m.status !== "active" ? "bg-muted-foreground/10" : "bg-accent/20"}`}>
                  <Shield className={`w-4 h-4 ${m.status !== "active" ? "text-muted-foreground" : "text-accent"}`} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className={`text-sm font-sans font-medium ${m.status !== "active" ? "text-muted-foreground" : "text-foreground"}`}>{m.email}</p>
                    {statusIndicator(m.status)}
                  </div>
                  <p className="text-xs text-muted-foreground capitalize">{m.role}</p>
                </div>
              </div>
              {renderMemberActions(m)}
            </div>
          ))}
        </div>
      </div>

      {/* Staff Members */}
      {staffMembers.length > 0 && (
        <div className="mb-8">
          <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-3 flex items-center gap-2">
            <Users className="w-4 h-4" /> Staff
          </h3>
          <div className="space-y-2">
            {staffMembers.map((m) => (
              <div key={m.user_id} className="flex items-center justify-between bg-muted rounded-sm px-4 py-3 group">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center ${m.status !== "active" ? "bg-muted-foreground/10" : "bg-primary/10"}`}>
                    <Users className={`w-4 h-4 ${m.status !== "active" ? "text-muted-foreground" : "text-primary"}`} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className={`text-sm font-sans font-medium ${m.status !== "active" ? "text-muted-foreground" : "text-foreground"}`}>{m.email}</p>
                      {statusIndicator(m.status)}
                    </div>
                    <p className="text-xs text-muted-foreground capitalize">{m.role}</p>
                  </div>
                </div>
                {renderMemberActions(m)}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending Invites */}
      {invites.filter((i) => i.status === "pending").length > 0 && (
        <div>
          <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-3 flex items-center gap-2">
            <Clock className="w-4 h-4" /> Pending Invites
          </h3>
          <div className="space-y-2">
            {invites
              .filter((i) => i.status === "pending")
              .map((invite) => (
                <div
                  key={invite.id}
                  className="flex items-center justify-between bg-muted rounded-sm px-4 py-3 group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-muted-foreground/10 flex items-center justify-center">
                      <UserPlus className="w-4 h-4 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="text-sm font-sans font-medium text-foreground">{invite.email}</p>
                      <p className="text-xs text-muted-foreground">
                        {invite.invite_role === "staff" ? "Staff" : "Admin"} · Invited{" "}
                        {new Date(invite.created_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
                    <button
                      onClick={() => resendInvite(invite)}
                      disabled={sending}
                      className="text-muted-foreground hover:text-primary transition-colors p-1"
                      title="Resend invite"
                    >
                      <RotateCw className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => cancelInvite(invite.id)}
                      className="text-muted-foreground hover:text-destructive transition-colors p-1"
                      title="Cancel invite"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default TeamSettings;
