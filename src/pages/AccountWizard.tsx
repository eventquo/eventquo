import { invokeTwilio } from "@/lib/invokeTwilio";
import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  Upload, X, Plus, Trash2, Globe, Clock, DollarSign,
  Mail, MessageSquare, Users, CreditCard, FileSpreadsheet,
  Calendar, Bell, Link2, PenTool, PartyPopper, Sparkles,
  Loader2, CheckCircle2, XCircle, Eye, EyeOff, Info,
  Camera, CalendarHeart, Music, Building2, Check,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import WizardShell from "@/components/wizard/WizardShell";
import StepHeader from "@/components/wizard/StepHeader";
import ExamplePreview from "@/components/wizard/ExamplePreview";
import { useAccountWizard, type WizardData } from "@/hooks/useAccountWizard";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

// ─── Timezone options ────────────────────────────────
const TIMEZONES = [
  "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles",
  "America/Toronto", "America/Vancouver", "America/Phoenix",
  "Europe/London", "Europe/Paris", "Europe/Berlin",
  "Asia/Dubai", "Asia/Singapore", "Asia/Tokyo",
  "Australia/Sydney", "Pacific/Auckland",
];

const CURRENCIES = [
  { value: "USD", label: "USD ($)" },
  { value: "CAD", label: "CAD (CA$)" },
  { value: "EUR", label: "EUR (€)" },
  { value: "GBP", label: "GBP (£)" },
  { value: "AUD", label: "AUD (A$)" },
];

const AccountWizard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const wizard = useAccountWizard();
  const { currentStep, data, progress, updateData, next, back, skip } = wizard;
  const confettiFired = useRef(false);

  // Step-specific validation
  const canProceed = (() => {
    switch (currentStep) {
      case 1: return data.first_name.trim().length > 0;
      case 2: return data.company_name.trim().length > 0;
      default: return true;
    }
  })();

  const handleFinish = async () => {
    try {
      // Update profile
      if (user) {
        await supabase.from("profiles").update({
          first_name: data.first_name,
          last_name: data.last_name,
          website: data.website || null,
        }).eq("id", user.id);
      }

      // Get org_id
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("org_id")
        .eq("user_id", user?.id ?? "")
        .eq("role", "admin" as any)
        .maybeSingle();

      const orgId = roleData?.org_id;

      if (orgId) {
        // Build mailing address
        const addressParts = [data.street, data.city, data.state, data.zip, data.country].filter(Boolean);
        const mailingAddress = addressParts.length > 0 ? addressParts.join(", ") : null;

        // Update organization with all collected data
        await supabase.from("organizations").update({
          name: data.company_name || undefined,
          mailing_address: mailingAddress,
          social_facebook: data.facebook || null,
          social_instagram: data.instagram || null,
          social_linkedin: data.linkedin || null,
          social_website: data.website || null,
          timezone: data.timezone || "America/New_York",
          currency: data.currency || "USD",
          // email_signature now auto-built from profile fields — not stored on org
          wizard_completed_at: new Date().toISOString(),
        } as any).eq("id", orgId);

        // Save persona selection
        if (data.persona_preset_id) {
          await (supabase.from("org_persona" as any) as any).upsert({
            org_id: orgId,
            preset_id: data.persona_preset_id,
            is_custom: false,
            custom_modules: [],
            custom_event_tabs: [],
            custom_sidebar: [],
            custom_hidden_cards: [],
          }, { onConflict: "org_id" });
        }

        // Upload logo
        if (data.logo_file) {
          const ext = data.logo_file.name.split(".").pop();
          const path = `${orgId}/logo.${ext}`;
          const { data: uploadData } = await supabase.storage.from("avatars").upload(path, data.logo_file, { upsert: true });
          if (uploadData?.path) {
            const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(uploadData.path);
            await supabase.from("organizations").update({ logo_url: urlData.publicUrl }).eq("id", orgId);
          }
        }

        // Upload letterhead
        if (data.letterhead_file) {
          const ext = data.letterhead_file.name.split(".").pop();
          const path = `${orgId}/letterhead.${ext}`;
          const { data: uploadData } = await supabase.storage.from("avatars").upload(path, data.letterhead_file, { upsert: true });
          if (uploadData?.path) {
            const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(uploadData.path);
            await supabase.from("organizations").update({ header_image_url: urlData.publicUrl }).eq("id", orgId);
          }
        }

        // Upload footer
        if (data.footer_file) {
          const ext = data.footer_file.name.split(".").pop();
          const path = `${orgId}/footer.${ext}`;
          const { data: uploadData } = await supabase.storage.from("avatars").upload(path, data.footer_file, { upsert: true });
          if (uploadData?.path) {
            const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(uploadData.path);
            await supabase.from("organizations").update({ footer_image_url: urlData.publicUrl }).eq("id", orgId);
          }
        }

        // Save lead labels as client_types
        if (data.lead_labels.filter(Boolean).length > 0) {
          const colors = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4"];
          const rows = data.lead_labels.filter(Boolean).map((label, i) => ({
            org_id: orgId,
            key: label.toLowerCase().replace(/\s+/g, "_"),
            label,
            color: colors[i % colors.length],
            sort_order: i,
          }));
          await supabase.from("client_types").upsert(rows, { onConflict: "org_id,key" } as any);
        }

        // Save pipeline stages
        if (data.pipeline_stages.filter(Boolean).length > 0) {
          const stageColors = ["#3b82f6", "#f59e0b", "#22c55e", "#8b5cf6", "#ef4444"];
          const stageRows = data.pipeline_stages.filter(Boolean).map((name, i) => ({
            org_id: orgId,
            client_type_key: "new",
            name,
            color: stageColors[i % stageColors.length],
            sort_order: i,
          }));
          await supabase.from("pipeline_stages").insert(stageRows);
        }

        // Save tax rate and service fee
        if (data.tax_rate || data.service_fee) {
          await supabase.from("org_fees").upsert({
            org_id: orgId,
            tax_rate: data.tax_rate ? parseFloat(data.tax_rate) : 0,
            management_fee_rate: data.service_fee ? parseFloat(data.service_fee) : 0,
          } as any, { onConflict: "org_id" } as any);
        }

        // Invite team members
        if (user) {
          const validEmails = data.team_emails.filter((e) => e.trim() && e.includes("@"));
          for (const email of validEmails) {
            await supabase.from("admin_invites").insert({
              org_id: orgId,
              email: email.trim(),
              invited_by: user.id,
              invite_role: "admin",
              status: "pending",
            });
          }
        }
      }

      // Save alert preferences
      if (user && orgId) {
        const mode = data.notification_pref === "none" ? "off" : data.notification_pref;
        const { data: allActions } = await supabase.from("alert_actions").select("key");
        if (allActions && allActions.length > 0) {
          const rows = allActions.map((a: any) => ({
            user_id: user.id,
            org_id: orgId!,
            action_key: a.key as string,
            mode: mode as string,
          }));
          await supabase.from("alert_preferences").upsert(rows, { onConflict: "user_id,org_id,action_key" } as any);
        }
      }
    } catch (e) {
      console.error("Wizard save error:", e);
    }

    // Fire confetti
    if (!confettiFired.current) {
      confettiFired.current = true;
      const end = Date.now() + 2500;
      const fire = () => {
        confetti({ particleCount: 4, angle: 60, spread: 55, origin: { x: 0, y: 0.7 }, colors: ["#c9a96e", "#1a2b4a", "#976ec9"] });
        confetti({ particleCount: 4, angle: 120, spread: 55, origin: { x: 1, y: 0.7 }, colors: ["#c9a96e", "#1a2b4a", "#976ec9"] });
        if (Date.now() < end) requestAnimationFrame(fire);
      };
      fire();
    }

    next(); // go to final screen (step 19)
  };

  // Ensure wizard_completed_at is always saved, even on skip
  const saveWizardComplete = async () => {
    try {
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("org_id")
        .eq("user_id", user?.id ?? "")
        .eq("role", "admin" as any)
        .maybeSingle();
      if (roleData?.org_id) {
        await supabase.from("organizations").update({
          wizard_completed_at: new Date().toISOString(),
        }).eq("id", roleData.org_id);
      }
    } catch (e) {
      console.error("Failed to mark wizard complete:", e);
    }
  };

  const handleNext = () => {
    if (currentStep === 19) {
      handleFinish();
    } else {
      next();
    }
  };

  const handleSkip = async () => {
    if (currentStep === 19) {
      await saveWizardComplete();
    }
    skip();
  };

  // ─── Step renderers ────────────────────────────────
  const renderStep = () => {
    switch (currentStep) {
      case 1: return <Step1 data={data} updateData={updateData} />;
      case 2: return <Step2 data={data} updateData={updateData} />;
      case 3: return <StepPersona data={data} updateData={updateData} />;
      case 4: return <Step3 data={data} updateData={updateData} />;
      case 5: return <Step4 data={data} updateData={updateData} />;
      case 6: return <Step5 data={data} updateData={updateData} />;
      case 7: return <Step6 data={data} updateData={updateData} />;
      case 8: return <Step7 data={data} updateData={updateData} />;
      case 9: return <Step8 data={data} updateData={updateData} />;
      case 10: return <Step9 data={data} updateData={updateData} />;
      case 11: return <Step10 data={data} updateData={updateData} />;
      case 12: return <Step11 data={data} updateData={updateData} />;
      case 13: return <Step12 data={data} updateData={updateData} />;
      case 14: return <Step13 data={data} updateData={updateData} />;
      case 15: return <Step14 data={data} updateData={updateData} />;
      case 16: return <Step15 data={data} updateData={updateData} />;
      case 17: return <Step17 data={data} updateData={updateData} />;
      case 18: return <Step18 data={data} updateData={updateData} />;
      case 19: return <FinalScreen onEnter={async () => {
        await saveWizardComplete();
        navigate("/admin");
      }} />;
      default: return null;
    }
  };

  return (
    <>
      <Helmet>
        <title>Setup Your Account | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <WizardShell
        currentStep={currentStep}
        progress={progress}
        onNext={handleNext}
        onBack={back}
        onSkip={handleSkip}
        onClose={async () => {
          await saveWizardComplete();
          navigate("/admin");
        }}
        canSkip={currentStep > 1}
        canProceed={canProceed}
        nextLabel={currentStep === 19 ? "Finish Setup" : "Continue"}
      >
        {renderStep()}
      </WizardShell>
    </>
  );
};

// ─── Shared props ────────────────────────────────
interface StepProps { data: WizardData; updateData: (d: Partial<WizardData>) => void; }

// ─── Step 1: The Basics ──────────────────────────
const Step1 = ({ data, updateData }: StepProps) => (
  <div>
    <StepHeader emoji="👋" title="What's your name?" subtitle="Let's start with the basics. We'll use this across your account." />
    <div className="grid grid-cols-2 gap-4">
      <div>
        <Label htmlFor="first_name">First Name</Label>
        <Input id="first_name" placeholder="John" value={data.first_name} onChange={(e) => updateData({ first_name: e.target.value })} className="mt-1.5" />
      </div>
      <div>
        <Label htmlFor="last_name">Last Name</Label>
        <Input id="last_name" placeholder="Doe" value={data.last_name} onChange={(e) => updateData({ last_name: e.target.value })} className="mt-1.5" />
      </div>
    </div>
    <ExamplePreview title="How this appears">
      <div className="bg-background rounded-sm border border-border p-4">
        <p className="text-sm text-foreground font-medium">{data.first_name || "John"} {data.last_name || "Doe"}</p>
        <p className="text-xs text-muted-foreground">Account Owner</p>
      </div>
    </ExamplePreview>
  </div>
);

// ─── Step 2: Your Brand ──────────────────────────
const Step2 = ({ data, updateData }: StepProps) => (
  <div>
    <StepHeader emoji="🏢" title="What's your company called?" subtitle="This name will appear on invoices, contracts, and your client portal." />
    <div>
      <Label htmlFor="company">Company Name</Label>
      <Input id="company" placeholder="Acme Event Planning" value={data.company_name} onChange={(e) => updateData({ company_name: e.target.value })} className="mt-1.5" />
    </div>
    <ExamplePreview title="On an invoice header">
      <div className="bg-background rounded-sm border border-border p-4">
        <p className="text-lg font-serif font-semibold text-foreground">{data.company_name || "Acme Event Planning"}</p>
        <p className="text-xs text-muted-foreground mt-1">Invoice #001 — Due Dec 15, 2026</p>
      </div>
    </ExamplePreview>
  </div>
);
// ─── Step 3: Persona Selection ───────────────────
const PERSONA_ICONS: Record<string, React.ElementType> = {
  "calendar-heart": CalendarHeart,
  camera: Camera,
  music: Music,
  "building-2": Building2,
};

const StepPersona = ({ data, updateData }: StepProps) => {
  const [presets, setPresets] = useState<any[]>([]);

  useEffect(() => {
    const fetchPresets = async () => {
      const { data: rows } = await supabase
        .from("persona_presets" as any)
        .select("*")
        .eq("is_system", true)
        .order("name");
      setPresets((rows || []) as any[]);
    };
    fetchPresets();
  }, []);

  return (
    <div>
      <StepHeader emoji="🎭" title="What type of business are you?" subtitle="This configures your workspace — modules, sidebar, and event tabs — to match how you work. You can always change this later." />
      <div className="grid grid-cols-2 gap-3">
        {presets.map((preset) => {
          const Icon = PERSONA_ICONS[preset.icon] || Sparkles;
          const isSelected = data.persona_preset_id === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => updateData({ persona_preset_id: preset.id })}
              className={cn(
                "group relative text-left rounded-2xl border-2 p-4 transition-all duration-200",
                isSelected
                  ? "border-primary bg-primary/5 shadow-md"
                  : "border-border/60 bg-card hover:border-border hover:shadow-sm"
              )}
            >
              {isSelected && (
                <div className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-primary flex items-center justify-center">
                  <Check className="w-3 h-3 text-primary-foreground" />
                </div>
              )}
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center mb-2"
                style={{ backgroundColor: `${preset.color}15` }}
              >
                <Icon className="w-5 h-5" style={{ color: preset.color }} />
              </div>
              <h3 className="text-sm font-semibold text-foreground mb-0.5">{preset.name}</h3>
              <p className="text-[11px] text-muted-foreground leading-relaxed">{preset.description}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ─── Step 4: The HQ ──────────────────────────────
const Step3 = ({ data, updateData }: StepProps) => (
  <div>
    <StepHeader emoji="📍" title="What's your business address?" subtitle="Required for professional contracts and tax compliance. Don't worry—clients won't see this unless you put it on your docs." />
    <div className="space-y-3">
      <div>
        <Label>Street Address</Label>
        <Input placeholder="123 Main St" value={data.street} onChange={(e) => updateData({ street: e.target.value })} className="mt-1.5" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>City</Label>
          <Input placeholder="Los Angeles" value={data.city} onChange={(e) => updateData({ city: e.target.value })} className="mt-1.5" />
        </div>
        <div>
          <Label>State / Province</Label>
          <Input placeholder="CA" value={data.state} onChange={(e) => updateData({ state: e.target.value })} className="mt-1.5" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>ZIP / Postal Code</Label>
          <Input placeholder="90001" value={data.zip} onChange={(e) => updateData({ zip: e.target.value })} className="mt-1.5" />
        </div>
        <div>
          <Label>Country</Label>
          <Input placeholder="United States" value={data.country} onChange={(e) => updateData({ country: e.target.value })} className="mt-1.5" />
        </div>
      </div>
    </div>
  </div>
);

// ─── Step 4: Branding (Logo) ─────────────────────
const Step4 = ({ data, updateData }: StepProps) => {
  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    updateData({ logo_file: file, logo_preview: URL.createObjectURL(file) });
  };

  return (
    <div>
      <StepHeader emoji="🎨" title="Let's make it yours." subtitle="Upload your logo. Transparent PNGs work best for a polished look across invoices and portals." />
      <div className="border-2 border-dashed border-border rounded-sm p-8 text-center hover:border-accent transition-colors relative">
        {data.logo_preview ? (
          <div className="flex flex-col items-center gap-3">
            <img src={data.logo_preview} alt="Logo preview" className="max-h-24 object-contain" />
            <Button variant="ghost" size="sm" onClick={() => updateData({ logo_file: null, logo_preview: "" })}>
              <Trash2 className="w-4 h-4 mr-1" /> Remove
            </Button>
          </div>
        ) : (
          <label className="cursor-pointer flex flex-col items-center gap-2">
            <Upload className="w-8 h-8 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">Drag & drop or click to upload</span>
            <span className="text-xs text-muted-foreground">PNG, JPG, SVG — max 5MB</span>
            <input type="file" accept="image/*" onChange={handleFile} className="hidden" />
          </label>
        )}
      </div>
      <ExamplePreview title="Logo on your client portal">
        <div className="bg-background rounded-sm border border-border p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded bg-accent/30 flex items-center justify-center text-xs text-muted-foreground">
            {data.logo_preview ? <img src={data.logo_preview} className="w-8 h-8 object-contain" /> : "Logo"}
          </div>
          <div>
            <p className="text-sm font-medium text-foreground">{data.company_name || "Your Company"}</p>
            <p className="text-xs text-muted-foreground">Client Portal</p>
          </div>
        </div>
      </ExamplePreview>
    </div>
  );
};

// ─── Step 5: Document Flair ──────────────────────
const Step5 = ({ data, updateData }: StepProps) => (
  <div>
    <StepHeader emoji="📄" title="Document Flair" subtitle="Upload custom letterheads or footers to brand your invoices and agreements. Totally optional—but very professional." />
    <div className="space-y-4">
      <div className="border-2 border-dashed border-border rounded-sm p-6 text-center">
        <label className="cursor-pointer flex flex-col items-center gap-2">
          <Upload className="w-6 h-6 text-muted-foreground" />
          <span className="text-sm text-muted-foreground">Upload Letterhead (top of page)</span>
          <input type="file" accept="image/*" onChange={(e) => updateData({ letterhead_file: e.target.files?.[0] || null })} className="hidden" />
        </label>
        {data.letterhead_file && <p className="text-xs text-accent mt-2">{data.letterhead_file.name}</p>}
      </div>
      <div className="border-2 border-dashed border-border rounded-sm p-6 text-center">
        <label className="cursor-pointer flex flex-col items-center gap-2">
          <Upload className="w-6 h-6 text-muted-foreground" />
          <span className="text-sm text-muted-foreground">Upload Footer (bottom of page)</span>
          <input type="file" accept="image/*" onChange={(e) => updateData({ footer_file: e.target.files?.[0] || null })} className="hidden" />
        </label>
        {data.footer_file && <p className="text-xs text-accent mt-2">{data.footer_file.name}</p>}
      </div>
    </div>
    <ExamplePreview title="Branded invoice preview">
      <div className="bg-background rounded-sm border border-border overflow-hidden">
        <div className="h-8 bg-accent/20 flex items-center justify-center text-[10px] text-muted-foreground">
          {data.letterhead_file ? data.letterhead_file.name : "← Your letterhead here →"}
        </div>
        <div className="p-4">
          <p className="text-sm font-serif font-medium text-foreground">Invoice #001</p>
          <div className="h-8 border-t border-border mt-3 flex items-center justify-center text-[10px] text-muted-foreground">
            {data.footer_file ? data.footer_file.name : "← Your footer here →"}
          </div>
        </div>
      </div>
    </ExamplePreview>
  </div>
);

// ─── Step 6: Sync Up ─────────────────────────────
const Step6 = ({ data, updateData }: StepProps) => {
  const [connecting, setConnecting] = useState(false);

  const connectInbox = async (provider: "google" | "microsoft" | "imap") => {
    try {
      setConnecting(true);
      const { data: fnData, error } = await supabase.functions.invoke("email-oauth-start", {
        body: { provider, return_origin: window.location.origin },
      });
      if (error) throw error;
      if (!fnData?.auth_url) throw new Error("No auth URL returned");

      const popup = window.open(fnData.auth_url, "email-oauth", "width=600,height=700,scrollbars=yes");
      if (!popup) {
        toast.error("Popup blocked. Please allow popups for this site.");
        setConnecting(false);
        return;
      }

      const pollTimer = setInterval(() => {
        if (popup.closed) {
          clearInterval(pollTimer);
          setTimeout(() => {
            setConnecting(false);
            toast.success("Email account connected!");
          }, 1000);
        }
      }, 500);
    } catch (err) {
      console.error("Connect inbox error:", err);
      toast.error("Failed to start email connection");
      setConnecting(false);
    }
  };

  return (
    <div>
      <StepHeader emoji="📬" title="Want to connect your email?" subtitle="Link your email so you can send messages, invoices, and follow-ups directly from the app. No more switching between tabs." />
      <div className="bg-background border border-border rounded-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-sm bg-accent/20 flex items-center justify-center">
              <Mail className="w-5 h-5 text-accent-foreground" />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">Connect Email Account</p>
              <p className="text-xs text-muted-foreground">Gmail, Outlook, or other webmail</p>
            </div>
          </div>
          <Switch checked={data.connect_email} onCheckedChange={(v) => updateData({ connect_email: v })} />
        </div>

        {data.connect_email && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="border-t border-border pt-4"
          >
            <p className="text-sm text-muted-foreground mb-3">Choose your email provider:</p>
            <div className="flex flex-wrap gap-3">
              <Button
                onClick={() => connectInbox("google")}
                disabled={connecting}
                variant="outline"
                className="gap-2"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
                Connect Gmail
              </Button>
              <Button
                variant="outline"
                onClick={() => connectInbox("imap")}
                disabled={connecting}
                className="gap-2"
              >
                <Mail className="h-4 w-4" />
                Other webmail / IMAP
              </Button>
            </div>
            {connecting && (
              <p className="text-sm text-muted-foreground mt-3 flex items-center gap-2">
                <span className="animate-spin">⏳</span>
                Connecting… Complete the sign-in in the popup window.
              </p>
            )}
          </motion.div>
        )}
      </div>
      <p className="text-xs text-muted-foreground mt-3">You can always connect this later from Settings → Connections.</p>
    </div>
  );
};

// ─── Step 7: Lead Language ───────────────────────
const Step7 = ({ data, updateData }: StepProps) => {
  const updateLabel = (idx: number, val: string) => {
    const updated = [...data.lead_labels];
    updated[idx] = val;
    updateData({ lead_labels: updated });
  };

  return (
    <div>
      <StepHeader emoji="🏷️" title="How do you talk to your leads?" subtitle="Every business has its own lingo. Rename the default contact stages to match how you think." />
      <div className="space-y-3">
        {data.lead_labels.map((label, i) => (
          <div key={i} className="flex items-center gap-3">
            <span className="w-6 h-6 rounded-full bg-accent/20 flex items-center justify-center text-xs font-sans font-semibold text-accent-foreground">{i + 1}</span>
            <Input value={label} onChange={(e) => updateLabel(i, e.target.value)} placeholder={`Stage ${i + 1}`} />
          </div>
        ))}
      </div>
      <ExamplePreview title="In your contact list">
        <div className="flex gap-2 flex-wrap">
          {data.lead_labels.map((l, i) => (
            <span key={i} className="text-xs px-3 py-1 rounded-full bg-accent/20 text-accent-foreground font-sans font-medium">
              {l || `Stage ${i + 1}`}
            </span>
          ))}
        </div>
      </ExamplePreview>
    </div>
  );
};

// ─── Step 8: The Pipeline ────────────────────────
const Step8 = ({ data, updateData }: StepProps) => {
  const updateStage = (idx: number, val: string) => {
    const updated = [...data.pipeline_stages];
    updated[idx] = val;
    updateData({ pipeline_stages: updated });
  };
  const addStage = () => updateData({ pipeline_stages: [...data.pipeline_stages, ""] });
  const removeStage = (idx: number) => {
    if (data.pipeline_stages.length <= 2) return;
    updateData({ pipeline_stages: data.pipeline_stages.filter((_, i) => i !== idx) });
  };

  return (
    <div>
      <StepHeader emoji="📊" title="Define your milestones for New Leads." subtitle="These pipeline stages help you track where each new lead stands. You can create pipelines for other contact types later in Settings." />
      <div className="space-y-3">
        {data.pipeline_stages.map((stage, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-xs font-sans font-semibold text-primary-foreground">{i + 1}</div>
            <Input value={stage} onChange={(e) => updateStage(i, e.target.value)} placeholder={`Stage ${i + 1}`} className="flex-1" />
            {data.pipeline_stages.length > 2 && (
              <button onClick={() => removeStage(i)} className="text-muted-foreground hover:text-destructive">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>
      <Button variant="ghost" size="sm" onClick={addStage} className="mt-3 gap-1.5">
        <Plus className="w-4 h-4" /> Add stage
      </Button>
      <ExamplePreview title="Your pipeline track">
        <div className="flex items-center gap-1">
          {data.pipeline_stages.map((s, i) => (
            <div key={i} className="flex items-center">
              <span className={`text-xs px-3 py-1.5 rounded-sm font-sans font-medium ${i === 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                {s || `Stage ${i + 1}`}
              </span>
              {i < data.pipeline_stages.length - 1 && <span className="text-muted-foreground mx-1">→</span>}
            </div>
          ))}
        </div>
      </ExamplePreview>
    </div>
  );
};

// ─── Step 9: Payments ────────────────────────────
const Step9 = ({ data, updateData }: StepProps) => {
  const [stripeKey, setStripeKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(true);
  const [keyStatus, setKeyStatus] = useState<{ has_key: boolean; is_valid: boolean } | null>(null);

  useEffect(() => {
    const checkKey = async () => {
      try {
        const { data: d, error } = await supabase.functions.invoke("manage-stripe-key", { body: { action: "check" } });
        if (!error) setKeyStatus(d);
      } catch {} finally { setChecking(false); }
    };
    if (data.payment_provider === "stripe") checkKey();
    else setChecking(false);
  }, [data.payment_provider]);

  const handleSave = async () => {
    if (!stripeKey.trim()) return;
    setSaving(true);
    try {
      const { data: d, error } = await supabase.functions.invoke("manage-stripe-key", { body: { action: "save", stripe_key: stripeKey.trim() } });
      if (error) throw error;
      if (d.error) throw new Error(d.error);
      toast.success("Stripe API key saved and validated!");
      setStripeKey("");
      setKeyStatus({ has_key: true, is_valid: true });
    } catch (e: any) {
      toast.error(e.message || "Failed to save Stripe key");
    } finally { setSaving(false); }
  };

  return (
    <div>
      <StepHeader emoji="💳" title="Accept credit cards?" subtitle="Connect Stripe so clients can pay invoices directly. It takes about 2 minutes to set up." />
      <RadioGroup value={data.payment_provider} onValueChange={(v) => updateData({ payment_provider: v as any })} className="space-y-3">
        {[
          { value: "stripe", label: "Connect Stripe", desc: "The industry standard. Cards, ACH, Apple Pay & more." },
          { value: "skip", label: "I'll set this up later", desc: "No problem — you can add it from Settings anytime." },
        ].map((opt) => (
          <label key={opt.value} className={`flex items-center gap-4 p-4 border rounded-sm cursor-pointer transition-colors ${data.payment_provider === opt.value ? "border-accent bg-accent/5" : "border-border hover:border-accent/50"}`}>
            <RadioGroupItem value={opt.value} />
            <div>
              <p className="text-sm font-medium text-foreground">{opt.label}</p>
              <p className="text-xs text-muted-foreground">{opt.desc}</p>
            </div>
          </label>
        ))}
      </RadioGroup>

      {data.payment_provider === "stripe" && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          className="mt-4 border border-border rounded-sm p-5 space-y-4"
        >
          {checking ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" /> Checking existing connection…
            </div>
          ) : keyStatus?.has_key && keyStatus.is_valid ? (
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-sm text-sm bg-green-500/10 text-green-700 dark:text-green-400">
              <CheckCircle2 className="w-4 h-4" /> Stripe is connected & verified — you're all set!
            </div>
          ) : (
            <>
              {keyStatus?.has_key && !keyStatus.is_valid && (
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-sm text-sm bg-destructive/10 text-destructive">
                  <XCircle className="w-4 h-4" /> Existing key is invalid — please update it below.
                </div>
              )}
              <div className="space-y-3">
                <Label htmlFor="wizard-stripe-key" className="text-sm font-medium">Stripe Secret Key</Label>
                <div className="relative">
                  <Input
                    id="wizard-stripe-key"
                    type={showKey ? "text" : "password"}
                    placeholder="sk_live_... or rk_live_..."
                    value={stripeKey}
                    onChange={(e) => setStripeKey(e.target.value)}
                    className="pr-10 font-mono text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey(!showKey)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <details className="text-xs text-muted-foreground border border-border rounded-sm">
                  <summary className="flex items-center gap-1.5 cursor-pointer px-3 py-2.5 font-medium text-foreground hover:bg-muted/50">
                    <Info className="w-3.5 h-3.5 text-accent" />
                    How to create your Stripe API key
                  </summary>
                  <div className="px-3 pb-3 pt-1 space-y-2">
                    <ol className="list-decimal list-inside space-y-1.5">
                      <li>Go to your <a href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noopener noreferrer" className="text-accent underline hover:no-underline">Stripe Dashboard → API keys</a></li>
                      <li>Click <strong>"Create restricted key"</strong></li>
                      <li>Name it something like <strong>"EventQuo"</strong></li>
                      <li>Set these to <strong>Write</strong>: Customers, Checkout Sessions, Payment Intents, Payment Methods</li>
                      <li>Set <strong>Balance</strong> to <strong>Read</strong></li>
                      <li>Click <strong>"Create key"</strong> and paste it here</li>
                    </ol>
                  </div>
                </details>

                <Button onClick={handleSave} disabled={!stripeKey.trim() || saving}>
                  {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Validating…</> : "Save & Validate Key"}
                </Button>
              </div>
            </>
          )}
        </motion.div>
      )}
    </div>
  );
};

// ─── Step 10: Connectivity (Twilio SMS) ─────────
const Step10 = ({ data, updateData }: StepProps) => {
  const [accountSid, setAccountSid] = useState("");
  const [authToken, setAuthToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(true);
  const [twilioStatus, setTwilioStatus] = useState<{ connected: boolean; account_name?: string; phone_number?: string } | null>(null);

  useEffect(() => {
    const check = async () => {
      try {
        const { data: d, error } = await invokeTwilio("manage-twilio-connection", { body: { action: "check" } });
        if (!error && d) setTwilioStatus(d);
      } catch {} finally { setChecking(false); }
    };
    if (data.enable_sms) check();
    else setChecking(false);
  }, [data.enable_sms]);

  const handleSave = async () => {
    if (!accountSid.trim() || !authToken.trim()) return;
    setSaving(true);
    try {
      const { data: d, error } = await invokeTwilio("manage-twilio-connection", {
        body: { action: "save", account_sid: accountSid.trim(), auth_token: authToken.trim() },
      });
      if (error) throw error;
      if (d.error) throw new Error(d.error);
      toast.success("Twilio connected! " + (d.account_name ? `Account: ${d.account_name}` : ""));
      setAccountSid("");
      setAuthToken("");
      setTwilioStatus({ connected: true, account_name: d.account_name });
    } catch (e: any) {
      toast.error(e.message || "Failed to connect Twilio");
    } finally { setSaving(false); }
  };

  return (
    <div>
      <StepHeader emoji="📱" title="Do you want to text clients from the app?" subtitle="Centralize all communication in one place. Send message reminders, confirmations, and follow-ups without touching your personal phone." />
      <div className="bg-background border border-border rounded-sm p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-sm bg-accent/20 flex items-center justify-center">
              <MessageSquare className="w-5 h-5 text-accent-foreground" />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">Enable Messages & Voice</p>
              <p className="text-xs text-muted-foreground">Powered by Twilio — pay only for what you use</p>
            </div>
          </div>
          <Switch checked={data.enable_sms} onCheckedChange={(v) => updateData({ enable_sms: v })} />
        </div>
      </div>

      {data.enable_sms && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          className="mt-4 border border-border rounded-sm p-5 space-y-4"
        >
          {checking ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" /> Checking existing connection…
            </div>
          ) : twilioStatus?.connected ? (
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-sm text-sm bg-green-500/10 text-green-700 dark:text-green-400">
              <CheckCircle2 className="w-4 h-4" /> Twilio is connected{twilioStatus.account_name ? ` — ${twilioStatus.account_name}` : ""}{twilioStatus.phone_number ? ` (${twilioStatus.phone_number})` : ""} ✓
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <div>
                  <Label htmlFor="wizard-twilio-sid" className="text-sm font-medium">Account SID</Label>
                  <Input
                    id="wizard-twilio-sid"
                    placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                    value={accountSid}
                    onChange={(e) => setAccountSid(e.target.value)}
                    className="mt-1.5 font-mono text-sm"
                  />
                </div>
                <div>
                  <Label htmlFor="wizard-twilio-token" className="text-sm font-medium">Auth Token</Label>
                  <div className="relative mt-1.5">
                    <Input
                      id="wizard-twilio-token"
                      type={showToken ? "text" : "password"}
                      placeholder="Your Twilio Auth Token"
                      value={authToken}
                      onChange={(e) => setAuthToken(e.target.value)}
                      className="pr-10 font-mono text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowToken(!showToken)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <details className="text-xs text-muted-foreground border border-border rounded-sm">
                  <summary className="flex items-center gap-1.5 cursor-pointer px-3 py-2.5 font-medium text-foreground hover:bg-muted/50">
                    <Info className="w-3.5 h-3.5 text-accent" />
                    How to get your Twilio credentials
                  </summary>
                  <div className="px-3 pb-3 pt-1 space-y-2">
                    <ol className="list-decimal list-inside space-y-1.5">
                      <li>Go to <a href="https://www.twilio.com/try-twilio" target="_blank" rel="noopener noreferrer" className="text-accent underline hover:no-underline">twilio.com</a> and sign up for a free account</li>
                      <li>Once in the Console, your <strong>Account SID</strong> and <strong>Auth Token</strong> are on the main dashboard</li>
                      <li>Copy both values and paste them above</li>
                      <li>Twilio will auto-detect your phone number — or you can <a href="https://console.twilio.com/us1/develop/phone-numbers/manage/incoming" target="_blank" rel="noopener noreferrer" className="text-accent underline hover:no-underline">buy one here</a> (~$1/mo)</li>
                    </ol>
                    <p className="text-muted-foreground mt-2">You only pay for what you send — text messages cost about $0.0079 each.</p>
                  </div>
                </details>

                <Button onClick={handleSave} disabled={!accountSid.trim() || !authToken.trim() || saving}>
                  {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Connecting…</> : "Connect Twilio"}
                </Button>
              </div>
            </>
          )}
        </motion.div>
      )}

      <ExamplePreview title="Message conversation view">
        <div className="bg-background rounded-sm border border-border p-4 space-y-2">
          <div className="flex justify-end"><span className="text-xs bg-primary text-primary-foreground px-3 py-1.5 rounded-lg">Hey Sarah! Your event is confirmed for March 20th 🎉</span></div>
          <div className="flex justify-start"><span className="text-xs bg-muted text-foreground px-3 py-1.5 rounded-lg">Awesome, thank you so much!</span></div>
        </div>
      </ExamplePreview>
    </div>
  );
};

// ─── Step 11: The Team ───────────────────────────
const Step11 = ({ data, updateData }: StepProps) => {
  const updateEmail = (idx: number, val: string) => {
    const updated = [...data.team_emails];
    updated[idx] = val;
    updateData({ team_emails: updated });
  };
  const addSlot = () => updateData({ team_emails: [...data.team_emails, ""] });
  const removeSlot = (idx: number) => {
    if (data.team_emails.length <= 1) return;
    updateData({ team_emails: data.team_emails.filter((_, i) => i !== idx) });
  };

  return (
    <div>
      <StepHeader emoji="👥" title="Any extra hands?" subtitle="Invite teammates now and they'll get access right away. You can always manage your team from Settings later." />
      <div className="space-y-3">
        {data.team_emails.map((email, i) => (
          <div key={i} className="flex items-center gap-3">
            <Input type="email" placeholder="teammate@example.com" value={email} onChange={(e) => updateEmail(i, e.target.value)} />
            {data.team_emails.length > 1 && (
              <button onClick={() => removeSlot(i)} className="text-muted-foreground hover:text-destructive">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>
      <Button variant="ghost" size="sm" onClick={addSlot} className="mt-3 gap-1.5">
        <Plus className="w-4 h-4" /> Add another
      </Button>
    </div>
  );
};

// ─── Step 12: The Math ───────────────────────────
const Step12 = ({ data, updateData }: StepProps) => (
  <div>
    <StepHeader emoji="🧮" title="Management Fees & Taxes" subtitle="Set your defaults so every new invoice starts with the right numbers. You can override these per-invoice later." />
    <div className="space-y-4">
      <div>
        <Label>Default Tax Rate (%)</Label>
        <Input type="number" placeholder="13" value={data.tax_rate} onChange={(e) => updateData({ tax_rate: e.target.value })} className="mt-1.5 max-w-[200px]" />
        <p className="text-xs text-muted-foreground mt-1">e.g., 13% for Ontario HST, 8.875% for NYC</p>
      </div>
      <div>
        <Label>Standard Service / Management Fee (%)</Label>
        <Input type="number" placeholder="18" value={data.service_fee} onChange={(e) => updateData({ service_fee: e.target.value })} className="mt-1.5 max-w-[200px]" />
        <p className="text-xs text-muted-foreground mt-1">Leave blank if you don't charge a management fee</p>
      </div>
    </div>
    <ExamplePreview title="Invoice line item breakdown">
      <div className="bg-background rounded-sm border border-border p-4 space-y-2 text-sm">
        <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>$10,000.00</span></div>
        {data.service_fee && <div className="flex justify-between"><span className="text-muted-foreground">Service Fee ({data.service_fee}%)</span><span>${(10000 * parseFloat(data.service_fee || "0") / 100).toFixed(2)}</span></div>}
        {data.tax_rate && <div className="flex justify-between"><span className="text-muted-foreground">Tax ({data.tax_rate}%)</span><span>${(10000 * parseFloat(data.tax_rate || "0") / 100).toFixed(2)}</span></div>}
        <div className="flex justify-between font-semibold border-t border-border pt-2"><span>Total</span><span>${(10000 + 10000 * parseFloat(data.service_fee || "0") / 100 + 10000 * parseFloat(data.tax_rate || "0") / 100).toFixed(2)}</span></div>
      </div>
    </ExamplePreview>
  </div>
);

// ─── Step 13: Data Migration ─────────────────────
const Step13 = ({ data, updateData }: StepProps) => (
  <div>
    <StepHeader emoji="📦" title="Got a CSV of contacts?" subtitle="If you're migrating from another tool, drop your contact spreadsheet here. We'll map the columns for you." />
    <div className="border-2 border-dashed border-border rounded-sm p-8 text-center">
      <label className="cursor-pointer flex flex-col items-center gap-2">
        <FileSpreadsheet className="w-8 h-8 text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Upload a CSV file</span>
        <span className="text-xs text-muted-foreground">Name, Email, Phone, Company columns recommended</span>
        <input type="file" accept=".csv" onChange={(e) => updateData({ csv_file: e.target.files?.[0] || null })} className="hidden" />
      </label>
      {data.csv_file && (
        <div className="mt-3 flex items-center justify-center gap-2">
          <span className="text-xs text-accent font-medium">{data.csv_file.name}</span>
          <button onClick={() => updateData({ csv_file: null })} className="text-muted-foreground hover:text-destructive">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  </div>
);

// ─── Step 14: The Pro Touch ──────────────────────
const Step14 = ({ data, updateData }: StepProps) => (
  <div>
    <StepHeader emoji="🤝" title="Want a Sales Consultation?" subtitle="Book a free one-on-one session with our team. We'll help you optimize your setup, import data, and hit the ground running." />
    <div className="space-y-3">
      {[
        { value: true, label: "Yes, book me a session!", desc: "Pick a time that works for you below." },
        { value: false, label: "No thanks, I've got this", desc: "You're a natural. We're here if you need us later." },
      ].map((opt) => (
        <label key={String(opt.value)} className={`flex items-center gap-4 p-4 border rounded-sm cursor-pointer transition-colors ${data.wants_consultation === opt.value ? "border-accent bg-accent/5" : "border-border hover:border-accent/50"}`}>
          <input type="radio" name="consultation" checked={data.wants_consultation === opt.value} onChange={() => updateData({ wants_consultation: opt.value })} className="accent-accent" />
          <div>
            <p className="text-sm font-medium text-foreground">{opt.label}</p>
            <p className="text-xs text-muted-foreground">{opt.desc}</p>
          </div>
        </label>
      ))}
    </div>

    {data.wants_consultation && (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: "auto" }}
        className="mt-4 border border-border rounded-sm overflow-hidden"
      >
        <iframe
          src="https://calendar.google.com/calendar/appointments/schedules/AcZssZ2s24dkKkDx0u_F8rr_XuoUnzdbCibkNmyYdi0U0mcV98t4seIVjj6oIEzYfspNHfXhhXR--iFi?gv=true"
          style={{ border: 0 }}
          width="100%"
          height="500"
          title="Book a Sales Consultation"
        />
      </motion.div>
    )}
  </div>
);

// ─── Step 15: Localize ───────────────────────────
const Step15 = ({ data, updateData }: StepProps) => (
  <div>
    <StepHeader emoji="🌍" title="Localize your account" subtitle="Confirm your timezone and currency so your calendar and invoices are accurate from second one." />
    <div className="space-y-4">
      <div>
        <Label>Timezone</Label>
        <Select value={data.timezone} onValueChange={(v) => updateData({ timezone: v })}>
          <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
          <SelectContent>
            {TIMEZONES.map((tz) => <SelectItem key={tz} value={tz}>{tz.replace(/_/g, " ")}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>Currency</Label>
        <Select value={data.currency} onValueChange={(v) => updateData({ currency: v })}>
          <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
          <SelectContent>
            {CURRENCIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </div>
    <ExamplePreview title="How dates & prices appear">
      <div className="bg-background rounded-sm border border-border p-4 text-sm space-y-1">
        <p className="text-muted-foreground">Event: <span className="text-foreground font-medium">March 25, 2026 at 2:00 PM ({data.timezone.split("/").pop()?.replace(/_/g, " ")})</span></p>
        <p className="text-muted-foreground">Total: <span className="text-foreground font-medium">{CURRENCIES.find(c => c.value === data.currency)?.label.split(" ")[0] || "$"}5,000.00</span></p>
      </div>
    </ExamplePreview>
  </div>
);

// ─── Step 16: The Signature ──────────────────────
const Step16 = ({ data, updateData }: StepProps) => (
  <div>
    <StepHeader emoji="✍️" title="Craft your email signature" subtitle="This appears at the bottom of every email you send from the app. Keep it classy." />
    <Textarea
      value={data.email_signature}
      onChange={(e) => updateData({ email_signature: e.target.value })}
      placeholder={`Cheers,\n${data.first_name || "John"} ${data.last_name || "Doe"}\n${data.company_name || "Your Company"}`}
      rows={5}
      className="font-sans"
    />
    <ExamplePreview title="At the bottom of your emails">
      <div className="bg-background rounded-sm border border-border p-4">
        <p className="text-xs text-muted-foreground mb-2">— end of email —</p>
        <pre className="text-sm text-foreground whitespace-pre-wrap font-sans">
          {data.email_signature || `Cheers,\n${data.first_name || "John"} ${data.last_name || "Doe"}\n${data.company_name || "Your Company"}`}
        </pre>
      </div>
    </ExamplePreview>
  </div>
);

// ─── Step 17: Links ──────────────────────────────
const Step17 = ({ data, updateData }: StepProps) => (
  <div>
    <StepHeader emoji="🔗" title="Got social links?" subtitle="Add your website and social media URLs. These are automatically included in your document footers and email signatures." />
    <div className="space-y-3">
      <div>
        <Label className="flex items-center gap-1.5"><Globe className="w-3.5 h-3.5" /> Website</Label>
        <Input placeholder="https://yourcompany.com" value={data.website} onChange={(e) => updateData({ website: e.target.value })} className="mt-1.5" />
      </div>
      <div>
        <Label>Instagram</Label>
        <Input placeholder="@yourcompany" value={data.instagram} onChange={(e) => updateData({ instagram: e.target.value })} className="mt-1.5" />
      </div>
      <div>
        <Label>Facebook</Label>
        <Input placeholder="facebook.com/yourcompany" value={data.facebook} onChange={(e) => updateData({ facebook: e.target.value })} className="mt-1.5" />
      </div>
      <div>
        <Label>LinkedIn</Label>
        <Input placeholder="linkedin.com/company/yourcompany" value={data.linkedin} onChange={(e) => updateData({ linkedin: e.target.value })} className="mt-1.5" />
      </div>
    </div>
  </div>
);

// ─── Step 18: Notification Pulse ─────────────────
const Step18 = ({ data, updateData }: StepProps) => (
  <div>
    <StepHeader emoji="🔔" title="How do you want to stay in the loop?" subtitle="This sets your default for all alert types. You can customize each one later in Settings → Email Alerts." />
    <RadioGroup value={data.notification_pref} onValueChange={(v) => updateData({ notification_pref: v as any })} className="space-y-3">
      <label className={`flex items-center gap-4 p-4 border rounded-sm cursor-pointer transition-colors ${data.notification_pref === "instant" ? "border-accent bg-accent/5" : "border-border hover:border-accent/50"}`}>
        <RadioGroupItem value="instant" />
        <div>
          <p className="text-sm font-medium text-foreground">⚡ Instant Alerts</p>
          <p className="text-xs text-muted-foreground">Get an email the moment something happens — new lead, payment, message, etc.</p>
        </div>
      </label>
      <label className={`flex items-center gap-4 p-4 border rounded-sm cursor-pointer transition-colors ${data.notification_pref === "daily" ? "border-accent bg-accent/5" : "border-border hover:border-accent/50"}`}>
        <RadioGroupItem value="daily" />
        <div>
          <p className="text-sm font-medium text-foreground">📬 Daily Summary</p>
          <p className="text-xs text-muted-foreground">One email each morning with everything you missed overnight.</p>
        </div>
      </label>
      <label className={`flex items-center gap-4 p-4 border rounded-sm cursor-pointer transition-colors ${data.notification_pref === "none" ? "border-accent bg-accent/5" : "border-border hover:border-accent/50"}`}>
        <RadioGroupItem value="none" />
        <div>
          <p className="text-sm font-medium text-foreground">🔕 No Alerts</p>
          <p className="text-xs text-muted-foreground">I'll be in the system — no email alerts needed.</p>
        </div>
      </label>
    </RadioGroup>
  </div>
);

// ─── Final Screen ────────────────────────────────
const FinalScreen = ({ onEnter }: { onEnter: () => void }) => (
  <div className="min-h-screen flex items-center justify-center bg-background px-4">
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5 }}
      className="text-center max-w-lg"
    >
      <span className="text-6xl mb-6 block">🙌</span>
      <h1 className="text-4xl font-serif font-bold text-foreground mb-3">Welcome Home!</h1>
      <p className="text-muted-foreground font-sans mb-8 leading-relaxed">
        Your account is all set up and ready to go. You've just saved yourself hours of busywork.
        <br /><span className="text-sm italic">Time to do what you do best.</span>
      </p>
      <button
        onClick={onEnter}
        className="mx-auto px-8 py-3.5 rounded-md text-action-foreground font-sans font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 shadow-lg shadow-[hsl(var(--vibrant-1)/0.35)] hover:shadow-xl hover:shadow-[hsl(var(--vibrant-2)/0.45)] hover:-translate-y-0.5 bg-gradient-to-r from-[hsl(var(--vibrant-1))] via-[hsl(var(--action))] to-[hsl(var(--vibrant-2))]"
      >
        <Sparkles className="w-5 h-5" /> Enter the Dashboard
      </button>
    </motion.div>
  </div>
);

export default AccountWizard;
