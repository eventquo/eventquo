import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, AlertTriangle } from "lucide-react";
import { Link } from "react-router-dom";
import { usePlanLimits } from "@/hooks/usePlanLimits";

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
  const { canAddContact, contactCount, contactLimit, isUnlimited, loading: limitsLoading } = usePlanLimits();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAddContact) return;
    setSaving(true);
    
    // Get org_id for flow processing
    const { data: orgId } = await supabase.rpc("get_user_org_id");
    
    await (supabase.from("clients").insert({
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      client_type: form.client_type as any,
      source: form.source.trim() || null,
    } as any) as any);
    
    // Trigger flow processing for this org only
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

        {!limitsLoading && !canAddContact ? (
          <div className="text-center py-4 space-y-3">
            <AlertTriangle className="w-10 h-10 text-destructive mx-auto" />
            <p className="text-sm font-sans text-foreground font-medium">Contact limit reached</p>
            <p className="text-sm text-muted-foreground">
              You've used {contactCount}/{contactLimit} contacts on your current plan.
            </p>
            <Link
              to="/admin/billing"
              onClick={() => onOpenChange(false)}
              className="inline-block px-6 py-2 bg-accent text-accent-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
            >
              Upgrade Plan
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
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
            {!isUnlimited && (
              <p className="text-xs text-muted-foreground">
                {contactCount}/{contactLimit} contacts used
              </p>
            )}
            <Button type="submit" disabled={saving} className="w-full">
              {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Add Contact
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default AddClientDialog;
