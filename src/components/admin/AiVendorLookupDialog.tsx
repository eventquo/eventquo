import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Sparkles, Zap, Loader2, AlertTriangle, Check, Instagram, Facebook, Linkedin, Globe, Star } from "lucide-react";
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

const AiVendorLookupDialog = ({ open, onOpenChange, vendorId, vendorName, hasAddress, onComplete }: AiVendorLookupDialogProps) => {
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<LookupResult | null>(null);
  const [fieldsUpdated, setFieldsUpdated] = useState(0);
  const [showTopUp, setShowTopUp] = useState(false);
  const [locationHint, setLocationHint] = useState("");
  const { totalQuos, refreshBalance } = useQuos();

  const handleSearch = async () => {
    if (totalQuos < 1) {
      setShowTopUp(true);
      return;
    }

    setSearching(true);
    setResult(null);

    try {
      const { data, error } = await supabase.functions.invoke("ai-vendor-lookup", {
        body: { vendor_id: vendorId, location_hint: locationHint.trim() || undefined },
      });

      if (error) {
        try {
          const errBody = JSON.parse(error.message || "{}");
          if (errBody?.error === "insufficient_quos") {
            setShowTopUp(true);
            return;
          }
        } catch {}
        throw error;
      }

      if (data?.error === "insufficient_quos") {
        setShowTopUp(true);
        return;
      }

      if (data?.success) {
        setResult(data.found);
        setFieldsUpdated(data.fields_updated);
        refreshBalance();
        toast.success(`AI lookup complete — ${data.fields_updated} field${data.fields_updated !== 1 ? "s" : ""} updated`);
        onComplete();
      } else {
        throw new Error(data?.error || "Unknown error");
      }
    } catch (e: any) {
      console.error("AI Company Lookup failed:", e);
      toast.error("AI lookup failed: " + (e.message || "Unknown error"));
    } finally {
      setSearching(false);
    }
  };

  const handleClose = () => {
    if (!searching) {
      onOpenChange(false);
      setTimeout(() => { setResult(null); setFieldsUpdated(0); setLocationHint(""); }, 300);
    }
  };

  const foundItems = result ? [
    result.instagram && { icon: <Instagram className="w-4 h-4 text-[#E1306C]" />, label: `@${result.instagram}` },
    result.facebook && { icon: <Facebook className="w-4 h-4 text-[#1877F2]" />, label: result.facebook },
    result.x_handle && { icon: <XIcon className="w-4 h-4" />, label: `@${result.x_handle}` },
    result.linkedin && { icon: <Linkedin className="w-4 h-4 text-[#0A66C2]" />, label: result.linkedin },
    result.tiktok && { icon: <TikTokIcon className="w-4 h-4" />, label: `@${result.tiktok}` },
    result.website && { icon: <Globe className="w-4 h-4 text-muted-foreground" />, label: result.website },
    result.google_rating != null && { icon: <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />, label: `${result.google_rating} / 5 Google Reviews` },
  ].filter(Boolean) : [];

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-purple-500" />
              AI Company Lookup
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-yellow-500/20 text-yellow-700 dark:text-yellow-400 border border-yellow-500/30 text-[10px] font-bold">
                <Zap className="w-3 h-3" />1
              </span>
            </DialogTitle>
          </DialogHeader>

          {!result ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                AI will search for <strong>{vendorName}</strong>'s social media profiles and website.
              </p>

              <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  <strong className="text-foreground">Disclaimer:</strong> Results may not always be complete or accurate. AI lookup is based on publicly available information and may not find all profiles. Always verify before using.
                </p>
              </div>

              <div className="text-xs text-muted-foreground space-y-1">
                <p>This will:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>Search for Instagram, Facebook, X, LinkedIn, TikTok profiles</li>
                  <li>Find their website if available</li>
                  <li>Look up Google Reviews rating</li>
                  <li>Only fill in fields that are currently empty</li>
                </ul>
              </div>

              {!hasAddress && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Location (City, State/Province)</label>
                  <Input
                    placeholder="e.g. Toronto, ON"
                    value={locationHint}
                    onChange={(e) => setLocationHint(e.target.value)}
                    className="text-sm"
                  />
                  <p className="text-[11px] text-muted-foreground">Helps AI find the correct business. Optional but recommended.</p>
                </div>
              )}

              <Button
                onClick={handleSearch}
                disabled={searching}
                className="w-full bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white"
              >
                {searching ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    Searching...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 mr-2" />
                    Find Socials & Website
                  </>
                )}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-green-600 dark:text-green-400">
                <Check className="w-4 h-4" />
                {fieldsUpdated > 0 ? `${fieldsUpdated} field${fieldsUpdated !== 1 ? "s" : ""} updated on the vendor` : "Lookup complete — no new info found"}
              </div>

              {foundItems.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Found Profiles</p>
                  <div className="space-y-1.5">
                    {foundItems.map((item: any, i: number) => (
                      <div key={i} className="flex items-center gap-2 text-sm">
                        {item.icon}
                        <span className="text-foreground truncate">{item.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Button onClick={handleClose} variant="outline" className="w-full">
                Done
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <QuoTopUpModal open={showTopUp} onOpenChange={setShowTopUp} requiredQuos={1} onPurchaseComplete={refreshBalance} />
    </>
  );
};

export default AiVendorLookupDialog;
