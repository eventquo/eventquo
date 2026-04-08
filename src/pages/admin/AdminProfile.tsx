import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Save, Pencil, Camera, User, Phone } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const PROFILE_SELECT = "full_name, email, phone, first_name, last_name, address, website, company_slogan, avatar_url";

type ProfileRow = {
  full_name: string | null;
  email: string | null;
  phone: string | null;
  first_name: string | null;
  last_name: string | null;
  address: string | null;
  website: string | null;
  company_slogan: string | null;
  avatar_url: string | null;
};

const AdminProfile = () => {
  const { user } = useAuth();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [website, setWebsite] = useState("");
  const [companySlogan, setCompanySlogan] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [profileExists, setProfileExists] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [editingEmail, setEditingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [changingEmail, setChangingEmail] = useState(false);

  const authEmail = user?.email || "";

  const emitProfileUpdated = useCallback((data: Partial<ProfileRow> = {}) => {
    if (typeof window === "undefined") return;
    const first = data.first_name || "";
    const last = data.last_name || "";
    const full = data.full_name || [first, last].filter(Boolean).join(" ") || null;
    window.dispatchEvent(
      new CustomEvent("profile-updated", {
        detail: {
          full_name: full,
          first_name: first,
          last_name: last,
          email: data.email || authEmail || null,
          avatar_url: data.avatar_url || null,
        },
      })
    );
  }, [authEmail]);

  const applyProfileData = useCallback((data: Partial<ProfileRow>) => {
    setFirstName(data.first_name || "");
    setLastName(data.last_name || "");
    setPhone(data.phone || "");
    setAddress(data.address || "");
    setWebsite(data.website || "");
    setCompanySlogan(data.company_slogan || "");
    setAvatarUrl(data.avatar_url || null);
  }, []);

  const applyMetadataFallback = useCallback(() => {
    const fullName = String(user?.user_metadata?.full_name || "").trim();
    const [metaFirst = "", ...metaLast] = fullName.split(" ");
    const fallbackData: Partial<ProfileRow> = {
      first_name: String(user?.user_metadata?.first_name || metaFirst || ""),
      last_name: String(user?.user_metadata?.last_name || metaLast.join(" ") || ""),
      phone: String(user?.user_metadata?.phone || ""),
      avatar_url: String(user?.user_metadata?.avatar_url || "") || null,
      email: authEmail || null,
    };
    applyProfileData(fallbackData);
    emitProfileUpdated(fallbackData);
  }, [applyProfileData, authEmail, emitProfileUpdated, user?.user_metadata]);

  const syncAuthMetadata = useCallback(async (data: Partial<ProfileRow>) => {
    try {
      await supabase.auth.updateUser({
        data: {
          full_name: data.full_name || [data.first_name || "", data.last_name || ""].filter(Boolean).join(" "),
          first_name: data.first_name || "",
          last_name: data.last_name || "",
          phone: data.phone || "",
          avatar_url: data.avatar_url || "",
        },
      });
    } catch (error) {
      console.warn("Profile metadata sync warning:", error);
    }
  }, []);

  const loadProfile = useCallback(async () => {
    if (!user) return;

    setLoading(true);
    const { data, error } = await supabase
      .from("profiles")
      .select(PROFILE_SELECT)
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      console.error("Profile load error:", error);
    }

    if (data) {
      setProfileExists(true);
      applyProfileData(data);
      emitProfileUpdated(data);
    } else {
      setProfileExists(false);
      applyMetadataFallback();
    }

    setLoading(false);
  }, [applyMetadataFallback, applyProfileData, emitProfileUpdated, user]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const buildProfilePayload = (overrides: Record<string, any> = {}) => {
    if (!user) return null;

    return {
      id: user.id,
      full_name: `${firstName.trim()} ${lastName.trim()}`.trim(),
      email: authEmail,
      first_name: firstName.trim() || null,
      last_name: lastName.trim() || null,
      phone: phone.trim() || null,
      address: address.trim() || null,
      website: website.trim() || null,
      company_slogan: companySlogan.trim() || null,
      ...overrides,
    };
  };

  const saveProfile = async (overrides: Record<string, any> = {}) => {
    const payload = buildProfilePayload(overrides);
    if (!payload || !user) {
      return { error: { message: "No authenticated user" } };
    }

    let result: { data?: ProfileRow | null; error?: { message?: string } | null };

    if (profileExists) {
      const { id, ...updatePayload } = payload;
      result = await ((supabase
        .from("profiles")
        .update(updatePayload as any)
        .eq("id", user.id)
        .select(PROFILE_SELECT)
        .maybeSingle()) as any);

      if (!result.error && !result.data) {
        result = await ((supabase
          .from("profiles")
          .insert(payload as any)
          .select(PROFILE_SELECT)
          .single()) as any);
      }
    } else {
      result = await ((supabase
        .from("profiles")
        .insert(payload as any)
        .select(PROFILE_SELECT)
        .single()) as any);
    }

    if (!result.error && result.data) {
      setProfileExists(true);
      applyProfileData(result.data);
      emitProfileUpdated(result.data);
      await syncAuthMetadata(result.data);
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
      console.error("Avatar profile save error:", error);
      toast.error("Failed to save photo");
      setUploadingAvatar(false);
      return;
    }

    setAvatarUrl(publicUrl);
    emitProfileUpdated({
      first_name: firstName.trim() || null,
      last_name: lastName.trim() || null,
      full_name: `${firstName.trim()} ${lastName.trim()}`.trim() || null,
      email: authEmail || null,
      avatar_url: publicUrl,
    });
    setUploadingAvatar(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    toast.success("Photo updated");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setSaving(true);
    const { error } = await saveProfile();

    if (error) {
      console.error("Profile update error:", error);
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

  const initials = [firstName.charAt(0), lastName.charAt(0)].filter(Boolean).join("").toUpperCase() || authEmail.charAt(0).toUpperCase();

  return (
    <div className="max-w-2xl">
      <h2 className="text-xl font-semibold text-foreground mb-6">My Profile</h2>

      <div className="flex items-center gap-6 mb-8 p-6 bg-background border border-border rounded-xl">
        <div className="relative group">
          <Avatar className="h-24 w-24 border-2 border-border">
            <AvatarImage key={avatarUrl || "no-avatar"} src={avatarUrl || undefined} alt="Profile" />
            <AvatarFallback className="bg-accent/10 text-accent text-2xl font-semibold">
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
        <div className="min-w-0">
          <h2 className="text-xl font-serif font-medium text-foreground">
            {firstName || lastName ? `${firstName} ${lastName}`.trim() : "Your Name"}
          </h2>
          <p className="text-sm text-muted-foreground">{authEmail}</p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="text-xs text-accent hover:text-accent/80 font-medium mt-2 transition-colors"
          >
            {avatarUrl ? "Change photo" : "Upload photo"}
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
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
