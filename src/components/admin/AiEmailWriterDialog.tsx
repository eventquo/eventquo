import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQuos } from "@/hooks/useQuos";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Wand2, Loader2, Zap } from "lucide-react";
import { toast } from "sonner";

interface AiEmailWriterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string;
  onGenerated: (subject: string, body: string) => void;
}

const AiEmailWriterDialog = ({
  open,
  onOpenChange,
  clientId,
  onGenerated,
}: AiEmailWriterDialogProps) => {
  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const { deductQuos, totalQuos } = useQuos();

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      toast.error("Please describe what the email is about");
      return;
    }

    if (totalQuos < 1) {
      toast.error("Not enough Quos. You need 1 Quo for AI email writing.");
      return;
    }

    try {
      setGenerating(true);

      // Fetch contact details and notes
      const [clientRes, notesRes] = await Promise.all([
        supabase
          .from("clients")
          .select("first_name, last_name, email, phone, company_name, location, notes, client_type, source")
          .eq("id", clientId)
          .single(),
        supabase
          .from("client_comments")
          .select("content, created_at, comm_type")
          .eq("client_id", clientId)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      const client = clientRes.data;
      const notes = notesRes.data || [];

      if (!client) {
        toast.error("Could not find contact details");
        return;
      }

      // Deduct quo
      const success = await deductQuos("ai_email_writer", 1);
      if (!success) {
        toast.error("Not enough Quos. You need 1 Quo for AI email writing.");
        return;
      }

      // Call edge function
      const { data, error } = await supabase.functions.invoke("ai-write-email", {
        body: {
          prompt: prompt.trim(),
          client: {
            first_name: client.first_name,
            last_name: client.last_name,
            email: client.email,
            company_name: client.company_name,
            location: client.location,
            notes: client.notes,
            client_type: client.client_type,
            source: client.source,
          },
          recent_notes: notes.slice(0, 10).map((n) => ({
            content: n.content,
            type: n.comm_type,
            date: n.created_at,
          })),
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      onGenerated(data.subject || "", data.body || "");
      toast.success("Email drafted by AI!");
      setPrompt("");
      onOpenChange(false);
    } catch (err) {
      console.error("AI email write error:", err);
      toast.error("Failed to generate email. Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wand2 className="h-5 w-5 text-purple-500" />
            AI Email Writer
            <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-yellow-400/20 text-yellow-700 border border-yellow-300/40 backdrop-blur-md">
              <Zap className="h-3 w-3" /> 1 Quo
            </span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Describe what the email should be about. The AI will use the contact's details and notes to write a personalized email.
          </p>
          <Textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. Follow up on our meeting last week about their wedding venue options..."
            rows={3}
            className="resize-none"
          />
          <Button
            onClick={handleGenerate}
            disabled={generating || !prompt.trim()}
            className="w-full gap-2 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Wand2 className="h-4 w-4" />
            )}
            {generating ? "Writing..." : "Generate Email"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AiEmailWriterDialog;
