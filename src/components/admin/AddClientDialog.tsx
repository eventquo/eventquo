import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, AlertTriangle } from "lucide-react";
import { Link } from "react-router-dom";
import { usePlanLimits } from "@/hooks/usePlanLimits";
import { OVERAGE_RATES } from "@/hooks/useAuth";

const CLIENT_TYPES = [
  { value: "lead", label: "Lead" },
  { value: "booked", label: "Booked" },
  { value: "current", label: "Current Contact" },
  { value: "past", label: "Past Contact" },
] as const;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

const AddClientDialog = ({ open, onOpenChange, onCreated }: Props) => {
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", phone: "", client_type: "lead", source: "" });
  const [saving, setSaving] = useState(false);
  const { contactCount, contactLimit, isOverContactLimit, loading: limitsLoading } = usePlanLimits();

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
      org_id: orgId,
    } as any) as any);
    
    if (orgId) {
      supabase.functions.invoke("process-flows", { body: { org_id: orgId } }).catch(() => {});
    }
    
    setSaving(false);
    setForm({ first_name: "", last_name: "", email: "", phone: "", client_type: "lead", source: "" });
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
          {!limitsLoading && isOverContactLimit && (
            <div className="p-3 rounded-lg bg-destructive/5 border border-destructive/20 space-y-1">
              <p className="text-xs text-destructive font-medium flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                You're over your contact limit ({contactCount}/{contactLimit})
              </p>
              <p className="text-xs text-muted-foreground">
                Adding this contact will incur a ${OVERAGE_RATES.contact.toFixed(2)} overage charge.{" "}
                <Link to="/admin/billing" onClick={() => onOpenChange(false)} className="text-primary underline font-semibold">
                  Upgrade to avoid charges
                </Link>
              </p>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Input placeholder="First name" required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
            <Input placeholder="Last name" required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
          </div>
          <Input type="email" placeholder="Email (optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input placeholder="Phone (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Select value={form.client_type} onValueChange={(v) => setForm({ ...form, client_type: v })}>
            <SelectTrigger>
              <SelectValue placeholder="Client type" />
            </SelectTrigger>
            <SelectContent>
              {CLIENT_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input placeholder="Source (e.g. Referral, Google, Instagram)" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} />
          <p className="text-xs text-muted-foreground">
            {contactCount}/{contactLimit} contacts used
          </p>
          <Button type="submit" disabled={saving} className="w-full">
            {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Add Contact
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AddClientDialog;
