import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sparkles, X, Plus } from "lucide-react";
import { toast } from "sonner";

interface Props { orgId: string }

interface Partner {
  id: string;
  name: string;
  badge_label: string;
  badge_color: string;
}

interface OrgPartner {
  id: string;
  partner_id: string;
  linked_via: string;
  partner?: Partner;
}

const OrgPartnersCard = ({ orgId }: Props) => {
  const [links, setLinks] = useState<OrgPartner[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [{ data: linkRows }, { data: partnerRows }] = await Promise.all([
      supabase.from("org_partners" as any).select("id,partner_id,linked_via,partners(id,name,badge_label,badge_color)").eq("org_id", orgId),
      supabase.from("partners" as any).select("id,name,badge_label,badge_color").eq("is_active", true).order("name"),
    ]);
    setLinks((((linkRows as unknown) as any[]) || []).map((r) => ({
      id: r.id, partner_id: r.partner_id, linked_via: r.linked_via, partner: r.partners,
    })));
    setPartners(((partnerRows as unknown) as Partner[]) || []);
    setLoading(false);
  }, [orgId]);

  useEffect(() => { load(); }, [load]);

  const add = async () => {
    if (!selected) return;
    const { error } = await (supabase.from("org_partners" as any).insert({
      org_id: orgId, partner_id: selected, linked_via: "manual",
    }) as any);
    if (error) { toast.error(error.message); return; }
    setSelected("");
    toast.success("Partner linked");
    load();
  };

  const remove = async (id: string) => {
    await (supabase.from("org_partners" as any).delete().eq("id", id) as any);
    toast.success("Partner unlinked");
    load();
  };

  const available = partners.filter((p) => !links.some((l) => l.partner_id === p.id));

  return (
    <div className="rounded-xl border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] p-5 space-y-3">
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-amber-400" />
        <h3 className="text-sm font-semibold text-white">Partner Links</h3>
      </div>
      <p className="text-xs text-[hsl(220,10%,55%)]">Tag this org with partners to unlock branded templates and partner discounts.</p>

      {loading ? (
        <p className="text-xs text-white/40">Loading…</p>
      ) : (
        <div className="space-y-1.5">
          {links.map((l) => (
            <div key={l.id} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
              {l.partner && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider text-white" style={{ backgroundColor: l.partner.badge_color }}>
                  {l.partner.badge_label}
                </span>
              )}
              <span className="text-sm text-white flex-1 min-w-0 truncate">{l.partner?.name || l.partner_id}</span>
              <span className="text-[10px] uppercase tracking-wider text-white/40">{l.linked_via}</span>
              <Button variant="ghost" size="icon" className="h-6 w-6 text-red-400" onClick={() => remove(l.id)}>
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>
          ))}
          {links.length === 0 && <p className="text-xs text-white/40 italic">No partners linked.</p>}
        </div>
      )}

      {available.length > 0 && (
        <div className="flex gap-2 pt-2 border-t border-white/10">
          <Select value={selected} onValueChange={setSelected}>
            <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Link a partner…" /></SelectTrigger>
            <SelectContent>
              {available.map((p) => (
                <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" onClick={add} disabled={!selected} className="gap-1 h-8">
            <Plus className="w-3.5 h-3.5" /> Link
          </Button>
        </div>
      )}
    </div>
  );
};

export default OrgPartnersCard;
