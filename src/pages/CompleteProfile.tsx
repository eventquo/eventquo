import { useState, useMemo, useEffect, useCallback } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Helmet } from "react-helmet-async";
import { Loader2, Eye, EyeOff, Check, X, Camera, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

const PASSWORD_RULES = [
  { label: "One uppercase letter", test: (p: string) => /[A-Z]/.test(p) },
  { label: "One lowercase letter", test: (p: string) => /[a-z]/.test(p) },
  { label: "One number", test: (p: string) => /[0-9]/.test(p) },
  { label: "One special character", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
  { label: "At least 8 characters", test: (p: string) => p.length >= 8 },
];

const PROFILE_SELECT = "first_name, last_name, full_name, phone, email, avatar_url";
const INVITE_SETUP_STORAGE_KEY = "pending_invite_profile_setup";

type ProfileRow = {
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  avatar_url: string | null;
};

const CompleteProfile = () => {
  const { user, loading, refreshRole } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [profileExists, setProfileExists] = useState(false);
  const [hasInviteContext, setHasInviteContext] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<"password" | "profile">("password");

  const passwordValid = useMemo(() => PASSWORD_RULES.every((r) => r.test(password)), [password]);
  const passwordsMatch = password === confirmPassword && confirmPassword.length > 0;

  const applyProfileData = useCallback((data?: Partial<ProfileRow> | null) => {
    if (!data) return;
    setFirstName(data.first_name || "");
    setLastName(data.last_name || "");
    setPhone(data.phone || "");
    setAvatarPreview(data.avatar_url || null);
  }, []);

  const emitProfileUpdated = useCallback((data: Partial<ProfileRow>) => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent("profile-updated", {
        detail: {
          full_name: data.full_name || null,
          first_name: data.first_name || null,
          last_name: data.last_name || null,
          email: data.email || user?.email || null,
          avatar_url: data.avatar_url || null,
        },
      })
    );
  }, [user?.email]);

  const buildProfilePayload = useCallback((overrides: Record<string, any> = {}) => {
    if (!user) return null;

    return {
      id: user.id,
      first_name: firstName.trim() || null,
      last_name: lastName.trim() || null,
      full_name: `${firstName.trim()} ${lastName.trim()}`.trim() || null,
      phone: phone.trim() || null,
      email: user.email || null,
      ...overrides,
    };
  }, [firstName, lastName, phone, user]);

  const saveProfile = useCallback(async (overrides: Record<string, any> = {}) => {
    const payload = buildProfilePayload(overrides);
    if (!payload || !user) {
      return { data: null, error: { message: "No authenticated user" } };
    }

    let result: any;

    if (profileExists) {
      const { id, ...updatePayload } = payload;
      result = await supabase
        .from("profiles")
        .update(updatePayload)
        .eq("id", user.id)
        .select(PROFILE_SELECT)
        .maybeSingle();

      if (!result.error && !result.data) {
        result = await supabase
          .from("profiles")
          .insert(payload)
          .select(PROFILE_SELECT)
          .single();
      }
    } else {
      result = await supabase
        .from("profiles")
        .insert(payload)
        .select(PROFILE_SELECT)
        .single();
    }

    if (!result.error && result.data) {
      setProfileExists(true);
      applyProfileData(result.data);
    }

    return result;
  }, [applyProfileData, buildProfilePayload, profileExists, user]);

  useEffect(() => {
    if (!user) return;

    const load = async () => {
      const { data } = await supabase
        .from("profiles")
        .select(PROFILE_SELECT)
        .eq("id", user.id)
        .maybeSingle();

      if (data) {
        setProfileExists(true);
        applyProfileData(data);
        return;
      }

      setProfileExists(false);
      const fullName = String(user.user_metadata?.full_name || "").trim();
      const [metaFirst = "", ...metaLast] = fullName.split(" ");
      applyProfileData({
        first_name: String(user.user_metadata?.first_name || metaFirst || ""),
        last_name: String(user.user_metadata?.last_name || metaLast.join(" ") || ""),
        phone: String(user.user_metadata?.phone || ""),
        avatar_url: String(user.user_metadata?.avatar_url || "") || null,
      });
    };

    void load();
  }, [applyProfileData, user]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const meta = user?.user_metadata || {};
    const nextHasInviteContext =
      searchParams.get("invite") === "1" ||
      window.location.hash.includes("type=invite") ||
      meta.admin_invite === true ||
      window.sessionStorage.getItem(INVITE_SETUP_STORAGE_KEY) === "true";

    if (nextHasInviteContext) {
      window.sessionStorage.setItem(INVITE_SETUP_STORAGE_KEY, "true");
    }

    setHasInviteContext(nextHasInviteContext);
  }, [searchParams, user?.user_metadata]);

  useEffect(() => {
    if (!user || loading) return;
    if (!hasInviteContext) {
      navigate("/dashboard", { replace: true });
    }
  }, [user, loading, hasInviteContext, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5MB");
      return;
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleSetPassword = async () => {
    if (!passwordValid || !passwordsMatch) return;
    setSubmitting(true);

    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(INVITE_SETUP_STORAGE_KEY, "true");
      }

      setHasInviteContext(true);
      setStep("profile");
    } catch (e: any) {
      toast.error(e.message || "Failed to set password");
    }

    setSubmitting(false);
  };

  const handleCompleteProfile = async () => {
    if (!firstName.trim()) {
      toast.error("First name is required");
      return;
    }
    setSubmitting(true);

    try {
      let nextAvatarUrl = avatarPreview && !avatarPreview.startsWith("blob:") ? avatarPreview : null;

      if (avatarFile) {
        const ext = avatarFile.name.split(".").pop();
        const path = `${user.id}/avatar.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(path, avatarFile, { upsert: true });
        if (uploadError) throw uploadError;
        const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(path);
        nextAvatarUrl = `${urlData.publicUrl}?t=${Date.now()}`;
        setAvatarPreview(nextAvatarUrl);
      }

      const { data: savedProfile, error: profileError } = await saveProfile({
        avatar_url: nextAvatarUrl,
      });

      if (profileError) throw profileError;

      const syncedProfile = {
        full_name: savedProfile?.full_name || `${firstName.trim()} ${lastName.trim()}`.trim() || null,
        first_name: savedProfile?.first_name || firstName.trim() || null,
        last_name: savedProfile?.last_name || lastName.trim() || null,
        phone: savedProfile?.phone || phone.trim() || null,
        email: savedProfile?.email || user.email || null,
        avatar_url: savedProfile?.avatar_url || nextAvatarUrl || null,
      };

      void supabase
        .from("staff_profiles")
        .update({ phone: phone.trim() || null })
        .eq("user_id", user.id)
        .then(({ error }) => {
          if (error) {
            console.warn("Staff profile sync warning:", error);
          }
        });

      await supabase.auth.updateUser({
        data: {
          admin_invite: false,
          profile_complete: true,
          full_name: syncedProfile.full_name || "",
          first_name: syncedProfile.first_name || "",
          last_name: syncedProfile.last_name || "",
          phone: syncedProfile.phone || "",
          avatar_url: syncedProfile.avatar_url || "",
        },
      });

      emitProfileUpdated(syncedProfile);

      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem(INVITE_SETUP_STORAGE_KEY);
      }

      await refreshRole();
      toast.success("Welcome to EventQuo!");
      navigate("/dashboard", { replace: true });
    } catch (e: any) {
      toast.error(e.message || "Failed to save profile");
    }

    setSubmitting(false);
  };

  const logoUrl = "https://wbidlizbdvoqneagxddb.supabase.co/storage/v1/object/public/email-assets/logo.png";

  return (
    <>
      <Helmet>
        <title>Complete Your Profile | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="min-h-screen bg-background flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          {/* Logo */}
          <div className="text-center mb-8">
            <img src={logoUrl} alt="EventQuo" className="h-8 mx-auto mb-6" />
            <h1 className="text-2xl font-serif font-medium text-foreground">
              {step === "password" ? "Set Your Password" : "Complete Your Profile"}
            </h1>
            <p className="text-sm text-muted-foreground mt-2">
              {step === "password"
                ? "Create a secure password for your account."
                : "Tell us a little about yourself."}
            </p>
          </div>

          <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
            {step === "password" ? (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1.5 block">
                    Email
                  </label>
                  <Input value={user.email || ""} disabled className="bg-muted" />
                </div>

                <div>
                  <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1.5 block">
                    Password
                  </label>
                  <div className="relative">
                    <Input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Password rules */}
                {password.length > 0 && (
                  <div className="space-y-1">
                    {PASSWORD_RULES.map((rule) => (
                      <div key={rule.label} className="flex items-center gap-2 text-xs">
                        {rule.test(password) ? (
                          <Check className="w-3 h-3 text-green-600" />
                        ) : (
                          <X className="w-3 h-3 text-muted-foreground" />
                        )}
                        <span className={rule.test(password) ? "text-green-600" : "text-muted-foreground"}>
                          {rule.label}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {passwordValid && (
                  <div>
                    <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1.5 block">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Input
                        type={showConfirmPassword ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm your password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {confirmPassword.length > 0 && !passwordsMatch && (
                      <p className="text-xs text-destructive mt-1">Passwords do not match</p>
                    )}
                  </div>
                )}

                <Button
                  onClick={handleSetPassword}
                  disabled={!passwordValid || !passwordsMatch || submitting}
                  className="w-full mt-2"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                  Continue
                </Button>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Avatar */}
                <div className="flex justify-center">
                  <label className="relative cursor-pointer group">
                    <div className="w-20 h-20 rounded-full bg-muted border-2 border-border flex items-center justify-center overflow-hidden group-hover:border-primary transition-colors">
                      {avatarPreview ? (
                        <img src={avatarPreview} alt="Avatar" className="w-full h-full object-cover" />
                      ) : (
                        <User className="w-8 h-8 text-muted-foreground" />
                      )}
                    </div>
                    <div className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow">
                      <Camera className="w-3 h-3" />
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarChange}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1.5 block">
                      First Name *
                    </label>
                    <Input
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="First name"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1.5 block">
                      Last Name
                    </label>
                    <Input
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Last name"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1.5 block">
                    Phone
                  </label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(555) 123-4567"
                  />
                </div>

                <Button
                  onClick={handleCompleteProfile}
                  disabled={!firstName.trim() || submitting}
                  className="w-full mt-2"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                  Get Started
                </Button>
              </div>
            )}
          </div>

          {/* Step indicator */}
          <div className="flex justify-center gap-2 mt-6">
            <div className={`w-2 h-2 rounded-full ${step === "password" ? "bg-primary" : "bg-muted-foreground/30"}`} />
            <div className={`w-2 h-2 rounded-full ${step === "profile" ? "bg-primary" : "bg-muted-foreground/30"}`} />
          </div>
        </div>
      </div>
    </>
  );
};

export default CompleteProfile;
