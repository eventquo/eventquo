import { useOrgOverridesAdmin, OVERRIDE_KEYS, OVERRIDE_META, type OverrideKey } from "@/hooks/useOrgOverrides";
import {
  Users, Paintbrush, LayoutGrid, Puzzle, Headphones, Globe, Plug, Mails, Loader2, Upload
} from "lucide-react";
import { toast } from "sonner";
import { useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

const OVERRIDE_ICONS: Record<OverrideKey, React.ElementType> = {
  unlimited_users: Users,
  white_label: Paintbrush,
  all_modules: LayoutGrid,
  priority_support: Headphones,
  custom_domain: Globe,
  api_access: Plug,
  mass_email: Mails,
};

interface Props {
  orgId: string;
}

const OrgOverridesCard = ({ orgId }: Props) => {
  const { overrides, loading, toggle } = useOrgOverridesAdmin(orgId);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const monoRef = useRef<HTMLInputElement>(null);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !orgId) return;
    setUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `${orgId}/whitelabel-logo.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(path);
      await supabase.from("organizations").update({ logo_url: urlData.publicUrl }).eq("id", orgId);
      toast.success("White-label logo uploaded");
    } catch (err: any) {
      toast.error("Upload failed: " + (err.message || "Unknown error"));
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleMonogramUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !orgId) return;
    setUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `${orgId}/whitelabel-monogram.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(path);
      await supabase.from("organizations").update({ monogram_url: urlData.publicUrl } as any).eq("id", orgId);
      toast.success("Monogram uploaded");
    } catch (err: any) {
      toast.error("Upload failed: " + (err.message || "Unknown error"));
    }
    setUploading(false);
    if (monoRef.current) monoRef.current.value = "";
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] p-6">
        <div className="flex items-center gap-2 text-[hsl(220,10%,50%)]">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading overrides…
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] p-6 space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center">
          <Puzzle className="w-4 h-4 text-amber-400" />
        </div>
        <div>
          <p className="text-sm font-medium text-white">Feature Overrides</p>
          <p className="text-xs text-[hsl(220,10%,50%)]">Grant features beyond their plan to close the sale</p>
        </div>
      </div>

      <div className="space-y-2.5">
        {OVERRIDE_KEYS.map((key) => {
          const meta = OVERRIDE_META[key];
          const Icon = OVERRIDE_ICONS[key];
          const isActive = overrides[key].enabled;

          return (
            <div key={key}>
              <div
                className={`flex items-center justify-between p-3.5 rounded-lg border transition-colors ${
                  isActive
                    ? "border-amber-500/30 bg-amber-500/5"
                    : "border-[hsl(220,15%,20%)] bg-[hsl(220,15%,10%)]"
                }`}
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isActive ? "bg-amber-500/15" : "bg-[hsl(220,15%,18%)]"}`}>
                    <Icon className={`w-4 h-4 ${isActive ? "text-amber-400" : "text-[hsl(220,10%,50%)]"}`} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-white">{meta.label}</span>
                      {isActive && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-amber-500/20 text-amber-400">Active</span>
                      )}
                    </div>
                    <p className="text-xs text-[hsl(220,10%,50%)] mt-0.5">{meta.description}</p>
                  </div>
                </div>
                <button
                  onClick={async () => {
                    await toggle(key, !isActive);
                    toast.success(isActive ? `${meta.label} disabled` : `${meta.label} enabled`);
                  }}
                  className={`ml-4 shrink-0 relative w-11 h-6 rounded-full transition-colors ${
                    isActive ? "bg-amber-500" : "bg-[hsl(220,15%,25%)]"
                  }`}
                >
                  <span className={`block w-4 h-4 rounded-full bg-white transition-transform absolute top-1 ${isActive ? "translate-x-6" : "translate-x-1"}`} />
                </button>
              </div>

              {key === "white_label" && isActive && (
                <div className="ml-11 mt-2 space-y-2">
                  <input ref={fileRef} type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => fileRef.current?.click()}
                      disabled={uploading}
                      className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors"
                    >
                      {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                      Upload Logo
                    </button>
                    <span className="text-[11px] text-[hsl(220,10%,45%)]">Replaces expanded sidebar logo</span>
                  </div>
                  <input ref={monoRef} type="file" accept="image/*" onChange={handleMonogramUpload} className="hidden" />
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => monoRef.current?.click()}
                      disabled={uploading}
                      className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors"
                    >
                      {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                      Upload Monogram
                    </button>
                    <span className="text-[11px] text-[hsl(220,10%,45%)]">Replaces collapsed sidebar icon</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-[hsl(220,10%,40%)] pt-2 border-t border-[hsl(220,15%,20%)]">
        Overrides bypass plan-tier restrictions. Changes take effect on the subscriber's next page load.
      </p>
    </div>
  );
};

export default OrgOverridesCard;
