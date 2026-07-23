import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet-async";
import { toast } from "sonner";
import { Loader2, Calendar, Clock, DollarSign, Users, MapPin, CheckCircle2, HandCoins, Filter, X } from "lucide-react";
import { Button } from "@/components/ui/button";
// Input no longer used after moving to staff-picker claim flow
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";

interface Shift {
  id: string;
  title: string;
  description: string | null;
  shift_date: string | null;
  start_time: string | null;
  end_time: string | null;
  hourly_rate: number | null;
  slots_available: number;
  slots_filled: number;
  trip_name: string | null;
  location: string | null;
}

interface BookedShift {
  id: string;
  title: string | null;
  shift_date: string | null;
  start_time: string | null;
  end_time: string | null;
  color: string | null;
  notes: string | null;
  staff_member_id: string | null;
  staff_name: string | null;
  staff_position: string | null;
  staff_color: string | null;
  trip_name: string | null;
  location: string | null;
}

interface RosterMember {
  id: string;
  name: string;
  position: string | null;
  color: string | null;
  has_email: boolean;
}

interface OrgInfo {
  id: string;
  name: string;
  logo_url: string | null;
  brand_color: string | null;
}

const CLAIMED_KEY = "publicClaimedShifts";

const PublicOpenShifts = () => {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [org, setOrg] = useState<OrgInfo | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [booked, setBooked] = useState<BookedShift[]>([]);
  const [roster, setRoster] = useState<RosterMember[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [selectedShift, setSelectedShift] = useState<Shift | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [claimed, setClaimed] = useState<Set<string>>(new Set());
  const [selectedStaffId, setSelectedStaffId] = useState<string>("");
  const [claimNotes, setClaimNotes] = useState<string>("");
  const [rangeFilter, setRangeFilter] = useState<"all" | "week" | "month">("all");
  const [staffFilter, setStaffFilter] = useState<string>("all");


  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CLAIMED_KEY) || "[]");
      setClaimed(new Set(saved));
    } catch { /* noop */ }
  }, []);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    const { data, error } = await supabase.rpc("get_public_open_shifts" as any, { _token: token });
    if (error || !data) { setNotFound(true); setLoading(false); return; }
    setOrg((data as any).org);
    setShifts((data as any).shifts || []);
    setBooked((data as any).booked || []);
    setRoster((data as any).roster || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [token]);

  const openClaim = (shift: Shift) => {
    setSelectedShift(shift);
    setSelectedStaffId("");
    setClaimNotes("");
  };

  const submitClaim = async () => {
    if (!selectedShift || !token) return;
    if (!selectedStaffId) { toast.error("Please select your name"); return; }
    setSubmitting(true);
    const { data, error } = await supabase.rpc("submit_public_shift_claim" as any, {
      _token: token,
      _shift_id: selectedShift.id,
      _staff_member_id: selectedStaffId,
      _notes: claimNotes,
    });
    if (error) { setSubmitting(false); toast.error(error.message); return; }

    const payload = data as any;
    // Fire-and-forget: RPC has already stored the claim; email is a courtesy.
    const emailRes = await supabase.functions.invoke("send-shift-claim-confirmation", {
      body: {
        org_id: payload.org_id,
        staff_name: payload.staff_name,
        staff_email: payload.staff_email,
        shift_title: payload.shift_title,
        shift_date: payload.shift_date,
        start_time: payload.start_time,
        end_time: payload.end_time,
        confirmation_token: payload.confirmation_token,
      },
    });
    setSubmitting(false);

    if (emailRes.error) {
      toast.warning(`Request saved, but couldn't send email to ${payload.staff_email}. Contact the team directly.`);
    } else {
      toast.success(`Confirmation email sent to ${payload.staff_email}`);
    }

    const next = new Set(claimed); next.add(selectedShift.id);
    setClaimed(next);
    localStorage.setItem(CLAIMED_KEY, JSON.stringify([...next]));
    setSelectedShift(null);
    load();
  };


  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (notFound || !org) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6">
        <div className="text-center max-w-sm">
          <h1 className="text-xl font-semibold mb-2">Link not found</h1>
          <p className="text-sm text-muted-foreground">This share link is invalid or has been disabled.</p>
        </div>
      </div>
    );
  }

  const brand = org.brand_color || "#131919";

  return (
    <div className="min-h-screen bg-cream">
      <Helmet>
        <title>Open Shifts – {org.name}</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      {/* Header */}
      <header className="border-b border-border" style={{ backgroundColor: brand }}>
        <div className="max-w-4xl mx-auto px-6 py-8 flex items-center gap-4 text-white">
          {org.logo_url && (
            <img src={org.logo_url} alt={org.name} className="h-12 w-12 rounded-lg object-contain bg-white/10 p-1.5" />
          )}
          <div>
            <p className="text-xs uppercase tracking-widest opacity-80">Open Shifts</p>
            <h1 className="text-2xl font-semibold">{org.name}</h1>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        <div className="mb-6">
          <p className="text-sm text-muted-foreground">
            These shifts need coverage. Tap <span className="font-medium text-foreground">Claim shift</span> to let the team know you can work it. No account required.
          </p>
        </div>

        {(() => {
          const inRange = (dateStr: string | null | undefined) => {
            if (rangeFilter === "all") return true;
            if (!dateStr) return false;
            const d = new Date(dateStr + "T00:00:00");
            const now = new Date();
            now.setHours(0, 0, 0, 0);
            if (rangeFilter === "week") {
              const end = new Date(now); end.setDate(end.getDate() + 7);
              return d >= now && d <= end;
            }
            // month = current calendar month
            return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
          };
          const filteredShifts = shifts.filter(s => inRange(s.shift_date));
          const filteredBooked = booked.filter(b => inRange(b.shift_date) && (staffFilter === "all" || b.staff_member_id === staffFilter));
          const staffOptions = Array.from(new Map(booked.filter(b => b.staff_member_id).map(b => [b.staff_member_id!, b.staff_name || "Unnamed"])).entries());
          const activeFilter = rangeFilter !== "all" || staffFilter !== "all";

          return (
            <>
              <div className="flex items-center gap-2 flex-wrap mb-5">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Filter className="w-3.5 h-3.5" /> Filter
                </div>
                <Select value={rangeFilter} onValueChange={(v: any) => setRangeFilter(v)}>
                  <SelectTrigger className="h-8 w-auto text-xs gap-1.5"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All dates</SelectItem>
                    <SelectItem value="week">Next 7 days</SelectItem>
                    <SelectItem value="month">This month</SelectItem>
                  </SelectContent>
                </Select>
                {staffOptions.length > 0 && (
                  <Select value={staffFilter} onValueChange={setStaffFilter}>
                    <SelectTrigger className="h-8 w-auto text-xs gap-1.5"><SelectValue placeholder="Staff" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All staff</SelectItem>
                      {staffOptions.map(([id, name]) => (
                        <SelectItem key={id} value={id}>{name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {activeFilter && (
                  <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => { setRangeFilter("all"); setStaffFilter("all"); }}>
                    <X className="w-3.5 h-3.5 mr-1" /> Clear
                  </Button>
                )}
              </div>

        {filteredShifts.length === 0 ? (
          <div className="bg-card border border-dashed border-border rounded-xl p-12 text-center">
            <HandCoins className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">{shifts.length === 0 ? "No open shifts right now — check back soon." : "No open shifts match these filters."}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredShifts.map(s => {
              const isFull = s.slots_filled >= s.slots_available;
              const alreadyClaimed = claimed.has(s.id);
              return (
                <div key={s.id} className="bg-card border border-border rounded-xl p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <h2 className="text-base font-semibold text-foreground">{s.title}</h2>
                      {s.description && <p className="text-sm text-muted-foreground mt-1">{s.description}</p>}
                      <div className="flex items-center gap-3 mt-3 flex-wrap text-xs text-muted-foreground">
                        {s.shift_date && (
                          <span className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            {new Date(s.shift_date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                          </span>
                        )}
                        {s.start_time && (
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            {s.start_time.slice(0, 5)}{s.end_time && ` – ${s.end_time.slice(0, 5)}`}
                          </span>
                        )}
                        {s.hourly_rate != null && (
                          <span className="flex items-center gap-1.5">
                            <DollarSign className="w-3.5 h-3.5" />${Number(s.hourly_rate).toFixed(2)}/hr
                          </span>
                        )}
                        {s.location && (
                          <span className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5" />{s.location}
                          </span>
                        )}
                        {s.trip_name && (
                          <span className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />{s.trip_name}
                          </span>
                        )}
                        <span className="flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5" />{s.slots_filled}/{s.slots_available} filled
                        </span>
                      </div>
                    </div>
                    <div className="shrink-0">
                      {alreadyClaimed ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary bg-primary/10 px-3 py-1.5 rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Requested
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          disabled={isFull}
                          onClick={() => openClaim(s)}
                          style={{ backgroundColor: brand }}
                          className="text-white hover:opacity-90"
                        >
                          {isFull ? "Full" : "Claim shift"}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {filteredBooked.length > 0 && (
          <div className="mt-10">
            <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-3">
              Scheduled shifts
            </h2>
            <div className="bg-card border border-border rounded-xl divide-y divide-border overflow-hidden">
              {filteredBooked.map(b => (
                <div key={b.id} className="flex items-start gap-3 p-4">
                  <div
                    className="w-1.5 self-stretch rounded-full shrink-0"
                    style={{ backgroundColor: b.staff_color || b.color || brand }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-3 flex-wrap">
                      <p className="font-semibold text-foreground truncate">
                        {b.staff_name || "Unassigned"}
                        {b.staff_position && (
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            {b.staff_position}
                          </span>
                        )}
                      </p>
                      {b.shift_date && (
                        <span className="text-xs text-muted-foreground">
                          {new Date(b.shift_date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1 flex-wrap text-xs text-muted-foreground">
                      {b.title && <span className="font-medium text-foreground/80">{b.title}</span>}
                      {b.start_time && (
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          {b.start_time.slice(0, 5)}{b.end_time && ` – ${b.end_time.slice(0, 5)}`}
                        </span>
                      )}
                      {b.location && (
                        <span className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5" />{b.location}
                        </span>
                      )}
                      {b.trip_name && (
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />{b.trip_name}
                        </span>
                      )}
                    </div>
                    {b.notes && <p className="text-xs text-muted-foreground mt-1">{b.notes}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
            </>
          );
        })()}

        <p className="text-center text-xs text-muted-foreground mt-10">
          Powered by <span className="font-medium">EventQuo</span>
        </p>
      </main>

      <Dialog open={!!selectedShift} onOpenChange={(v) => !v && setSelectedShift(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Claim this shift</DialogTitle>
            <DialogDescription>
              {selectedShift?.title} — we'll email you to confirm.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Who are you? *</Label>
              {roster.length === 0 ? (
                <p className="text-sm text-muted-foreground mt-2">
                  No staff members are set up yet. Contact the team directly to be added.
                </p>
              ) : (
                <Select value={selectedStaffId} onValueChange={setSelectedStaffId}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Select your name" /></SelectTrigger>
                  <SelectContent>
                    {roster.map(m => (
                      <SelectItem key={m.id} value={m.id} disabled={!m.has_email}>
                        {m.name}{m.position ? ` · ${m.position}` : ""}{!m.has_email ? " (no email on file)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <p className="text-xs text-muted-foreground mt-1.5">
                A confirmation link will be sent to the email your team has on file for you.
              </p>
            </div>
            <div>
              <Label>Note (optional)</Label>
              <Textarea rows={2} value={claimNotes} onChange={e => setClaimNotes(e.target.value)} placeholder="Anything the team should know" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSelectedShift(null)}>Cancel</Button>
            <Button onClick={submitClaim} disabled={submitting || !selectedStaffId} style={{ backgroundColor: brand }} className="text-white hover:opacity-90">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send confirmation email"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PublicOpenShifts;
