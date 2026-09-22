import { useState, useRef, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bug, Lightbulb, Camera, Loader2, Send, X, LifeBuoy, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import html2canvas from "html2canvas";

type ReportType = "support" | "bug" | "feature";

interface BugReportButtonProps {
  triggerRef?: React.MutableRefObject<(() => void) | null>;
}

const BugReportButton = ({ triggerRef }: BugReportButtonProps) => {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<ReportType>("support");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "urgent">("normal");
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, role } = useAuth();
  const [profileInfo, setProfileInfo] = useState<{ name: string; email: string; orgName: string; orgId: string | null } | null>(null);

  const getTicketsLink = () => {
    if (role === "super_admin") return "/super-admin/tickets";
    if (role === "admin") return "/admin/support";
    if (role === "vendor") return "/company-portal/support";
    if (role === "client") return "/portal/support";
    if (role === "staff") return "/staff/support";
    if ((role as any) === "partner_admin") return "/partner/support";
    return null;
  };

  const loadProfileInfo = async () => {
    if (!user) return;
    const [{ data: profile }, { data: org }] = await Promise.all([
      supabase.from("profiles").select("full_name, first_name, last_name, email").eq("id", user.id).single(),
      (supabase.from("organizations" as any) as any).select("id, name").limit(1).single(),
    ]);
    setProfileInfo({
      name: profile
        ? profile.full_name || [profile.first_name, profile.last_name].filter(Boolean).join(" ")
        : "",
      email: profile?.email || user.email || "",
      orgName: org?.name || "",
      orgId: org?.id || null,
    });
  };

  const handleOpen = async () => {
    setOpen(true);
    loadProfileInfo();
  };

  // Expose handleOpen to parent via ref
  if (triggerRef) {
    triggerRef.current = handleOpen;
  }

  const captureScreenshot = async () => {
    setCapturing(true);
    setOpen(false);
    // Small delay so dialog is fully closed
    await new Promise((r) => setTimeout(r, 400));
    try {
      const canvas = await html2canvas(document.body, {
        useCORS: true,
        scale: 0.75,
        logging: false,
        windowWidth: document.documentElement.scrollWidth,
        windowHeight: document.documentElement.scrollHeight,
      });
      const dataUrl = canvas.toDataURL("image/png", 0.7);
      setScreenshot(dataUrl);
    } catch {
      toast.error("Failed to capture screenshot");
    }
    setCapturing(false);
    setOpen(true);
  };

  const handleSubmit = async () => {
    if (!subject.trim() || !description.trim()) {
      toast.error("Please fill in the subject and description");
      return;
    }
    setSubmitting(true);
    try {
      if (type === "support") {
        if (!user) throw new Error("Not signed in");
        const { data: ticket, error: ticketErr } = await supabase
          .from("support_tickets")
          .insert({
            org_id: profileInfo?.orgId ?? null,
            requester_user_id: user.id,
            requester_email: profileInfo?.email || user.email || "unknown@unknown.com",
            requester_name: profileInfo?.name || user.email,
            requester_role: "admin",
            subject: subject.trim(),
            description_html: `<p>${description.replace(/\n/g, "<br/>")}</p>`,
            priority,
            source: "portal",
          })
          .select("id")
          .single();
        if (ticketErr || !ticket) throw ticketErr || new Error("Failed to create ticket");
        await supabase.from("support_ticket_messages").insert({
          ticket_id: ticket.id,
          author_user_id: user.id,
          author_name: profileInfo?.name || user.email,
          author_email: profileInfo?.email || user.email,
          author_role: "admin",
          body_html: `<p>${description.replace(/\n/g, "<br/>")}</p>`,
          is_internal_note: false,
        });
        toast.success("Support ticket created — we'll be in touch shortly");
      } else {
        const { error } = await supabase.functions.invoke("submit-bug-report", {
          body: {
            type,
            subject: subject.trim(),
            description: description.trim(),
            screenshot,
            userInfo: {
              email: user?.email || "Unknown",
              name: profileInfo?.name || "Unknown",
              orgName: profileInfo?.orgName || "Unknown",
              currentPage: location.pathname,
              userAgent: navigator.userAgent,
              screenSize: `${window.innerWidth}x${window.innerHeight}`,
              timestamp: new Date().toISOString(),
            },
          },
        });
        if (error) throw error;
        toast.success(
          type === "bug" ? "Bug report sent — thank you!" : "Feature request sent — thank you!"
        );
      }
      resetForm();
      setOpen(false);
    } catch (err: any) {
      toast.error(err?.message || "Failed to send. Please try again.");
      console.error(err);
    }
    setSubmitting(false);
  };

  const resetForm = () => {
    setSubject("");
    setDescription("");
    setScreenshot(null);
    setPriority("normal");
    setType("support");
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => { if (!v) setOpen(false); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">
              {type === "support" ? "Contact Support" : "Send Feedback"}
            </DialogTitle>
          </DialogHeader>

          {/* Type toggle */}
          <div className="flex gap-2 mt-2">
            <button
              onClick={() => setType("support")}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-sm text-sm font-sans font-medium border transition-colors ${
                type === "support"
                  ? "bg-primary/10 border-primary text-primary"
                  : "border-border text-muted-foreground hover:border-foreground/30"
              }`}
            >
              <LifeBuoy className="w-4 h-4" /> Support
            </button>
            <button
              onClick={() => setType("bug")}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-sm text-sm font-sans font-medium border transition-colors ${
                type === "bug"
                  ? "bg-destructive/10 border-destructive text-destructive"
                  : "border-border text-muted-foreground hover:border-foreground/30"
              }`}
            >
              <Bug className="w-4 h-4" /> Bug
            </button>
            <button
              onClick={() => setType("feature")}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-sm text-sm font-sans font-medium border transition-colors ${
                type === "feature"
                  ? "bg-accent/10 border-accent text-accent"
                  : "border-border text-muted-foreground hover:border-foreground/30"
              }`}
            >
              <Lightbulb className="w-4 h-4" /> Feature
            </button>
          </div>

          {/* View my tickets shortcut */}
          {getTicketsLink() && (
            <button
              type="button"
              onClick={() => { setOpen(false); navigate(getTicketsLink()!); }}
              className="mt-3 w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-sm border border-border bg-muted/30 hover:bg-muted transition-colors text-sm font-sans"
            >
              <span className="flex items-center gap-2 text-foreground">
                <Ticket className="w-4 h-4" />
                View my tickets
              </span>
              <span className="text-xs text-muted-foreground">Check status of past requests →</span>
            </button>
          )}

          {/* Priority — support only */}
          {type === "support" && (
            <div className="mt-3">
              <label className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1 block">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="w-full text-sm border border-border rounded-sm px-3 py-2 bg-background"
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          )}

          {/* Subject */}
          <div className="mt-3">
            <label className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1 block">
              Subject
            </label>
            <Input
              placeholder={
                type === "bug"
                  ? "Brief description of the issue…"
                  : type === "feature"
                  ? "What would you like to see?"
                  : "How can we help?"
              }
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="text-sm"
            />
          </div>

          {/* Description */}
          <div className="mt-3">
            <label className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1 block">
              {type === "bug" ? "Steps to Reproduce / Details" : "Description"}
            </label>
            <Textarea
              placeholder={
                type === "bug"
                  ? "1. What were you doing?\n2. What did you expect to happen?\n3. What happened instead?"
                  : type === "feature"
                  ? "Describe the feature you'd like and how it would help you…"
                  : "Please share as much detail as possible so we can help…"
              }
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              className="text-sm resize-none"
            />
          </div>

          {/* Screenshot */}
          <div className="mt-3">
            <label className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1 block">
              Screenshot (optional)
            </label>
            {screenshot ? (
              <div className="relative border border-border rounded-sm overflow-hidden">
                <img src={screenshot} alt="Screenshot" className="w-full max-h-48 object-cover object-top" />
                <button
                  onClick={() => setScreenshot(null)}
                  className="absolute top-2 right-2 bg-background/80 backdrop-blur-sm rounded-full p-1 hover:bg-background transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={captureScreenshot}
                disabled={capturing}
                className="gap-2 w-full"
              >
                {capturing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                Capture Screenshot
              </Button>
            )}
          </div>

          {/* Context info */}
          <div className="mt-3 bg-muted/50 rounded-sm p-3">
            <p className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1">
              Automatically included
            </p>
            <p className="text-xs text-muted-foreground">
              Your name, email, current page ({location.pathname}), browser info, and screen size will be included to help us diagnose the issue.
            </p>
          </div>

          {/* Actions */}
          <div className="flex gap-2 mt-4">
            <Button
              onClick={handleSubmit}
              disabled={submitting || !subject.trim() || !description.trim()}
              className="flex-1 gap-2"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Send {type === "bug" ? "Bug Report" : type === "feature" ? "Feature Request" : "Support Ticket"}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default BugReportButton;
