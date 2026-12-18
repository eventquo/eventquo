import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CheckCircle2, XCircle, Loader2, Heart } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";

interface WeddingRsvpSectionProps {
  tripId: string;
  accent: string;
  sectionBg: string;
}

interface Guest {
  id: string;
  name: string;
  email: string | null;
  status: string;
  custom_fields: Record<string, string> | null;
}

interface GuestField {
  id: string;
  field_name: string;
  field_type: string;
  field_options: string[];
}

const WeddingRsvpSection = ({ tripId, accent, sectionBg }: WeddingRsvpSectionProps) => {
  const [step, setStep] = useState<"lookup" | "rsvp" | "done">("lookup");
  const [email, setEmail] = useState("");
  const [guest, setGuest] = useState<Guest | null>(null);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fields, setFields] = useState<GuestField[]>([]);
  const [customValues, setCustomValues] = useState<Record<string, string>>({});

  // Fetch custom guest fields for this event
  useEffect(() => {
    if (!tripId) return;
    (async () => {
      const { data } = await (supabase
        .from("event_guest_fields" as any)
        .select("*")
        .eq("event_id", tripId)
        .order("sort_order") as any);
      setFields(
        (data || []).map((fd: any) => ({
          ...fd,
          field_options: Array.isArray(fd.field_options) ? fd.field_options : [],
        }))
      );
    })();
  }, [tripId]);

  const lookupGuest = async () => {
    if (!email.trim()) return;
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("rsvp-lookup", {
      body: { eventId: tripId, email: email.trim().toLowerCase() },
    });

    const found = data?.guest as Guest | undefined;
    if (error) {
      toast.error("Unable to look up this invitation. Please try again.");
    } else if (found) {
      setGuest(found);
      setName(found.name);
      setCustomValues(found.custom_fields || {});
      setStep("rsvp");
    } else {
      toast.error("No invitation found for this email.");
    }
    setLoading(false);
  };

  const saveRsvp = async (newStatus: "confirmed" | "declined") => {
    if (!guest) return;
    setSaving(true);
    await supabase.rpc("rsvp_update" as any, {
      _guest_id: guest.id,
      _email: guest.email || email.trim().toLowerCase(),
      _updates: JSON.stringify({
        name: name.trim() || guest.name,
        status: newStatus,
        custom_fields: customValues,
      }),
    });
    setGuest({ ...guest, status: newStatus, name: name.trim() || guest.name, custom_fields: customValues });
    setStep("done");
    setSaving(false);
  };

  if (step === "done") {
    const accepted = guest?.status === "confirmed";
    return (
      <section className={`py-20 px-4 ${sectionBg}`}>
        <div className="max-w-lg mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-4"
          >
            {accepted ? (
              <CheckCircle2 className="w-14 h-14 mx-auto" style={{ color: accent }} />
            ) : (
              <XCircle className="w-14 h-14 mx-auto text-muted-foreground" />
            )}
            <h2 className="text-3xl font-bold">
              {accepted ? "See you there!" : "We'll miss you!"}
            </h2>
            <p className="opacity-70">
              {accepted
                ? `Thank you, ${guest?.name}! Your RSVP has been confirmed.`
                : `Thank you for letting us know, ${guest?.name}.`}
            </p>
            <button
              onClick={() => { setStep("lookup"); setEmail(""); setGuest(null); setCustomValues({}); }}
              className="text-sm underline opacity-50 hover:opacity-80"
            >
              RSVP for another guest
            </button>
          </motion.div>
        </div>
      </section>
    );
  }

  return (
    <section className={`py-20 px-4 ${sectionBg}`}>
      <div className="max-w-lg mx-auto text-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="space-y-6"
        >
          <Heart className="w-8 h-8 mx-auto" style={{ color: accent }} />
          <h2 className="text-3xl sm:text-4xl font-bold">RSVP</h2>
          <p className="opacity-70">We can't wait to celebrate with you!</p>

          {step === "lookup" && (
            <div className="space-y-3">
              <Input
                placeholder="Enter your email to find your invitation"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && lookupGuest()}
                className="text-center"
              />
              <Button
                className="w-full"
                style={{ backgroundColor: accent, color: "white" }}
                onClick={lookupGuest}
                disabled={loading || !email.trim()}
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Find My Invitation
              </Button>
            </div>
          )}

          {step === "rsvp" && guest && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-5"
            >
              <p className="font-semibold text-lg">Hi, {guest.name}!</p>
              <p className="text-sm opacity-60">Will you be attending?</p>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => saveRsvp("confirmed")}
                  disabled={saving}
                  className="flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all hover:shadow-md"
                  style={{
                    borderColor: guest.status === "confirmed" ? accent : "transparent",
                    backgroundColor: `${accent}08`,
                  }}
                >
                  <CheckCircle2 className="w-8 h-8" style={{ color: accent }} />
                  <span className="text-sm font-medium">Yes, I'll be there!</span>
                </button>
                <button
                  onClick={() => saveRsvp("declined")}
                  disabled={saving}
                  className="flex flex-col items-center gap-2 p-4 rounded-xl border-2 border-transparent transition-all hover:shadow-md bg-muted/30"
                >
                  <XCircle className="w-8 h-8 text-muted-foreground" />
                  <span className="text-sm font-medium">Sorry, I can't make it</span>
                </button>
              </div>

              <div className="text-left space-y-2">
                <label className="text-sm font-medium opacity-70">Your Name</label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Confirm your name"
                />
              </div>

              {/* Custom Fields */}
              {fields.map((f) => (
                <div key={f.id} className="text-left space-y-1">
                  <label className="text-sm font-medium opacity-70">{f.field_name}</label>
                  {f.field_type === "select" ? (
                    <Select
                      value={customValues[f.field_name] || ""}
                      onValueChange={(v) => setCustomValues({ ...customValues, [f.field_name]: v })}
                    >
                      <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                      <SelectContent>
                        {f.field_options.map((o) => (
                          <SelectItem key={o} value={o}>{o}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      value={customValues[f.field_name] || ""}
                      onChange={(e) => setCustomValues({ ...customValues, [f.field_name]: e.target.value })}
                      placeholder={f.field_name}
                    />
                  )}
                </div>
              ))}

              {saving && (
                <div className="flex items-center justify-center gap-2 text-sm opacity-60">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving...
                </div>
              )}

              <button
                onClick={() => { setStep("lookup"); setEmail(""); setGuest(null); setCustomValues({}); }}
                className="text-xs underline opacity-40 hover:opacity-70"
              >
                Not you? Try a different email
              </button>
            </motion.div>
          )}
        </motion.div>
      </div>
    </section>
  );
};

export default WeddingRsvpSection;
