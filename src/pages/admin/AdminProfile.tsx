import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Save, Pencil, Camera, User, Phone, MapPin, Globe, MessageSquareQuote, Mail, Smartphone, Hash, Briefcase, PenLine } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

const AdminProfile = () => {
  const { user } = useAuth();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [mobilePhone, setMobilePhone] = useState("");
  const [phoneExtension, setPhoneExtension] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [address, setAddress] = useState("");
  const [website, setWebsite] = useState("");
  const [companySlogan, setCompanySlogan] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [alwaysIncludeSignature, setAlwaysIncludeSignature] = useState(false);
  const [emailSignature, setEmailSignature] = useState("");
  const [profileExists, setProfileExists] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Email change state
  const [editingEmail, setEditingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [changingEmail, setChangingEmail] = useState(false);

  const authEmail = user?.email || "";

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, email, phone, first_name, last_name, address, website, company_slogan, company_name, job_title, mobile_phone, phone_extension, avatar_url, always_include_signature, email_signature")
        .eq("id", user.id)
        .maybeSingle();

      if (error) {
        console.error("Profile load error:", error);
      }

      if (data) {
        setProfileExists(true);
        setFirstName((data as any).first_name || "");
        setLastName((data as any).last_name || "");
        setPhone(data.phone || "");
        setMobilePhone((data as any).mobile_phone || "");
        setPhoneExtension((data as any).phone_extension || "");
        setJobTitle((data as any).job_title || "");
        setAddress((data as any).address || "");
        setWebsite((data as any).website || "");
        setCompanySlogan((data as any).company_slogan || "");
        setCompanyName((data as any).company_name || "");
        setAvatarUrl((data as any).avatar_url || null);
        setAlwaysIncludeSignature(!!(data as any).always_include_signature);
        setEmailSignature((data as any).email_signature || "");
      } else {
        setProfileExists(false);
        const fullName = String(user.user_metadata?.full_name || "").trim();
        const [metaFirst = "", ...metaLast] = fullName.split(" ");
        setFirstName(String(user.user_metadata?.first_name || metaFirst || ""));
        setLastName(String(user.user_metadata?.last_name || metaLast.join(" ") || ""));
        setPhone(String(user.user_metadata?.phone || ""));
        setAvatarUrl(String(user.user_metadata?.avatar_url || "") || null);
      }

      setLoading(false);
    })();
  }, [user]);

  const buildProfilePayload = (overrides: Record<string, any> = {}) => {
    if (!user) return null;

    return {
      id: user.id,
      full_name: `${firstName.trim()} ${lastName.trim()}`.trim(),
      email: authEmail,
      first_name: firstName.trim() || null,
      last_name: lastName.trim() || null,
      phone: phone.trim() || null,
      mobile_phone: mobilePhone.trim() || null,
      phone_extension: phoneExtension.trim() || null,
      job_title: jobTitle.trim() || null,
      address: address.trim() || null,
      website: website.trim() || null,
      company_slogan: companySlogan.trim() || null,
      company_name: companyName.trim() || null,
      always_include_signature: alwaysIncludeSignature,
      email_signature: emailSignature.trim() || null,
      ...overrides,
    };
  };

  const saveProfile = async (overrides: Record<string, any> = {}) => {
    const payload = buildProfilePayload(overrides);
    if (!payload || !user) {
      return { error: { message: "No authenticated user" } };
    }

    if (profileExists) {
      const { id, ...updatePayload } = payload;
      return await (supabase
        .from("profiles")
        .update(updatePayload as any)
        .eq("id", user.id) as any);
    }

    const result = await (supabase
      .from("profiles")
      .insert(payload as any) as any);

    if (!result.error) {
      setProfileExists(true);
    }

    return result;
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5MB");
      return;
    }

    setUploadingAvatar(true);
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${user.id}/avatar.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true });

    if (uploadError) {
      toast.error("Failed to upload photo");
      setUploadingAvatar(false);
      return;
    }

    const { data: urlData } = supabase.storage
      .from("avatars")
      .getPublicUrl(path);

    const publicUrl = `${urlData.publicUrl}?t=${Date.now()}`;

    const { error } = await saveProfile({ avatar_url: publicUrl });
    if (error) {
      console.error("Avatar profile upsert error:", error);
      toast.error("Failed to save photo");
      setUploadingAvatar(false);
      return;
    }

    setAvatarUrl(publicUrl);
    setUploadingAvatar(false);
    toast.success("Photo updated");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    const { error } = await saveProfile();

    if (error) {
      console.error("Profile update error:", error, "profileExists:", profileExists, "userId:", user.id);
      toast.error("Failed to update profile: " + error.message);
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

  const initials = [firstName.charAt(0), lastName.charAt(0)].filter(Boolean).join("").toUpperCase() || authEmail.charAt(0).toUpperCase();

  return (
    <div className="max-w-2xl">
      <h2 className="text-xl font-semibold text-foreground mb-6">My Profile</h2>

      {/* Signature-style Profile Card */}
      <div className="mb-8 p-6 bg-background border border-border rounded-xl">
        <div className="flex items-start gap-5">
          <div className="relative group shrink-0">
            <Avatar className="h-20 w-20 border-2 border-border">
              <AvatarImage src={avatarUrl || undefined} alt="Profile" />
              <AvatarFallback className="bg-accent/10 text-accent text-xl font-semibold">
                {initials}
              </AvatarFallback>
            </Avatar>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              className="absolute inset-0 flex items-center justify-center bg-foreground/40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              {uploadingAvatar ? (
                <Loader2 className="w-5 h-5 text-background animate-spin" />
              ) : (
                <Camera className="w-5 h-5 text-background" />
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarUpload}
              className="hidden"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-serif font-medium text-foreground leading-tight">
              {firstName || lastName ? `${firstName} ${lastName}`.trim() : "Your Name"}
            </h2>
            {jobTitle && (
              <p className="text-sm text-muted-foreground mt-0.5">{jobTitle}</p>
            )}
            {companyName && (
              <p className="text-[11px] font-sans font-semibold tracking-widest uppercase text-foreground mt-1.5">
                {companyName}
              </p>
            )}
            <div className="w-7 h-0.5 bg-accent/40 my-2.5" />
            <div className="space-y-1 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <Mail className="w-3 h-3 shrink-0" />
                <span className="truncate">{authEmail}</span>
              </div>
              {phone && (
                <div className="flex items-center gap-2">
                  <Phone className="w-3 h-3 shrink-0" />
                  <span>{phone}{phoneExtension ? ` ext. ${phoneExtension}` : ""}</span>
                </div>
              )}
              {mobilePhone && (
                <div className="flex items-center gap-2">
                  <Smartphone className="w-3 h-3 shrink-0" />
                  <span>{mobilePhone} <span className="text-[10px]">(mobile)</span></span>
                </div>
              )}
              {website && (
                <div className="flex items-center gap-2">
                  <Globe className="w-3 h-3 shrink-0" />
                  <span className="truncate">{website}</span>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-xs text-accent hover:text-accent/80 font-medium mt-3 transition-colors"
            >
              {avatarUrl ? "Change photo" : "Upload photo"}
            </button>
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground mt-4 pt-4 border-t border-border">
          This is how you'll appear in email signatures. Use the "Use my profile" button in the email builder to apply it.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Personal Details */}
        <div className="p-6 bg-background border border-border rounded-xl space-y-5">
          <h3 className="text-sm font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
            <User className="w-4 h-4" /> Personal Details
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-sm font-medium text-foreground">First Name</Label>
              <Input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label className="text-sm font-medium text-foreground">Last Name</Label>
              <Input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="mt-1.5"
              />
            </div>
          </div>

          <div>
            <Label className="text-sm font-medium text-foreground">Email</Label>
            {editingEmail ? (
              <div className="flex gap-2 mt-1.5">
                <Input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  autoFocus
                  placeholder="Enter new email"
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={handleEmailChange}
                  disabled={changingEmail}
                  className="whitespace-nowrap"
                >
                  {changingEmail ? <Loader2 className="w-3 h-3 animate-spin" /> : "Verify"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setEditingEmail(false)}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <div
                className="mt-1.5 flex items-center justify-between px-3 py-2 border border-border rounded-md text-sm bg-muted/30 cursor-pointer hover:bg-muted/50 transition-colors"
                onClick={() => {
                  setNewEmail(authEmail);
                  setEditingEmail(true);
                }}
              >
                <span className="text-foreground">{authEmail}</span>
                <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
              </div>
            )}
            <p className="text-[11px] text-muted-foreground mt-1.5">
              Changing your email requires verification at both addresses.
            </p>
          </div>

          <div>
            <Label className="text-sm font-medium text-foreground flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-muted-foreground" /> Job Title / Role
            </Label>
            <Input
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="e.g. Lead Coordinator"
              className="mt-1.5"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-muted-foreground" /> Phone
              </Label>
              <Input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Optional"
                className="mt-1.5"
              />
            </div>
            <div>
              <Label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-muted-foreground" /> Extension
              </Label>
              <Input
                value={phoneExtension}
                onChange={(e) => setPhoneExtension(e.target.value)}
                placeholder="101"
                className="mt-1.5"
              />
            </div>
          </div>

          <div>
            <Label className="text-sm font-medium text-foreground flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-muted-foreground" /> Mobile / Cell
            </Label>
            <Input
              type="tel"
              value={mobilePhone}
              onChange={(e) => setMobilePhone(e.target.value)}
              placeholder="Optional"
              className="mt-1.5"
            />
          </div>

          <div>
            <Label className="text-sm font-medium text-foreground flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-muted-foreground" /> Website
            </Label>
            <Input
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="www.yourcompany.com"
              className="mt-1.5"
            />
          </div>
        </div>

        {/* Email Sending Defaults */}
        <div className="p-6 bg-background border border-border rounded-xl space-y-5">
          <h3 className="text-sm font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
            <PenLine className="w-4 h-4" /> Email Sending Defaults
          </h3>

          {/* Email Signature editor */}
          <div className="space-y-2">
            <Label htmlFor="email-signature" className="text-sm font-medium text-foreground">
              Email Signature
            </Label>
            <textarea
              id="email-signature"
              value={emailSignature}
              onChange={(e) => setEmailSignature(e.target.value)}
              rows={6}
              placeholder={"Best,\nJane Smith\nLead Planner | Acme Events\n(555) 123-4567"}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            />
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              This is appended to the bottom of one-off emails you send from a contact's page. Each team member has their own.
            </p>
            {emailSignature.trim() && (
              <div className="mt-2 rounded-lg border border-border bg-muted/30 px-4 py-3">
                <p className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2">
                  Preview
                </p>
                <div
                  className="text-sm text-foreground whitespace-pre-wrap"
                  dangerouslySetInnerHTML={{ __html: `--<br/>${emailSignature.replace(/\n/g, "<br/>")}` }}
                />
              </div>
            )}
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg border border-border bg-muted/30 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Always include my email signature</p>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                When on, your signature is automatically appended to one-off emails sent from a contact's page. You can still toggle it off per email.
              </p>
            </div>
            <Switch
              checked={alwaysIncludeSignature}
              onCheckedChange={setAlwaysIncludeSignature}
              className="mt-0.5 shrink-0"
            />
          </div>
        </div>

        <Button type="submit" disabled={saving} className="gap-2">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Changes
        </Button>
      </form>
    </div>
  );
};

export default AdminProfile;
