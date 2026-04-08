import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Calendar, Clock, Video, MapPin, CalendarSync, Plus } from "lucide-react";
import { format, isPast, isFuture, addDays } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import ContactBookAppointment from "./ContactBookAppointment";

interface Appointment {
  id: string;
  start_time: string;
  end_time: string;
  status: string;
  guest_name: string;
  booking_page: { title: string; meeting_type: string; color: string | null } | null;
}

interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  all_day: boolean;
  provider: string;
  description?: string | null;
  attendee_emails?: string[];
  organizer_email?: string | null;
  calendar_email?: string | null;
}

export default function ContactAppointments({ clientId, clientEmail, clientName }: { clientId: string; clientEmail?: string | null; clientName?: string | null }) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [showBook, setShowBook] = useState(false);
  const navigate = useNavigate();

  const fetchAll = useCallback(async () => {
    if (!clientId) return;
    setLoading(true);

    const fetchAppointments = async () => {
      const { data } = await supabase
        .from("appointments")
        .select("id, start_time, end_time, status, guest_name, booking_pages(title, meeting_type, color)")
        .eq("client_id", clientId)
        .order("start_time", { ascending: false })
        .limit(20);

      setAppointments(
        (data || []).map((a: any) => ({ ...a, booking_page: a.booking_pages ?? null }))
      );
    };

    const fetchCalendarEvents = async () => {
      if (!clientEmail && !clientName) return;
      try {
        const now = new Date();
        const { data } = await supabase.functions.invoke("calendar-events", {
          body: {
            time_min: now.toISOString(),
            time_max: addDays(now, 90).toISOString(),
          },
        });
        if (data?.events) {
          const emailLower = clientEmail?.toLowerCase().trim() || "";
          const emailDomain = emailLower ? emailLower.split("@")[1] : "";
          const nameLower = clientName?.toLowerCase().trim() || "";
          const nameParts = nameLower.split(/\s+/).filter(p => p.length > 2);

          const matched = (data.events as CalendarEvent[]).filter((e) => {
            const allText = [
              e.title,
              e.description,
              e.organizer_email,
              e.calendar_email,
              ...(e.attendee_emails || []),
            ]
              .filter(Boolean)
              .join(" ")
              .toLowerCase();

            if (emailLower && allText.includes(emailLower)) return true;

            if (emailDomain && emailDomain !== "gmail.com" && emailDomain !== "outlook.com" && emailDomain !== "yahoo.com" && emailDomain !== "hotmail.com") {
              const emails = [...(e.attendee_emails || []), e.organizer_email].filter(Boolean);
              if (emails.some(em => em?.toLowerCase().endsWith("@" + emailDomain))) return true;
            }

            if (nameParts.length >= 2 && nameParts.every(part => e.title?.toLowerCase().includes(part))) return true;

            return false;
          });
          setCalendarEvents(matched);
        }
      } catch {
        // Calendar sync not connected — silently skip
      }
    };

    await Promise.all([fetchAppointments(), fetchCalendarEvents()]);
    setLoading(false);
  }, [clientId, clientEmail, clientName]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  if (loading) return null;

  const upcoming = appointments.filter((a) => a.status === "confirmed" && !isPast(new Date(a.start_time)));
  const past = appointments.filter((a) => a.status !== "confirmed" || isPast(new Date(a.start_time)));
  const upcomingCal = calendarEvents.filter((e) => isFuture(new Date(e.start)));
  const pastCal = calendarEvents.filter((e) => !isFuture(new Date(e.start)));

  const totalCount = appointments.length + calendarEvents.length;

  const meetingIcon = (type: string) => {
    if (type === "in_person") return <MapPin className="w-3 h-3" />;
    return <Video className="w-3 h-3" />;
  };

  const statusBadge = (a: Appointment) => {
    if (a.status === "cancelled")
      return <Badge variant="outline" className="text-[10px] border-destructive/30 text-destructive">Cancelled</Badge>;
    if (isPast(new Date(a.start_time)))
      return <Badge variant="outline" className="text-[10px] border-muted-foreground/30 text-muted-foreground">Past</Badge>;
    return <Badge variant="outline" className="text-[10px] border-emerald-500/30 text-emerald-600">Upcoming</Badge>;
  };

  const AppointmentRow = ({ a }: { a: Appointment }) => (
    <button
      onClick={() => navigate("/admin/appointments")}
      className="w-full flex items-center gap-3 py-2 px-3 rounded-lg hover:bg-muted/50 transition-colors text-left group"
    >
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
        style={{ backgroundColor: (a.booking_page?.color || "#6366f1") + "1a" }}
      >
        <Calendar className="w-3.5 h-3.5" style={{ color: a.booking_page?.color || "#6366f1" }} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">{a.booking_page?.title || "Appointment"}</p>
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span>{format(new Date(a.start_time), "MMM d, yyyy · h:mm a")}</span>
          {a.booking_page?.meeting_type && (
            <span className="flex items-center gap-0.5">{meetingIcon(a.booking_page.meeting_type)}</span>
          )}
        </div>
      </div>
      {statusBadge(a)}
    </button>
  );

  const CalendarRow = ({ e }: { e: CalendarEvent }) => {
    let dateStr = "Unknown date";
    try {
      const d = new Date(e.start);
      if (!isNaN(d.getTime())) {
        dateStr = e.all_day
          ? format(d, "MMM d, yyyy")
          : format(d, "MMM d, yyyy · h:mm a");
      }
    } catch { /* guard */ }

    return (
      <div className="w-full flex items-center gap-3 py-2 px-3 rounded-lg text-left border border-dashed border-border/60">
        <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center shrink-0">
          <CalendarSync className="w-3.5 h-3.5 text-muted-foreground" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium truncate">{e.title || "Calendar Event"}</p>
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span>{dateStr}</span>
            <Badge variant="outline" className="text-[9px] px-1.5 py-0">{e.provider}</Badge>
          </div>
        </div>
        <Badge variant="outline" className="text-[10px] border-emerald-500/30 text-emerald-600">Upcoming</Badge>
      </div>
    );
  };

  return (
    <div className="rounded-xl border bg-card p-6 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
            <Clock className="w-3.5 h-3.5 text-primary" />
          </div>
          <div>
            <p className="text-sm font-medium">Appointments</p>
            <p className="text-[11px] text-muted-foreground">{totalCount} total</p>
          </div>
        </div>
        {clientEmail && (
          <Button size="sm" onClick={() => setShowBook(true)} variant="ghost" className="gap-1.5 text-xs">
            <Plus className="w-3.5 h-3.5" /> Book Appointment
          </Button>
        )}
      </div>

      {appointments.length === 0 && calendarEvents.length === 0 ? (
        <p className="text-sm text-muted-foreground">No appointments yet</p>
      ) : (
        <div className="space-y-0.5">
          {upcoming.map((a) => <AppointmentRow key={a.id} a={a} />)}
          {upcomingCal.map((e) => <CalendarRow key={e.id} e={e} />)}
          {past.map((a) => <AppointmentRow key={a.id} a={a} />)}
          {pastCal.map((e) => <CalendarRow key={e.id} e={e} />)}
        </div>
      )}

      {clientEmail && (
        <ContactBookAppointment
          open={showBook}
          onOpenChange={setShowBook}
          clientId={clientId}
          clientName={clientName || ""}
          clientEmail={clientEmail}
          clientPhone={null}
          onBooked={fetchAll}
        />
      )}
    </div>
  );
}
