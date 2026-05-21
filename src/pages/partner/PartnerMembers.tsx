import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Plus, Trash2, Search } from "lucide-react";
import { toast } from "sonner";

interface Member {
  id: string;
  email: string;
  full_name: string | null;
  status: string;
  created_at: string;
}

const PartnerMembers = () => {
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");

  const load = useCallback(async (pid: string) => {
    setLoading(true);
    const { data } = await supabase
      .from("partner_members" as any)
      .select("id,email,full_name,status,created_at")
      .eq("partner_id", pid)
      .order("created_at", { ascending: false });
    setMembers(((data as unknown) as Member[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    (async () => {
      const { data: pid } = await supabase.rpc("get_user_partner_id" as any);
      if (!pid) { setLoading(false); return; }
      setPartnerId(pid as string);
      load(pid as string);
    })();
  }, [load]);

  const add = async () => {
    if (!email.trim() || !partnerId) return;
    const { error } = await (supabase.from("partner_members" as any).insert({
      partner_id: partnerId,
      email: email.trim().toLowerCase(),
      full_name: name.trim() || null,
      status: "active",
    }) as any);
    if (error) { toast.error(error.message); return; }
    setEmail(""); setName("");
    toast.success("Member added");
    load(partnerId);
  };

  const toggleStatus = async (m: Member) => {
    const next = m.status === "active" ? "inactive" : "active";
    await (supabase.from("partner_members" as any).update({ status: next }).eq("id", m.id) as any);
    setMembers((prev) => prev.map((x) => x.id === m.id ? { ...x, status: next } : x));
  };

  const remove = async (id: string) => {
    if (!confirm("Remove this member?")) return;
    await (supabase.from("partner_members" as any).delete().eq("id", id) as any);
    setMembers((prev) => prev.filter((x) => x.id !== id));
  };

  const filtered = members.filter((m) =>
    !query.trim() ||
    m.email.toLowerCase().includes(query.toLowerCase()) ||
    (m.full_name || "").toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-white">Members</h1>
        <p className="text-sm text-white/60 mt-1">Add the people in your organization. Active members get your partner discount on EventQuo.</p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="text-base" style={{ fontSize: 16 }} />
        <Input placeholder="Full name (optional)" value={name} onChange={(e) => setName(e.target.value)} className="text-base" style={{ fontSize: 16 }} />
        <Button onClick={add} disabled={!email.trim()} className="gap-1.5"><Plus className="w-4 h-4" /> Add</Button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
        <Input
          placeholder="Search members…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-9"
          style={{ fontSize: 16 }}
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 text-white/40 animate-spin" /></div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center text-sm text-white/40">
          {members.length === 0 ? "No members yet. Add your first member above." : "No results."}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden divide-y divide-white/5">
          {filtered.map((m) => (
            <div key={m.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1 min-w-0">
                <div className="text-sm text-white truncate">{m.full_name || m.email}</div>
                {m.full_name && <div className="text-xs text-white/40 truncate">{m.email}</div>}
              </div>
              <button
                onClick={() => toggleStatus(m)}
                className={`text-[10px] uppercase tracking-wider px-2 py-1 rounded-full font-semibold ${
                  m.status === "active"
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-white/5 text-white/40"
                }`}
              >
                {m.status}
              </button>
              <Button variant="ghost" size="icon" className="h-7 w-7 text-red-400" onClick={() => remove(m.id)}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default PartnerMembers;
