import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet-async";
import { Sparkles, Loader2, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Partner {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  badge_label: string;
  badge_color: string;
  info_title: string | null;
  info_description: string | null;
  members_portal_enabled: boolean;
  students_portal_enabled: boolean;
  discount_percent: number;
  student_program_enabled: boolean;
}

const PublicPartner = () => {
  const { slug } = useParams();
  const [partner, setPartner] = useState<Partner | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("partners" as any)
        .select("id,name,slug,logo_url,badge_label,badge_color,info_title,info_description,members_portal_enabled,students_portal_enabled,discount_percent,student_program_enabled")
        .eq("slug", slug!)
        .eq("is_active", true)
        .maybeSingle();
      setPartner((data as unknown) as Partner);
      setLoading(false);
    })();
  }, [slug]);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  }
  if (!partner) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">Partner not found.</p>
        <Link to="/" className="text-sm underline">Go home</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>{partner.name} | EventQuo Partner</title>
        <meta name="description" content={partner.info_description || `${partner.name} is a verified EventQuo partner.`} />
      </Helmet>

      <div className="container mx-auto px-4 py-12 max-w-4xl">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-8">
          <ArrowLeft className="w-4 h-4" /> Back to EventQuo
        </Link>

        <div className="text-center mb-12">
          {partner.logo_url && (
            <img src={partner.logo_url} alt={partner.name} className="h-24 mx-auto mb-6 object-contain" />
          )}
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider text-white mb-4"
            style={{ backgroundColor: partner.badge_color }}
          >
            <Sparkles className="w-3.5 h-3.5" /> {partner.badge_label}
          </span>
          <h1 className="text-4xl font-bold mb-4">{partner.name}</h1>
          {partner.info_description && (
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">{partner.info_description}</p>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {partner.discount_percent > 0 && (
            <div className="rounded-2xl border bg-card p-6 text-center">
              <div className="text-4xl font-bold mb-2" style={{ color: partner.badge_color }}>
                {partner.discount_percent}% Off
              </div>
              <p className="text-sm text-muted-foreground">Members get exclusive pricing on EventQuo.</p>
              <Button asChild className="mt-4"><Link to="/auth">Get Started</Link></Button>
            </div>
          )}
          {partner.student_program_enabled && (
            <div className="rounded-2xl border bg-card p-6 text-center">
              <div className="text-2xl font-bold mb-2">Student Program</div>
              <p className="text-sm text-muted-foreground">Special pricing for students of {partner.name}.</p>
              <Button asChild variant="outline" className="mt-4"><Link to="/auth">Apply</Link></Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PublicPartner;
