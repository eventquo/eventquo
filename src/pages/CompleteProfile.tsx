import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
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

const CompleteProfile = () => {
  const { user, loading, refreshRole } = useAuth();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<"password" | "profile" | "checking">("checking");
  const [isExistingUser, setIsExistingUser] = useState(false);

  const passwordValid = useMemo(() => PASSWORD_RULES.every((r) => r.test(password)), [password]);
  const passwordsMatch = password === confirmPassword && confirmPassword.length > 0;

  // Pre-fill from existing profile data and determine if user already has a password.
  // IMPORTANT: only run this once per user id — after the user sets their password,
  // Supabase fires USER_UPDATED which would otherwise reset us back to the password step
  // (the client cannot see identity_data.hashed_password, so detection is unreliable).
  const initializedForUserId = (window as any).__completeProfileInitFor as string | undefined;
  useEffect(() => {
    if (!user) return;
    if ((window as any).__completeProfileInitFor === user.id) return;
    (window as any).__completeProfileInitFor = user.id;

    const load = async () => {
      const { data } = await supabase
        .from("profiles")
        .select("first_name, last_name, phone, avatar_url")
        .eq("id", user.id)
        .maybeSingle();
      if (data) {
        setFirstName(data.first_name || "");
        setLastName(data.last_name || "");
        setPhone(data.phone || "");
        if (data.avatar_url) setAvatarPreview(data.avatar_url);
      }

      const meta: any = user.user_metadata || {};

      // Treat as needing password only if explicitly invited AND password not yet set in this flow.
      const needsPassword = meta.admin_invite === true && meta.password_set !== true;

      // Has logged in before (sign-in well after creation) — established user
      const hasSignedInBefore = user.last_sign_in_at && user.created_at &&
        new Date(user.last_sign_in_at).getTime() > new Date(user.created_at).getTime() + 60000;

      if (!needsPassword || hasSignedInBefore) {
        setIsExistingUser(true);
        setStep("profile");
      } else {
        setStep("password");
      }
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // If user already has a password set and profile filled, redirect to dashboard
  useEffect(() => {
    if (!user || loading) return;
    // Check if this is actually an invited user who needs setup
    const meta = user.user_metadata || {};
    if (meta.admin_invite !== true && !window.location.hash.includes("type=invite")) {
      // Not an invite flow — send to dashboard
      navigate("/dashboard", { replace: true });
    }
  }, [user, loading, navigate]);

  if (loading || step === "checking") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) {
    navigate("/auth", { replace: true });
    return null;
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
      const { error } = await supabase.auth.updateUser({
        password,
        data: { password_set: true },
      });
      if (error) throw error;
      // Clear form so the password field doesn't sit populated, and advance.
      setPassword("");
      setConfirmPassword("");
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
      let avatarUrl: string | undefined;

      // Upload avatar if selected
      if (avatarFile) {
        const ext = avatarFile.name.split(".").pop();
        const path = `${user.id}/avatar.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(path, avatarFile, { upsert: true });
        if (uploadError) throw uploadError;
        const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(path);
        avatarUrl = urlData.publicUrl;
      }

      // Update profile
      const profileUpdate: Record<string, any> = {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        full_name: `${firstName.trim()} ${lastName.trim()}`.trim(),
        phone: phone.trim(),
      };
      if (avatarUrl) profileUpdate.avatar_url = avatarUrl;

      // Use upsert to handle cases where profile row may not exist yet
      const { error: profileError } = await supabase
        .from("profiles")
        .upsert({
          id: user.id,
          email: user.email || "",
          ...profileUpdate,
        }, { onConflict: "id" });

      if (profileError) throw profileError;

      // Also update staff_profiles phone if they have one
      const { data: staffProfile } = await supabase
        .from("staff_profiles")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();
      if (staffProfile) {
        await supabase
          .from("staff_profiles")
          .update({ phone: phone.trim() })
          .eq("user_id", user.id);
      }

      // Clear the invite metadata so they aren't sent back here
      await supabase.auth.updateUser({
        data: { admin_invite: false, profile_complete: true },
      });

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
