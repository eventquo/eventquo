import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";

const FALLBACK_TYPES = [
  { key: "lead", label: "Lead" },
  { key: "booked", label: "Booked" },
  { key: "current", label: "Current Contact" },
  { key: "past", label: "Past Contact" },
];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

const AddClientDialog = ({ open, onOpenChange, onCreated }: Props) => {
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", phone: "", client_type: "lead", source: "", address: "", owner_user_id: "" });
  const [orgMembers, setOrgMembers] = useState<{ user_id: string; full_name: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [types, setTypes] = useState(FALLBACK_TYPES);

  useEffect(() => {
    if (!open) return;
    const load = async () => {
      const { data: orgId } = await supabase.rpc("get_user_org_id");
      if (!orgId) return;
      const { data } = await (supabase.from("client_types").select("key, label").eq("org_id", orgId).order("sort_order") as any);
      if (data && data.length > 0) setTypes(data);
      // Fetch org members
      const { data: roles } = await (supabase.from("user_roles" as any).select("user_id").eq("org_id", orgId).in("role", ["admin", "staff"]) as any);
      const userIds = [...new Set((roles || []).map((r: any) => r.user_id))] as string[];
      if (userIds.length > 0) {
        const { data: profiles } = await supabase.from("profiles").select("id, full_name, first_name, last_name").in("id", userIds);
        setOrgMembers((profiles || []).map((p: any) => ({ user_id: p.id, full_name: p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || "Unknown" })));
      }
    };
    load();
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    
    const { data: orgId } = await supabase.rpc("get_user_org_id");
    
    await (supabase.from("clients").insert({
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      client_type: form.client_type as any,
      source: form.source.trim() || null,
      address: form.address.trim() || null,
      owner_user_id: form.owner_user_id || null,
      org_id: orgId,
    } as any) as any);
    
    if (orgId) {
      supabase.functions.invoke("process-flows", { body: { org_id: orgId } }).catch(() => {});
    }
    
    setSaving(false);
    setForm({ first_name: "", last_name: "", email: "", phone: "", client_type: "lead", source: "", address: "", owner_user_id: "" });
    onOpenChange(false);
    onCreated();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">Add New Contact</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input placeholder="First name" required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
            <Input placeholder="Last name (optional)" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
          </div>
          <Input type="email" placeholder="Email (optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input placeholder="Phone (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Select value={form.client_type} onValueChange={(v) => setForm({ ...form, client_type: v })}>
            <SelectTrigger>
              <SelectValue placeholder="Client type" />
            </SelectTrigger>
            <SelectContent>
              {types.map((t) => (
                <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <Select value={form.owner_user_id || "unassigned"} onValueChange={(v) => setForm({ ...form, owner_user_id: v === "unassigned" ? "" : v })}>
            <SelectTrigger>
              <SelectValue placeholder="Assign owner" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="unassigned">No Owner</SelectItem>
              {orgMembers.map((m) => (
                <SelectItem key={m.user_id} value={m.user_id}>{m.full_name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input placeholder="Source (e.g. Referral, Google, Instagram)" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} />
          <Button type="submit" disabled={saving} className="w-full">
            {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Add Contact
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AddClientDialog;
