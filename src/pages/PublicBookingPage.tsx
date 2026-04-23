import { useState, useEffect, useMemo, useCallback } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronLeft, ChevronRight, Clock, Check, Loader2, CalendarDays, Video, Monitor, MapPin } from "lucide-react";
import { format, addDays, startOfDay, isBefore, addHours, setHours, setMinutes, isSameDay, addMinutes, isAfter } from "date-fns";

interface BookingPage {
  id: string;
  title: string;
  description: string | null;
  duration_minutes: number;
  buffer_minutes: number;
  min_notice_hours: number;
  max_advance_days: number;
  color: string;
  meeting_type: string;
  org_id: string;
  user_id: string;
}

interface AvailabilityRow {
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_available: boolean;
}

interface IntakeField {
  id: string;
  field_name: string;
  field_type: string;
  is_required: boolean;
  field_options: any;
  sort_order: number;
}

const PublicBookingPage = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const isEmbed = searchParams.get("embed") === "true";

  const [page, setPage] = useState<BookingPage | null>(null);
  const [orgLogoUrl, setOrgLogoUrl] = useState<string | null>(null);
  const [availability, setAvailability] = useState<AvailabilityRow[]>([]);
  const [intakeFields, setIntakeFields] = useState<IntakeField[]>([]);
  const [existingAppts, setExistingAppts] = useState<{ start_time: string; end_time: string }[]>([]);
  const [externalBusy, setExternalBusy] = useState<{ start: string; end: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // State
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [step, setStep] = useState<"calendar" | "time" | "form" | "confirmed">("calendar");
  const [calendarMonth, setCalendarMonth] = useState(new Date());

  // Form fields
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [intakeValues, setIntakeValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!slug) return;
    (async () => {
      const { data: bp } = await supabase
        .from("booking_pages")
        .select("*")
        .eq("slug", slug)
        .eq("is_active", true)
        .single();

      if (!bp) { setNotFound(true); setLoading(false); return; }
      setPage(bp as any);

      // Fetch org logo
      const { data: orgData } = await supabase
        .from("organizations")
        .select("logo_url")
        .eq("id", bp.org_id)
        .maybeSingle();
      if (orgData?.logo_url) setOrgLogoUrl(orgData.logo_url);

      const [availRes, fieldsRes, apptsRes] = await Promise.all([
        supabase.from("availability_schedules").select("*").eq("booking_page_id", bp.id),
        supabase.from("appointment_intake_fields").select("*").eq("booking_page_id", bp.id).order("sort_order"),
        supabase.from("appointments").select("start_time, end_time").eq("booking_page_id", bp.id).eq("status", "confirmed"),
      ]);
      setAvailability((availRes.data as any[]) || []);
      setIntakeFields((fieldsRes.data as any[]) || []);
      setExistingAppts((apptsRes.data as any[]) || []);

      // Fetch external calendar busy times
      const now = new Date();
      const maxDate = addDays(now, bp.max_advance_days || 60);
      try {
        const { data: busyData } = await supabase.functions.invoke("calendar-busy-times", {
          body: {
            user_id: bp.user_id,
            time_min: now.toISOString(),
            time_max: maxDate.toISOString(),
          },
        });
        if (busyData?.busy) {
          setExternalBusy(busyData.busy);
        }
      } catch (e) {
        console.warn("Could not fetch calendar busy times:", e);
      }

      setLoading(false);
    })();
  }, [slug]);

  // Calendar logic
  const now = new Date();
  const minDate = page ? addHours(now, page.min_notice_hours) : now;
  const maxDate = page ? addDays(now, page.max_advance_days) : addDays(now, 60);

  const isDateAvailable = useCallback((date: Date) => {
    if (!page) return false;
    if (isBefore(startOfDay(date), startOfDay(minDate))) return false;
    if (isAfter(date, maxDate)) return false;
    const dow = date.getDay();
    const avail = availability.find((a) => a.day_of_week === dow);
    return avail?.is_available ?? false;
  }, [page, availability, minDate, maxDate]);

  // Generate time slots for selected date
  const timeSlots = useMemo(() => {
    if (!selectedDate || !page) return [];
    const dow = selectedDate.getDay();
    const avail = availability.find((a) => a.day_of_week === dow);
    if (!avail || !avail.is_available) return [];

    const [sh, sm] = avail.start_time.split(":").map(Number);
    const [eh, em] = avail.end_time.split(":").map(Number);
    const start = setMinutes(setHours(selectedDate, sh), sm);
    const end = setMinutes(setHours(selectedDate, eh), em);

    const slots: { time: string; startDate: Date }[] = [];
    let cursor = start;
    while (isBefore(addMinutes(cursor, page.duration_minutes), addMinutes(end, 1))) {
      const slotEnd = addMinutes(cursor, page.duration_minutes);
      // Check min notice
      if (isAfter(cursor, minDate)) {
        // Check no overlaps with existing appointments (including buffer)
        const bufferStart = addMinutes(cursor, -page.buffer_minutes);
        const bufferEnd = addMinutes(slotEnd, page.buffer_minutes);
        const apptConflict = existingAppts.some((a) => {
          const aStart = new Date(a.start_time);
          const aEnd = new Date(a.end_time);
          return isBefore(bufferStart, aEnd) && isAfter(bufferEnd, aStart);
        });
        // Check no overlaps with external calendar busy times
        const calConflict = externalBusy.some((b) => {
          const bStart = new Date(b.start);
          const bEnd = new Date(b.end);
          return isBefore(cursor, bEnd) && isAfter(slotEnd, bStart);
        });
        if (!apptConflict && !calConflict) {
          slots.push({ time: format(cursor, "h:mm a"), startDate: cursor });
        }
      }
      cursor = addMinutes(cursor, page.duration_minutes + page.buffer_minutes);
    }
    return slots;
  }, [selectedDate, page, availability, existingAppts, externalBusy, minDate]);

  // Calendar render
  const renderCalendar = () => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startOffset = firstDay.getDay();
    const days: (Date | null)[] = [];

    for (let i = 0; i < startOffset; i++) days.push(null);
    for (let d = 1; d <= lastDay.getDate(); d++) days.push(new Date(year, month, d));

    return (
      <div>
        <div className="flex items-center justify-between mb-3">
          <Button variant="ghost" size="sm" onClick={() => setCalendarMonth(new Date(year, month - 1, 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm font-semibold">{format(calendarMonth, "MMMM yyyy")}</span>
          <Button variant="ghost" size="sm" onClick={() => setCalendarMonth(new Date(year, month + 1, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
            <div key={d} className="text-[10px] font-medium text-muted-foreground py-1">{d}</div>
          ))}
          {days.map((d, i) => {
            if (!d) return <div key={`empty-${i}`} />;
            const avail = isDateAvailable(d);
            const isSelected = selectedDate && isSameDay(d, selectedDate);
            return (
              <button
                key={d.toISOString()}
                disabled={!avail}
                onClick={() => { setSelectedDate(d); setSelectedTime(null); }}
                className={`h-9 w-9 mx-auto rounded-full text-xs font-medium transition-colors ${
                  isSelected
                    ? "text-white"
                    : avail
                      ? "hover:bg-accent text-foreground"
                      : "text-muted-foreground/30 cursor-not-allowed"
                }`}
                style={isSelected ? { backgroundColor: page?.color || "#7c3aed" } : undefined}
              >
                {d.getDate()}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const handleSubmit = async () => {
    if (!page || !selectedDate || !selectedTime) return;
    setSubmitting(true);

    const slot = timeSlots.find((s) => s.time === selectedTime);
    if (!slot) return;

    const startTime = slot.startDate.toISOString();
    const endTime = addMinutes(slot.startDate, page.duration_minutes).toISOString();

    // Find or create a contact for this guest
    let clientId: string | null = null;
    if (guestEmail) {
      const { data: existing } = await supabase
        .from("clients")
        .select("id")
        .eq("org_id", page.org_id)
        .eq("email", guestEmail.toLowerCase().trim())
        .limit(1)
        .maybeSingle();

      if (existing) {
        clientId = existing.id;
      } else {
        const nameParts = guestName.trim().split(/\s+/);
        const firstName = nameParts[0] || guestName;
        const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : null;

        const { data: created } = await supabase
          .from("clients")
          .insert({
            org_id: page.org_id,
            first_name: firstName,
            last_name: lastName,
            email: guestEmail.toLowerCase().trim(),
            phone: guestPhone || null,
            client_type: "lead",
            source: "Appointment Booking",
          })
          .select("id")
          .single();

        if (created) clientId = created.id;
      }
    }

    const { data: aptData, error } = await supabase.from("appointments").insert({
      org_id: page.org_id,
      booking_page_id: page.id,
      host_user_id: page.user_id,
      guest_name: guestName,
      guest_email: guestEmail,
      guest_phone: guestPhone || null,
      start_time: startTime,
      end_time: endTime,
      status: "confirmed",
      client_id: clientId,
      intake_responses: Object.keys(intakeValues).length > 0 ? intakeValues : null,
    }).select("id").single();

    if (error) {
      console.error("Booking error:", error);
      setSubmitting(false);
      return;
    }

    // Send calendar invite via host's connected Google Calendar.
    // Request a Meet link only when meeting_type is google_meet.
    if (aptData) {
      try {
        await supabase.functions.invoke("create-meet-link", {
          body: {
            appointment_id: aptData.id,
            summary: `${page.title} — ${guestName}`,
            start_time: startTime,
            end_time: endTime,
            guest_email: guestEmail,
            create_meet: page.meeting_type === "google_meet",
          },
        });
      } catch {
        // Non-blocking — appointment still confirmed
      }
    }

    setStep("confirmed");
    setSubmitting(false);
  };

  if (loading) {
    return (
      <div className={`flex items-center justify-center ${isEmbed ? "min-h-[400px]" : "min-h-screen"} bg-background`}>
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (notFound || !page) {
    return (
      <div className={`flex items-center justify-center ${isEmbed ? "min-h-[400px]" : "min-h-screen"} bg-background`}>
        <div className="text-center">
          <CalendarDays className="h-12 w-12 mx-auto mb-3 text-muted-foreground/30" />
          <p className="text-sm font-medium text-muted-foreground">Booking page not found</p>
        </div>
      </div>
    );
  }

  const themeColor = page.color || "#7c3aed";

  return (
    <div className={`${isEmbed ? "" : "min-h-screen"} bg-background flex items-start justify-center py-8 px-4`}>
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-6">
          {orgLogoUrl ? (
            <img src={orgLogoUrl} alt="" className="h-10 mx-auto mb-3 object-contain" />
          ) : (
            <div className="h-10 w-10 rounded-full mx-auto mb-3 flex items-center justify-center" style={{ backgroundColor: themeColor }}>
              <Clock className="h-5 w-5 text-white" />
            </div>
          )}
          <h1 className="text-xl font-bold text-foreground">{page.title}</h1>
          {page.description && <p className="text-sm text-muted-foreground mt-1">{page.description}</p>}
          <div className="flex items-center justify-center gap-3 mt-2 flex-wrap">
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />{page.duration_minutes} minutes
            </span>
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              {page.meeting_type === "zoom" && <><Video className="h-3.5 w-3.5" />Zoom</>}
              {page.meeting_type === "google_meet" && <><Video className="h-3.5 w-3.5" />Google Meet</>}
              {page.meeting_type === "teams" && <><Monitor className="h-3.5 w-3.5" />Microsoft Teams</>}
              {(!page.meeting_type || page.meeting_type === "in_person") && <><MapPin className="h-3.5 w-3.5" />In Person</>}
            </span>
          </div>
        </div>

        {/* Confirmed */}
        {step === "confirmed" && (
          <div className="rounded-xl border border-border bg-card p-8 text-center">
            <div className="h-14 w-14 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ backgroundColor: themeColor }}>
              <Check className="h-7 w-7 text-white" />
            </div>
            <h2 className="text-lg font-bold text-foreground mb-1">You're booked!</h2>
            <p className="text-sm text-muted-foreground">
              {selectedDate && format(selectedDate, "EEEE, MMMM d, yyyy")} at {selectedTime}
            </p>
            <p className="text-xs text-muted-foreground mt-2">A confirmation will be sent to {guestEmail}</p>
          </div>
        )}

        {/* Calendar + Time Slots (combined) */}
        {(step === "calendar" || step === "time") && (
          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="text-sm font-semibold text-foreground mb-3">Select a Date & Time</h2>
            {renderCalendar()}

            {/* Time slots appear below calendar when a date is selected */}
            {selectedDate && (
              <div className="mt-4 pt-4 border-t border-border">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                  {format(selectedDate, "EEEE, MMMM d")}
                </h3>
                {timeSlots.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">No available times on this date.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 max-h-[250px] overflow-y-auto">
                    {timeSlots.map((slot) => (
                      <button
                        key={slot.time}
                        onClick={() => { setSelectedTime(slot.time); setStep("form"); }}
                        className="rounded-lg border border-border px-3 py-2.5 text-sm font-medium text-foreground hover:border-transparent transition-colors"
                        style={selectedTime === slot.time ? { backgroundColor: themeColor, color: "white", borderColor: "transparent" } : undefined}
                        onMouseOver={(e) => { if (selectedTime !== slot.time) e.currentTarget.style.borderColor = themeColor; }}
                        onMouseOut={(e) => { if (selectedTime !== slot.time) e.currentTarget.style.borderColor = ""; }}
                      >
                        {slot.time}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Form Step */}
        {step === "form" && selectedDate && selectedTime && (
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center gap-2 mb-1">
              <Button variant="ghost" size="sm" onClick={() => setStep("calendar")}><ChevronLeft className="h-4 w-4" /></Button>
              <h2 className="text-sm font-semibold text-foreground">Your Details</h2>
            </div>
            <p className="text-xs text-muted-foreground mb-4 ml-9">
              {format(selectedDate, "EEEE, MMMM d")} at {selectedTime} · {page.duration_minutes} min
            </p>

            <div className="space-y-3 ml-0">
              <div className="space-y-1.5">
                <Label className="text-xs">Name *</Label>
                <Input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Your name" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Email *</Label>
                <Input type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} placeholder="you@example.com" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Phone</Label>
                <Input type="tel" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} placeholder="(optional)" />
              </div>

              {intakeFields.map((field) => (
                <div key={field.id} className="space-y-1.5">
                  <Label className="text-xs">{field.field_name}{field.is_required ? " *" : ""}</Label>
                  {field.field_type === "textarea" ? (
                    <Textarea
                      value={intakeValues[field.id] || ""}
                      onChange={(e) => setIntakeValues({ ...intakeValues, [field.id]: e.target.value })}
                      rows={2}
                    />
                  ) : field.field_type === "select" && field.field_options ? (
                    <Select value={intakeValues[field.id] || ""} onValueChange={(v) => setIntakeValues({ ...intakeValues, [field.id]: v })}>
                      <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                      <SelectContent>
                        {(Array.isArray(field.field_options) ? field.field_options : []).map((opt: string) => (
                          <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      value={intakeValues[field.id] || ""}
                      onChange={(e) => setIntakeValues({ ...intakeValues, [field.id]: e.target.value })}
                    />
                  )}
                </div>
              ))}

              <Button
                className="w-full mt-2"
                style={{ backgroundColor: themeColor }}
                onClick={handleSubmit}
                disabled={submitting || !guestName.trim() || !guestEmail.trim()}
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm Booking"}
              </Button>
            </div>
          </div>
        )}

        {!isEmbed && step !== "confirmed" && (
          <p className="text-center text-[10px] text-muted-foreground/50 mt-6">Powered by EventQuo</p>
        )}
      </div>
    </div>
  );
};

export default PublicBookingPage;
