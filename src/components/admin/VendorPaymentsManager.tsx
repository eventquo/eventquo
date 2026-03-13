import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Plus, Trash2, FileText, Upload, ExternalLink } from "lucide-react";
import { format } from "date-fns";

interface Payment {
  id: string;
  trip_vendor_id: string;
  amount: number;
  paid_at: string;
  note: string | null;
  receipt_url: string | null;
  receipt_filename: string | null;
  created_at: string;
}

interface Props {
  tripVendorId: string;
  onChange?: () => void;
}

const VendorPaymentsManager = ({ tripVendorId, onChange }: Props) => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [newPayment, setNewPayment] = useState({ amount: "", paid_at: format(new Date(), "yyyy-MM-dd"), note: "" });
  const [uploading, setUploading] = useState<string | null>(null);

  const fetchPayments = async () => {
    const { data } = await (supabase.from("trip_vendor_payments" as any) as any)
      .select("*")
      .eq("trip_vendor_id", tripVendorId)
      .order("paid_at", { ascending: false });
    setPayments((data as Payment[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchPayments(); }, [tripVendorId]);

  const addPayment = async () => {
    if (!newPayment.amount || parseFloat(newPayment.amount) <= 0) {
      toast.error("Enter a payment amount");
      return;
    }
    setAdding(true);
    const { error } = await (supabase.from("trip_vendor_payments" as any) as any).insert({
      trip_vendor_id: tripVendorId,
      amount: parseFloat(newPayment.amount),
      paid_at: newPayment.paid_at,
      note: newPayment.note.trim() || null,
    });
    setAdding(false);
    if (error) { toast.error("Failed to add payment"); return; }
    toast.success("Payment recorded");
    setNewPayment({ amount: "", paid_at: format(new Date(), "yyyy-MM-dd"), note: "" });
    fetchPayments();
    onChange?.();
  };

  const removePayment = async (id: string) => {
    if (!window.confirm("Remove this payment?")) return;
    await (supabase.from("trip_vendor_payments" as any) as any).delete().eq("id", id);
    toast.success("Payment removed");
    fetchPayments();
    onChange?.();
  };

  const uploadReceipt = async (paymentId: string, file: File) => {
    setUploading(paymentId);
    const ext = file.name.split(".").pop();
    const path = `${tripVendorId}/${paymentId}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from("vendor-receipts")
      .upload(path, file, { upsert: true });
    if (uploadError) {
      toast.error("Failed to upload receipt");
      setUploading(null);
      return;
    }
    const { data: urlData } = supabase.storage.from("vendor-receipts").getPublicUrl(path);
    // Since bucket is private, we store the path and generate signed URLs on demand
    await (supabase.from("trip_vendor_payments" as any) as any)
      .update({ receipt_url: path, receipt_filename: file.name })
      .eq("id", paymentId);
    toast.success("Receipt attached");
    setUploading(null);
    fetchPayments();
  };

  const viewReceipt = async (path: string) => {
    const { data, error } = await supabase.storage
      .from("vendor-receipts")
      .createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) {
      toast.error("Failed to load receipt");
      return;
    }
    window.open(data.signedUrl, "_blank");
  };

  const totalPaid = payments.reduce((s, p) => s + (p.amount || 0), 0);

  if (loading) return <p className="text-muted-foreground text-xs">Loading payments…</p>;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Payments ({payments.length}) — Total: ${totalPaid.toFixed(2)}
        </h4>
      </div>

      {/* Existing payments */}
      {payments.map((p) => (
        <div key={p.id} className="flex items-center gap-2 p-2 rounded-lg bg-muted/30 border border-border text-sm">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-foreground">${Number(p.amount).toFixed(2)}</span>
              <span className="text-muted-foreground text-xs">{format(new Date(p.paid_at), "MMM d, yyyy")}</span>
            </div>
            {p.note && <p className="text-xs text-muted-foreground truncate mt-0.5">{p.note}</p>}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {p.receipt_url ? (
              <button
                onClick={() => viewReceipt(p.receipt_url!)}
                className="text-accent hover:text-accent/80 p-1 rounded hover:bg-accent/10 transition-colors"
                title="View receipt"
              >
                <FileText className="w-3.5 h-3.5" />
              </button>
            ) : (
              <label className="cursor-pointer text-muted-foreground hover:text-accent p-1 rounded hover:bg-accent/10 transition-colors" title="Attach receipt">
                <Upload className="w-3.5 h-3.5" />
                <input
                  type="file"
                  className="hidden"
                  accept="image/*,.pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) uploadReceipt(p.id, file);
                  }}
                  disabled={uploading === p.id}
                />
              </label>
            )}
            <button onClick={() => removePayment(p.id)} className="text-muted-foreground hover:text-destructive p-1 rounded hover:bg-destructive/10 transition-colors">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}

      {/* Add new payment row */}
      <div className="border border-dashed border-border rounded-lg p-3 space-y-2">
        <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
          <Plus className="w-3 h-3" /> Add Payment
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Input
            placeholder="Amount"
            type="number"
            step="0.01"
            value={newPayment.amount}
            onChange={(e) => setNewPayment({ ...newPayment, amount: e.target.value })}
          />
          <Input
            type="date"
            value={newPayment.paid_at}
            onChange={(e) => setNewPayment({ ...newPayment, paid_at: e.target.value })}
          />
        </div>
        <Input
          placeholder="Note (optional)"
          value={newPayment.note}
          onChange={(e) => setNewPayment({ ...newPayment, note: e.target.value })}
        />
        <Button type="button" size="sm" onClick={addPayment} disabled={adding} className="w-full">
          {adding ? "Saving…" : "Record Payment"}
        </Button>
      </div>
    </div>
  );
};

export default VendorPaymentsManager;
