import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { Copy, Send, Link as LinkIcon } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  clientEmail?: string | null;
}

const SendRentalOrderDialog = ({ open, onOpenChange, orderId, clientEmail }: Props) => {
  const { user } = useAuth();
  const { orgId } = useOrgId();
  const qc = useQueryClient();
  const [includeAgreement, setIncludeAgreement] = useState(false);
  const [agreementTemplateId, setAgreementTemplateId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("both");
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);

  const { data: agreementTemplates = [] } = useQuery({
    queryKey: ["agreement-templates"],
    queryFn: async () => {
      const { data } = await supabase
        .from("agreement_templates")
        .select("id, name")
        .eq("org_id", orgId!)
        .order("name");
      return data ?? [];
    },
    enabled: open && !!orgId,
  });

  // Check if a link already exists for this order
  const { data: existingLink } = useQuery({
    queryKey: ["rental-booking-link", orderId],
    queryFn: async () => {
      const { data } = await (supabase.from("rental_booking_links") as any)
        .select("*")
        .eq("order_id", orderId)
        .eq("status", "active")
        .limit(1);
      return data?.[0] ?? null;
    },
    enabled: open,
  });

  const createLink = useMutation({
    mutationFn: async () => {
      const { data, error } = await (supabase.from("rental_booking_links") as any)
        .insert({
          order_id: orderId,
          agreement_template_id: includeAgreement && agreementTemplateId ? agreementTemplateId : null,
          payment_method: paymentMethod,
          created_by: user!.id,
        })
        .select("token")
        .single();
      if (error) throw error;
      return data.token as string;
    },
    onSuccess: (token) => {
      const url = `${window.location.origin}/rental-order/${token}`;
      setGeneratedLink(url);
      qc.invalidateQueries({ queryKey: ["rental-booking-link", orderId] });
      toast.success("Booking link created");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const sendEmail = useMutation({
    mutationFn: async (link: string) => {
      if (!clientEmail) throw new Error("Client has no email address");
      // Use the existing send-email function
      const { error } = await supabase.functions.invoke("send-email", {
        body: {
          to: clientEmail,
          subject: "Your Rental Order — Review & Sign",
          html: `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px">
              <h2 style="margin:0 0 16px">Your Rental Order is Ready</h2>
              <p style="color:#555;line-height:1.6">
                Please review your rental order details, ${includeAgreement ? "sign the agreement, " : ""}and confirm your payment method.
              </p>
              <div style="margin:24px 0">
                <a href="${link}" style="display:inline-block;padding:12px 28px;background:#2563eb;color:#fff;text-decoration:none;border-radius:8px;font-weight:600">
                  Review Order
                </a>
              </div>
              <p style="color:#999;font-size:13px">If the button doesn't work, copy this link: ${link}</p>
            </div>
          `,
        },
      });
      if (error) throw error;
    },
    onSuccess: () => toast.success("Email sent to client"),
    onError: (e: any) => toast.error(e.message),
  });

  const copyLink = (link: string) => {
    navigator.clipboard.writeText(link);
    toast.success("Link copied to clipboard");
  };

  const activeLink = existingLink
    ? `${window.location.origin}/rental-order/${existingLink.token}`
    : generatedLink;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Send Order to Client</DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          {/* Agreement toggle */}
          <div className="flex items-center justify-between">
            <Label>Include Agreement</Label>
            <Switch checked={includeAgreement} onCheckedChange={setIncludeAgreement} />
          </div>

          {includeAgreement && (
            <div>
              <Label>Agreement Template</Label>
              <Select value={agreementTemplateId} onValueChange={setAgreementTemplateId}>
                <SelectTrigger><SelectValue placeholder="Select template" /></SelectTrigger>
                <SelectContent>
                  {agreementTemplates.map((t: any) => (
                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Payment method */}
          <div>
            <Label>Payment Options for Client</Label>
            <Select value={paymentMethod} onValueChange={setPaymentMethod}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="both">Credit Card & eTransfer</SelectItem>
                <SelectItem value="stripe">Credit Card Only</SelectItem>
                <SelectItem value="etransfer">eTransfer Only</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Generate / Existing link */}
          {!activeLink ? (
            <Button className="w-full" onClick={() => createLink.mutate()} disabled={createLink.isPending}>
              <LinkIcon className="w-4 h-4 mr-2" />
              {createLink.isPending ? "Creating…" : "Generate Link"}
            </Button>
          ) : (
            <div className="space-y-3">
              <div>
                <Label className="text-xs text-muted-foreground">Shareable Link</Label>
                <div className="flex gap-2 mt-1">
                  <Input value={activeLink} readOnly className="text-xs" />
                  <Button size="icon" variant="outline" onClick={() => copyLink(activeLink)}>
                    <Copy className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {clientEmail && (
                <Button
                  className="w-full"
                  onClick={() => sendEmail.mutate(activeLink)}
                  disabled={sendEmail.isPending}
                >
                  <Send className="w-4 h-4 mr-2" />
                  {sendEmail.isPending ? "Sending…" : `Email to ${clientEmail}`}
                </Button>
              )}

              {!clientEmail && (
                <p className="text-xs text-muted-foreground text-center">
                  No email on file — share the link manually
                </p>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SendRentalOrderDialog;
