import { useState } from "react";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, Camera, Star, Send } from "lucide-react";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventName: string;
  onSubmit: (data: { rating: number; notes: string }) => void;
}

const EventSignoffModal = ({ open, onOpenChange, eventName, onSubmit }: Props) => {
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (rating === 0) {
      toast.error("Please select a rating");
      return;
    }
    setSubmitting(true);
    await onSubmit({ rating, notes: notes.trim() });
    setSubmitting(false);
    setRating(0);
    setNotes("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-primary" />
            End-of-Event Sign-off
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 pt-2">
          <div className="text-center">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
              <Camera className="w-7 h-7 text-primary" />
            </div>
            <h3 className="text-base font-semibold text-foreground">{eventName}</h3>
            <p className="text-sm text-muted-foreground mt-1">Confirm that all deliverables have been completed.</p>
          </div>

          {/* Rating */}
          <div>
            <label className="text-sm font-medium text-foreground mb-2 block">Client Satisfaction</label>
            <div className="flex items-center justify-center gap-1.5">
              {[1, 2, 3, 4, 5].map(star => (
                <button
                  key={star}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setRating(star)}
                  className="p-0.5 transition-transform hover:scale-110"
                >
                  <Star
                    className={`w-8 h-8 transition-colors ${
                      star <= (hoverRating || rating)
                        ? "fill-amber-400 text-amber-400"
                        : "text-border"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="text-sm font-medium text-foreground mb-2 block">Session Notes</label>
            <Textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Any notes about the session, client feedback, or follow-up items..."
              rows={3}
            />
          </div>

          <div className="flex gap-2 justify-end pt-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={submitting || rating === 0} className="gap-2">
              <Send className="w-4 h-4" /> Submit Sign-off
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default EventSignoffModal;
