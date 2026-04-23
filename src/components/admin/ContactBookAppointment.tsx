import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Video, Plus, CalendarCheck, Clock } from "lucide-react";
import { addMinutes, format, addDays, isBefore, isAfter, startOfDay, parse } from "date-fns";

interface BookingPage {
  id: string;
  title: string;
  duration_minutes: number;
  buffer_minutes: number;
  min_notice_hours: number;
  max_advance_days: number;
  is_active: boolean;
  color: string;
  meeting_type: string;
}

interface AvailRow {
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_available: boolean;
}

interface ExistingApt {
  start_time: string;
  end_time: string;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string | null;
  onBooked: () => void;
}

export default function ContactBookAppointment({ open, onOpenChange, clientId, clientName, clientEmail, clientPhone, onBooked }: Props) {
  const { orgId } = useOrgId();
  const { user } = useAuth();

  const [pages, setPages] = useState<BookingPage[]>([]);
  const [pageId, setPageId] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Availability data for selected page
  const [availability, setAvailability] = useState<AvailRow[]>([]);
  const [existingApts, setExistingApts] = useState<ExistingApt[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  useEffect(() => {
    if (!open || !orgId) return;
    supabase
      .from("booking_pages")
      .select("id, title, duration_minutes, buffer_minutes, min_notice_hours, max_advance_days, is_active, color, meeting_type")
      .eq("org_id", orgId)
      .eq("is_active", true)
      .order("title")
      .then(({ data }) => setPages(data || []));
  }, [open, orgId]);

  // Fetch availability + existing appointments when page changes
  useEffect(() => {
    if (!pageId) {
      setAvailability([]);
      setExistingApts([]);
      return;
    }
    setLoadingSlots(true);
    Promise.all([
      supabase
        .from("availability_schedules")
        .select("day_of_week, start_time, end_time, is_available")
        .eq("booking_page_id", pageId),
      supabase
        .from("appointments")
        .select("start_time, end_time")
        .eq("booking_page_id", pageId)
        .eq("status", "confirmed"),
    ]).then(([avRes, apRes]) => {
      setAvailability(avRes.data || []);
      setExistingApts(apRes.data || []);
      setLoadingSlots(false);
    });
  }, [pageId]);

  const selectedPage = pages.find((p) => p.id === pageId);

  // Generate available time slots for the selected date
  const timeSlots = useMemo(() => {
    if (!selectedPage || !date) return [];

    const dateObj = new Date(date + "T00:00:00");
    const dayOfWeek = dateObj.getDay();
    const dayAvail = availability.filter((a) => a.day_of_week === dayOfWeek && a.is_available);
    if (dayAvail.length === 0) return [];

    const slots: { time: string; label: string; conflict: boolean }[] = [];
    const duration = selectedPage.duration_minutes;
    const buffer = selectedPage.buffer_minutes;
    const now = new Date();

    for (const window of dayAvail) {
      const [sh, sm] = window.start_time.split(":").map(Number);
      const [eh, em] = window.end_time.split(":").map(Number);
      let cursor = new Date(dateObj);
      cursor.setHours(sh, sm, 0, 0);
      const windowEnd = new Date(dateObj);
      windowEnd.setHours(eh, em, 0, 0);

      while (cursor < windowEnd) {
        const slotEnd = addMinutes(cursor, duration);
        if (slotEnd > windowEnd) break;

        // Check min notice
        const minNotice = addMinutes(now, (selectedPage.min_notice_hours || 0) * 60);
        if (isBefore(cursor, minNotice)) {
          cursor = addMinutes(cursor, 30);
          continue;
        }

        // Check conflicts with buffer
        const bufferedStart = addMinutes(cursor, -buffer);
        const bufferedEnd = addMinutes(slotEnd, buffer);
        const hasConflict = existingApts.some((apt) => {
          const aS = new Date(apt.start_time);
          const aE = new Date(apt.end_time);
          return isBefore(aS, bufferedEnd) && isAfter(aE, bufferedStart);
        });

        const timeStr = format(cursor, "HH:mm");
        slots.push({
          time: timeStr,
          label: format(cursor, "h:mm a"),
          conflict: hasConflict,
        });

        cursor = addMinutes(cursor, 30);
      }
    }

    return slots;
  }, [selectedPage, date, availability, existingApts]);

  const handleBook = async () => {
    if (!orgId || !user || !pageId || !date || !startTime) {
      toast.error("Please select a booking page, date, and time");
      return;
    }
    if (!selectedPage) return;

    setSaving(true);
    try {
      const startDt = new Date(`${date}T${startTime}:00`);
      const endDt = addMinutes(startDt, selectedPage.duration_minutes);

      const { data: aptData, error } = await supabase.from("appointments").insert({
        org_id: orgId,
        booking_page_id: pageId,
        host_user_id: user.id,
        guest_name: clientName,
        guest_email: clientEmail,
        guest_phone: clientPhone || null,
        start_time: startDt.toISOString(),
        end_time: endDt.toISOString(),
        status: "confirmed",
        client_id: clientId,
        notes: notes || null,
      }).select("id").single();

      if (error) throw error;

      // Send calendar invite via host's connected Google Calendar.
      if (aptData) {
        try {
          const { data: meetData, error: meetErr } = await supabase.functions.invoke("create-meet-link", {
            body: {
              appointment_id: aptData.id,
              summary: `${selectedPage.title} — ${clientName}`,
              start_time: startDt.toISOString(),
              end_time: endDt.toISOString(),
              guest_email: clientEmail,
              create_meet: selectedPage.meeting_type === "google_meet",
            },
          });
          if (meetErr) {
            toast.info("Booked, but calendar invite could not be sent.");
          } else if (meetData?.meeting_link) {
            toast.success("Google Meet link created and invite sent!");
          } else if (meetData?.invite_sent) {
            toast.success("Calendar invite sent!");
          }
        } catch {
          toast.info("Booked, but calendar invite could not be sent.");
        }
      }

      toast.success("Appointment booked!");
      onOpenChange(false);
      setPageId("");
      setDate("");
      setStartTime("");
      setNotes("");
      onBooked();
    } catch (err: any) {
      toast.error(err.message || "Failed to book");
    } finally {
      setSaving(false);
    }
  };

  // Date constraints
  const minDate = format(new Date(), "yyyy-MM-dd");
  const maxDate = selectedPage ? format(addDays(new Date(), selectedPage.max_advance_days), "yyyy-MM-dd") : undefined;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Book Appointment</DialogTitle>
          <DialogDescription>
            Booking for <span className="font-medium">{clientName}</span>
            {clientEmail && <span className="text-muted-foreground"> ({clientEmail})</span>}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Booking Page */}
          <div className="space-y-1.5">
            <Label className="text-xs">Booking Page *</Label>
            <Select value={pageId} onValueChange={(v) => { setPageId(v); setDate(""); setStartTime(""); }}>
              <SelectTrigger><SelectValue placeholder="Select a booking page" /></SelectTrigger>
              <SelectContent>
                {pages.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
                      {p.title} ({p.duration_minutes} min)
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Date */}
          {pageId && (
            <div className="space-y-1.5">
              <Label className="text-xs">Date *</Label>
              <Input
                type="date"
                value={date}
                min={minDate}
                max={maxDate}
                onChange={(e) => { setDate(e.target.value); setStartTime(""); }}
              />
            </div>
          )}

          {/* Time Slots */}
          {pageId && date && (
            <div className="space-y-1.5">
              <Label className="text-xs">Available Times *</Label>
              {loadingSlots ? (
                <div className="text-xs text-muted-foreground py-2">Loading availability...</div>
              ) : timeSlots.length === 0 ? (
                <div className="text-xs text-muted-foreground py-2 bg-muted/50 rounded-md px-3">
                  No available times on this date. Try another day.
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1.5 max-h-44 overflow-y-auto pr-1">
                  {timeSlots.map((slot) => (
                    <button
                      key={slot.time}
                      disabled={slot.conflict}
                      onClick={() => setStartTime(slot.time)}
                      className={`text-xs rounded-md py-1.5 px-2 border transition-colors ${
                        slot.conflict
                          ? "border-destructive/20 bg-destructive/5 text-destructive/40 cursor-not-allowed line-through"
                          : startTime === slot.time
                          ? "border-primary bg-primary/10 text-primary font-medium"
                          : "border-border hover:border-primary/40 hover:bg-muted/50"
                      }`}
                    >
                      {slot.label}
                      {slot.conflict && <span className="block text-[9px]">Booked</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Notes */}
          {pageId && (
            <div className="space-y-1.5">
              <Label className="text-xs">Notes (optional)</Label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Internal notes..." />
            </div>
          )}

          {/* Google Meet indicator */}
          {selectedPage?.meeting_type === "google_meet" && (
            <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-md">
              <Video className="h-4 w-4 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">A Google Meet link will be auto-generated</span>
            </div>
          )}

          <DialogFooter>
            <Button onClick={handleBook} disabled={saving || !startTime}>
              {saving ? "Booking..." : "Book Appointment"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
