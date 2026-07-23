import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet-async";
import { Loader2, CheckCircle2, XCircle, Calendar, Clock, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";

interface OrgInfo { id?: string; name?: string; logo_url?: string | null; brand_color?: string | null; }
interface ShiftInfo { title?: string; shift_date?: string; start_time?: string; end_time?: string; location?: string; }
interface StaffInfo { name?: string; }

type Status = "loading" | "confirmed" | "already_confirmed" | "invalid" | "declined" | "unavailable" | "error";

function fmtDate(d?: string) {
  if (!d) return "";
  try { return new Date(d + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }); }
  catch { return d; }
}

const PublicShiftConfirm = () => {
  const { token } = useParams<{ token: string }>();
  const [status, setStatus] = useState<Status>("loading");
  const [org, setOrg] = useState<OrgInfo>({});
  const [shift, setShift] = useState<ShiftInfo>({});
  const [staff, setStaff] = useState<StaffInfo>({});
  const [errMsg, setErrMsg] = useState<string>("");

  useEffect(() => {
    (async () => {
      if (!token) { setStatus("invalid"); return; }
      const { data, error } = await supabase.rpc("confirm_public_shift_claim" as any, { _token: token });
      if (error) { setStatus("error"); setErrMsg(error.message); return; }
      const payload = data as any;
      setOrg(payload?.org || {});
      setShift(payload?.shift || {});
      setStaff(payload?.staff || {});
      const s = payload?.status as Status | undefined;
      setStatus(s || "error");
    })();
  }, [token]);

  const brand = org.brand_color || "#131919";

  const Header = () => (
    <header className="border-b border-border" style={{ backgroundColor: brand }}>
      <div className="max-w-2xl mx-auto px-6 py-8 flex items-center gap-4 text-white">
        {org.logo_url && (
          <img src={org.logo_url} alt={org.name || ""} className="h-12 w-12 rounded-lg object-contain bg-white/10 p-1.5" />
        )}
        <div>
          <p className="text-xs uppercase tracking-widest opacity-80">Shift Confirmation</p>
          <h1 className="text-2xl font-semibold">{org.name || "Open Shifts"}</h1>
        </div>
      </div>
    </header>
  );

  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const shiftBlock = (shift.title || shift.shift_date) && (
    <div className="bg-cream border border-border rounded-xl p-4 mb-6 text-left">
      {shift.title && <p className="font-semibold text-foreground">{shift.title}</p>}
      <div className="mt-2 space-y-1 text-sm text-muted-foreground">
        {shift.shift_date && (
          <p className="flex items-center gap-2"><Calendar className="w-4 h-4" /> {fmtDate(shift.shift_date)}</p>
        )}
        {shift.start_time && (
          <p className="flex items-center gap-2"><Clock className="w-4 h-4" /> {shift.start_time.slice(0, 5)}{shift.end_time && ` – ${shift.end_time.slice(0, 5)}`}</p>
        )}
        {shift.location && (
          <p className="flex items-center gap-2"><MapPin className="w-4 h-4" /> {shift.location}</p>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-cream">
      <Helmet><title>Confirm shift{org.name ? ` – ${org.name}` : ""}</title><meta name="robots" content="noindex" /></Helmet>
      <Header />
      <main className="max-w-2xl mx-auto px-6 py-12">
        <div className="bg-card border border-border rounded-2xl p-8 text-center">
          {status === "confirmed" && (
            <>
              <CheckCircle2 className="w-14 h-14 mx-auto mb-4" style={{ color: brand }} />
              <h2 className="text-xl font-semibold mb-2">You're confirmed{staff.name ? `, ${staff.name}` : ""}!</h2>
              <p className="text-sm text-muted-foreground mb-6">The team has been notified. See you then.</p>
              {shiftBlock}
            </>
          )}
          {status === "already_confirmed" && (
            <>
              <CheckCircle2 className="w-14 h-14 mx-auto mb-4 text-muted-foreground" />
              <h2 className="text-xl font-semibold mb-2">Already confirmed</h2>
              <p className="text-sm text-muted-foreground mb-6">You're already on the schedule for this shift.</p>
              {shiftBlock}
            </>
          )}
          {status === "unavailable" && (
            <>
              <XCircle className="w-14 h-14 mx-auto mb-4 text-muted-foreground" />
              <h2 className="text-xl font-semibold mb-2">Shift no longer available</h2>
              <p className="text-sm text-muted-foreground">Someone else filled the last spot. Check the open shifts board for other options.</p>
            </>
          )}
          {status === "declined" && (
            <>
              <XCircle className="w-14 h-14 mx-auto mb-4 text-muted-foreground" />
              <h2 className="text-xl font-semibold mb-2">Request was declined</h2>
              <p className="text-sm text-muted-foreground">This shift request was declined by the team.</p>
            </>
          )}
          {(status === "invalid" || status === "error") && (
            <>
              <XCircle className="w-14 h-14 mx-auto mb-4 text-destructive" />
              <h2 className="text-xl font-semibold mb-2">Link not valid</h2>
              <p className="text-sm text-muted-foreground">{errMsg || "This confirmation link is invalid or expired."}</p>
            </>
          )}
          <Button asChild variant="outline" className="mt-4">
            <Link to="/">Back to site</Link>
          </Button>
        </div>
      </main>
    </div>
  );
};

export default PublicShiftConfirm;
