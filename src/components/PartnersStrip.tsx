import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

interface FeaturedPartner {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  badge_label: string;
  badge_color: string;
}

const PartnersStrip = () => {
  const [partners, setPartners] = useState<FeaturedPartner[]>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("partners" as any)
        .select("id,name,slug,logo_url,badge_label,badge_color")
        .eq("is_active", true)
        .eq("featured_on_homepage", true)
        .order("homepage_sort_order", { ascending: true });
      setPartners(((data as unknown) as FeaturedPartner[]) || []);
    })();
  }, []);

  if (!partners.length) return null;

  return (
    <section className="py-12 border-t border-border/40 bg-muted/20">
      <div className="container mx-auto px-4">
        <p className="text-center text-xs uppercase tracking-[0.2em] text-muted-foreground mb-6">
          Trusted Partners
        </p>
        <div className="flex flex-wrap items-center justify-center gap-8 md:gap-12">
          {partners.map((p) => (
            <Link
              key={p.id}
              to={`/partners/${p.slug}`}
              className="group flex flex-col items-center gap-2 opacity-70 hover:opacity-100 transition-opacity"
            >
              {p.logo_url ? (
                <img src={p.logo_url} alt={p.name} className="h-16 w-16 object-contain" />
              ) : (
                <div
                  className="h-16 w-16 rounded-full flex items-center justify-center text-white font-bold"
                  style={{ backgroundColor: p.badge_color }}
                >
                  {p.name.slice(0, 2)}
                </div>
              )}
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground group-hover:text-foreground">
                {p.badge_label}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
};

export default PartnersStrip;
