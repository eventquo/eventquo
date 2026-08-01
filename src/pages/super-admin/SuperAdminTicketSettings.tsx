import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Trash2, Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function SuperAdminTicketSettings() {
  return (
    <div className="p-6 max-w-5xl mx-auto">
      <h1 className="text-2xl font-semibold text-white mb-6">Support settings</h1>
      <Tabs defaultValue="reps">
        <TabsList>
          <TabsTrigger value="reps">Reps</TabsTrigger>
          <TabsTrigger value="routing">Routing</TabsTrigger>
          <TabsTrigger value="sla">SLA policies</TabsTrigger>
          <TabsTrigger value="canned">Canned replies</TabsTrigger>
        </TabsList>
        <TabsContent value="reps" className="mt-6"><RepsTab /></TabsContent>
        <TabsContent value="routing" className="mt-6"><RoutingTab /></TabsContent>
        <TabsContent value="sla" className="mt-6"><SlaTab /></TabsContent>
        <TabsContent value="canned" className="mt-6"><CannedTab /></TabsContent>
      </Tabs>
    </div>
  );
}

function RepsTab() {
  const [reps, setReps] = useState<any[]>([]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from("support_reps").select("*").order("display_name");
    setReps(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const add = async () => {
    if (!email.trim() || !name.trim()) return;
    setLoading(true);
    const { data: prof } = await supabase.from("profiles").select("id, email").ilike("email", email.trim()).maybeSingle();
    if (!prof) { toast.error("No registered user with that email"); setLoading(false); return; }
    const { error } = await supabase.from("support_reps").insert({
      user_id: prof.id, display_name: name.trim(), email: prof.email, is_active: true,
    });
    if (error) toast.error(error.message); else { setEmail(""); setName(""); load(); toast.success("Rep added"); }
    setLoading(false);
  };

  const remove = async (id: string) => {
    await supabase.from("support_reps").delete().eq("id", id);
    load();
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2 items-end">
        <div className="flex-1"><Label className="text-xs text-white/70">Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} className="bg-white/[0.04] border-white/10 text-white" /></div>
        <div className="flex-1"><Label className="text-xs text-white/70">User email</Label><Input value={email} onChange={(e) => setEmail(e.target.value)} className="bg-white/[0.04] border-white/10 text-white" /></div>
        <Button onClick={add} disabled={loading}><Plus className="w-4 h-4 mr-1" />Add rep</Button>
      </div>
      <div className="border border-white/10 rounded-md divide-y divide-white/10">
        {reps.map((r) => (
          <div key={r.id} className="p-3 flex items-center gap-3">
            <div className="flex-1">
              <p className="text-sm text-white">{r.display_name}</p>
              <p className="text-xs text-white/50">{r.email}</p>
            </div>
            <Button variant="ghost" size="icon" onClick={() => remove(r.id)}><Trash2 className="w-4 h-4 text-red-400" /></Button>
          </div>
        ))}
        {reps.length === 0 && <p className="p-6 text-center text-sm text-white/50">No reps yet</p>}
      </div>
    </div>
  );
}

function RoutingTab() {
  const [partners, setPartners] = useState<any[]>([]);
  const [reps, setReps] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);

  const load = useCallback(async () => {
    const [{ data: p }, { data: r }, { data: a }] = await Promise.all([
      supabase.from("partners").select("id, name").eq("is_active", true).order("name"),
      supabase.from("support_reps").select("user_id, display_name").eq("is_active", true).order("display_name"),
      supabase.from("support_rep_assignments").select("*"),
    ]);
    setPartners(p || []); setReps(r || []); setAssignments(a || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const setPartnerRep = async (partnerId: string, repUserId: string) => {
    if (!repUserId) {
      await supabase.from("support_rep_assignments").delete().eq("partner_id", partnerId).is("org_id", null);
    } else {
      const existing = assignments.find((a) => a.partner_id === partnerId && !a.org_id);
      if (existing) await supabase.from("support_rep_assignments").update({ rep_user_id: repUserId }).eq("id", existing.id);
      else await supabase.from("support_rep_assignments").insert({ partner_id: partnerId, rep_user_id: repUserId });
    }
    load();
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-white/60">Set a default support rep for each partner. All tickets from users tied to a partner's orgs will route to that rep.</p>
      <div className="border border-white/10 rounded-md divide-y divide-white/10">
        {partners.map((p) => {
          const a = assignments.find((x) => x.partner_id === p.id && !x.org_id);
          return (
            <div key={p.id} className="p-3 flex items-center gap-3">
              <div className="flex-1 text-sm text-white">{p.name}</div>
              <select
                value={a?.rep_user_id || ""}
                onChange={(e) => setPartnerRep(p.id, e.target.value)}
                className="bg-white/[0.04] border border-white/10 text-white text-sm rounded px-2 py-1.5"
              >
                <option value="">— Unassigned —</option>
                {reps.map((r) => <option key={r.user_id} value={r.user_id}>{r.display_name}</option>)}
              </select>
            </div>
          );
        })}
        {partners.length === 0 && <p className="p-6 text-center text-sm text-white/50">No partners yet</p>}
      </div>
    </div>
  );
}

function SlaTab() {
  const [policies, setPolicies] = useState<any[]>([]);
  useEffect(() => { supabase.from("support_sla_policies").select("*").order("priority").then(({ data }) => setPolicies(data || [])); }, []);
  const update = async (id: string, field: string, value: number) => {
    await supabase.from("support_sla_policies").update({ [field]: value }).eq("id", id);
    setPolicies((p) => p.map((x) => x.id === id ? { ...x, [field]: value } : x));
  };
  return (
    <div className="border border-white/10 rounded-md divide-y divide-white/10">
      {policies.map((p) => (
        <div key={p.id} className="p-3 grid grid-cols-1 sm:grid-cols-4 gap-3 sm:items-center">
          <div className="text-sm text-white">{p.name}</div>
          <div><Label className="text-xs text-white/50">First response (min)</Label>
            <Input type="number" value={p.first_response_minutes} onChange={(e) => update(p.id, "first_response_minutes", parseInt(e.target.value) || 0)} className="bg-white/[0.04] border-white/10 text-white" />
          </div>
          <div><Label className="text-xs text-white/50">Resolution (min)</Label>
            <Input type="number" value={p.resolution_minutes} onChange={(e) => update(p.id, "resolution_minutes", parseInt(e.target.value) || 0)} className="bg-white/[0.04] border-white/10 text-white" />
          </div>
          <div className="text-xs text-white/50 capitalize">{p.priority}</div>
        </div>
      ))}
    </div>
  );
}

function CannedTab() {
  const [items, setItems] = useState<any[]>([]);
  const [name, setName] = useState(""); const [body, setBody] = useState("");
  const load = useCallback(async () => {
    const { data } = await supabase.from("support_canned_responses").select("*").order("name");
    setItems(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const add = async () => {
    if (!name.trim() || !body.trim()) return;
    await supabase.from("support_canned_responses").insert({ name: name.trim(), body_html: `<p>${body.replace(/\n/g, "<br/>")}</p>` });
    setName(""); setBody(""); load();
  };
  return (
    <div className="space-y-4">
      <div className="space-y-2 border border-white/10 rounded-md p-3">
        <Input placeholder="Reply name" value={name} onChange={(e) => setName(e.target.value)} className="bg-white/[0.04] border-white/10 text-white" />
        <textarea placeholder="Reply body" value={body} onChange={(e) => setBody(e.target.value)} rows={4} className="w-full bg-white/[0.04] border border-white/10 rounded text-white text-sm p-2" />
        <Button size="sm" onClick={add}><Plus className="w-4 h-4 mr-1" />Add</Button>
      </div>
      <div className="border border-white/10 rounded-md divide-y divide-white/10">
        {items.map((i) => (
          <div key={i.id} className="p-3 flex gap-3 items-start">
            <div className="flex-1">
              <p className="text-sm text-white font-medium">{i.name}</p>
              <div className="text-xs text-white/60 mt-1" dangerouslySetInnerHTML={{ __html: i.body_html }} />
            </div>
            <Button variant="ghost" size="icon" onClick={async () => { await supabase.from("support_canned_responses").delete().eq("id", i.id); load(); }}>
              <Trash2 className="w-4 h-4 text-red-400" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
