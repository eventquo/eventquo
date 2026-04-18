import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sparkles, Zap, Loader2, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import QuoTopUpModal from "@/components/admin/QuoTopUpModal";
import { useQuos } from "@/hooks/useQuos";

interface AiContactSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onResults: (ids: string[], summary: string) => void;
}

const AiContactSearchDialog = ({ open, onOpenChange, onResults }: AiContactSearchDialogProps) => {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [showTopUp, setShowTopUp] = useState(false);
  const { refreshBalance } = useQuos();

  const handleSearch = async () => {
    if (!query.trim() || query.trim().length < 3) {
      toast.error("Please describe what you're looking for (at least 3 characters)");
      return;
    }

    setSearching(true);
    try {
      const { data, error } = await supabase.functions.invoke("ai-contact-search", {
        body: { query: query.trim() },
      });

      // When the function returns a non-2xx status, supabase-js sets `error` and may not parse the body.
      // Extract the JSON payload from the FunctionsHttpError response so we can detect "insufficient_quos".
      let payload: any = data;
      if (error && (error as any).context && typeof (error as any).context.json === "function") {
        try { payload = await (error as any).context.json(); } catch { /* ignore */ }
      }

      if (payload?.error === "insufficient_quos") {
        setShowTopUp(true);
        return;
      }

      if (error) {
        console.error("AI search error:", error, payload);
        toast.error(payload?.error || "AI search failed. Please try again.");
        return;
      }

      if (payload?.error) {
        toast.error(payload.error);
        return;
      }

      refreshBalance();
      const ids = payload?.results || [];
      const summary = payload?.summary || "";

      if (ids.length === 0) {
        toast.info("No contacts matched your description.");
      } else {
        toast.success(`Found ${ids.length} matching contact${ids.length !== 1 ? "s" : ""}`);
      }

      onResults(ids, summary);
      onOpenChange(false);
      setQuery("");
    } catch (err: any) {
      console.error("AI search error:", err);
      toast.error("AI search failed. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              AI Contact Search
            </DialogTitle>
            <DialogDescription>
              Describe the type of contacts you're looking for in plain English. AI will search through all your contacts and find matches.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <Textarea
              placeholder="e.g. &quot;Contacts from Toronto who haven't booked yet&quot; or &quot;All leads that came from Instagram&quot; or &quot;People who work at wedding venues&quot;"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              rows={3}
              className="resize-none text-[16px] sm:text-sm"
              disabled={searching}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSearch();
                }
              }}
            />

            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-yellow-500/20 text-yellow-700 dark:text-yellow-400 border border-yellow-500/30 text-[10px] font-bold">
                  <Zap className="w-3 h-3" />2
                </span>
                Quos per search
              </span>
              <Button
                onClick={handleSearch}
                disabled={searching || query.trim().length < 3}
                className="gap-2 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white border-0 shadow-md"
              >
                {searching ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                {searching ? "Searching…" : "Search"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <QuoTopUpModal open={showTopUp} onOpenChange={setShowTopUp} onPurchaseComplete={refreshBalance} />
    </>
  );
};

export default AiContactSearchDialog;
