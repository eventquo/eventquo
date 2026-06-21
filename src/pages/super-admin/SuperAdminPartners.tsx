import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Plus, Sparkles, Loader2, Star } from "lucide-react";
import { toast } from "sonner";

interface Partner {
  id: string;
  name: string;
  slug: string;
  code: string;
  badge_label: string;
  badge_color: string;
  is_active: boolean;
  featured_on_homepage: boolean;
  logo_url: string | null;
}

const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "");

const SuperAdminPartners = () => {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [saving, setSaving] = useState(false);

  const fetch = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("partners" as any)
      .select("id,name,slug,code,badge_label,badge_color,is_active,featured_on_homepage,logo_url")
      .order("created_at", { ascending: false });
    setPartners(((data as unknown) as Partner[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetch(); }, []);

  const create = async () => {
    if (!name.trim() || !code.trim()) return;
    setSaving(true);
    const slug = slugify(name);
    const { error } = await (supabase.from("partners" as any).insert({
      name: name.trim(),
      slug,
      code: code.trim().toUpperCase(),
      badge_label: `${code.trim().toUpperCase()} Approved`,
    }) as any);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Partner created");
    setOpen(false);
    setName(""); setCode("");
    fetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-blue-400" /> Partners
          </h1>
          <p className="text-sm text-white/50 mt-1">
            Manage partner programs, templates, members, students, and discounts.
          </p>
        </div>
        <Button onClick={() => setOpen(true)} className="gap-1.5">
          <Plus className="w-4 h-4" /> New Partner
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 text-white/40 animate-spin" />
        </div>
      ) : partners.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-12 text-center">
          <Sparkles className="w-10 h-10 text-white/20 mx-auto mb-3" />
          <p className="text-white/50">No partners yet. Create one to start publishing branded templates.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {partners.map((p) => (
            <Link
              key={p.id}
              to={`/super-admin/partners/${p.id}`}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 hover:bg-white/[0.06] hover:border-white/20 transition-all group"
            >
              <div className="flex items-start gap-3 mb-3">
                {p.logo_url ? (
                  <img src={p.logo_url} alt={p.name} className="w-12 h-12 rounded-xl object-contain bg-white/5 p-1" />
                ) : (
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold" style={{ backgroundColor: p.badge_color }}>
                    {p.code.slice(0, 2)}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-semibold text-white truncate">{p.name}</h3>
                  <p className="text-[11px] text-white/40">{p.code}</p>
                </div>
                {p.featured_on_homepage && <Star className="w-4 h-4 text-amber-400 fill-amber-400" />}
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider text-white"
                  style={{ backgroundColor: p.badge_color }}
                >
                  {p.badge_label}
                </span>
                {!p.is_active && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-white/10 text-white/50">
                    Inactive
                  </span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New Partner</DialogTitle>
            <DialogDescription>Add a partner organization (e.g. Association of Bridal Consultants).</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium">Name</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Association of Bridal Consultants" />
            </div>
            <div>
              <label className="text-sm font-medium">Code</label>
              <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABC" maxLength={12} />
              <p className="text-[11px] text-muted-foreground mt-1">Short code used on badges (e.g. ABC).</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={create} disabled={saving || !name.trim() || !code.trim()}>
              {saving ? "Creating…" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SuperAdminPartners;
