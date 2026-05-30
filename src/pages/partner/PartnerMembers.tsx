import { useEffect, useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Plus, Trash2, Search, Upload, Download } from "lucide-react";
import { toast } from "sonner";
import { parseCsv, pickField } from "@/lib/parseCsv";

interface Member {
  id: string;
  email: string;
  full_name: string | null;
  status: string;
  created_at: string;
}

const DARK_INPUT =
  "bg-white/[0.04] border-white/10 text-white placeholder:text-white/40 focus-visible:ring-white/20";

const PartnerMembers = () => {
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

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

  const downloadTemplate = () => {
    const csv = "email,full_name,status\njane@example.com,Jane Smith,active\njohn@example.com,John Doe,inactive\n";
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "members-template.csv";
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCsv = async (file: File) => {
    if (!partnerId) return;
    setImporting(true);
    try {
      const text = await file.text();
      const rows = parseCsv(text);
      if (!rows.length) { toast.error("CSV is empty"); return; }
      const payload = rows
        .map((r) => {
          const e = pickField(r, "email", "email address", "e-mail").toLowerCase();
          if (!e || !e.includes("@")) return null;
          const status = (pickField(r, "status", "active") || "active").toLowerCase();
          return {
            partner_id: partnerId,
            email: e,
            full_name: pickField(r, "full_name", "name", "full name") || null,
            status: status === "inactive" ? "inactive" : "active",
          };
        })
        .filter(Boolean) as any[];
      if (!payload.length) { toast.error("No valid emails found"); return; }
      const { error } = await (supabase
        .from("partner_members" as any)
        .upsert(payload, { onConflict: "partner_id,email" }) as any);
      if (error) { toast.error(error.message); return; }
      toast.success(`Imported ${payload.length} member${payload.length === 1 ? "" : "s"}`);
      load(partnerId);
    } catch (e: any) {
      toast.error(e.message || "Failed to import");
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const filtered = members.filter((m) =>
    !query.trim() ||
    m.email.toLowerCase().includes(query.toLowerCase()) ||
    (m.full_name || "").toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-white">Members</h1>
          <p className="text-sm text-white/60 mt-1">Add the people in your organization. Active members get your partner discount on EventQuo.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={downloadTemplate} className="gap-1.5 bg-white/[0.04] border-white/10 text-white hover:bg-white/10 hover:text-white">
            <Download className="w-3.5 h-3.5" /> Template
          </Button>
          <Button variant="outline" size="sm" disabled={importing || !partnerId} onClick={() => fileRef.current?.click()} className="gap-1.5 bg-white/[0.04] border-white/10 text-white hover:bg-white/10 hover:text-white">
            {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} Import CSV
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleCsv(f); }}
          />
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className={DARK_INPUT} style={{ fontSize: 16 }} />
        <Input placeholder="Full name (optional)" value={name} onChange={(e) => setName(e.target.value)} className={DARK_INPUT} style={{ fontSize: 16 }} />
        <Button onClick={add} disabled={!email.trim()} className="gap-1.5"><Plus className="w-4 h-4" /> Add</Button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 z-10" />
        <Input
          placeholder="Search members…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={`pl-9 ${DARK_INPUT}`}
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
