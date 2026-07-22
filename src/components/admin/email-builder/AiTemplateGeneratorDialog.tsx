import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useQuos } from "@/hooks/useQuos";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sparkles, Loader2, Zap } from "lucide-react";
import { toast } from "sonner";
import { EmailTemplateData, Block, Row, BlockType } from "./types";
import { DEFAULT_GLOBAL_STYLES, createBlock, uid } from "./defaults";

interface AiTemplateGeneratorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onGenerated: (data: { subject: string; template: EmailTemplateData }) => void;
  hasExistingContent: boolean;
}

const EMAIL_TYPES = [
  { value: "promotional", label: "Promotional / Offer" },
  { value: "informational", label: "Informational / Newsletter" },
  { value: "announcement", label: "Announcement" },
  { value: "invitation", label: "Event Invitation" },
  { value: "followup", label: "Follow-Up" },
  { value: "thank_you", label: "Thank You" },
  { value: "seasonal", label: "Seasonal / Holiday" },
];

const STYLES = [
  { value: "clean_minimal", label: "Clean & Minimal" },
  { value: "bold_modern", label: "Bold & Modern" },
  { value: "elegant_editorial", label: "Elegant & Editorial" },
  { value: "playful_colorful", label: "Playful & Colorful" },
  { value: "corporate_professional", label: "Corporate & Professional" },
];

const COST = 3;

interface BrandInfo {
  logo_url: string | null;
  brand_color: string | null;
  company_name: string | null;
  tagline: string | null;
  website: string | null;
  mailing_address: string | null;
}

const AiTemplateGeneratorDialog = ({
  open,
  onOpenChange,
  onGenerated,
  hasExistingContent,
}: AiTemplateGeneratorDialogProps) => {
  const { orgId } = useOrgId();
  const { deductQuos, totalQuos } = useQuos();
  const [emailType, setEmailType] = useState("promotional");
  const [style, setStyle] = useState("clean_minimal");
  const [subjectHint, setSubjectHint] = useState("");
  const [prompt, setPrompt] = useState("");
  const [brand, setBrand] = useState<BrandInfo | null>(null);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!open || !orgId) return;
    (async () => {
      const { data: identity } = await (supabase.from("org_brand_identities" as any) as any)
        .select("logo_url, brand_color, name, tagline, social_website, mailing_address")
        .eq("org_id", orgId)
        .limit(1)
        .maybeSingle();
      const { data: org } = await supabase
        .from("organizations")
        .select("name, logo_url, brand_color, social_website, mailing_address")
        .eq("id", orgId)
        .maybeSingle();
      setBrand({
        logo_url: identity?.logo_url || (org as any)?.logo_url || null,
        brand_color: identity?.brand_color || (org as any)?.brand_color || "#131919",
        company_name: identity?.name || (org as any)?.name || null,
        tagline: identity?.tagline || null,
        website: identity?.social_website || (org as any)?.social_website || null,
        mailing_address: identity?.mailing_address || (org as any)?.mailing_address || null,
      });
    })();
  }, [open, orgId]);

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      toast.error("Tell QuoAI what the email should be about");
      return;
    }
    if (totalQuos < COST) {
      toast.error(`Not enough Quos. You need ${COST} Quos to generate a template.`);
      return;
    }
    if (
      hasExistingContent &&
      !confirm("This will replace the current template content. Continue?")
    ) {
      return;
    }

    try {
      setGenerating(true);
      const deducted = await deductQuos("ai_email_template", COST);
      if (!deducted) {
        toast.error(`Not enough Quos. You need ${COST} Quos.`);
        return;
      }

      const { data, error } = await supabase.functions.invoke(
        "ai-generate-email-template",
        {
          body: {
            email_type: emailType,
            style,
            subject_hint: subjectHint.trim(),
            prompt: prompt.trim(),
            brand: brand
              ? {
                  brand_color: brand.brand_color,
                  company_name: brand.company_name,
                  tagline: brand.tagline,
                  website: brand.website,
                }
              : {},
          },
        },
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const template = buildTemplate(data.sections || [], brand, style);
      onGenerated({ subject: data.subject || subjectHint || "", template });
      toast.success("Template generated!");
      onOpenChange(false);
      setPrompt("");
      setSubjectHint("");
    } catch (e: any) {
      console.error("AI template generation failed:", e);
      toast.error(e?.message || "Failed to generate template");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-600" />
            QuoAI Template Generator
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-muted-foreground">Email Type</Label>
              <Select value={emailType} onValueChange={setEmailType}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {EMAIL_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Style</Label>
              <Select value={style} onValueChange={setStyle}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STYLES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Subject (optional)</Label>
            <Input
              value={subjectHint}
              onChange={(e) => setSubjectHint(e.target.value)}
              placeholder="Leave blank to let AI write one"
              className="h-9 text-sm"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">What should the email say?</Label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. Announce our new summer wedding package with 15% off through July. Include a CTA to book a consultation call."
              className="min-h-[120px] text-sm"
            />
          </div>
          {brand && (
            <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground flex items-center gap-2">
              {brand.logo_url ? (
                <img src={brand.logo_url} alt="" className="h-5 w-auto" />
              ) : (
                <div className="h-5 w-5 rounded" style={{ backgroundColor: brand.brand_color || "#131919" }} />
              )}
              <span>
                Using <strong>{brand.company_name || "your brand"}</strong>
                {brand.logo_url ? " logo" : " (no logo set)"} &amp; color
              </span>
              <span
                className="ml-auto inline-block w-4 h-4 rounded border border-border"
                style={{ backgroundColor: brand.brand_color || "#131919" }}
              />
            </div>
          )}
        </div>
        <DialogFooter className="items-center">
          <div className="flex items-center gap-1 text-xs text-muted-foreground mr-auto">
            <Zap className="w-3.5 h-3.5 text-purple-600" />
            Uses {COST} Quos · {totalQuos} available
          </div>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={generating}>
            Cancel
          </Button>
          <Button
            onClick={handleGenerate}
            disabled={generating || !prompt.trim()}
            className="gap-1.5 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white"
          >
            {generating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            Generate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

// ---- Section → Template materializer ----

function mkBlock(type: BlockType, propOverrides: Record<string, any> = {}): Block {
  const b = createBlock(type);
  b.props = { ...b.props, ...propOverrides };
  return b;
}

function mkRow(blocks: Block[], overrides: Partial<Row> = {}): Row {
  return {
    id: uid(),
    columns: [{ id: uid(), span: 12, blocks }],
    paddingTop: 8,
    paddingBottom: 8,
    paddingLeft: 24,
    paddingRight: 24,
    ...overrides,
  };
}

function buildTemplate(
  sections: any[],
  brand: BrandInfo | null,
  style: string,
): EmailTemplateData {
  const brandColor = brand?.brand_color || "#131919";
  const rows: Row[] = [];

  // 1. Logo row (only if we have a logo)
  if (brand?.logo_url) {
    rows.push(
      mkRow(
        [
          mkBlock("logo", {
            src: brand.logo_url,
            alt: brand.company_name || "Logo",
            width: 35,
            align: "center",
          }),
        ],
        { paddingTop: 24, paddingBottom: 8 },
      ),
    );
  }

  // 2. AI-generated sections
  for (const s of sections) {
    if (!s || typeof s !== "object") continue;
    switch (s.type) {
      case "heading":
        rows.push(
          mkRow([
            mkBlock("heading", {
              content: String(s.content || "").slice(0, 300),
              textAlign: s.textAlign === "left" ? "left" : "center",
              fontSize: typeof s.fontSize === "number" ? s.fontSize : 28,
              color: "#131919",
            }),
          ]),
        );
        break;
      case "text": {
        const paragraphs = String(s.content || "")
          .split(/\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean);
        const html = paragraphs.map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br/>")}</p>`).join("");
        rows.push(
          mkRow([
            mkBlock("text", {
              content: html || `<p>${escapeHtml(String(s.content || ""))}</p>`,
              textAlign: s.textAlign === "center" ? "center" : "left",
            }),
          ]),
        );
        break;
      }
      case "button":
        rows.push(
          mkRow(
            [
              mkBlock("button", {
                label: String(s.label || "Learn More").slice(0, 60),
                url: String(s.url || "#"),
                backgroundColor: brandColor,
                textColor: "#ffffff",
                textAlign: s.align === "left" ? "left" : "center",
              }),
            ],
            { paddingTop: 12, paddingBottom: 12 },
          ),
        );
        break;
      case "divider":
        rows.push(mkRow([mkBlock("divider", { borderColor: brandColor, borderWidth: 1 })], {
          paddingTop: 8,
          paddingBottom: 8,
        }));
        break;
      case "spacer":
        rows.push(
          mkRow([mkBlock("spacer", { height: typeof s.height === "number" ? s.height : 24 })]),
        );
        break;
      // image_placeholder intentionally skipped — user adds their own image
    }
  }

  // 3. Footer
  const footerLines: string[] = [];
  if (brand?.company_name) footerLines.push(`<strong>${escapeHtml(brand.company_name)}</strong>`);
  if (brand?.mailing_address) footerLines.push(escapeHtml(brand.mailing_address));
  if (brand?.website) {
    const url = brand.website.startsWith("http") ? brand.website : `https://${brand.website}`;
    footerLines.push(`<a href="${escapeHtml(url)}" style="color:inherit;">${escapeHtml(brand.website)}</a>`);
  }
  footerLines.push(`<a href="{{unsubscribe_url}}" style="color:inherit;text-decoration:underline;">Unsubscribe</a>`);

  rows.push(
    mkRow(
      [
        mkBlock("divider", { borderColor: "#e2dad4", borderWidth: 1 }),
        mkBlock("spacer", { height: 12 }),
        mkBlock("text", {
          content: footerLines.map((l) => `<p style="margin:2px 0;">${l}</p>`).join(""),
          textAlign: "center",
          fontSize: 12,
          color: "#888888",
        }),
      ],
      { paddingTop: 16, paddingBottom: 24 },
    ),
  );

  return {
    rows,
    globalStyles: {
      ...DEFAULT_GLOBAL_STYLES,
      // Subtle nudge to background based on style
      backgroundColor: style === "bold_modern" ? "#f5f5f5" : DEFAULT_GLOBAL_STYLES.backgroundColor,
    },
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default AiTemplateGeneratorDialog;
