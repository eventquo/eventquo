import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Plus, Trash2, Search } from "lucide-react";
import { toast } from "sonner";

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

const PartnerStudents = () => {
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [school, setSchool] = useState("");
  const [query, setQuery] = useState("");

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

  const filtered = students.filter((s) =>
    !query.trim() ||
    s.email.toLowerCase().includes(query.toLowerCase()) ||
    (s.full_name || "").toLowerCase().includes(query.toLowerCase()) ||
    (s.school || "").toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-white">Students</h1>
        <p className="text-sm text-white/60 mt-1">Track students through your program. Update graduation status to convert them to full members.</p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <Input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ fontSize: 16 }} />
        <Input placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} style={{ fontSize: 16 }} />
        <Input placeholder="School / cohort" value={school} onChange={(e) => setSchool(e.target.value)} style={{ fontSize: 16 }} />
        <Button onClick={add} disabled={!email.trim()} className="gap-1.5"><Plus className="w-4 h-4" /> Add</Button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
        <Input placeholder="Search students…" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" style={{ fontSize: 16 }} />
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
                className="h-8 text-xs bg-white/[0.02]"
              />
              <Input
                type="date"
                value={s.expected_graduation_date || ""}
                onChange={(e) => update(s.id, { expected_graduation_date: e.target.value || null })}
                className="h-8 text-xs bg-white/[0.02]"
              />
              <Select value={s.status} onValueChange={(v) => update(s.id, { status: v, actual_graduation_date: v === "graduated" ? new Date().toISOString().slice(0, 10) : s.actual_graduation_date })}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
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
