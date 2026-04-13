import { useState, useEffect, useCallback } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, Clock, Loader2, PartyPopper, UserPlus } from "lucide-react";
import { toast } from "sonner";

interface Guest {
  id: string;
  event_id: string;
  name: string;
  email: string | null;
  category: string;
  status: "confirmed" | "pending" | "declined";
  notes: string | null;
  custom_fields: Record<string, string>;
  plus_one_allowed?: boolean;
  plus_one_name?: string | null;
  plus_one_id?: string | null;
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

  // +1 state
  const [bringingPlusOne, setBringingPlusOne] = useState(false);
  const [plusOneName, setPlusOneName] = useState("");
  const [plusOneCustomValues, setPlusOneCustomValues] = useState<Record<string, string>>({});

  // Fetch event info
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
    const { data } = await supabase.rpc("rsvp_lookup" as any, {
      _event_id: eventId,
      _email: email.trim().toLowerCase(),
    });
    const found = (data as any)?.[0] as Guest | undefined;
    if (found) {
      setGuest(found);
      setName(found.name);
      setStatus(found.status);
      setCustomValues(found.custom_fields || {});
      // Restore +1 state
      if (found.plus_one_name) {
        setBringingPlusOne(true);
        setPlusOneName(found.plus_one_name);
      }
      setStep("rsvp");
    } else {
      toast.error("No invitation found for this email. Please contact your event planner.");
    }
    setLoading(false);
  };

  const saveRsvp = async () => {
    if (!guest) return;
    setSaving(true);

    const guestUpdates: any = {
      name: name.trim() || guest.name,
      status,
      custom_fields: customValues,
    };

    // Handle +1
    if (guest.plus_one_allowed && status === "confirmed") {
      if (bringingPlusOne && plusOneName.trim()) {
        guestUpdates.plus_one_name = plusOneName.trim();

        // Create or update the +1 guest record
        if (guest.plus_one_id) {
          // Update existing plus-one via RPC
          await supabase.rpc("rsvp_update" as any, {
            _guest_id: guest.plus_one_id,
            _email: guest.email || email.trim().toLowerCase(),
            _updates: JSON.stringify({
              name: plusOneName.trim(),
              status: "confirmed",
              custom_fields: plusOneCustomValues,
            }),
          });
        } else {
          // Create new plus-one via RPC
          const { data: newPlusOneId } = await supabase.rpc("rsvp_add_plus_one" as any, {
            _event_id: guest.event_id,
            _parent_guest_id: guest.id,
            _email: guest.email || email.trim().toLowerCase(),
            _plus_one_name: plusOneName.trim(),
            _category: "Plus One",
          });
          if (newPlusOneId) {
            guestUpdates.plus_one_id = newPlusOneId;
          }
        }
      } else {
        // Not bringing +1 — remove if previously created
        if (guest.plus_one_id) {
          await supabase.rpc("rsvp_remove_plus_one" as any, {
            _parent_guest_id: guest.id,
            _email: guest.email || email.trim().toLowerCase(),
            _plus_one_id: guest.plus_one_id,
          });
          guestUpdates.plus_one_id = null;
          guestUpdates.plus_one_name = null;
        }
      }
    }

    // Update main guest via RPC
    await supabase.rpc("rsvp_update" as any, {
      _guest_id: guest.id,
      _email: guest.email || email.trim().toLowerCase(),
      _updates: JSON.stringify(guestUpdates),
    });
    setGuest({ ...guest, ...guestUpdates });
    toast.success("RSVP updated!");
    setSaving(false);
  };

  const statusOptions = [
    { value: "confirmed", label: "Yes, I'll be there!", icon: CheckCircle2, color: "text-emerald-600" },
    { value: "declined", label: "Sorry, I can't make it", icon: XCircle, color: "text-red-500" },
  ];

  return (
    <>
      <Helmet>
        <title>{event?.name ? `RSVP – ${event.name}` : "RSVP"} | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          {/* Event Header */}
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

              {/* Status Toggle */}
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

              {/* Name */}
              <div>
                <label className="text-sm font-medium text-foreground">Your Name</label>
                <Input value={name} onChange={e => setName(e.target.value)} />
              </div>

              {/* Custom Fields */}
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

              {/* Plus One Section */}
              {guest.plus_one_allowed && status === "confirmed" && (
                <div className="rounded-lg border border-border p-4 space-y-3 bg-muted/20">
                  <div className="flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-accent" />
                    <span className="text-sm font-medium text-foreground">Plus One</span>
                  </div>
                  <div className="flex gap-3">
                    <button
                      onClick={() => setBringingPlusOne(true)}
                      className={`flex-1 p-3 rounded-lg border-2 text-sm font-medium transition-all ${bringingPlusOne ? "border-primary bg-primary/5" : "border-border hover:border-muted-foreground/30"}`}
                    >
                      Yes, bringing a guest
                    </button>
                    <button
                      onClick={() => { setBringingPlusOne(false); setPlusOneName(""); }}
                      className={`flex-1 p-3 rounded-lg border-2 text-sm font-medium transition-all ${!bringingPlusOne ? "border-primary bg-primary/5" : "border-border hover:border-muted-foreground/30"}`}
                    >
                      No +1
                    </button>
                  </div>
                  {bringingPlusOne && (
                    <div className="space-y-3 pt-1">
                      <div>
                        <label className="text-sm font-medium text-foreground">Guest Name</label>
                        <Input value={plusOneName} onChange={e => setPlusOneName(e.target.value)} placeholder="Full name" />
                      </div>
                      {/* Custom fields for +1 */}
                      {fields.map(f => (
                        <div key={`p1-${f.id}`}>
                          <label className="text-sm font-medium text-foreground">{f.field_name}</label>
                          {f.field_type === "select" ? (
                            <Select value={plusOneCustomValues[f.field_name] || ""} onValueChange={v => setPlusOneCustomValues({ ...plusOneCustomValues, [f.field_name]: v })}>
                              <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                              <SelectContent>{f.field_options.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                            </Select>
                          ) : (
                            <Input value={plusOneCustomValues[f.field_name] || ""} onChange={e => setPlusOneCustomValues({ ...plusOneCustomValues, [f.field_name]: e.target.value })} placeholder={f.field_name} />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <Button className="w-full" onClick={saveRsvp} disabled={saving || (bringingPlusOne && !plusOneName.trim() && guest.plus_one_allowed && status === "confirmed")}>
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
