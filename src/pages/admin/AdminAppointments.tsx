import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Copy, ExternalLink, Clock, Calendar, Settings2, Trash2, Code2, Loader2, Video, UserPlus, LayoutGrid } from "lucide-react";
import AppointmentsCalendarView from "@/components/admin/AppointmentsCalendarView";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { format, parseISO, isFuture, isPast, addDays, addMinutes } from "date-fns";
import { Separator } from "@/components/ui/separator";

interface BookingPage {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  duration_minutes: number;
  buffer_minutes: number;
  min_notice_hours: number;
  max_advance_days: number;
  is_active: boolean;
  color: string;
  meeting_type: string;
  user_id: string;
  created_at: string;
}

interface Appointment {
  id: string;
  guest_name: string;
  guest_email: string;
  guest_phone: string | null;
  start_time: string;
  end_time: string;
  status: string;
  intake_responses: any;
  notes: string | null;
  booking_page_id: string;
  manage_token: string;
  meeting_link: string | null;
}

interface AvailabilityRow {
  id?: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_available: boolean;
}

interface IntakeField {
  id?: string;
  field_name: string;
  field_type: string;
  is_required: boolean;
  field_options: any;
  sort_order: number;
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

interface ExternalCalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  all_day: boolean;
  provider: string;
  calendar_email: string | null;
}

const AdminAppointments = () => {
  const { orgId } = useOrgId();
  const { user } = useAuth();
  const [tab, setTab] = useState("calendar");
  const [pages, setPages] = useState<BookingPage[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [editPage, setEditPage] = useState<BookingPage | null>(null);
  const [showEmbed, setShowEmbed] = useState<BookingPage | null>(null);
  const [externalEvents, setExternalEvents] = useState<ExternalCalendarEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  // Create/edit form state
  const [formTitle, setFormTitle] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formDuration, setFormDuration] = useState(30);
  const [formBuffer, setFormBuffer] = useState(0);
  const [formNotice, setFormNotice] = useState(1);
  const [formAdvance, setFormAdvance] = useState(60);
  const [formColor, setFormColor] = useState("#7c3aed");
  const [formMeetingType, setFormMeetingType] = useState("in_person");
  const [formActive, setFormActive] = useState(true);
  const [availability, setAvailability] = useState<AvailabilityRow[]>([]);
  const [intakeFields, setIntakeFields] = useState<IntakeField[]>([]);
  const [saving, setSaving] = useState(false);

  // Manual booking state
  const [showBook, setShowBook] = useState(false);
  const [bookPageId, setBookPageId] = useState("");
  const [bookName, setBookName] = useState("");
  const [bookEmail, setBookEmail] = useState("");
  const [bookPhone, setBookPhone] = useState("");
  const [bookDate, setBookDate] = useState("");
  const [bookStartTime, setBookStartTime] = useState("09:00");
  const [bookNotes, setBookNotes] = useState("");
  const [bookSaving, setBookSaving] = useState(false);
  const [contactSearch, setContactSearch] = useState("");
  const [contactResults, setContactResults] = useState<{ id: string; first_name: string; last_name: string | null; email: string | null; phone: string | null }[]>([]);

  const fetchPages = useCallback(async () => {
    if (!orgId) return;
    const { data } = await supabase
      .from("booking_pages")
      .select("*")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false });
    setPages((data as any[]) || []);
  }, [orgId]);

  const fetchAppointments = useCallback(async () => {
    if (!orgId) return;
    const { data } = await supabase
      .from("appointments")
      .select("*")
      .eq("org_id", orgId)
      .order("start_time", { ascending: false })
      .limit(200);
    setAppointments((data as any[]) || []);
  }, [orgId]);

  const fetchExternalEvents = useCallback(async () => {
    if (!user) return;
    setLoadingEvents(true);
    try {
      const now = new Date();
      const { data, error } = await supabase.functions.invoke("calendar-events", {
        body: {
          time_min: addDays(now, -30).toISOString(),
          time_max: addDays(now, 60).toISOString(),
        },
      });
      if (!error && data?.events) {
        setExternalEvents(data.events);
      }
    } catch (e) {
      console.warn("Could not fetch calendar events:", e);
    } finally {
      setLoadingEvents(false);
    }
  }, [user]);

  useEffect(() => {
    if (!orgId) return;
    Promise.all([fetchPages(), fetchAppointments(), fetchExternalEvents()]).then(() => setLoading(false));
  }, [orgId, fetchPages, fetchAppointments, fetchExternalEvents]);

  const openCreate = () => {
    setEditPage(null);
    setFormTitle("Meeting");
    setFormSlug("");
    setFormDesc("");
    setFormDuration(30);
    setFormBuffer(0);
    setFormNotice(1);
    setFormAdvance(60);
    setFormColor("#7c3aed");
    setFormMeetingType("in_person");
    setFormActive(true);
    setAvailability(
      DAY_NAMES.map((_, i) => ({
        day_of_week: i,
        start_time: "09:00",
        end_time: "17:00",
        is_available: i >= 1 && i <= 5,
      }))
    );
    setIntakeFields([]);
    setShowCreate(true);
  };

  const openEdit = async (page: BookingPage) => {
    setEditPage(page);
    setFormTitle(page.title);
    setFormSlug(page.slug);
    setFormDesc(page.description || "");
    setFormDuration(page.duration_minutes);
    setFormBuffer(page.buffer_minutes);
    setFormNotice(page.min_notice_hours);
    setFormAdvance(page.max_advance_days);
    setFormColor(page.color);
    setFormMeetingType(page.meeting_type || "in_person");
    setFormActive(page.is_active);

    const { data: avail } = await supabase
      .from("availability_schedules")
      .select("*")
      .eq("booking_page_id", page.id)
      .order("day_of_week");

    if (avail && avail.length > 0) {
      setAvailability(
        DAY_NAMES.map((_, i) => {
          const row = avail.find((a: any) => a.day_of_week === i);
          return row
            ? { id: row.id, day_of_week: i, start_time: row.start_time?.slice(0, 5), end_time: row.end_time?.slice(0, 5), is_available: row.is_available }
            : { day_of_week: i, start_time: "09:00", end_time: "17:00", is_available: false };
        })
      );
    } else {
      setAvailability(DAY_NAMES.map((_, i) => ({ day_of_week: i, start_time: "09:00", end_time: "17:00", is_available: i >= 1 && i <= 5 })));
    }

    const { data: fields } = await supabase
      .from("appointment_intake_fields")
      .select("*")
      .eq("booking_page_id", page.id)
      .order("sort_order");
    setIntakeFields((fields as any[]) || []);
    setShowCreate(true);
  };

  const generateSlug = (title: string) =>
    title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  const handleSave = async () => {
    if (!orgId || !user) return;
    setSaving(true);
    const slug = formSlug || generateSlug(formTitle);

    try {
      let pageId: string;

      if (editPage) {
        const { error } = await supabase
          .from("booking_pages")
          .update({
            title: formTitle,
            slug,
            description: formDesc || null,
            duration_minutes: formDuration,
            buffer_minutes: formBuffer,
            min_notice_hours: formNotice,
            max_advance_days: formAdvance,
            color: formColor,
            meeting_type: formMeetingType,
            is_active: formActive,
          })
          .eq("id", editPage.id);
        if (error) throw error;
        pageId = editPage.id;
      } else {
        const { data, error } = await supabase
          .from("booking_pages")
          .insert({
            org_id: orgId,
            user_id: user.id,
            title: formTitle,
            slug,
            description: formDesc || null,
            duration_minutes: formDuration,
            buffer_minutes: formBuffer,
            min_notice_hours: formNotice,
            max_advance_days: formAdvance,
            color: formColor,
            meeting_type: formMeetingType,
            is_active: formActive,
          })
          .select("id")
          .single();
        if (error) throw error;
        pageId = data.id;
      }

      // Save availability
      if (editPage) {
        await supabase.from("availability_schedules").delete().eq("booking_page_id", pageId);
      }
      const availRows = availability.map((a) => ({
        booking_page_id: pageId,
        day_of_week: a.day_of_week,
        start_time: a.start_time,
        end_time: a.end_time,
        is_available: a.is_available,
      }));
      await supabase.from("availability_schedules").insert(availRows);

      // Save intake fields
      if (editPage) {
        await supabase.from("appointment_intake_fields").delete().eq("booking_page_id", pageId);
      }
      if (intakeFields.length > 0) {
        const fieldRows = intakeFields.map((f, i) => ({
          booking_page_id: pageId,
          field_name: f.field_name,
          field_type: f.field_type,
          is_required: f.is_required,
          field_options: f.field_options,
          sort_order: i,
        }));
        await supabase.from("appointment_intake_fields").insert(fieldRows);
      }

      toast.success(editPage ? "Booking page updated" : "Booking page created");
      setShowCreate(false);
      fetchPages();
    } catch (err: any) {
      toast.error(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const deletePage = async (id: string) => {
    if (!confirm("Delete this booking page? This cannot be undone.")) return;
    await supabase.from("booking_pages").delete().eq("id", id);
    toast.success("Booking page deleted");
    fetchPages();
  };

  const cancelAppointment = async (id: string) => {
    await supabase
      .from("appointments")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("id", id);
    toast.success("Appointment cancelled");
    fetchAppointments();
  };

  const searchContacts = async (term: string) => {
    setContactSearch(term);
    if (!term || term.length < 2 || !orgId) {
      setContactResults([]);
      return;
    }
    const { data } = await supabase
      .from("clients")
      .select("id, first_name, last_name, email, phone")
      .eq("org_id", orgId)
      .or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%,email.ilike.%${term}%`)
      .limit(8);
    setContactResults(data || []);
  };

  const selectContact = (c: { first_name: string; last_name: string | null; email: string | null; phone: string | null }) => {
    setBookName(`${c.first_name}${c.last_name ? " " + c.last_name : ""}`);
    setBookEmail(c.email || "");
    setBookPhone(c.phone || "");
    setContactSearch("");
    setContactResults([]);
  };

  const handleManualBook = async () => {
    if (!orgId || !user || !bookPageId || !bookName || !bookEmail || !bookDate || !bookStartTime) {
      toast.error("Please fill in all required fields");
      return;
    }
    const selectedPage = pages.find((p) => p.id === bookPageId);
    if (!selectedPage) return;

    setBookSaving(true);
    try {
      const startDt = new Date(`${bookDate}T${bookStartTime}:00`);
      const endDt = addMinutes(startDt, selectedPage.duration_minutes);

      // Find or create contact
      let clientId: string | null = null;
      const { data: existing } = await supabase
        .from("clients")
        .select("id")
        .eq("org_id", orgId)
        .eq("email", bookEmail.toLowerCase().trim())
        .limit(1)
        .maybeSingle();

      if (existing) {
        clientId = existing.id;
      } else {
        const nameParts = bookName.trim().split(/\s+/);
        const { data: created } = await supabase
          .from("clients")
          .insert({
            org_id: orgId,
            first_name: nameParts[0],
            last_name: nameParts.length > 1 ? nameParts.slice(1).join(" ") : null,
            email: bookEmail.toLowerCase().trim(),
            phone: bookPhone || null,
            client_type: "lead",
            source: "Manual Booking",
          })
          .select("id")
          .single();
        if (created) clientId = created.id;
      }

      const { data: aptData, error } = await supabase.from("appointments").insert({
        org_id: orgId,
        booking_page_id: bookPageId,
        host_user_id: user.id,
        guest_name: bookName,
        guest_email: bookEmail,
        guest_phone: bookPhone || null,
        start_time: startDt.toISOString(),
        end_time: endDt.toISOString(),
        status: "confirmed",
        client_id: clientId,
        notes: bookNotes || null,
      }).select("id").single();

      if (error) throw error;

      // Send calendar invite via host's connected Google Calendar.
      if (aptData) {
        try {
          const { data: meetData, error: meetErr } = await supabase.functions.invoke("create-meet-link", {
            body: {
              appointment_id: aptData.id,
              summary: `${selectedPage.title} — ${bookName}`,
              start_time: startDt.toISOString(),
              end_time: endDt.toISOString(),
              guest_email: bookEmail,
              create_meet: selectedPage.meeting_type === "google_meet",
            },
          });
          if (meetErr) {
            toast.info("Appointment booked, but calendar invite could not be sent.");
          } else if (meetData?.meeting_link) {
            toast.success("Google Meet link created and invite sent!");
          } else if (meetData?.invite_sent) {
            toast.success("Calendar invite sent to guest!");
          }
        } catch {
          toast.info("Appointment booked, but calendar invite could not be sent.");
        }
      }

      toast.success("Appointment booked!");
      setShowBook(false);
      setBookName("");
      setBookEmail("");
      setBookPhone("");
      setBookDate("");
      setBookStartTime("09:00");
      setBookNotes("");
      setBookPageId("");
      fetchAppointments();
    } catch (err: any) {
      toast.error(err.message || "Failed to book appointment");
    } finally {
      setBookSaving(false);
    }
  };

  const bookingUrl = (page: BookingPage) => {
    const base = window.location.origin;
    return `${base}/schedule/${page.slug}`;
  };

  const embedCode = (page: BookingPage) => {
    const url = bookingUrl(page);
    return `<iframe src="${url}?embed=true" width="100%" height="700" frameborder="0" style="border:none;border-radius:12px;"></iframe>`;
  };

  if (loading) {
    return (
      <div>
        <AdminPageHeader title="Your Appointments List" icon={Calendar} subtitle="Manage your scheduling pages and bookings." />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-20 rounded-lg bg-muted animate-pulse" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-1rem)]">
      <Tabs value={tab} onValueChange={setTab} className="flex flex-col flex-1 min-h-0">
        <AdminPageHeader
          title="Your Appointments List"
          icon={Calendar}
          className="py-3"
          tabs={
            <TabsList className="ml-2">
              <TabsTrigger value="calendar" className="gap-1.5"><LayoutGrid className="h-3.5 w-3.5" />Calendar</TabsTrigger>
              <TabsTrigger value="upcoming" className="gap-1.5"><Calendar className="h-3.5 w-3.5" />Upcoming</TabsTrigger>
              <TabsTrigger value="past" className="gap-1.5"><Clock className="h-3.5 w-3.5" />Past</TabsTrigger>
              <TabsTrigger value="pages" className="gap-1.5"><Settings2 className="h-3.5 w-3.5" /><span className="hidden sm:inline">Booking </span>Pages</TabsTrigger>
            </TabsList>
          }
        >
          {tab === "pages" && (
            <Button onClick={openCreate} size="sm" className="gap-1.5">
              <Plus className="h-4 w-4" /><span className="hidden sm:inline">New Booking Page</span>
            </Button>
          )}
          {(tab === "upcoming" || tab === "past" || tab === "calendar") && pages.length > 0 && (
            <Button onClick={() => setShowBook(true)} size="sm" className="gap-1.5">
              <UserPlus className="h-4 w-4" />Book
            </Button>
          )}
        </AdminPageHeader>


        <TabsContent value="pages">
          {pages.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <Clock className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p className="text-sm font-medium">No booking pages yet</p>
              <p className="text-xs mt-1">Create a scheduling page so clients can book time with you.</p>
              <Button onClick={openCreate} size="sm" className="mt-4 gap-1.5"><Plus className="h-4 w-4" />Create First Page</Button>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {pages.map((page) => (
                <div key={page.id} className="rounded-xl border border-border bg-card p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="h-3 w-3 rounded-full" style={{ backgroundColor: page.color }} />
                      <div>
                        <p className="text-sm font-semibold text-foreground">{page.title}</p>
                        <p className="text-xs text-muted-foreground">{page.duration_minutes} min · {({ in_person: "In Person", teams: "Teams", google_meet: "Google Meet", zoom: "Zoom" } as Record<string, string>)[page.meeting_type] || "In Person"}{page.buffer_minutes > 0 ? ` · ${page.buffer_minutes} min buffer` : ""}</p>
                      </div>
                    </div>
                    <Badge variant={page.is_active ? "default" : "secondary"} className="text-[10px]">
                      {page.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  {page.description && <p className="text-xs text-muted-foreground line-clamp-2">{page.description}</p>}
                  <div className="flex items-center gap-2 flex-wrap mt-auto">
                    <Button variant="outline" size="sm" className="gap-1 text-xs h-7" onClick={() => openEdit(page)}>
                      <Settings2 className="h-3 w-3" />Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1 text-xs h-7"
                      onClick={() => { navigator.clipboard.writeText(bookingUrl(page)); toast.success("Link copied!"); }}
                    >
                      <Copy className="h-3 w-3" />Copy Link
                    </Button>
                    <Button variant="outline" size="sm" className="gap-1 text-xs h-7" onClick={() => setShowEmbed(page)}>
                      <Code2 className="h-3 w-3" />Embed
                    </Button>
                    <Button variant="outline" size="sm" className="gap-1 text-xs h-7" asChild>
                      <a href={bookingUrl(page)} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="h-3 w-3" />Preview
                      </a>
                    </Button>
                    <Button variant="ghost" size="sm" className="h-7 text-xs text-destructive ml-auto" onClick={() => deletePage(page.id)}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="calendar" className="flex-1 min-h-0 flex flex-col mt-0 pb-3 pt-1 data-[state=inactive]:hidden">
          {loadingEvents && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
              <Loader2 className="h-3 w-3 animate-spin" /> Syncing calendar events…
            </div>
          )}
          <div className="flex-1 min-h-0">
            <AppointmentsCalendarView
              appointments={appointments}
              pages={pages}
              externalEvents={externalEvents}
            />
          </div>
        </TabsContent>


        <TabsContent value="upcoming">
          {loadingEvents && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
              <Loader2 className="h-3 w-3 animate-spin" /> Syncing calendar events…
            </div>
          )}
          <AppointmentList
            items={appointments.filter((a) => a.status !== "cancelled" && isFuture(parseISO(a.start_time)))}
            pages={pages}
            onCancel={cancelAppointment}
            onUpdate={(id, updates) => {
              setAppointments((prev) => prev.map((a) => a.id === id ? { ...a, ...updates } : a));
            }}
            emptyText="No upcoming appointments"
            externalEvents={externalEvents.filter((e) => isFuture(new Date(e.start)))}
          />
        </TabsContent>

        <TabsContent value="past">
          <AppointmentList
            items={appointments.filter((a) => a.status === "cancelled" || isPast(parseISO(a.start_time)))}
            pages={pages}
            onUpdate={(id, updates) => {
              setAppointments((prev) => prev.map((a) => a.id === id ? { ...a, ...updates } : a));
            }}
            emptyText="No past appointments"
            externalEvents={externalEvents.filter((e) => isPast(new Date(e.end)))}
          />
        </TabsContent>
      </Tabs>

      {/* Create/Edit Dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editPage ? "Edit Booking Page" : "New Booking Page"}</DialogTitle>
            <DialogDescription>Configure your scheduling page settings, availability, and intake questions.</DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            {/* Basic Info */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Title</Label>
                <Input value={formTitle} onChange={(e) => { setFormTitle(e.target.value); if (!editPage) setFormSlug(generateSlug(e.target.value)); }} placeholder="e.g. Discovery Call" />
              </div>
              <div className="space-y-1.5">
                <Label>URL Slug</Label>
                <Input value={formSlug} onChange={(e) => setFormSlug(e.target.value)} placeholder="discovery-call" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Description (optional)</Label>
              <Textarea value={formDesc} onChange={(e) => setFormDesc(e.target.value)} placeholder="Let's chat about your upcoming event..." rows={2} />
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label>Duration</Label>
                <Select value={String(formDuration)} onValueChange={(v) => setFormDuration(Number(v))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[15, 30, 45, 60, 90, 120].map((m) => <SelectItem key={m} value={String(m)}>{m} min</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Buffer</Label>
                <Select value={String(formBuffer)} onValueChange={(v) => setFormBuffer(Number(v))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[0, 5, 10, 15, 30].map((m) => <SelectItem key={m} value={String(m)}>{m} min</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Min Notice</Label>
                <Select value={String(formNotice)} onValueChange={(v) => setFormNotice(Number(v))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[1, 2, 4, 8, 12, 24, 48].map((h) => <SelectItem key={h} value={String(h)}>{h}h</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Max Advance</Label>
                <Select value={String(formAdvance)} onValueChange={(v) => setFormAdvance(Number(v))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[7, 14, 30, 60, 90, 180, 365].map((d) => <SelectItem key={d} value={String(d)}>{d} days</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Meeting Type</Label>
                <Select value={formMeetingType} onValueChange={setFormMeetingType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="in_person">In Person</SelectItem>
                    <SelectItem value="teams">Microsoft Teams</SelectItem>
                    <SelectItem value="google_meet">Google Meet</SelectItem>
                    <SelectItem value="zoom">Zoom</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <Label>Color</Label>
                  <input type="color" value={formColor} onChange={(e) => setFormColor(e.target.value)} className="w-8 h-8 rounded border-0 cursor-pointer" />
                </div>
                <div className="flex items-center gap-2 ml-auto">
                  <Label>Active</Label>
                  <Switch checked={formActive} onCheckedChange={setFormActive} />
                </div>
              </div>
            </div>

            <Separator />

            {/* Weekly Availability */}
            <div>
              <Label className="text-sm font-semibold">Weekly Availability</Label>
              <div className="mt-2 space-y-2">
                {availability.map((a, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <Switch
                      checked={a.is_available}
                      onCheckedChange={(v) => {
                        const next = [...availability];
                        next[i] = { ...next[i], is_available: v };
                        setAvailability(next);
                      }}
                    />
                    <span className="text-xs w-20 font-medium">{DAY_NAMES[i]}</span>
                    {a.is_available ? (
                      <>
                        <Input
                          type="time"
                          value={a.start_time}
                          onChange={(e) => {
                            const next = [...availability];
                            next[i] = { ...next[i], start_time: e.target.value };
                            setAvailability(next);
                          }}
                          className="w-28 h-8 text-xs"
                        />
                        <span className="text-xs text-muted-foreground">to</span>
                        <Input
                          type="time"
                          value={a.end_time}
                          onChange={(e) => {
                            const next = [...availability];
                            next[i] = { ...next[i], end_time: e.target.value };
                            setAvailability(next);
                          }}
                          className="w-28 h-8 text-xs"
                        />
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground">Unavailable</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <Separator />

            {/* Custom Intake Fields */}
            <div>
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold">Custom Intake Questions</Label>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs gap-1"
                  onClick={() => setIntakeFields([...intakeFields, { field_name: "", field_type: "text", is_required: false, field_options: null, sort_order: intakeFields.length }])}
                >
                  <Plus className="h-3 w-3" />Add Field
                </Button>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">Name, email, and phone are always collected.</p>
              {intakeFields.length > 0 && (
                <div className="mt-2 space-y-2">
                  {intakeFields.map((f, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input
                        value={f.field_name}
                        onChange={(e) => {
                          const next = [...intakeFields];
                          next[i] = { ...next[i], field_name: e.target.value };
                          setIntakeFields(next);
                        }}
                        placeholder="Question label"
                        className="h-8 text-xs flex-1"
                      />
                      <Select
                        value={f.field_type}
                        onValueChange={(v) => {
                          const next = [...intakeFields];
                          next[i] = { ...next[i], field_type: v };
                          setIntakeFields(next);
                        }}
                      >
                        <SelectTrigger className="w-24 h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="text">Text</SelectItem>
                          <SelectItem value="textarea">Long Text</SelectItem>
                          <SelectItem value="select">Dropdown</SelectItem>
                        </SelectContent>
                      </Select>
                      <div className="flex items-center gap-1">
                        <Switch
                          checked={f.is_required}
                          onCheckedChange={(v) => {
                            const next = [...intakeFields];
                            next[i] = { ...next[i], is_required: v };
                            setIntakeFields(next);
                          }}
                        />
                        <span className="text-[10px] text-muted-foreground">Req</span>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-destructive"
                        onClick={() => setIntakeFields(intakeFields.filter((_, j) => j !== i))}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving || !formTitle.trim()}>
              {saving ? "Saving..." : editPage ? "Update" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Embed Dialog */}
      <Dialog open={!!showEmbed} onOpenChange={() => setShowEmbed(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Embed Booking Widget</DialogTitle>
            <DialogDescription>Copy the code below and paste it into your website.</DialogDescription>
          </DialogHeader>
          {showEmbed && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>Direct Link</Label>
                <div className="flex gap-2">
                  <Input readOnly value={bookingUrl(showEmbed)} className="text-xs" />
                  <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(bookingUrl(showEmbed)); toast.success("Copied!"); }}>
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Embed Code</Label>
                <Textarea readOnly value={embedCode(showEmbed)} rows={3} className="text-xs font-mono" />
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => { navigator.clipboard.writeText(embedCode(showEmbed)); toast.success("Embed code copied!"); }}>
                  <Copy className="h-3.5 w-3.5" />Copy Code
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Manual Booking Dialog */}
      <Dialog open={showBook} onOpenChange={setShowBook}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Book Appointment</DialogTitle>
            <DialogDescription>Manually book a contact into a booking page.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Booking Page *</Label>
              <Select value={bookPageId} onValueChange={setBookPageId}>
                <SelectTrigger><SelectValue placeholder="Select a booking page" /></SelectTrigger>
                <SelectContent>
                  {pages.filter((p) => p.is_active).map((p) => (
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

            <div className="space-y-1.5">
              <Label className="text-xs">Search Contact</Label>
              <Input
                value={contactSearch}
                onChange={(e) => searchContacts(e.target.value)}
                placeholder="Type name or email to search..."
              />
              {contactResults.length > 0 && (
                <div className="border rounded-md max-h-32 overflow-y-auto">
                  {contactResults.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => selectContact(c)}
                      className="w-full text-left px-3 py-2 hover:bg-muted/50 text-sm border-b last:border-b-0"
                    >
                      <span className="font-medium">{c.first_name}{c.last_name ? ` ${c.last_name}` : ""}</span>
                      {c.email && <span className="text-muted-foreground ml-2 text-xs">{c.email}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Name *</Label>
                <Input value={bookName} onChange={(e) => setBookName(e.target.value)} placeholder="Guest name" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Email *</Label>
                <Input type="email" value={bookEmail} onChange={(e) => setBookEmail(e.target.value)} placeholder="email@example.com" />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Phone (optional)</Label>
              <Input value={bookPhone} onChange={(e) => setBookPhone(e.target.value)} placeholder="+1 555-0123" />
            </div>

            <div className="grid gap-3 grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Date *</Label>
                <Input type="date" value={bookDate} onChange={(e) => setBookDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Start Time *</Label>
                <Input type="time" value={bookStartTime} onChange={(e) => setBookStartTime(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Notes (optional)</Label>
              <Textarea value={bookNotes} onChange={(e) => setBookNotes(e.target.value)} rows={2} placeholder="Internal notes..." />
            </div>

            {bookPageId && pages.find((p) => p.id === bookPageId)?.meeting_type === "google_meet" && (
              <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-md">
                <Video className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">A Google Meet link will be auto-generated</span>
              </div>
            )}

            <DialogFooter>
              <Button onClick={handleManualBook} disabled={bookSaving}>
                {bookSaving ? "Booking..." : "Book Appointment"}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

/* Appointment list sub-component */
const AppointmentList = ({ items, pages, onCancel, onUpdate, emptyText, externalEvents = [] }: {
  items: Appointment[];
  pages: BookingPage[];
  onCancel?: (id: string) => void;
  onUpdate?: (id: string, updates: Partial<Appointment>) => void;
  emptyText: string;
  externalEvents?: ExternalCalendarEvent[];
}) => {
  const [editApt, setEditApt] = useState<Appointment | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editStartTime, setEditStartTime] = useState("");
  const [editEndTime, setEditEndTime] = useState("");
  const [saving, setSaving] = useState(false);
  const [viewEvent, setViewEvent] = useState<ExternalCalendarEvent | null>(null);

  const openEdit = (apt: Appointment) => {
    setEditApt(apt);
    setEditNotes(apt.notes || "");
    const startDt = parseISO(apt.start_time);
    const endDt = parseISO(apt.end_time);
    setEditDate(format(startDt, "yyyy-MM-dd"));
    setEditStartTime(format(startDt, "HH:mm"));
    setEditEndTime(format(endDt, "HH:mm"));
  };

  const handleSaveEdit = async () => {
    if (!editApt) return;
    setSaving(true);
    const newStart = new Date(`${editDate}T${editStartTime}:00`).toISOString();
    const newEnd = new Date(`${editDate}T${editEndTime}:00`).toISOString();
    const { error } = await supabase
      .from("appointments")
      .update({
        start_time: newStart,
        end_time: newEnd,
        notes: editNotes || null,
      })
      .eq("id", editApt.id);
    setSaving(false);
    if (error) {
      toast.error("Failed to update appointment");
      return;
    }
    toast.success("Appointment updated");
    onUpdate?.(editApt.id, { start_time: newStart, end_time: newEnd, notes: editNotes || null });
    setEditApt(null);
  };

  const manageUrl = (apt: Appointment) =>
    `${window.location.origin}/appointment/manage/${apt.manage_token}`;

  // Merge appointments and external events into a unified sorted list
  type UnifiedItem = { type: "appointment"; data: Appointment } | { type: "external"; data: ExternalCalendarEvent };

  const unified: UnifiedItem[] = [
    ...items.map((a) => ({ type: "appointment" as const, data: a })),
    ...externalEvents.map((e) => ({ type: "external" as const, data: e })),
  ].sort((a, b) => {
    const aTime = a.type === "appointment" ? new Date(a.data.start_time).getTime() : new Date(a.data.start).getTime();
    const bTime = b.type === "appointment" ? new Date(b.data.start_time).getTime() : new Date(b.data.start).getTime();
    return aTime - bTime;
  });

  if (unified.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <Calendar className="h-10 w-10 mx-auto mb-2 opacity-30" />
        <p className="text-sm">{emptyText}</p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-2">
        {unified.map((item) => {
          if (item.type === "appointment") {
            const apt = item.data;
            const page = pages.find((p) => p.id === apt.booking_page_id);
            return (
              <div
                key={apt.id}
                className="rounded-lg border border-border bg-card p-3.5 flex items-center gap-3 cursor-pointer hover:bg-muted/30 transition-colors"
                onClick={() => openEdit(apt)}
              >
                <div className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: page?.color || "#7c3aed" }} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-foreground truncate">{apt.guest_name}</p>
                    <Badge variant={apt.status === "cancelled" ? "destructive" : "default"} className="text-[10px] shrink-0">
                      {apt.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {format(parseISO(apt.start_time), "MMM d, yyyy · h:mm a")} – {format(parseISO(apt.end_time), "h:mm a")}
                    {page ? ` · ${page.title}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">{apt.guest_email}{apt.guest_phone ? ` · ${apt.guest_phone}` : ""}</p>
                </div>
                {onCancel && apt.status !== "cancelled" && isFuture(parseISO(apt.start_time)) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs text-destructive"
                    onClick={(e) => { e.stopPropagation(); onCancel(apt.id); }}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            );
          } else {
            const evt = item.data;
            return (
              <div key={`ext-${evt.id}`} className="rounded-lg border border-dashed border-border bg-muted/30 p-3.5 flex items-center gap-3 cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => setViewEvent(evt)}>
                <div className="h-2.5 w-2.5 rounded-full shrink-0 bg-muted-foreground/40" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-foreground truncate">{evt.title}</p>
                    <Badge variant="outline" className="text-[10px] shrink-0 capitalize gap-1">
                      {evt.provider === "google" ? (
                        <svg viewBox="0 0 24 24" className="h-2.5 w-2.5" fill="none"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                      ) : (
                        <svg viewBox="0 0 24 24" className="h-2.5 w-2.5" fill="none"><path d="M1 1h10.5v10.5H1V1z" fill="#F25022"/><path d="M12.5 1H23v10.5H12.5V1z" fill="#7FBA00"/><path d="M1 12.5h10.5V23H1V12.5z" fill="#00A4EF"/><path d="M12.5 12.5H23V23H12.5V12.5z" fill="#FFB900"/></svg>
                      )}
                      {evt.provider === "google" ? "Google" : "Outlook"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {evt.all_day
                      ? format(new Date(evt.start), "MMM d, yyyy") + " · All day"
                      : format(new Date(evt.start), "MMM d, yyyy · h:mm a") + " – " + format(new Date(evt.end), "h:mm a")}
                    {evt.calendar_email ? ` · ${evt.calendar_email}` : ""}
                  </p>
                </div>
              </div>
            );
          }
        })}
      </div>

      {/* Edit Appointment Dialog */}
      <Dialog open={!!editApt} onOpenChange={(open) => !open && setEditApt(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Appointment</DialogTitle>
            <DialogDescription>Update the date, time, or notes for this appointment.</DialogDescription>
          </DialogHeader>
          {editApt && (
            <div className="space-y-4">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Guest</p>
                <p className="text-sm font-medium">{editApt.guest_name}</p>
                <p className="text-xs text-muted-foreground">{editApt.guest_email}{editApt.guest_phone ? ` · ${editApt.guest_phone}` : ""}</p>
              </div>

              {editApt.status !== "cancelled" && (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Date</Label>
                      <Input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Start</Label>
                      <Input type="time" value={editStartTime} onChange={(e) => setEditStartTime(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">End</Label>
                      <Input type="time" value={editEndTime} onChange={(e) => setEditEndTime(e.target.value)} />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Notes</Label>
                    <Textarea value={editNotes} onChange={(e) => setEditNotes(e.target.value)} rows={2} placeholder="Add internal notes..." />
                  </div>
                </>
              )}

              {editApt.intake_responses && Object.keys(editApt.intake_responses).length > 0 && (
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Intake Responses</p>
                  <div className="space-y-1">
                    {Object.entries(editApt.intake_responses).map(([key, val]) => (
                      <p key={key} className="text-xs text-muted-foreground"><span className="font-medium text-foreground">{key}:</span> {String(val)}</p>
                    ))}
                  </div>
                </div>
              )}

              {/* Meeting link */}
              {editApt.meeting_link && (
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Meeting Link</p>
                  <div className="flex gap-2">
                    <Input readOnly value={editApt.meeting_link} className="text-xs" />
                    <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(editApt.meeting_link!); toast.success("Meeting link copied!"); }}>
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Manage link */}
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Guest Manage Link</p>
                <div className="flex gap-2">
                  <Input readOnly value={manageUrl(editApt)} className="text-xs" />
                  <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(manageUrl(editApt)); toast.success("Link copied!"); }}>
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <p className="text-[10px] text-muted-foreground mt-1">Share this link with the guest so they can reschedule or cancel.</p>
              </div>

              <DialogFooter className="gap-2">
                {editApt.status !== "cancelled" && onCancel && isFuture(parseISO(editApt.start_time)) && (
                  <Button
                    variant="outline"
                    className="text-destructive border-destructive/30 hover:bg-destructive/10"
                    onClick={() => { onCancel(editApt.id); setEditApt(null); }}
                  >
                    Cancel Appointment
                  </Button>
                )}
                {editApt.status !== "cancelled" && (
                  <Button onClick={handleSaveEdit} disabled={saving}>
                    {saving ? "Saving..." : "Save Changes"}
                  </Button>
                )}
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* View External Event Dialog */}
      <Dialog open={!!viewEvent} onOpenChange={(open) => !open && setViewEvent(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Calendar Event</DialogTitle>
            <DialogDescription>This event is synced from your {viewEvent?.provider === "google" ? "Google" : "Outlook"} calendar.</DialogDescription>
          </DialogHeader>
          {viewEvent && (
            <div className="space-y-4">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Event</p>
                <p className="text-sm font-medium">{viewEvent.title}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Date & Time</p>
                <p className="text-sm">
                  {viewEvent.all_day
                    ? format(new Date(viewEvent.start), "EEEE, MMMM d, yyyy") + " · All day"
                    : format(new Date(viewEvent.start), "EEEE, MMMM d, yyyy · h:mm a") + " – " + format(new Date(viewEvent.end), "h:mm a")}
                </p>
              </div>
              {viewEvent.calendar_email && (
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Calendar</p>
                  <p className="text-sm">{viewEvent.calendar_email}</p>
                </div>
              )}
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Source</p>
                <Badge variant="outline" className="capitalize">{viewEvent.provider === "google" ? "Google Calendar" : "Outlook Calendar"}</Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">To edit this event, make changes directly in your {viewEvent.provider === "google" ? "Google" : "Outlook"} calendar.</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default AdminAppointments;
