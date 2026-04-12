import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Sparkles, Zap, Loader2, AlertTriangle, Check, Instagram, Facebook, Linkedin, Globe, Star, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import QuoTopUpModal from "@/components/admin/QuoTopUpModal";
import { useQuos } from "@/hooks/useQuos";

const XIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const TikTokIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 00-.79-.05A6.34 6.34 0 003.15 15.2a6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.34-6.34V8.73a8.19 8.19 0 004.76 1.52v-3.4a4.85 4.85 0 01-1-.16z" />
  </svg>
);

interface AiVendorLookupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vendorId: string;
  vendorName: string;
  hasAddress: boolean;
  onComplete: () => void;
}

interface LookupResult {
  instagram: string | null;
  facebook: string | null;
  x_handle: string | null;
  linkedin: string | null;
  tiktok: string | null;
  website: string | null;
  google_rating: number | null;
}

type FieldKey = "instagram" | "facebook" | "x_handle" | "linkedin" | "tiktok" | "website" | "google_rating";

const FIELD_META: Record<FieldKey, { label: string; icon: React.ReactNode; format?: (v: any) => string }> = {
  instagram: { label: "Instagram", icon: <Instagram className="w-3.5 h-3.5 text-[#E1306C]" />, format: v => `@${v}` },
  facebook: { label: "Facebook", icon: <Facebook className="w-3.5 h-3.5 text-[#1877F2]" /> },
  x_handle: { label: "X / Twitter", icon: <XIcon className="w-3.5 h-3.5" />, format: v => `@${v}` },
  linkedin: { label: "LinkedIn", icon: <Linkedin className="w-3.5 h-3.5 text-[#0A66C2]" /> },
  tiktok: { label: "TikTok", icon: <TikTokIcon className="w-3.5 h-3.5" />, format: v => `@${v}` },
  website: { label: "Website", icon: <Globe className="w-3.5 h-3.5 text-muted-foreground" /> },
  google_rating: { label: "Google Rating", icon: <Star className="w-3.5 h-3.5 text-yellow-500 fill-yellow-500" />, format: v => `${v} / 5` },
};

const AiVendorLookupDialog = ({ open, onOpenChange, vendorId, vendorName, hasAddress, onComplete }: AiVendorLookupDialogProps) => {
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<LookupResult | null>(null);
  const [existing, setExisting] = useState<Record<string, any> | null>(null);
  const [decisions, setDecisions] = useState<Record<string, "replace" | "keep">>({});
  const [saved, setSaved] = useState(false);
  const [showTopUp, setShowTopUp] = useState(false);
  const [locationHint, setLocationHint] = useState("");
  const { totalQuos, refreshBalance } = useQuos();

  const handleSearch = async () => {
    if (totalQuos < 1) { setShowTopUp(true); return; }
    setSearching(true);
    setResult(null);
    setExisting(null);
    setDecisions({});
    setSaved(false);

    try {
      const { data, error } = await supabase.functions.invoke("ai-vendor-lookup", {
        body: { vendor_id: vendorId, location_hint: locationHint.trim() || undefined },
      });
      if (error) {
        try { const e = JSON.parse(error.message || "{}"); if (e?.error === "insufficient_quos") { setShowTopUp(true); return; } } catch {}
        throw error;
      }
      if (data?.error === "insufficient_quos") { setShowTopUp(true); return; }
      if (data?.success) {
        setResult(data.found);
        setExisting(data.existing);
        refreshBalance();
        const decs: Record<string, "replace" | "keep"> = {};
        for (const key of Object.keys(FIELD_META) as FieldKey[]) {
          const foundVal = data.found[key];
          if (foundVal != null) {
            decs[key] = (data.existing[key] != null) ? "keep" : "replace";
          }
        }
        setDecisions(decs);
      } else {
        throw new Error(data?.error || "Unknown error");
      }
    } catch (e: any) {
      console.error("AI Vendor Lookup failed:", e);
      toast.error("AI lookup failed: " + (e.message || "Unknown error"));
    } finally {
      setSearching(false);
    }
  };

  const handleSave = async () => {
    if (!result || !existing) return;
    setSaving(true);
    try {
      const updates: Record<string, any> = {};
      for (const key of Object.keys(FIELD_META) as FieldKey[]) {
        if (result[key] != null && decisions[key] === "replace") {
          updates[key] = result[key];
        }
      }
      const { data, error } = await supabase.functions.invoke("ai-vendor-lookup", {
        body: { vendor_id: vendorId, updates },
      });
      if (error) throw error;
      toast.success(`Updated ${data?.fields_updated || 0} field(s)`);
      setSaved(true);
      onComplete();
    } catch (e: any) {
      toast.error("Save failed: " + (e.message || "Unknown error"));
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    if (!searching && !saving) {
      onOpenChange(false);
      setTimeout(() => { setResult(null); setExisting(null); setDecisions({}); setSaved(false); setLocationHint(""); }, 300);
    }
  };

  const toggleDecision = (key: string) => {
    setDecisions(prev => ({ ...prev, [key]: prev[key] === "replace" ? "keep" : "replace" }));
  };

  const fmt = (key: FieldKey, val: any) => FIELD_META[key].format ? FIELD_META[key].format!(val) : String(val);

  const foundFields = result ? (Object.keys(FIELD_META) as FieldKey[]).filter(k => result[k] != null) : [];
  const conflicts = foundFields.filter(k => existing?.[k] != null);
  const newFields = foundFields.filter(k => existing?.[k] == null);

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-purple-500" />
              AI Vendor Lookup
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-yellow-500/20 text-yellow-700 dark:text-yellow-400 border border-yellow-500/30 text-[10px] font-bold">
                <Zap className="w-3 h-3" />1
              </span>
            </DialogTitle>
          </DialogHeader>

          {!result ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                AI will search for <strong>{vendorName}</strong>'s social media profiles, website, and Google rating.
              </p>
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  <strong className="text-foreground">Disclaimer:</strong> Results may not always be accurate. Always verify before saving.
                </p>
              </div>
              {!hasAddress && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Location (City, State/Province)</label>
                  <Input placeholder="e.g. Toronto, ON" value={locationHint} onChange={(e) => setLocationHint(e.target.value)} className="text-sm" />
                  <p className="text-[11px] text-muted-foreground">Helps AI find the correct business.</p>
                </div>
              )}
              <Button onClick={handleSearch} disabled={searching} className="w-full bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white">
                {searching ? <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Searching...</> : <><Sparkles className="w-4 h-4 mr-2" /> Find Socials & Website</>}
              </Button>
            </div>
          ) : saved ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-green-600 dark:text-green-400">
                <Check className="w-4 h-4" /> Changes saved successfully
              </div>
              <Button onClick={handleClose} variant="outline" className="w-full">Done</Button>
            </div>
          ) : (
            <div className="space-y-4 max-h-[60vh] overflow-y-auto">
              {foundFields.length === 0 ? (
                <p className="text-sm text-muted-foreground">No profiles or info found.</p>
              ) : (
                <>
                  {newFields.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">New — will be added</p>
                      {newFields.map(key => (
                        <div key={key} className="flex items-center gap-2 text-sm py-1.5 px-2 rounded-md bg-green-500/5 border border-green-500/20">
                          {FIELD_META[key].icon}
                          <span className="text-foreground truncate">{fmt(key, result![key])}</span>
                          <Check className="w-3.5 h-3.5 text-green-500 ml-auto shrink-0" />
                        </div>
                      ))}
                    </div>
                  )}

                  {conflicts.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Conflicts — choose to replace or keep</p>
                      {conflicts.map(key => (
                        <div key={key} className="rounded-lg border border-border p-2.5 space-y-1.5">
                          <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                            {FIELD_META[key].icon} {FIELD_META[key].label}
                          </div>
                          <div className="flex items-center gap-2 text-xs">
                            <span className="text-muted-foreground truncate flex-1">Current: <strong className="text-foreground">{fmt(key, existing![key])}</strong></span>
                            <ArrowRight className="w-3 h-3 text-muted-foreground shrink-0" />
                            <span className="text-muted-foreground truncate flex-1">AI: <strong className="text-foreground">{fmt(key, result![key])}</strong></span>
                          </div>
                          <div className="flex gap-1.5 mt-1">
                            <button
                              onClick={() => toggleDecision(key)}
                              className={`text-[11px] font-medium px-2.5 py-1 rounded-full transition-colors ${decisions[key] === "replace" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}
                            >
                              Replace
                            </button>
                            <button
                              onClick={() => toggleDecision(key)}
                              className={`text-[11px] font-medium px-2.5 py-1 rounded-full transition-colors ${decisions[key] === "keep" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}
                            >
                              Keep Current
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              <div className="flex gap-2 pt-1">
                <Button onClick={handleClose} variant="outline" className="flex-1">Cancel</Button>
                <Button onClick={handleSave} disabled={saving || foundFields.length === 0} className="flex-1 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white">
                  {saving ? <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Saving...</> : "Save Changes"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <QuoTopUpModal open={showTopUp} onOpenChange={setShowTopUp} requiredQuos={1} onPurchaseComplete={refreshBalance} />
    </>
  );
};

export default AiVendorLookupDialog;
