import { Button } from "@/components/ui/button";
import { FileText } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  orderId: string;
  clientId: string;
  tripId: string | null;
  total: number;
}

const GenerateRentalInvoiceButton = ({ orderId, clientId, tripId, total }: Props) => {
  const qc = useQueryClient();

  const generate = useMutation({
    mutationFn: async () => {
      if (total <= 0) throw new Error("Order has no billable amount");

      // Create a payment record linked to the client (and trip if applicable)
      const { error } = await supabase.from("payments").insert({
        client_id: clientId,
        trip_id: tripId || null,
        amount: total,
        status: "pending",
        package_type: `Rental Order`,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rental-payments", orderId] });
      toast.success("Invoice created — view it in the client's Payments tab");
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <Button size="sm" variant="outline" onClick={() => generate.mutate()} disabled={generate.isPending || total <= 0}>
      <FileText className="w-3.5 h-3.5 mr-1" />
      {generate.isPending ? "Creating…" : "Generate Invoice"}
    </Button>
  );
};

export default GenerateRentalInvoiceButton;
