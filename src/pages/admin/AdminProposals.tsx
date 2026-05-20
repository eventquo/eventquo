import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useOrgCurrency } from "@/hooks/useOrgCurrency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Plus, FileSignature, ExternalLink, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

interface Proposal {
  id: string;
  title: string;
  status: string;
  total: number;
  currency: string;
  public_token: string;
  contact_id: string | null;
  created_at: string;
  sent_at: string | null;
  approved_at: string | null;
  clients?: { first_name: string; last_name: string } | null;
}

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  sent: "bg-blue-100 text-blue-700",
  viewed: "bg-purple-100 text-purple-700",
  approved: "bg-green-100 text-green-700",
  declined: "bg-red-100 text-red-700",
  expired: "bg-amber-100 text-amber-700",
};

const AdminProposals = () => {
  const { orgId } = useOrgId();
  const { currency, format: formatMoney } = useOrgCurrency();
  const navigate = useNavigate();
  const [rows, setRows] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const fetchRows = async () => {
    if (!orgId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("proposals" as any)
      .select("id, title, status, total, currency, public_token, contact_id, created_at, sent_at, approved_at, clients:contact_id(first_name, last_name)")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    setRows((data as any) || []);
    setLoading(false);
  };

  useEffect(() => { fetchRows(); }, [orgId]);

  const createNew = async () => {
    if (!orgId) return;
    const { data, error } = await supabase
      .from("proposals" as any)
      .insert({ org_id: orgId, title: "Untitled Proposal", currency } as any)
      .select("id")
      .single();
    if (error) return toast.error(error.message);
    navigate(`/admin/proposals/${(data as any).id}`);
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this proposal?")) return;
    const { error } = await supabase.from("proposals" as any).delete().eq("id", id);
    if (error) return toast.error(error.message);
    fetchRows();
  };

  const filtered = rows.filter(r => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const name = r.clients ? `${r.clients.first_name} ${r.clients.last_name}` : "";
    return r.title.toLowerCase().includes(q) || name.toLowerCase().includes(q);
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3">
        <Input
          placeholder="Search proposals…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="max-w-xs"
          style={{ fontSize: 16 }}
        />
        <Button size="sm" onClick={createNew} className="gap-2">
          <Plus className="w-4 h-4" /> New Proposal
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
      ) : filtered.length === 0 ? (
        <div className="bg-background border border-border rounded-md p-10 text-center">
          <FileSignature className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground mb-4">No proposals yet. Create one to negotiate a package with a contact.</p>
          <Button size="sm" onClick={createNew} className="gap-2"><Plus className="w-4 h-4" /> New Proposal</Button>
        </div>
      ) : (
        <div className="bg-background border border-border rounded-md overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/40">
              <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(p => (
                <tr key={p.id} className="border-t border-border hover:bg-muted/20 cursor-pointer" onClick={() => navigate(`/admin/proposals/${p.id}`)}>
                  <td className="px-4 py-3 font-medium">{p.title}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {p.clients ? `${p.clients.first_name} ${p.clients.last_name}` : <span className="italic text-muted-foreground/60">No contact</span>}
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider", STATUS_STYLES[p.status] || STATUS_STYLES.draft)}>
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">{formatMoney(p.total, { showCode: false })}</td>
                  <td className="px-4 py-3 text-muted-foreground">{format(new Date(p.created_at), "MMM d, yyyy")}</td>
                  <td className="px-4 py-3 text-right" onClick={e => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1">
                      {p.status !== "draft" && (
                        <a href={`/p/${p.public_token}`} target="_blank" rel="noreferrer" className="p-1.5 hover:bg-muted rounded" title="Open client view">
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button onClick={() => remove(p.id)} className="p-1.5 hover:bg-destructive/10 text-destructive rounded">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AdminProposals;
