import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Helmet } from "react-helmet-async";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

const StaffProfile = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    position: "",
    availability_notes: "",
  });

  useEffect(() => {
    if (!user) return;
    const fetch = async () => {
      const [{ data: profile }, { data: staffProfile }] = await Promise.all([
        supabase.from("profiles").select("full_name, first_name, last_name, email, phone").eq("id", user.id).single(),
        supabase.from("staff_profiles").select("position, availability_notes, phone").eq("user_id", user.id).maybeSingle(),
      ]);
      setForm({
        full_name: profile?.full_name || "",
        first_name: profile?.first_name || "",
        last_name: profile?.last_name || "",
        email: profile?.email || user.email || "",
        phone: staffProfile?.phone || profile?.phone || "",
        position: staffProfile?.position || "",
        availability_notes: staffProfile?.availability_notes || "",
      });
      setLoading(false);
    };
    fetch();
  }, [user]);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await supabase.from("profiles").update({
        full_name: form.full_name,
        first_name: form.first_name,
        last_name: form.last_name,
        phone: form.phone,
      }).eq("id", user.id);

      const { data: existing } = await supabase.from("staff_profiles").select("id").eq("user_id", user.id).maybeSingle();
      if (existing) {
        await supabase.from("staff_profiles").update({
          phone: form.phone,
          position: form.position,
          availability_notes: form.availability_notes,
        }).eq("user_id", user.id);
      }

      toast.success("Profile updated");
    } catch (e) {
      toast.error("Failed to save");
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>My Profile | Staff Portal | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="mb-6">
        <h1 className="text-2xl font-serif font-medium text-foreground">My Profile</h1>
        <p className="text-sm text-muted-foreground mt-1">Update your contact and availability information.</p>
      </div>

      <div className="max-w-2xl">
        <div className="bg-background border border-border rounded-lg p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1.5 block">First Name</label>
              <Input value={form.first_name} onChange={e => setForm(f => ({ ...f, first_name: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1.5 block">Last Name</label>
              <Input value={form.last_name} onChange={e => setForm(f => ({ ...f, last_name: e.target.value }))} />
            </div>
          </div>

          <div>
            <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1.5 block">Email</label>
            <Input value={form.email} disabled className="bg-muted" />
            <p className="text-[11px] text-muted-foreground mt-1">Contact your manager to update your email.</p>
          </div>

          <div>
            <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1.5 block">Phone</label>
            <Input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="(555) 123-4567" />
          </div>

          <div>
            <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1.5 block">Position</label>
            <Input value={form.position} onChange={e => setForm(f => ({ ...f, position: e.target.value }))} placeholder="e.g. Coordinator" />
          </div>

          <div>
            <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1.5 block">Availability Notes</label>
            <Textarea
              value={form.availability_notes}
              onChange={e => setForm(f => ({ ...f, availability_notes: e.target.value }))}
              placeholder="Let your manager know about your general availability, schedule preferences, etc."
              rows={3}
            />
          </div>

          <Button onClick={handleSave} disabled={saving} className="gap-2">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Changes
          </Button>
        </div>
      </div>
    </>
  );
};

export default StaffProfile;
