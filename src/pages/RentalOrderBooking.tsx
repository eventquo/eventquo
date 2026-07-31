import { useParams, useSearchParams } from "react-router-dom";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { useState } from "react";
import { CheckCircle, FileText, CreditCard, Loader2 } from "lucide-react";

const RentalOrderBooking = () => {
  const { token } = useParams<{ token: string }>();
  const [searchParams] = useSearchParams();
  const justPaid = searchParams.get("paid") === "true";

  const [step, setStep] = useState<"review" | "agreement" | "payment" | "done">("review");
  const [signedName, setSignedName] = useState("");
  const [selectedPayment, setSelectedPayment] = useState<"stripe" | "etransfer" | "">("");
  const [etransferDate, setEtransferDate] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["rental-booking", token],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("lookup-rental-order", {
        body: { token },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    enabled: !!token,
  });

  const signAgreement = useMutation({
    mutationFn: async () => {
      const { data: res, error } = await supabase.functions.invoke("lookup-rental-order", {
        body: {
          action: "sign_agreement",
          token,
          link_id: data.link.id,
          signed_by_name: signedName,
          signature_data: signedName,
        },
      });
      if (error) throw error;
      if (res?.error) throw new Error(res.error);
    },
    onSuccess: () => {
      toast.success("Agreement signed");
      setStep("payment");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const completeOrder = useMutation({
    mutationFn: async () => {
      if (selectedPayment === "stripe") {
        // Create Stripe checkout session
        const { data: res, error } = await supabase.functions.invoke("lookup-rental-order", {
          body: { action: "create_stripe_session", token, link_id: data.link.id },
        });
        if (error) throw error;
        if (res?.error) throw new Error(res.error);
        if (res?.url) {
          window.location.href = res.url;
          return;
        }
      }

      // eTransfer flow
      const { data: res, error } = await supabase.functions.invoke("lookup-rental-order", {
        body: {
          action: "complete",
          token,
          link_id: data.link.id,
          payment_method: selectedPayment,
          etransfer_date: etransferDate || null,
        },
      });
      if (error) throw error;
      if (res?.error) throw new Error(res.error);
      setStep("done");
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Card className="max-w-md w-full mx-4">
          <CardContent className="pt-6 text-center">
            <p className="text-destructive font-medium">
              {(error as any)?.message || "This link is invalid or has expired."}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { link, order, lineItems, org, agreementTemplate, hasStripe } = data;
  const isCompleted = link.status === "completed" || justPaid;

  if (isCompleted || step === "done" || justPaid) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-8 text-center space-y-4">
            <CheckCircle className="w-16 h-16 text-emerald-500 mx-auto" />
            <h2 className="text-2xl font-bold">Thank You!</h2>
            <p className="text-muted-foreground">
              Your rental order has been confirmed. We'll be in touch with delivery details.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const brandColor = org?.brand_color || "#2563eb";
  const hasAgreement = !!agreementTemplate;
  const alreadySigned = !!link.signed_at;

  // Auto-advance past agreement if not needed or already signed
  const effectiveStep = step === "review" ? "review"
    : step === "agreement" && (!hasAgreement || alreadySigned) ? "payment"
    : step;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b border-border bg-card">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center gap-3">
          {org?.logo_url && (
            <img src={org.logo_url} alt={org.name} className="h-8 w-auto rounded" />
          )}
          <div>
            <h1 className="font-semibold text-lg">{org?.name || "Rental Order"}</h1>
            <p className="text-sm text-muted-foreground">Order {order?.order_number}</p>
          </div>
        </div>
      </div>

      {/* Progress */}
      <div className="max-w-2xl mx-auto px-4 py-4">
        <div className="flex items-center gap-2 text-sm mb-6">
          <Badge variant={effectiveStep === "review" ? "default" : "outline"} className="gap-1">
            <FileText className="w-3 h-3" /> Review
          </Badge>
          <span className="text-muted-foreground">→</span>
          {hasAgreement && (
            <>
              <Badge variant={effectiveStep === "agreement" ? "default" : "outline"} className="gap-1">
                <FileText className="w-3 h-3" /> Agreement
              </Badge>
              <span className="text-muted-foreground">→</span>
            </>
          )}
          <Badge variant={effectiveStep === "payment" ? "default" : "outline"} className="gap-1">
            <CreditCard className="w-3 h-3" /> Payment
          </Badge>
        </div>

        {/* Step: Review */}
        {effectiveStep === "review" && (
          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-base">Order Details</CardTitle></CardHeader>
              <CardContent className="space-y-3 text-sm">
                {order?.delivery_date && (
                  <div><span className="text-muted-foreground">Delivery:</span> {new Date(order.delivery_date).toLocaleString()}</div>
                )}
                {order?.pickup_date && (
                  <div><span className="text-muted-foreground">Pickup:</span> {new Date(order.pickup_date).toLocaleString()}</div>
                )}
                {order?.delivery_address && (
                  <div><span className="text-muted-foreground">Address:</span> {order.delivery_address}</div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">Items</CardTitle></CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Rate</TableHead>
                      <TableHead className="text-right">Subtotal</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lineItems?.map((li: any) => (
                      <TableRow key={li.id}>
                        <TableCell>{li.inventory_item?.name || "Item"}</TableCell>
                        <TableCell className="text-right">{li.quantity}</TableCell>
                        <TableCell className="text-right">${Number(li.rate).toFixed(2)}/{li.rate_type}</TableCell>
                        <TableCell className="text-right">${Number(li.subtotal).toFixed(2)}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow>
                      <TableCell colSpan={3} className="text-right font-semibold">Total</TableCell>
                      <TableCell className="text-right font-semibold">${Number(order?.total || 0).toFixed(2)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Button
              className="w-full"
              style={{ backgroundColor: brandColor }}
              onClick={() => setStep(hasAgreement && !alreadySigned ? "agreement" : "payment")}
            >
              Continue
            </Button>
          </div>
        )}

        {/* Step: Agreement */}
        {effectiveStep === "agreement" && (
          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-base">{agreementTemplate?.name || "Agreement"}</CardTitle></CardHeader>
              <CardContent>
                <div
                  className="prose prose-sm max-w-none text-sm"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(agreementTemplate?.body || "") }}
                />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6 space-y-4">
                <div>
                  <Label>Type your full name to sign</Label>
                  <Input
                    value={signedName}
                    onChange={(e) => setSignedName(e.target.value)}
                    placeholder="Full legal name"
                  />
                </div>
                <Button
                  className="w-full"
                  style={{ backgroundColor: brandColor }}
                  disabled={!signedName.trim() || signAgreement.isPending}
                  onClick={() => signAgreement.mutate()}
                >
                  {signAgreement.isPending ? "Signing…" : "Sign Agreement"}
                </Button>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Step: Payment */}
        {effectiveStep === "payment" && (
          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-base">Payment — ${Number(order?.total || 0).toFixed(2)}</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">Choose how you'd like to pay:</p>

                {(link.payment_method === "both" || link.payment_method === "stripe") && hasStripe && (
                  <button
                    className={`w-full p-4 rounded-lg border-2 text-left transition-colors ${
                      selectedPayment === "stripe" ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
                    }`}
                    onClick={() => setSelectedPayment("stripe")}
                  >
                    <div className="flex items-center gap-3">
                      <CreditCard className="w-5 h-5" />
                      <div>
                        <p className="font-medium">Credit Card</p>
                        <p className="text-xs text-muted-foreground">Pay securely via Stripe</p>
                      </div>
                    </div>
                  </button>
                )}

                {(link.payment_method === "both" || link.payment_method === "etransfer") && (
                  <button
                    className={`w-full p-4 rounded-lg border-2 text-left transition-colors ${
                      selectedPayment === "etransfer" ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
                    }`}
                    onClick={() => setSelectedPayment("etransfer")}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-lg">🏦</span>
                      <div>
                        <p className="font-medium">eTransfer</p>
                        <p className="text-xs text-muted-foreground">Pay via Interac eTransfer</p>
                      </div>
                    </div>
                  </button>
                )}

                {selectedPayment === "etransfer" && (
                  <div>
                    <Label>Anticipated Send Date (optional)</Label>
                    <Input
                      type="date"
                      value={etransferDate}
                      onChange={(e) => setEtransferDate(e.target.value)}
                    />
                  </div>
                )}

                <Separator />

                <Button
                  className="w-full"
                  style={{ backgroundColor: brandColor }}
                  disabled={!selectedPayment || completeOrder.isPending}
                  onClick={() => completeOrder.mutate()}
                >
                  {completeOrder.isPending ? "Processing…" : selectedPayment === "stripe" ? "Pay Now" : "Confirm Order"}
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
};

export default RentalOrderBooking;
