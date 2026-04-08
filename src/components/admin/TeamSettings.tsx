import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, PLAN_TIERS } from "@/hooks/useAuth";
import { useOrgOverrides } from "@/hooks/useOrgOverrides";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Send, Trash2, UserPlus, Shield, Clock, Users, RotateCw, Info, Eye } from "lucide-react";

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
        .select("id, email")
        .in("id", userIds);

      setMembers(
        (profiles || []).map((p) => ({
          user_id: p.id,
          email: p.email || "Unknown",
          role: roleMembers.find(r => r.user_id === p.id)?.role || "admin",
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

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const adminMembers = members.filter(m => m.role === "admin");
  const staffMembers = members.filter(m => m.role === "staff");

  const { has: hasOverride } = useOrgOverrides();
  const unlimitedUsers = hasOverride("unlimited_users");
  const tier = subscription.tier ? PLAN_TIERS[subscription.tier] : null;
  const userLimit = unlimitedUsers ? Infinity : (tier?.users ?? 1);
  const totalMembers = members.length;
  const pendingCount = invites.filter(i => i.status === "pending").length;
  const atLimit = !unlimitedUsers && (totalMembers + pendingCount) >= userLimit;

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
      <form onSubmit={handleInvite} className="flex gap-3 mb-8">
        <Input
          type="email"
          placeholder="team@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="flex-1"
        />
        <Select value={inviteRole} onValueChange={setInviteRole}>
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="admin">Admin</SelectItem>
            <SelectItem value="staff">Staff</SelectItem>
          </SelectContent>
        </Select>
        <Button type="submit" disabled={sending} className="gap-2">
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          Invite
        </Button>
      </form>

      {/* Admin Members */}
      <div className="mb-8">
        <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-3 flex items-center gap-2">
          <Shield className="w-4 h-4" /> Admins
        </h3>
        <div className="space-y-2">
          {adminMembers.map((m) => (
            <div key={m.user_id} className="flex items-center justify-between bg-muted rounded-sm px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center">
                  <Shield className="w-4 h-4 text-accent" />
                </div>
                <div>
                  <p className="text-sm font-sans font-medium text-foreground">{m.email}</p>
                  <p className="text-xs text-muted-foreground capitalize">{m.role}</p>
                </div>
              </div>
              {m.user_id === user?.id && (
                <span className="text-xs text-muted-foreground bg-background px-2 py-0.5 rounded">You</span>
              )}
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
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                    <Users className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-sans font-medium text-foreground">{m.email}</p>
                    <p className="text-xs text-muted-foreground capitalize">{m.role}</p>
                  </div>
                </div>
                <Link
                  to={`/admin/staff/preview?user=${m.user_id}&name=${encodeURIComponent(m.email)}`}
                  className="opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Button size="sm" variant="ghost" className="gap-1.5 text-xs">
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </Button>
                </Link>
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
