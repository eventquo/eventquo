import { useState, useEffect, useMemo, useCallback } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ChevronLeft, ChevronRight, Clock, Check, Loader2, CalendarDays, X, AlertTriangle } from "lucide-react";
import { format, addDays, startOfDay, isBefore, addHours, setHours, setMinutes, isSameDay, addMinutes, isAfter } from "date-fns";

interface AppointmentData {
  id: string;
  guest_name: string;
  guest_email: string;
  guest_phone: string | null;
  start_time: string;
  end_time: string;
  status: string;
  notes: string | null;
  cancellation_reason: string | null;
}

interface BookingPageData {
  title: string;
  duration_minutes: number;
  color: string;
  meeting_type: string;
  slug: string;
  min_notice_hours: number;
  max_advance_days: number;
  buffer_minutes: number;
  org_id: string;
}

interface AvailRow {
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_available: boolean;
}

const ManageAppointment = () => {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [apt, setApt] = useState<AppointmentData | null>(null);
  const [page, setPage] = useState<BookingPageData | null>(null);
  const [availability, setAvailability] = useState<AvailRow[]>([]);
  const [existingAppts, setExistingAppts] = useState<{ start_time: string; end_time: string }[]>([]);
  const [orgLogoUrl, setOrgLogoUrl] = useState<string | null>(null);

  const [view, setView] = useState<"details" | "reschedule" | "cancel" | "done">("details");
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const [cancelReason, setCancelReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) return;
    (async () => {
      const { data, error } = await supabase.functions.invoke("manage-appointment", {
        body: { action: "lookup", token },
      });
      if (error || !data?.appointment) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      setApt(data.appointment);
      setPage(data.booking_page);
      setAvailability(data.availability || []);
      setExistingAppts(data.existing_appointments || []);

      // Fetch org logo
      if (data.booking_page?.org_id) {
        const { data: orgData } = await supabase
          .from("organizations")
          .select("logo_url")
          .eq("id", data.booking_page.org_id)
          .maybeSingle();
        if (orgData?.logo_url) setOrgLogoUrl(orgData.logo_url);
      }

      setLoading(false);
    })();
  }, [token]);

  const now = new Date();
  const minDate = page ? addHours(now, page.min_notice_hours) : now;
  const maxDate = page ? addDays(now, page.max_advance_days) : addDays(now, 60);

  const isDateAvailable = useCallback(
    (date: Date) => {
      if (!page) return false;
      if (isBefore(startOfDay(date), startOfDay(minDate))) return false;
      if (isAfter(date, maxDate)) return false;
      const dow = date.getDay();
      const avail = availability.find((a) => a.day_of_week === dow);
      return avail?.is_available ?? false;
    },
    [page, availability, minDate, maxDate]
  );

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
      if (isAfter(cursor, minDate)) {
        const bufferStart = addMinutes(cursor, -page.buffer_minutes);
        const bufferEnd = addMinutes(slotEnd, page.buffer_minutes);
        const conflict = existingAppts.some((a) => {
          const aStart = new Date(a.start_time);
          const aEnd = new Date(a.end_time);
          return isBefore(bufferStart, aEnd) && isAfter(bufferEnd, aStart);
        });
        if (!conflict) {
          slots.push({ time: format(cursor, "h:mm a"), startDate: cursor });
        }
      }
      cursor = addMinutes(cursor, page.duration_minutes + page.buffer_minutes);
    }
    return slots;
  }, [selectedDate, page, availability, existingAppts, minDate]);

  const handleReschedule = async () => {
    if (!token || !selectedTime || !page) return;
    setSubmitting(true);
    const slot = timeSlots.find((s) => s.time === selectedTime);
    if (!slot) return;

    const start_time = slot.startDate.toISOString();
    const end_time = addMinutes(slot.startDate, page.duration_minutes).toISOString();

    const { data, error } = await supabase.functions.invoke("manage-appointment", {
      body: { action: "reschedule", token, start_time, end_time },
    });

    setSubmitting(false);
    if (error || !data?.success) return;
    setApt((prev) => prev ? { ...prev, start_time, end_time } : prev);
    setView("done");
  };

  const handleCancel = async () => {
    if (!token) return;
    setSubmitting(true);
    const { data, error } = await supabase.functions.invoke("manage-appointment", {
      body: { action: "cancel", token, cancellation_reason: cancelReason || null },
    });
    setSubmitting(false);
    if (error || !data?.success) return;
    setApt((prev) => prev ? { ...prev, status: "cancelled" } : prev);
    setView("done");
  };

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
            if (!d) return <div key={`e-${i}`} />;
            const avail = isDateAvailable(d);
            const isSelected = selectedDate && isSameDay(d, selectedDate);
            const themeColor = page?.color || "#7c3aed";
            return (
              <button
                key={d.toISOString()}
                disabled={!avail}
                onClick={() => { setSelectedDate(d); setSelectedTime(null); }}
                className={`h-9 w-9 mx-auto rounded-full text-xs font-medium transition-colors ${
                  isSelected ? "text-white" : avail ? "hover:bg-accent text-foreground" : "text-muted-foreground/30 cursor-not-allowed"
                }`}
                style={isSelected ? { backgroundColor: themeColor } : undefined}
              >
                {d.getDate()}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (notFound || !apt || !page) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <CalendarDays className="h-12 w-12 mx-auto mb-3 text-muted-foreground/30" />
          <p className="text-sm font-medium text-muted-foreground">Appointment not found</p>
          <p className="text-xs text-muted-foreground mt-1">This link may have expired or is invalid.</p>
        </div>
      </div>
    );
  }

  const themeColor = page.color || "#7c3aed";
  const isCancelled = apt.status === "cancelled";

  return (
    <div className="min-h-screen bg-background flex items-start justify-center py-8 px-4">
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
          <p className="text-sm text-muted-foreground mt-1">Manage your appointment</p>
        </div>

        {/* Done state */}
        {view === "done" && (
          <div className="rounded-xl border border-border bg-card p-8 text-center">
            <div className="h-14 w-14 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ backgroundColor: themeColor }}>
              <Check className="h-7 w-7 text-white" />
            </div>
            <h2 className="text-lg font-bold text-foreground mb-1">
              {isCancelled ? "Appointment Cancelled" : "Appointment Rescheduled"}
            </h2>
            {!isCancelled && (
              <p className="text-sm text-muted-foreground">
                Your new time: {format(new Date(apt.start_time), "EEEE, MMMM d, yyyy")} at {format(new Date(apt.start_time), "h:mm a")}
              </p>
            )}
          </div>
        )}

        {/* Details view */}
        {view === "details" && (
          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Booked for</p>
              <p className="text-sm font-semibold text-foreground">{apt.guest_name}</p>
              <p className="text-xs text-muted-foreground">{apt.guest_email}</p>
            </div>

            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Date & Time</p>
              <p className="text-sm font-semibold text-foreground">
                {format(new Date(apt.start_time), "EEEE, MMMM d, yyyy")}
              </p>
              <p className="text-xs text-muted-foreground">
                {format(new Date(apt.start_time), "h:mm a")} – {format(new Date(apt.end_time), "h:mm a")} · {page.duration_minutes} min
              </p>
            </div>

            {isCancelled && (
              <div className="rounded-lg bg-destructive/10 p-3 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-destructive shrink-0" />
                <p className="text-xs text-destructive font-medium">This appointment has been cancelled.</p>
              </div>
            )}

            {!isCancelled && (
              <div className="flex gap-2 pt-2">
                <Button className="flex-1" style={{ backgroundColor: themeColor }} onClick={() => setView("reschedule")}>
                  Reschedule
                </Button>
                <Button variant="outline" className="flex-1 text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => setView("cancel")}>
                  Cancel
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Reschedule view */}
        {view === "reschedule" && (
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <Button variant="ghost" size="sm" onClick={() => { setView("details"); setSelectedDate(null); setSelectedTime(null); }}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <h2 className="text-sm font-semibold text-foreground">Pick a new time</h2>
            </div>

            {renderCalendar()}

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
                        onClick={() => setSelectedTime(slot.time)}
                        className="rounded-lg border border-border px-3 py-2.5 text-sm font-medium text-foreground hover:border-transparent transition-colors"
                        style={selectedTime === slot.time ? { backgroundColor: themeColor, color: "white", borderColor: "transparent" } : undefined}
                      >
                        {slot.time}
                      </button>
                    ))}
                  </div>
                )}

                {selectedTime && (
                  <Button
                    className="w-full mt-4"
                    style={{ backgroundColor: themeColor }}
                    onClick={handleReschedule}
                    disabled={submitting}
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm New Time"}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Cancel view */}
        {view === "cancel" && (
          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setView("details")}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <h2 className="text-sm font-semibold text-foreground">Cancel Appointment</h2>
            </div>

            <div className="rounded-lg bg-destructive/10 p-3">
              <p className="text-xs text-destructive font-medium">
                Are you sure you want to cancel your appointment on {format(new Date(apt.start_time), "MMMM d")} at {format(new Date(apt.start_time), "h:mm a")}?
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Reason (optional)</Label>
              <Textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Let us know why you're cancelling..."
                rows={2}
              />
            </div>

            <Button
              variant="destructive"
              className="w-full"
              onClick={handleCancel}
              disabled={submitting}
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm Cancellation"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ManageAppointment;
