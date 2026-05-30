import { useEffect, useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Plus, Trash2, Search, Upload, Download } from "lucide-react";
import { toast } from "sonner";
import { parseCsv, pickField } from "@/lib/parseCsv";

interface Student {
  id: string;
  email: string;
  full_name: string | null;
  status: string;
  school: string | null;
  expected_graduation_date: string | null;
  actual_graduation_date: string | null;
}

const STATUSES = [
  { value: "registered", label: "Registered" },
  { value: "enrolled", label: "Enrolled" },
  { value: "graduated", label: "Graduated" },
];

const VALID_STATUS = new Set(STATUSES.map((s) => s.value));

const DARK_INPUT =
  "bg-white/[0.04] border-white/10 text-white placeholder:text-white/40 focus-visible:ring-white/20";

const PartnerStudents = () => {
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [school, setSchool] = useState("");
  const [query, setQuery] = useState("");
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (pid: string) => {
    setLoading(true);
    const { data } = await supabase
      .from("partner_students" as any)
      .select("id,email,full_name,status,school,expected_graduation_date,actual_graduation_date")
      .eq("partner_id", pid)
      .order("created_at", { ascending: false });
    setStudents(((data as unknown) as Student[]) || []);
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
    const { error } = await (supabase.from("partner_students" as any).insert({
      partner_id: partnerId,
      email: email.trim().toLowerCase(),
      full_name: name.trim() || null,
      school: school.trim() || null,
      status: "registered",
    }) as any);
    if (error) { toast.error(error.message); return; }
    setEmail(""); setName(""); setSchool("");
    toast.success("Student added");
    load(partnerId);
  };

  const update = async (id: string, patch: Partial<Student>) => {
    await (supabase.from("partner_students" as any).update(patch).eq("id", id) as any);
    setStudents((prev) => prev.map((x) => x.id === id ? { ...x, ...patch } : x));
  };

  const remove = async (id: string) => {
    if (!confirm("Remove this student?")) return;
    await (supabase.from("partner_students" as any).delete().eq("id", id) as any);
    setStudents((prev) => prev.filter((x) => x.id !== id));
  };

  const downloadTemplate = () => {
    const csv = "email,full_name,school,expected_graduation_date,status\njane@example.com,Jane Smith,ABC Wedding Academy,2026-06-15,registered\n";
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "students-template.csv";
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
          const status = (pickField(r, "status") || "registered").toLowerCase();
          const grad = pickField(r, "expected_graduation_date", "expected graduation", "grad date", "graduation");
          return {
            partner_id: partnerId,
            email: e,
            full_name: pickField(r, "full_name", "name", "full name") || null,
            school: pickField(r, "school", "school / cohort", "cohort") || null,
            expected_graduation_date: grad && /^\d{4}-\d{2}-\d{2}$/.test(grad) ? grad : null,
            status: VALID_STATUS.has(status) ? status : "registered",
          };
        })
        .filter(Boolean) as any[];
      if (!payload.length) { toast.error("No valid emails found"); return; }
      const { error } = await (supabase
        .from("partner_students" as any)
        .upsert(payload, { onConflict: "partner_id,email" }) as any);
      if (error) { toast.error(error.message); return; }
      toast.success(`Imported ${payload.length} student${payload.length === 1 ? "" : "s"}`);
      load(partnerId);
    } catch (e: any) {
      toast.error(e.message || "Failed to import");
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const filtered = students.filter((s) =>
    !query.trim() ||
    s.email.toLowerCase().includes(query.toLowerCase()) ||
    (s.full_name || "").toLowerCase().includes(query.toLowerCase()) ||
    (s.school || "").toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-white">Students</h1>
          <p className="text-sm text-white/60 mt-1">Track students through your program. Update graduation status to convert them to full members.</p>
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

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <Input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className={DARK_INPUT} style={{ fontSize: 16 }} />
        <Input placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} className={DARK_INPUT} style={{ fontSize: 16 }} />
        <Input placeholder="School / cohort" value={school} onChange={(e) => setSchool(e.target.value)} className={DARK_INPUT} style={{ fontSize: 16 }} />
        <Button onClick={add} disabled={!email.trim()} className="gap-1.5"><Plus className="w-4 h-4" /> Add</Button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 z-10" />
        <Input placeholder="Search students…" value={query} onChange={(e) => setQuery(e.target.value)} className={`pl-9 ${DARK_INPUT}`} style={{ fontSize: 16 }} />
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 text-white/40 animate-spin" /></div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center text-sm text-white/40">
          {students.length === 0 ? "No students yet. Add your first one above." : "No results."}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden divide-y divide-white/5">
          {filtered.map((s) => (
            <div key={s.id} className="grid grid-cols-1 md:grid-cols-[1.5fr_1fr_140px_140px_auto] gap-2 items-center px-4 py-3">
              <div className="min-w-0">
                <div className="text-sm text-white truncate">{s.full_name || s.email}</div>
                {s.full_name && <div className="text-xs text-white/40 truncate">{s.email}</div>}
              </div>
              <Input
                value={s.school || ""}
                placeholder="School"
                onChange={(e) => update(s.id, { school: e.target.value })}
                className={`h-8 text-xs ${DARK_INPUT}`}
              />
              <Input
                type="date"
                value={s.expected_graduation_date || ""}
                onChange={(e) => update(s.id, { expected_graduation_date: e.target.value || null })}
                className={`h-8 text-xs ${DARK_INPUT}`}
              />
              <Select value={s.status} onValueChange={(v) => update(s.id, { status: v, actual_graduation_date: v === "graduated" ? new Date().toISOString().slice(0, 10) : s.actual_graduation_date })}>
                <SelectTrigger className={`h-8 text-xs ${DARK_INPUT}`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES.map((st) => <SelectItem key={st.value} value={st.value}>{st.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button variant="ghost" size="icon" className="h-7 w-7 text-red-400" onClick={() => remove(s.id)}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default PartnerStudents;
