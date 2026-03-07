import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Loader2, Save, Upload, X, Building2, Copy, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import LogoCropDialog from "./LogoCropDialog";

const CompanySettings = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [orgId, setOrgId] = useState<string | null>(null);

  const [companyName, setCompanyName] = useState("");
  const [tagline, setTagline] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [brandColor, setBrandColor] = useState("#c9a96e");
  const [customDomain, setCustomDomain] = useState("");
  const [orgSlug, setOrgSlug] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [socialInstagram, setSocialInstagram] = useState("");
  const [socialFacebook, setSocialFacebook] = useState("");
  const [socialTiktok, setSocialTiktok] = useState("");
  const [headerImageUrl, setHeaderImageUrl] = useState("");
  const [footerImageUrl, setFooterImageUrl] = useState("");
  const [uploadingHeader, setUploadingHeader] = useState(false);
  const [uploadingFooter, setUploadingFooter] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("org_id")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();

      if (!roleData?.org_id) {
        setLoading(false);
        return;
      }

      setOrgId(roleData.org_id);

      const { data } = await supabase
        .from("organizations")
        .select("*")
        .eq("id", roleData.org_id)
        .maybeSingle();

      if (data) {
        setCompanyName(data.name || "");
        setOrgSlug(data.slug || "");
        setTagline((data as any).tagline || "");
        setLogoUrl((data as any).logo_url || "");
        setBrandColor((data as any).brand_color || "#c9a96e");
        setCustomDomain((data as any).custom_domain || "");
        setContactEmail((data as any).contact_email || "");
        setContactPhone((data as any).contact_phone || "");
        setSocialInstagram((data as any).social_instagram || "");
        setSocialFacebook((data as any).social_facebook || "");
        setHeaderImageUrl((data as any).header_image_url || "");
        setFooterImageUrl((data as any).footer_image_url || "");
        setSocialTiktok((data as any).social_tiktok || "");
      }
      setLoading(false);
    })();
  }, [user]);

  const [cropSrc, setCropSrc] = useState<string | null>(null);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !orgId) return;

    if (file.type !== "image/png") {
      toast.error("Only PNG files are allowed for the logo");
      e.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo must be under 2MB");
      return;
    }

    // Open cropper instead of uploading directly
    const reader = new FileReader();
    reader.onload = () => setCropSrc(reader.result as string);
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleCroppedLogo = async (blob: Blob) => {
    if (!orgId) return;
    setCropSrc(null);
    setUploading(true);

    const path = `${orgId}/logo.png`;

    const { error: uploadErr } = await supabase.storage
      .from("itinerary-files")
      .upload(path, blob, { upsert: true, contentType: "image/png" });

    if (uploadErr) {
      toast.error("Upload failed");
      setUploading(false);
      return;
    }

    const { data: urlData } = supabase.storage
      .from("itinerary-files")
      .getPublicUrl(path);

    // Bust cache with timestamp
    setLogoUrl(urlData.publicUrl + "?t=" + Date.now());
    setUploading(false);
    toast.success("Logo uploaded");
  };

  const handleBrandingImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "header" | "footer"
  ) => {
    const file = e.target.files?.[0];
    if (!file || !orgId) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5MB");
      return;
    }

    const setUploadingFn = type === "header" ? setUploadingHeader : setUploadingFooter;
    const setUrlFn = type === "header" ? setHeaderImageUrl : setFooterImageUrl;

    setUploadingFn(true);
    const ext = file.name.split(".").pop();
    const path = `${orgId}/${type}-image.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from("itinerary-files")
      .upload(path, file, { upsert: true });

    if (uploadErr) {
      toast.error("Upload failed");
      setUploadingFn(false);
      return;
    }

    const { data: urlData } = supabase.storage
      .from("itinerary-files")
      .getPublicUrl(path);

    setUrlFn(urlData.publicUrl);
    setUploadingFn(false);
    toast.success(`${type === "header" ? "Header" : "Footer"} image uploaded`);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    setSaving(true);

    const { error } = await supabase
      .from("organizations")
      .update({
        name: companyName.trim(),
        tagline: tagline.trim() || null,
        logo_url: logoUrl || null,
        brand_color: brandColor || "#c9a96e",
        custom_domain: customDomain.trim() || null,
        contact_email: contactEmail.trim() || null,
        contact_phone: contactPhone.trim() || null,
        social_instagram: socialInstagram.trim() || null,
        social_facebook: socialFacebook.trim() || null,
        social_tiktok: socialTiktok.trim() || null,
        header_image_url: headerImageUrl || null,
        footer_image_url: footerImageUrl || null,
      } as any)
      .eq("id", orgId);

    if (error) {
      toast.error("Failed to save company settings");
    } else {
      toast.success("Company settings saved");
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const inputClass =
    "w-full px-3 py-2 border border-border rounded-sm text-sm font-sans bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-accent";

  return (
    <div className="max-w-xl">
      <h2 className="text-lg font-serif font-medium text-foreground mb-1">Company Branding</h2>
      <p className="text-sm text-muted-foreground mb-6">
        Customize how your business appears to contacts on invoices, itineraries, and the client portal.
      </p>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Logo */}
        <div>
          <label className="block text-sm font-sans font-medium text-foreground mb-2">Company Logo</label>
          <div className="flex items-center gap-4">
            {logoUrl ? (
              <div className="relative w-20 h-20 rounded-xl border border-border overflow-hidden bg-muted/30 flex items-center justify-center">
                <img src={logoUrl} alt="Company logo" className="w-full h-full object-contain p-1" />
                <button
                  type="button"
                  onClick={() => setLogoUrl("")}
                  className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <div className="w-20 h-20 rounded-xl border-2 border-dashed border-border flex items-center justify-center bg-muted/20">
                <Building2 className="w-6 h-6 text-muted-foreground" />
              </div>
            )}
            <div>
              <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 border border-border rounded-lg text-sm font-sans text-foreground hover:bg-muted/50 transition-colors">
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {uploading ? "Uploading…" : "Upload Logo"}
                <input type="file" accept="image/png" onChange={handleLogoUpload} className="hidden" />
              </label>
              <p className="text-xs text-muted-foreground mt-1">PNG only. Max 2MB. Image will be cropped.</p>
            </div>
          </div>
        </div>

        {/* Company Name */}
        <div>
          <label className="block text-sm font-sans font-medium text-foreground mb-1">Company Name</label>
          <input
            type="text"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            className={inputClass}
            placeholder="Your Business Name"
          />
        </div>

        {/* Tagline */}
        <div>
          <label className="block text-sm font-sans font-medium text-foreground mb-1">Tagline</label>
          <input
            type="text"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            className={inputClass}
            placeholder="e.g. Curated experiences, lasting memories."
          />
          <p className="text-xs text-muted-foreground mt-1">Appears on client-facing materials.</p>
        </div>

        {/* Brand Color */}
        <div>
          <label className="block text-sm font-sans font-medium text-foreground mb-1">Brand Color</label>
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={brandColor}
              onChange={(e) => setBrandColor(e.target.value)}
              className="w-10 h-10 rounded-lg border border-border cursor-pointer p-0.5"
            />
            <input
              type="text"
              value={brandColor}
              onChange={(e) => setBrandColor(e.target.value)}
              className={`${inputClass} max-w-[140px] font-mono`}
              placeholder="#c9a96e"
            />
            <div
              className="h-10 flex-1 rounded-lg border border-border"
              style={{ backgroundColor: brandColor }}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-1">Used for accent colors in the client portal and PDFs.</p>
        </div>

        {/* Document Header & Footer Images */}
        <div className="border-t border-border pt-6">
          <label className="block text-sm font-sans font-medium text-foreground mb-1">Document Branding</label>
          <p className="text-xs text-muted-foreground mb-4">
            Upload header and footer images for itinerary PDFs, invoices, and quotes.
          </p>
          <div className="space-y-4">
            {/* Header Image */}
            <div>
              <label className="block text-xs text-muted-foreground mb-2">Header Image</label>
              {headerImageUrl ? (
                <div className="relative border border-border rounded-lg overflow-hidden bg-muted/20 p-2">
                  <img src={headerImageUrl} alt="Document header" className="w-full h-auto max-h-24 object-contain" />
                  <button
                    type="button"
                    onClick={() => setHeaderImageUrl("")}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <label className="cursor-pointer flex items-center justify-center gap-2 px-4 py-4 border-2 border-dashed border-border rounded-lg text-sm font-sans text-muted-foreground hover:bg-muted/30 transition-colors">
                  {uploadingHeader ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {uploadingHeader ? "Uploading…" : "Upload Header Image"}
                  <input type="file" accept="image/*" onChange={(e) => handleBrandingImageUpload(e, "header")} className="hidden" />
                </label>
              )}
              <p className="text-xs text-muted-foreground mt-1">Recommended: wide banner (e.g. 1200×200px). Max 5MB.</p>
            </div>
            {/* Footer Image */}
            <div>
              <label className="block text-xs text-muted-foreground mb-2">Footer Image</label>
              {footerImageUrl ? (
                <div className="relative border border-border rounded-lg overflow-hidden bg-muted/20 p-2">
                  <img src={footerImageUrl} alt="Document footer" className="w-full h-auto max-h-24 object-contain" />
                  <button
                    type="button"
                    onClick={() => setFooterImageUrl("")}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <label className="cursor-pointer flex items-center justify-center gap-2 px-4 py-4 border-2 border-dashed border-border rounded-lg text-sm font-sans text-muted-foreground hover:bg-muted/30 transition-colors">
                  {uploadingFooter ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {uploadingFooter ? "Uploading…" : "Upload Footer Image"}
                  <input type="file" accept="image/*" onChange={(e) => handleBrandingImageUpload(e, "footer")} className="hidden" />
                </label>
              )}
              <p className="text-xs text-muted-foreground mt-1">Recommended: wide banner (e.g. 1200×150px). Max 5MB.</p>
            </div>
          </div>
        </div>

        {/* Custom Domain */}
        <div>
          <label className="block text-sm font-sans font-medium text-foreground mb-1">Custom Domain / URL</label>

          {orgSlug && (
            <div className="mb-3 p-3 rounded-lg bg-muted/40 border border-border">
              <p className="text-xs font-medium text-foreground mb-1">Your Default Portal URL</p>
              <code className="text-xs text-primary break-all">
                {window.location.origin}/portal/{orgSlug}
              </code>
              <p className="text-xs text-muted-foreground mt-1">
                This is your organization's unique link. Share it with clients for portal access.
              </p>
            </div>
          )}

          <input
            type="text"
            value={customDomain}
            onChange={(e) => setCustomDomain(e.target.value)}
            className={inputClass}
            placeholder="events.yourdomain.com"
          />
          <p className="text-xs text-muted-foreground mt-1 mb-2">
            Optional — use your own branded domain instead of the default URL above.
          </p>

          <details className="group">
            <summary className="text-xs font-medium text-primary cursor-pointer hover:underline">
              How to set up a custom domain
            </summary>
            <div className="mt-2 p-3 rounded-lg bg-muted/30 border border-border space-y-2 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">Setup Instructions:</p>
              <ol className="list-decimal list-inside space-y-1.5">
                <li>Purchase a domain from a registrar (e.g. GoDaddy, Namecheap, Google Domains).</li>
                <li>In your registrar's DNS settings, add a <strong>CNAME</strong> record:
                  <div className="mt-1 ml-4 p-2 bg-background rounded border border-border font-mono">
                    Type: CNAME<br />
                    Name: @ or subdomain (e.g. "events")<br />
                    Value: eventquo.com
                  </div>
                </li>
                <li>Enter your domain above and save.</li>
                <li>DNS changes can take up to 48 hours to propagate.</li>
              </ol>
              <p className="pt-1 text-muted-foreground/80">
                Need help? Contact our support team for assistance with domain setup.
              </p>
            </div>
        </details>
        </div>

        {/* Email BCC Logging */}
        {orgSlug && (
        <div className="border-t border-border pt-6">
          <label className="block text-sm font-sans font-medium text-foreground mb-1 flex items-center gap-2">
            <Mail className="w-4 h-4" /> Email BCC Logging
          </label>
          <p className="text-xs text-muted-foreground mb-3">
            BCC this address when sending emails to clients. The email thread will be automatically matched to the contact and logged as a note in their history.
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-sm font-mono bg-muted/40 border border-border rounded-lg px-3 py-2 text-foreground select-all">
              log-{orgSlug}@bcc.eventquo.com
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(`log-${orgSlug}@bcc.eventquo.com`);
                toast.success("BCC address copied to clipboard");
              }}
              className="gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" /> Copy
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Contacts are matched by their email address. If a matching contact is found, the email thread is saved as a note.
          </p>
        </div>
        )}

        {/* Contact Info */}
        <div>
          <label className="block text-sm font-sans font-medium text-foreground mb-3">Business Contact</label>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Email</label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className={inputClass}
                placeholder="hello@yourbusiness.com"
              />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Phone</label>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className={inputClass}
                placeholder="(250) 555-1234"
              />
            </div>
          </div>
        </div>

        {/* Social Links */}
        <div>
          <label className="block text-sm font-sans font-medium text-foreground mb-3">Social Media</label>
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Instagram</label>
              <input
                type="text"
                value={socialInstagram}
                onChange={(e) => setSocialInstagram(e.target.value)}
                className={inputClass}
                placeholder="https://instagram.com/yourbusiness"
              />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Facebook</label>
              <input
                type="text"
                value={socialFacebook}
                onChange={(e) => setSocialFacebook(e.target.value)}
                className={inputClass}
                placeholder="https://facebook.com/yourbusiness"
              />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">TikTok</label>
              <input
                type="text"
                value={socialTiktok}
                onChange={(e) => setSocialTiktok(e.target.value)}
                className={inputClass}
                placeholder="https://tiktok.com/@yourbusiness"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
          Save Company Settings
        </button>
      </form>

      {cropSrc && (
        <LogoCropDialog
          open
          imageSrc={cropSrc}
          onClose={() => setCropSrc(null)}
          onCropComplete={handleCroppedLogo}
        />
      )}
    </div>
  );
};

export default CompanySettings;
