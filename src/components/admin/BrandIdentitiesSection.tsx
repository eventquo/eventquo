import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useOrgPersona, PersonaPreset } from "@/hooks/useOrgPersona";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Camera, CalendarHeart, Music, Building2, Sparkles, Film, Loader2, Image as ImageIcon, Upload } from "lucide-react";
import { toast } from "sonner";

const PRESET_ICONS: Record<string, React.ElementType> = {
  "calendar-heart": CalendarHeart,
  "camera": Camera,
  "music": Music,
  "building-2": Building2,
  "film": Film,
};

interface Identity {
  name: string;
  logo_url: string;
  monogram_url: string;
  brand_color: string;
  tagline: string;
  contact_email: string;
  contact_phone: string;
  social_website: string;
  mailing_address: string;
  email_from_name: string;
}

const EMPTY: Identity = {
  name: "", logo_url: "", monogram_url: "", brand_color: "",
  tagline: "", contact_email: "", contact_phone: "",
  social_website: "", mailing_address: "", email_from_name: "",
};

function BrandIdentityForm({ preset, orgId }: { preset: PersonaPreset; orgId: string }) {
  const [identity, setIdentity] = useState<Identity>({ ...EMPTY, brand_color: preset.color, name: preset.name });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const fetchIdentity = async () => {
      const { data } = await (supabase.from("org_brand_identities" as any) as any)
        .select("*")
        .eq("org_id", orgId)
        .eq("preset_id", preset.id)
        .maybeSingle();
      if (cancelled) return;
      if (data) {
        setIdentity({
          name: data.name || preset.name,
          logo_url: data.logo_url || "",
          monogram_url: data.monogram_url || "",
          brand_color: data.brand_color || preset.color,
          tagline: data.tagline || "",
          contact_email: data.contact_email || "",
          contact_phone: data.contact_phone || "",
          social_website: data.social_website || "",
          mailing_address: data.mailing_address || "",
          email_from_name: data.email_from_name || "",
        });
      }
      setLoading(false);
    };
    fetchIdentity();
    return () => { cancelled = true; };
  }, [orgId, preset.id]);

  const handleUpload = async (file: File, field: "logo_url" | "monogram_url") => {
    const path = `${orgId}/brand-${preset.id}/${field}-${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true });
    if (error) { toast.error("Upload failed"); return; }
    const { data: { publicUrl } } = supabase.storage.from("avatars").getPublicUrl(path);
    setIdentity((prev) => ({ ...prev, [field]: publicUrl }));
  };

  const handleSave = async () => {
    setSaving(true);
    const { error } = await (supabase.from("org_brand_identities" as any) as any).upsert({
      org_id: orgId,
      preset_id: preset.id,
      ...identity,
    }, { onConflict: "org_id,preset_id" });
    setSaving(false);
    if (error) toast.error("Could not save brand identity");
    else toast.success(`${identity.name || preset.name} branding saved`);
  };

  const Icon = PRESET_ICONS[preset.icon] || Sparkles;

  if (loading) return <div className="h-24 rounded-lg bg-muted animate-pulse" />;

  return (
    <div className="rounded-xl border border-border/60 bg-card p-5 space-y-4">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg" style={{ backgroundColor: `${identity.brand_color || preset.color}20` }}>
          <Icon className="h-5 w-5" style={{ color: identity.brand_color || preset.color }} />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground">{preset.name} brand identity</p>
          <p className="text-xs text-muted-foreground">Used on client-facing surfaces for events tagged with this brand.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <Label className="text-xs">Brand name</Label>
          <Input value={identity.name} onChange={(e) => setIdentity({ ...identity, name: e.target.value })} placeholder={preset.name} />
        </div>
        <div>
          <Label className="text-xs">Brand color</Label>
          <div className="flex gap-2 items-center">
            <input
              type="color"
              value={identity.brand_color || preset.color}
              onChange={(e) => setIdentity({ ...identity, brand_color: e.target.value })}
              className="h-9 w-12 rounded border border-border bg-transparent cursor-pointer"
            />
            <Input
              value={identity.brand_color}
              onChange={(e) => setIdentity({ ...identity, brand_color: e.target.value })}
              placeholder={preset.color}
              className="flex-1"
            />
          </div>
        </div>

        <div>
          <Label className="text-xs">Logo</Label>
          <div className="flex gap-2 items-center">
            {identity.logo_url ? (
              <img src={identity.logo_url} alt="Logo" className="h-9 w-auto max-w-[80px] object-contain rounded border border-border bg-white p-1" />
            ) : (
              <div className="h-9 w-12 rounded border border-dashed border-border flex items-center justify-center"><ImageIcon className="h-4 w-4 text-muted-foreground" /></div>
            )}
            <Input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0], "logo_url")} className="text-xs" />
          </div>
        </div>
        <div>
          <Label className="text-xs">Monogram (square)</Label>
          <div className="flex gap-2 items-center">
            {identity.monogram_url ? (
              <img src={identity.monogram_url} alt="Monogram" className="h-9 w-9 object-contain rounded border border-border bg-white p-1" />
            ) : (
              <div className="h-9 w-9 rounded border border-dashed border-border flex items-center justify-center"><ImageIcon className="h-4 w-4 text-muted-foreground" /></div>
            )}
            <Input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0], "monogram_url")} className="text-xs" />
          </div>
        </div>

        <div className="sm:col-span-2">
          <Label className="text-xs">Tagline</Label>
          <Input value={identity.tagline} onChange={(e) => setIdentity({ ...identity, tagline: e.target.value })} placeholder="A short brand tagline" />
        </div>
        <div>
          <Label className="text-xs">Contact email</Label>
          <Input type="email" value={identity.contact_email} onChange={(e) => setIdentity({ ...identity, contact_email: e.target.value })} placeholder="hello@example.com" />
        </div>
        <div>
          <Label className="text-xs">Contact phone</Label>
          <Input value={identity.contact_phone} onChange={(e) => setIdentity({ ...identity, contact_phone: e.target.value })} placeholder="+1 555 000 0000" />
        </div>
        <div>
          <Label className="text-xs">Website</Label>
          <Input value={identity.social_website} onChange={(e) => setIdentity({ ...identity, social_website: e.target.value })} placeholder="https://" />
        </div>
        <div>
          <Label className="text-xs">Email "from" name</Label>
          <Input value={identity.email_from_name} onChange={(e) => setIdentity({ ...identity, email_from_name: e.target.value })} placeholder={preset.name} />
        </div>
        <div className="sm:col-span-2">
          <Label className="text-xs">Mailing address</Label>
          <Textarea value={identity.mailing_address} onChange={(e) => setIdentity({ ...identity, mailing_address: e.target.value })} rows={2} />
        </div>
      </div>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving} size="sm">
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" />} Save {preset.name} branding
        </Button>
      </div>
    </div>
  );
}

export default function BrandIdentitiesSection() {
  const { orgId } = useOrgId();
  const { brands } = useOrgPersona();

  if (!orgId || brands.length <= 1) return null;
  // Show identity editor only for additional brands (skip primary — that's the org defaults)
  const extras = brands.slice(1);
  if (extras.length === 0) return null;

  return (
    <div className="mt-8">
      <h2 className="text-lg font-serif font-semibold text-foreground mb-1">Brand Identities</h2>
      <p className="text-sm text-muted-foreground mb-4">
        Set a distinct name, logo, color, and contact info for each additional brand. These overrides apply on client-facing surfaces (portal, emails, proposals, invoices) for events tagged with that brand.
      </p>
      <div className="space-y-4">
        {extras.map((preset) => (
          <BrandIdentityForm key={preset.id} preset={preset} orgId={orgId} />
        ))}
      </div>
    </div>
  );
}
