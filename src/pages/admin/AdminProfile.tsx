import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Save, Pencil } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

const AdminProfile = () => {
  const { user } = useAuth();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [website, setWebsite] = useState("");
  const [companySlogan, setCompanySlogan] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Email change state
  const [editingEmail, setEditingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [changingEmail, setChangingEmail] = useState(false);

  const authEmail = user?.email || "";

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, email, phone, first_name, last_name, address, website, company_slogan")
        .eq("id", user.id)
        .maybeSingle();
      if (data) {
        setFirstName((data as any).first_name || "");
        setLastName((data as any).last_name || "");
        setPhone(data.phone || "");
        setAddress((data as any).address || "");
        setWebsite((data as any).website || "");
        setCompanySlogan((data as any).company_slogan || "");
      }
      setLoading(false);
    })();
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .upsert({
        id: user.id,
        full_name: `${firstName.trim()} ${lastName.trim()}`.trim(),
        first_name: firstName.trim() || null,
        last_name: lastName.trim() || null,
        email: authEmail,
        phone: phone.trim() || null,
        address: address.trim() || null,
        website: website.trim() || null,
        company_slogan: companySlogan.trim() || null,
      } as any);

    if (error) {
      toast.error("Failed to update profile");
    } else {
      toast.success("Profile updated");
    }
    setSaving(false);
  };

  const handleEmailChange = async () => {
    const trimmed = newEmail.trim();
    if (!trimmed || trimmed === authEmail) {
      setEditingEmail(false);
      return;
    }
    setChangingEmail(true);
    const { error } = await supabase.auth.updateUser({ email: trimmed });
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("A verification email has been sent to your new address. Please confirm it to complete the change.");
      setEditingEmail(false);
    }
    setChangingEmail(false);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const inputClass = "w-full px-3 py-2 border border-border rounded-sm text-sm font-sans bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-accent";

  return (
    <div className="max-w-xl">
      <AdminPageHeader title="My Profile" backTo="/admin/settings" backLabel="Settings" />
      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-sans font-medium text-foreground mb-1">
              First Name
            </label>
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-sm font-sans font-medium text-foreground mb-1">
              Last Name
            </label>
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-sans font-medium text-foreground mb-1">
            Email
          </label>
          {editingEmail ? (
            <div className="flex gap-2">
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className={inputClass}
                autoFocus
                placeholder="Enter new email"
              />
              <button
                type="button"
                onClick={handleEmailChange}
                disabled={changingEmail}
                className="px-3 py-2 bg-primary text-primary-foreground text-xs font-sans font-semibold rounded-sm hover:bg-primary/90 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {changingEmail ? <Loader2 className="w-3 h-3 animate-spin" /> : "Send Verification"}
              </button>
              <button
                type="button"
                onClick={() => setEditingEmail(false)}
                className="px-3 py-2 border border-border text-xs font-sans rounded-sm hover:bg-muted transition-colors"
              >
                Cancel
              </button>
            </div>
          ) : (
            <div
              className={`${inputClass} flex items-center justify-between cursor-pointer hover:bg-muted/50 transition-colors`}
              onClick={() => {
                setNewEmail(authEmail);
                setEditingEmail(true);
              }}
            >
              <span>{authEmail}</span>
              <Pencil className="w-3 h-3 text-muted-foreground" />
            </div>
          )}
          <p className="text-xs text-muted-foreground mt-1">
            Changing your email requires verification at both addresses.
          </p>
        </div>
        <div>
          <label className="block text-sm font-sans font-medium text-foreground mb-1">
            Phone
          </label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Optional"
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-sm font-sans font-medium text-foreground mb-1">
            Address
          </label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="123 Main St, City, Province"
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-sm font-sans font-medium text-foreground mb-1">
            Website
          </label>
          <input
            type="url"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="https://yourwebsite.com"
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-sm font-sans font-medium text-foreground mb-1">
            Company Slogan
          </label>
          <input
            type="text"
            value={companySlogan}
            onChange={(e) => setCompanySlogan(e.target.value)}
            placeholder="e.g. Thoughtfully planned. Locally curated."
            className={inputClass}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          This information will appear on the footer of your printable invoices.
        </p>
        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
          Save Changes
        </button>
      </form>
    </div>
  );
};

export default AdminProfile;
