import { useState, useEffect, useRef, useMemo } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Save, Pencil, Camera, User, Phone, MapPin, Globe, MessageSquareQuote, Mail, Smartphone, Hash, Briefcase, PenLine, Copy, CircleDot } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { buildProfileSignature } from "@/lib/buildProfileSignature";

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
  const [chatIdleMinutes, setChatIdleMinutes] = useState<number | null>(15);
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
        .select("full_name, email, phone, first_name, last_name, address, website, company_slogan, company_name, job_title, mobile_phone, phone_extension, avatar_url, always_include_signature, chat_idle_minutes")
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
        {
          const mins = (data as any).chat_idle_minutes;
          setChatIdleMinutes(mins === null || mins === undefined ? null : Number(mins));
        }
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
      chat_idle_minutes: chatIdleMinutes,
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

  const signatureHtml = useMemo(
    () =>
      buildProfileSignature({
        first_name: firstName,
        last_name: lastName,
        email: authEmail,
        phone,
        mobile_phone: mobilePhone,
        phone_extension: phoneExtension,
        job_title: jobTitle,
        company_name: companyName,
        website,
        avatar_url: avatarUrl || undefined,
      }),
    [firstName, lastName, authEmail, phone, mobilePhone, phoneExtension, jobTitle, companyName, website, avatarUrl]
  );

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const initials = [firstName.charAt(0), lastName.charAt(0)].filter(Boolean).join("").toUpperCase() || authEmail.charAt(0).toUpperCase();

  const handleCopyHtml = async () => {
    try {
      await navigator.clipboard.writeText(signatureHtml);
      toast.success("Signature HTML copied to clipboard");
    } catch {
      toast.error("Couldn't copy. Select & copy manually.");
    }
  };

  return (
    <div className="max-w-2xl">
      <h2 className="text-xl font-semibold text-foreground mb-6">My Profile</h2>

      {/* Live HTML Email Signature Preview */}
      <div className="mb-8 p-6 bg-background border border-border rounded-xl">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h3 className="text-sm font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
              <PenLine className="w-4 h-4" /> Your Email Signature
            </h3>
            <p className="text-[11px] text-muted-foreground mt-1">
              Auto-built from the fields below — this is exactly what recipients see.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              className="gap-1.5"
            >
              {uploadingAvatar ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
              {avatarUrl ? "Change photo" : "Upload photo"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyHtml}
              disabled={!signatureHtml}
              className="gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" /> Copy HTML
            </Button>
          </div>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleAvatarUpload}
          className="hidden"
        />
        <div className="rounded-lg border border-border bg-muted/20 p-5 overflow-x-auto">
          {signatureHtml ? (
            <div dangerouslySetInnerHTML={{ __html: signatureHtml }} />
          ) : (
            <p className="text-sm text-muted-foreground italic">
              Add your name below to generate your signature.
            </p>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground mt-4 pt-4 border-t border-border">
          This signature is automatically added to your emails when "Include signature" is on.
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
          <div className="flex items-start justify-between gap-4 rounded-lg border border-border bg-muted/30 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Always include my email signature</p>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                When on, your auto-built signature (preview above) is automatically appended to one-off emails sent from a contact's page. You can still toggle it off per email.
              </p>
            </div>
            <Switch
              checked={alwaysIncludeSignature}
              onCheckedChange={setAlwaysIncludeSignature}
              className="mt-0.5 shrink-0"
            />
          </div>
        </div>

        {/* Live Chat Availability */}
        <div className="p-6 bg-background border border-border rounded-xl space-y-5">
          <h3 className="text-sm font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
            <CircleDot className="w-4 h-4" /> Live Chat Availability
          </h3>
          <div className="space-y-1.5">
            <Label className="text-sm font-medium text-foreground">
              Show me as away after this much inactivity
            </Label>
            <Select
              value={chatIdleMinutes === null ? "never" : String(chatIdleMinutes)}
              onValueChange={(v) => setChatIdleMinutes(v === "never" ? null : Number(v))}
            >
              <SelectTrigger className="mt-1.5 max-w-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="5">5 minutes</SelectItem>
                <SelectItem value="10">10 minutes</SelectItem>
                <SelectItem value="15">15 minutes</SelectItem>
                <SelectItem value="30">30 minutes</SelectItem>
                <SelectItem value="60">60 minutes</SelectItem>
                <SelectItem value="never">Never (stay online while the app is open)</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              If you walk away without closing the app, visitors stop seeing you as online. You come back
              online automatically as soon as you use your computer again.
            </p>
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
