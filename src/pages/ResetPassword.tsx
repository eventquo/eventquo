import { useState, useEffect, useMemo } from "react";
import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { Lock, Loader2, Check, X, Eye, EyeOff, CheckCircle } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const PASSWORD_RULES = [
  { label: "One uppercase letter", test: (p: string) => /[A-Z]/.test(p) },
  { label: "One lowercase letter", test: (p: string) => /[a-z]/.test(p) },
  { label: "One number", test: (p: string) => /[0-9]/.test(p) },
  { label: "One special character", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
  { label: "At least 8 characters", test: (p: string) => p.length >= 8 },
];

const ResetPassword = () => {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);

  const passwordValid = useMemo(() => PASSWORD_RULES.every((r) => r.test(password)), [password]);
  const passwordsMatch = password === confirmPassword && confirmPassword.length > 0;

  useEffect(() => {
    const hash = window.location.hash;
    if (hash.includes("type=recovery") || hash.includes("access_token")) {
      setIsRecovery(true);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!passwordValid) { setError("Password does not meet the requirements."); return; }
    if (!passwordsMatch) { setError("Passwords do not match."); return; }

    setSubmitting(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (error) {
      setError(error.message);
    } else {
      setSuccess(true);
      await supabase.auth.signOut();
      setTimeout(() => navigate("/auth", { replace: true }), 3000);
    }
  };

  const inputClass = "w-full px-4 py-3 border border-border rounded-sm font-sans text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-accent bg-background text-foreground pl-10 pr-10";

  return (
    <>
      <Helmet>
        <title>Reset Password | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <Navbar />
      <main className="pt-28 pb-24 min-h-screen bg-cream light">
        <div className="container mx-auto px-6 max-w-md">
          <motion.div
            className="bg-background border border-border rounded-sm p-8 shadow-sm"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {success ? (
              <div className="text-center">
                <CheckCircle className="w-12 h-12 text-green-600 mx-auto mb-4" />
                <h1 className="text-2xl font-serif font-medium text-foreground mb-2">Password Updated!</h1>
                <p className="text-muted-foreground font-sans text-sm">
                  Your password has been reset. Redirecting to sign in…
                </p>
              </div>
            ) : (
              <>
                <h1 className="text-2xl font-serif font-medium text-foreground mb-2 text-center">
                  Set New Password
                </h1>
                <p className="text-muted-foreground font-sans text-sm text-center mb-6">
                  Choose a strong password for your account.
                </p>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="New password"
                      required
                      className={inputClass}
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" tabIndex={-1}>
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {password.length > 0 && (
                    <div className="bg-muted rounded-sm p-3 space-y-1">
                      {PASSWORD_RULES.map((rule) => {
                        const passes = rule.test(password);
                        return (
                          <div key={rule.label} className="flex items-center gap-2 text-xs font-sans">
                            {passes ? <Check className="w-3.5 h-3.5 text-green-600 shrink-0" /> : <X className="w-3.5 h-3.5 text-destructive shrink-0" />}
                            <span className={passes ? "text-green-700" : "text-muted-foreground"}>{rule.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {passwordValid && (
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <input
                        type={showConfirm ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-type your password"
                        required
                        className={inputClass}
                      />
                      <button type="button" onClick={() => setShowConfirm(!showConfirm)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" tabIndex={-1}>
                        {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  )}

                  {passwordValid && confirmPassword.length > 0 && (
                    <div className="flex items-center gap-2 text-xs font-sans px-1">
                      {passwordsMatch ? (
                        <><Check className="w-3.5 h-3.5 text-green-600" /><span className="text-green-700">Passwords match</span></>
                      ) : (
                        <><X className="w-3.5 h-3.5 text-destructive" /><span className="text-destructive">Passwords do not match</span></>
                      )}
                    </div>
                  )}

                  {error && <p className="text-destructive text-sm font-sans">{error}</p>}

                  <button
                    type="submit"
                    disabled={submitting || !passwordValid || !passwordsMatch}
                    className="w-full py-3 bg-[#131919] text-[#e2dad4] font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    Update Password
                  </button>
                </form>
              </>
            )}
          </motion.div>
        </div>
      </main>
      <Footer />
    </>
  );
};

export default ResetPassword;
