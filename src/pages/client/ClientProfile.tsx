import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

const ClientProfile = () => {
  const { user } = useAuth();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("profiles")
      .select("full_name, phone")
      .eq("id", user.id)
      .single()
      .then(({ data }) => {
        if (data) {
          setFullName(data.full_name || "");
          setPhone(data.phone || "");
        }
        setLoading(false);
      });
  }, [user]);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName, phone })
      .eq("id", user.id);
    if (error) {
      toast.error("Failed to save profile");
    } else {
      toast.success("Profile updated");
    }
    setSaving(false);
  };

  if (loading)
    return (
      <div className="flex items-center gap-2 text-muted-foreground p-6">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading…
      </div>
    );

  return (
    <div className="max-w-lg">
      <h1 className="text-2xl font-serif font-bold text-foreground mb-1">Profile</h1>
      <p className="text-sm text-muted-foreground mb-6">Update your personal information.</p>

      <div className="bg-background border border-border rounded-sm p-6 space-y-4">
        <div>
          <label className="block text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1">
            Email
          </label>
          <p className="text-sm text-foreground">{user?.email}</p>
        </div>
        <div>
          <label className="block text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1">
            Full Name
          </label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3 py-2 border border-border rounded-sm text-sm bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
        <div>
          <label className="block text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1">
            Phone
          </label>
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-3 py-2 border border-border rounded-sm text-sm bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-6 py-2.5 bg-primary text-primary-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors disabled:opacity-50 flex items-center gap-2"
        >
          {saving && <Loader2 className="w-3 h-3 animate-spin" />}
          Save Changes
        </button>
      </div>
    </div>
  );
};

export default ClientProfile;
