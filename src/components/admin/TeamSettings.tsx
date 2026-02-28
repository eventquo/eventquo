import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Send, Trash2, UserPlus, Shield, Clock } from "lucide-react";

interface AdminInvite {
  id: string;
  email: string;
  status: string;
  created_at: string;
}

interface TeamMember {
  user_id: string;
  email: string;
  role: string;
}

const TeamSettings = () => {
  const { user } = useAuth();
  const [invites, setInvites] = useState<AdminInvite[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);

  const fetchData = async () => {
    if (!user) return;

    // Get org_id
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

    // Fetch current team members (admins in the same org)
    const { data: roleMembers } = await supabase
      .from("user_roles")
      .select("user_id")
      .eq("org_id", roleData.org_id)
      .eq("role", "admin");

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
          role: "admin",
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
        body: { email: email.trim() },
      });
      if (error) throw error;
      toast.success(`Invite sent to ${email}`);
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

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="max-w-xl">
      <h2 className="text-lg font-serif font-medium text-foreground mb-1">Team Members</h2>
      <p className="text-sm text-muted-foreground mb-6">
        Invite team members to help manage your organization. They'll have full admin access.
      </p>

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
        <Button type="submit" disabled={sending} className="gap-2">
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          Send Invite
        </Button>
      </form>

      {/* Current Members */}
      <div className="mb-8">
        <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-3 flex items-center gap-2">
          <Shield className="w-4 h-4" /> Active Members
        </h3>
        <div className="space-y-2">
          {members.map((m) => (
            <div
              key={m.user_id}
              className="flex items-center justify-between bg-muted rounded-sm px-4 py-3"
            >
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
                        Invited{" "}
                        {new Date(invite.created_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => cancelInvite(invite.id)}
                    className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default TeamSettings;
