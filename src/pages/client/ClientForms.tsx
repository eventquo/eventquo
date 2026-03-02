import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { ClipboardList, CheckCircle2, ExternalLink } from "lucide-react";
import { format } from "date-fns";

interface FormWithTrip {
  formId: string;
  formName: string;
  formDescription: string | null;
  brandColor: string;
  tripId: string;
  tripName: string;
  submitted: boolean;
  submittedAt: string | null;
}

const ClientForms = () => {
  const { user } = useAuth();
  const [forms, setForms] = useState<FormWithTrip[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const fetchForms = async () => {
      // Get all trip_forms linked to client's trips
      const { data: tf } = await (supabase.from("trip_forms" as any) as any)
        .select("form_id, trip_id, forms:form_id(id, name, description, brand_color), trips:trip_id(id, name)")
        .order("created_at", { ascending: false });

      if (!tf || tf.length === 0) {
        setLoading(false);
        return;
      }

      // Get all form submissions by this client
      const { data: clientRecord } = await supabase
        .from("clients")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      const formIds = tf.map((t: any) => t.form_id);
      let submissions: any[] = [];
      if (clientRecord) {
        const { data: subs } = await supabase
          .from("form_submissions")
          .select("form_id, created_at")
          .eq("client_id", clientRecord.id)
          .in("form_id", formIds);
        submissions = subs || [];
      }

      const submissionMap = new Map<string, string>();
      submissions.forEach((s) => submissionMap.set(s.form_id, s.created_at));

      const mapped: FormWithTrip[] = tf
        .filter((t: any) => t.forms && t.trips)
        .map((t: any) => ({
          formId: t.forms.id,
          formName: t.forms.name,
          formDescription: t.forms.description,
          brandColor: t.forms.brand_color || "#c9a96e",
          tripId: t.trips.id,
          tripName: t.trips.name,
          submitted: submissionMap.has(t.form_id),
          submittedAt: submissionMap.get(t.form_id) || null,
        }));

      setForms(mapped);
      setLoading(false);
    };
    fetchForms();
  }, [user]);

  const pending = forms.filter((f) => !f.submitted);
  const completed = forms.filter((f) => f.submitted);

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-serif font-bold text-foreground mb-1">My Forms</h1>
      <p className="text-sm text-muted-foreground mb-6">
        Forms your planner has shared with you. Please complete any pending forms.
      </p>

      {loading ? (
        <p className="text-muted-foreground text-sm">Loading forms…</p>
      ) : forms.length === 0 ? (
        <div className="bg-background border border-border rounded-sm p-8 text-center">
          <ClipboardList className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-muted-foreground font-sans">No forms have been shared with you yet.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Pending Forms */}
          {pending.length > 0 && (
            <div>
              <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-accent mb-4 flex items-center gap-2">
                <ClipboardList className="w-4 h-4" /> Needs Your Attention ({pending.length})
              </h2>
              <div className="space-y-3">
                {pending.map((f) => (
                  <a
                    key={`${f.formId}-${f.tripId}`}
                    href={`/forms/${f.formId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-4 bg-background border-2 border-accent/30 rounded-sm hover:border-accent transition-colors group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                        style={{ backgroundColor: f.brandColor + "20", color: f.brandColor }}
                      >
                        <ClipboardList className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-sans font-semibold text-foreground truncate">{f.formName}</p>
                        <p className="text-xs text-muted-foreground truncate">For: {f.tripName}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-sans font-semibold tracking-widest uppercase px-2.5 py-1 bg-accent/10 text-accent rounded-full">
                        Pending
                      </span>
                      <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-accent transition-colors" />
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Completed Forms */}
          {completed.length > 0 && (
            <div>
              <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> Completed ({completed.length})
              </h2>
              <div className="space-y-2">
                {completed.map((f) => (
                  <div
                    key={`${f.formId}-${f.tripId}`}
                    className="flex items-center justify-between p-4 bg-background border border-border rounded-sm opacity-75"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-sans font-medium text-foreground truncate">{f.formName}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          For: {f.tripName} · Submitted {f.submittedAt ? format(new Date(f.submittedAt), "MMM d, yyyy") : ""}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ClientForms;
