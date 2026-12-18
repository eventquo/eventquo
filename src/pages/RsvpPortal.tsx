import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, Loader2, PartyPopper, UserPlus, Users, X } from "lucide-react";
import { toast } from "sonner";

interface PartyMember { name: string; category: string; }

interface Guest {
  id: string;
  event_id: string;
  name: string;
  email: string | null;
  category: string;
  status: "confirmed" | "pending" | "declined";
  notes: string | null;
  custom_fields: Record<string, string>;
  party_members?: PartyMember[] | null;
  party_size?: number | null;
  max_party_size?: number | null;
}

interface GuestField {
  id: string;
  field_name: string;
  field_type: string;
  field_options: string[];
}

interface EventInfo {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
}

const MEMBER_CATEGORIES = ["Adult", "Child", "Guest", "Family", "Plus One"];

const RsvpPortal = () => {
  const { eventId } = useParams();
  const [step, setStep] = useState<"lookup" | "rsvp">("lookup");
  const [email, setEmail] = useState("");
  const [guest, setGuest] = useState<Guest | null>(null);
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [fields, setFields] = useState<GuestField[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [status, setStatus] = useState<string>("pending");
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [members, setMembers] = useState<PartyMember[]>([]);
  const [maxPartySize, setMaxPartySize] = useState<number | null>(null);

  useEffect(() => {
    if (!eventId) return;
    (async () => {
      const { data } = await supabase.from("trips").select("id, name, destination, start_date").eq("id", eventId).maybeSingle();
      setEvent(data as EventInfo | null);
      const { data: f } = await (supabase.from("event_guest_fields" as any).select("*").eq("event_id", eventId).order("sort_order") as any);
      setFields((f || []).map((fd: any) => ({ ...fd, field_options: Array.isArray(fd.field_options) ? fd.field_options : [] })));
    })();
  }, [eventId]);

  const lookupGuest = async () => {
    if (!email.trim() || !eventId) return;
    setLoading(true);
    // Public lookups go through the server so guest records stay protected.
    const { data, error } = await supabase.functions.invoke("rsvp-lookup", {
      body: { eventId, email: email.trim().toLowerCase() },
    });
    const found = data?.guest as Guest | undefined;
    if (error) {
      toast.error("Unable to look up this invitation. Please try again.");
    } else if (found) {
      // Pull party_members + max_party_size which the RPC doesn't return
      const { data: extra } = await (supabase.from("event_guests" as any).select("party_members, party_size, max_party_size").eq("id", found.id).maybeSingle() as any);
      const merged: Guest = { ...found, ...(extra || {}) };
      setGuest(merged);
      setName(merged.name);
      setStatus(merged.status);
      setCustomValues(merged.custom_fields || {});
      setMembers(Array.isArray(merged.party_members) ? merged.party_members : []);
      setMaxPartySize(merged.max_party_size ?? null);
      setStep("rsvp");
    } else {
      toast.error("No invitation found for this email. Please contact your event planner.");
    }
    setLoading(false);
  };

  const canAddMore = maxPartySize == null ? false : (1 + members.length) < maxPartySize;
  const memberSlots = members.length;

  const updateMember = (i: number, patch: Partial<PartyMember>) => {
    setMembers(prev => prev.map((m, ii) => ii === i ? { ...m, ...patch } : m));
  };
  const removeMember = (i: number) => setMembers(prev => prev.filter((_, ii) => ii !== i));
  const addMember = () => setMembers(prev => [...prev, { name: "", category: "Guest" }]);

  const saveRsvp = async () => {
    if (!guest) return;
    // Require names on all member slots
    const blank = members.find(m => !m.name.trim());
    if (blank) { toast.error("Please fill in every group member's name (or remove them)."); return; }
    setSaving(true);
    const cleanMembers = members.map(m => ({ name: m.name.trim(), category: m.category || "Guest" }));
    const updates: any = {
      name: name.trim() || guest.name,
      status,
      custom_fields: customValues,
      party_members: cleanMembers,
    };
    const { error } = await supabase.rpc("rsvp_update" as any, {
      _guest_id: guest.id,
      _email: guest.email || email.trim().toLowerCase(),
      _updates: JSON.stringify(updates),
    });
    if (error) {
      toast.error("Failed to save: " + error.message);
    } else {
      setGuest({ ...guest, ...updates, party_size: 1 + cleanMembers.length });
      toast.success("RSVP updated!");
    }
    setSaving(false);
  };

  const statusOptions = [
    { value: "confirmed", label: "Yes, I'll be there!", icon: CheckCircle2, color: "text-emerald-600" },
    { value: "declined", label: "Sorry, I can't make it", icon: XCircle, color: "text-red-500" },
  ];

  const showGroup = status === "confirmed" && (memberSlots > 0 || (maxPartySize != null && maxPartySize > 1));

  return (
    <>
      <Helmet>
        <title>{event?.name ? `RSVP – ${event.name}` : "RSVP"} | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          {event && (
            <div className="text-center mb-8">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-primary/10 mb-4">
                <PartyPopper className="w-7 h-7 text-primary" />
              </div>
              <h1 className="text-2xl font-semibold text-foreground">{event.name}</h1>
              {event.destination && <p className="text-sm text-muted-foreground mt-1">{event.destination}</p>}
              {event.start_date && (
                <p className="text-sm text-muted-foreground mt-1">
                  {new Date(event.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                </p>
              )}
            </div>
          )}

          {step === "lookup" ? (
            <div className="rounded-xl border bg-card p-6 space-y-4">
              <div className="text-center">
                <h2 className="text-lg font-semibold text-foreground">Find Your Invitation</h2>
                <p className="text-sm text-muted-foreground mt-1">Enter the email address your invitation was sent to.</p>
              </div>
              <Input value={email} onChange={e => setEmail(e.target.value)} placeholder="your@email.com" type="email" onKeyDown={e => e.key === "Enter" && lookupGuest()} />
              <Button className="w-full" onClick={lookupGuest} disabled={loading || !email.trim()}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                {loading ? "Looking up…" : "Continue"}
              </Button>
            </div>
          ) : guest ? (
            <div className="rounded-xl border bg-card p-6 space-y-5">
              <div className="text-center">
                <h2 className="text-lg font-semibold text-foreground">Hi, {guest.name}!</h2>
                <p className="text-sm text-muted-foreground mt-1">Will you be attending?</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {statusOptions.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => setStatus(opt.value)}
                    className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${
                      status === opt.value ? "border-primary bg-primary/5" : "border-border hover:border-muted-foreground/30"
                    }`}
                  >
                    <opt.icon className={`w-8 h-8 ${opt.color}`} />
                    <span className="text-sm font-medium text-foreground">{opt.label}</span>
                  </button>
                ))}
              </div>

              <div>
                <label className="text-sm font-medium text-foreground">Your Name</label>
                <Input value={name} onChange={e => setName(e.target.value)} />
              </div>

              {fields.map(f => (
                <div key={f.id}>
                  <label className="text-sm font-medium text-foreground">{f.field_name}</label>
                  {f.field_type === "select" ? (
                    <Select value={customValues[f.field_name] || ""} onValueChange={v => setCustomValues({ ...customValues, [f.field_name]: v })}>
                      <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                      <SelectContent>{f.field_options.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                    </Select>
                  ) : (
                    <Input value={customValues[f.field_name] || ""} onChange={e => setCustomValues({ ...customValues, [f.field_name]: e.target.value })} placeholder={f.field_name} />
                  )}
                </div>
              ))}

              {showGroup && (
                <div className="rounded-lg border border-border p-4 space-y-3 bg-muted/20">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-accent" />
                      <span className="text-sm font-medium text-foreground">Your Group</span>
                    </div>
                    <Badge variant="secondary" className="text-[10px]">Party of {1 + members.length}{maxPartySize ? ` / ${maxPartySize}` : ""}</Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Add the names of everyone coming with you (kids, partners, etc.). You'll be the main contact.
                  </p>
                  {members.map((m, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input
                        value={m.name}
                        onChange={e => updateMember(i, { name: e.target.value })}
                        placeholder="Name"
                        className="flex-1"
                      />
                      <Select value={m.category} onValueChange={v => updateMember(i, { category: v })}>
                        <SelectTrigger className="w-[110px]"><SelectValue /></SelectTrigger>
                        <SelectContent>{MEMBER_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                      </Select>
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive shrink-0" onClick={() => removeMember(i)}>
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ))}
                  {canAddMore && (
                    <Button size="sm" variant="outline" className="gap-1.5 w-full" onClick={addMember}>
                      <UserPlus className="w-3.5 h-3.5" /> Add Person
                    </Button>
                  )}
                  {!canAddMore && maxPartySize != null && (1 + members.length) >= maxPartySize && (
                    <p className="text-[11px] text-muted-foreground text-center">Group is full ({maxPartySize} people max).</p>
                  )}
                </div>
              )}

              <Button className="w-full" onClick={saveRsvp} disabled={saving}>
                {saving ? "Saving…" : "Save RSVP"}
              </Button>

              {guest.status !== "pending" && guest.status === status && (
                <p className="text-center text-xs text-muted-foreground">Your current RSVP: <Badge variant={status === "confirmed" ? "default" : "destructive"} className="text-[10px] ml-1 capitalize">{status}</Badge></p>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
};

export default RsvpPortal;
