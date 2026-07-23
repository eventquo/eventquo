import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { HandHelping, Plus, Trash2, Calendar, Clock, DollarSign, Users, Loader2, Share2, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";

export interface OpenShift {
  id: string;
  title: string;
  description: string | null;
  shift_date: string | null;
  start_time: string | null;
  end_time: string | null;
  hourly_rate: number | null;
  slots_available: number;
  slots_filled: number;
  status: string;
  trip_id: string | null;
  trip_name?: string;
  claims: { user_id: string; name: string; status: string }[];
}

interface Props {
  shifts: OpenShift[];
  orgId: string;
  onRefresh: () => void;
}

interface PublicClaim {
  id: string;
  shift_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  status: string;
  created_at: string;
}

const OpenShiftsPanel = ({ shifts, orgId, onRefresh }: Props) => {
  const { user } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [publicClaims, setPublicClaims] = useState<PublicClaim[]>([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    shift_date: "",
    start_time: "",
    end_time: "",
    hourly_rate: "",
    slots_available: "1",
    location: "",
  });

  useEffect(() => {
    if (!orgId) return;
    const sb: any = supabase;
    sb.from("organizations").select("staff_share_token").eq("id", orgId).maybeSingle().then(({ data }: any) => {
      if (data?.staff_share_token) {
        setShareUrl(`${window.location.origin}/shifts/${data.staff_share_token}`);
      }
    });
    sb.from("public_shift_claims").select("*").eq("org_id", orgId).eq("status", "pending").order("created_at", { ascending: false }).then(({ data }: any) => {
      setPublicClaims(data || []);
    });
  }, [orgId, shifts]);

  const createShift = async () => {
    if (!form.title.trim() || !user) return;
    setSaving(true);
    await (supabase.from("open_shifts" as any) as any).insert({
      org_id: orgId,
      title: form.title.trim(),
      description: form.description.trim() || null,
      shift_date: form.shift_date || null,
      start_time: form.start_time || null,
      end_time: form.end_time || null,
      hourly_rate: form.hourly_rate ? parseFloat(form.hourly_rate) : null,
      slots_available: parseInt(form.slots_available) || 1,
      location: form.location.trim() || null,
      created_by: user.id,
    });
    toast.success("Open shift created");
    setDialogOpen(false);
    setForm({ title: "", description: "", shift_date: "", start_time: "", end_time: "", hourly_rate: "", slots_available: "1", location: "" });
    setSaving(false);
    onRefresh();
  };

  const deleteShift = async (id: string) => {
    await (supabase.from("open_shifts" as any) as any).delete().eq("id", id);
    toast.success("Shift deleted");
    onRefresh();
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const rotateLink = async () => {
    if (!window.confirm("Rotate the share link? The old link will stop working.")) return;
    const sb: any = supabase;
    const newToken = crypto.randomUUID();
    const { error } = await sb.from("organizations").update({ staff_share_token: newToken }).eq("id", orgId);
    if (error) { toast.error(error.message); return; }
    setShareUrl(`${window.location.origin}/shifts/${newToken}`);
    toast.success("New link generated");
  };

  const resolveClaim = async (claim: PublicClaim, approve: boolean) => {
    const sb: any = supabase;
    if (approve) {
      const shift = shifts.find(s => s.id === claim.shift_id);
      if (shift) {
        await sb.from("open_shifts").update({
          slots_filled: shift.slots_filled + 1,
          status: shift.slots_filled + 1 >= shift.slots_available ? "filled" : "open",
        }).eq("id", claim.shift_id);
      }
    }
    await sb.from("public_shift_claims").update({ status: approve ? "approved" : "declined" }).eq("id", claim.id);
    toast.success(approve ? "Claim approved" : "Claim declined");
    setPublicClaims(prev => prev.filter(c => c.id !== claim.id));
    onRefresh();
  };

  const openShifts = shifts.filter(s => s.status === "open");
  const shiftTitleById = (id: string) => shifts.find(s => s.id === id)?.title || "shift";


  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <HandHelping className="w-4 h-4 text-accent" /> Open Shifts
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">Shifts that staff can claim</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setShareOpen(true)}>
            <Share2 className="w-3.5 h-3.5" /> Share link
          </Button>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline" className="gap-1.5">
                <Plus className="w-3.5 h-3.5" /> Add Shift
              </Button>
            </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Open Shift</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 mt-2">
              <div>
                <Label>Title *</Label>
                <Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. Setup Crew Needed" />
              </div>
              <div>
                <Label>Description</Label>
                <Input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Details about the shift" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label>Date</Label>
                  <Input type="date" value={form.shift_date} onChange={e => setForm({ ...form, shift_date: e.target.value })} />
                </div>
                <div>
                  <Label>Start</Label>
                  <Input type="time" value={form.start_time} onChange={e => setForm({ ...form, start_time: e.target.value })} />
                </div>
                <div>
                  <Label>End</Label>
                  <Input type="time" value={form.end_time} onChange={e => setForm({ ...form, end_time: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Hourly Rate ($)</Label>
                  <Input type="number" step="0.01" value={form.hourly_rate} onChange={e => setForm({ ...form, hourly_rate: e.target.value })} placeholder="25.00" />
                </div>
                <div>
                  <Label>Slots Available</Label>
                  <Input type="number" min="1" value={form.slots_available} onChange={e => setForm({ ...form, slots_available: e.target.value })} />
                </div>
              </div>
              <div>
                <Label>Location</Label>
                <Input value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} placeholder="e.g. Grand Ballroom, 123 Main St" />
              </div>
              <Button onClick={createShift} disabled={saving || !form.title.trim()} className="w-full">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create Shift"}
              </Button>
            </div>
          </DialogContent>
          </Dialog>
        </div>
      </div>

      {publicClaims.length > 0 && (
        <div className="mb-4 bg-amber-50 border border-amber-200 rounded-lg p-3">
          <p className="text-xs font-semibold text-amber-900 mb-2">Pending requests from your share link</p>
          <div className="space-y-2">
            {publicClaims.map(c => (
              <div key={c.id} className="flex items-center justify-between gap-2 bg-white border border-amber-200 rounded-md px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">
                    {c.name} <span className="text-muted-foreground font-normal">wants {shiftTitleById(c.shift_id)}</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {[c.email, c.phone].filter(Boolean).join(" · ") || "No contact info"}
                    {c.notes && ` — ${c.notes}`}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button size="sm" variant="outline" onClick={() => resolveClaim(c, false)}>Decline</Button>
                  <Button size="sm" onClick={() => resolveClaim(c, true)}>Approve</Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Dialog open={shareOpen} onOpenChange={setShareOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share open shifts</DialogTitle>
            <DialogDescription>
              Anyone with this link can view open shifts and request to claim them — no account needed. Approve requests here before they count as filled.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Input readOnly value={shareUrl} className="font-mono text-xs" onFocus={e => e.currentTarget.select()} />
              <Button size="sm" onClick={copyLink} variant="outline" className="gap-1.5 shrink-0">
                {copied ? <><Check className="w-3.5 h-3.5" /> Copied</> : <><Copy className="w-3.5 h-3.5" /> Copy</>}
              </Button>
            </div>
            <Button size="sm" variant="ghost" onClick={rotateLink} className="text-xs text-muted-foreground">
              Generate new link (invalidates the current one)
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {openShifts.length === 0 ? (
        <div className="border border-dashed border-border rounded-lg p-6 text-center">
          <p className="text-sm text-muted-foreground">No open shifts right now.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {openShifts.map((shift) => (
            <div key={shift.id} className="bg-card border border-border rounded-lg p-4 group">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-foreground">{shift.title}</p>
                  {shift.description && <p className="text-xs text-muted-foreground mt-0.5">{shift.description}</p>}
                  <div className="flex items-center gap-3 mt-2 flex-wrap">
                    {shift.shift_date && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(shift.shift_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </span>
                    )}
                    {shift.start_time && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {shift.start_time.slice(0, 5)}
                        {shift.end_time && ` – ${shift.end_time.slice(0, 5)}`}
                      </span>
                    )}
                    {shift.hourly_rate != null && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <DollarSign className="w-3 h-3" />${shift.hourly_rate.toFixed(2)}/hr
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Users className="w-3 h-3" /> {shift.slots_filled}/{shift.slots_available} filled
                    </span>
                  </div>
                  {shift.claims.length > 0 && (
                    <div className="flex items-center gap-1 mt-2 flex-wrap">
                      {shift.claims.map((c) => (
                        <Badge key={c.user_id} variant={c.status === "approved" ? "default" : "secondary"} className="text-[10px]">
                          {c.name} · {c.status}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive"
                  onClick={() => deleteShift(shift.id)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default OpenShiftsPanel;
