import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { ShieldCheck, Plus, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface SuperAdmin {
  user_id: string;
  email: string | null;
  full_name: string | null;
}

const SuperAdminTeam = () => {
  const { user } = useAuth();
  const [admins, setAdmins] = useState<SuperAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [adding, setAdding] = useState(false);

  const fetchAdmins = async () => {
    // Get all super_admin role rows
    const { data: roles } = await supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", "super_admin");

    if (!roles || roles.length === 0) {
      setAdmins([]);
      setLoading(false);
      return;
    }

    const userIds = roles.map((r) => r.user_id);

    // Get profiles for those users
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, email, full_name")
      .in("id", userIds);

    const list: SuperAdmin[] = userIds.map((uid) => {
      const profile = profiles?.find((p) => p.id === uid);
      return {
        user_id: uid,
        email: profile?.email || null,
        full_name: profile?.full_name || null,
      };
    });

    setAdmins(list);
    setLoading(false);
  };

  useEffect(() => {
    fetchAdmins();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) return;

    setAdding(true);

    // Find the user by email in profiles
    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("email", trimmed)
      .maybeSingle();

    if (!profile) {
      toast.error("No user found with that email. They must sign up first.");
      setAdding(false);
      return;
    }

    // Check if already a super_admin
    const existing = admins.find((a) => a.user_id === profile.id);
    if (existing) {
      toast.error("This user is already a Super Admin.");
      setAdding(false);
      return;
    }

    // Insert the role
    const { error } = await supabase.from("user_roles").insert({
      user_id: profile.id,
      role: "super_admin" as any,
    });

    if (error) {
      toast.error("Failed to add Super Admin: " + error.message);
    } else {
      toast.success("Super Admin added successfully.");
      setEmail("");
      await fetchAdmins();
    }

    setAdding(false);
  };

  const handleRemove = async (userId: string) => {
    if (userId === user?.id) {
      toast.error("You can't remove yourself.");
      return;
    }

    const { error } = await supabase
      .from("user_roles")
      .delete()
      .eq("user_id", userId)
      .eq("role", "super_admin" as any);

    if (error) {
      toast.error("Failed to remove: " + error.message);
    } else {
      toast.success("Super Admin removed.");
      await fetchAdmins();
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-semibold text-white mb-1">Super Admins</h1>
        <p className="text-[hsl(220,10%,50%)] text-sm">
          Manage platform-level administrator access.
        </p>
      </div>

      {/* Add form */}
      <form onSubmit={handleAdd} className="flex gap-3">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Enter user email…"
          required
          className="flex-1 bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,25%)] text-white text-sm rounded-lg px-4 py-2.5 placeholder:text-[hsl(220,10%,40%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
        />
        <button
          type="submit"
          disabled={adding}
          className="flex items-center gap-2 px-5 py-2.5 bg-[hsl(210,100%,55%)] text-white text-sm font-semibold rounded-lg hover:bg-[hsl(210,100%,50%)] disabled:opacity-50 transition-colors"
        >
          {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Add
        </button>
      </form>

      {/* List */}
      {loading ? (
        <p className="text-[hsl(220,10%,50%)] text-sm">Loading…</p>
      ) : admins.length === 0 ? (
        <p className="text-[hsl(220,10%,50%)] text-sm">No super admins found.</p>
      ) : (
        <div className="space-y-2">
          {admins.map((a) => (
            <div
              key={a.user_id}
              className="flex items-center justify-between bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg px-5 py-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-[hsl(210,100%,55%,0.2)] flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4 text-[hsl(210,100%,65%)]" />
                </div>
                <div>
                  <p className="text-sm text-white font-medium">
                    {a.full_name || "Unnamed"}
                    {a.user_id === user?.id && (
                      <span className="ml-2 text-[10px] uppercase tracking-widest text-[hsl(210,100%,55%)] font-semibold">
                        You
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[hsl(220,10%,50%)]">{a.email || "No email"}</p>
                </div>
              </div>
              {a.user_id !== user?.id && (
                <button
                  onClick={() => handleRemove(a.user_id)}
                  className="text-[hsl(220,10%,40%)] hover:text-red-400 transition-colors p-1"
                  title="Remove Super Admin"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SuperAdminTeam;
