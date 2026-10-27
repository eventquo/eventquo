import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "appsumo_pending_token";

const ERRORS: Record<string, string> = {
  not_configured: "AppSumo activation isn't fully set up yet. Please contact hello@eventquo.com.",
  token: "We couldn't confirm your AppSumo purchase. Please click Redeem on AppSumo again.",
  license: "We couldn't find your AppSumo license. Please click Redeem on AppSumo again.",
  unknown: "Something went wrong. Please click Redeem on AppSumo again.",
};

const AppSumoActivate = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [state, setState] = useState<"loading" | "signedOut" | "done" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const err = params.get("error");
    if (err) { setState("error"); setMessage(ERRORS[err] || ERRORS.unknown); return; }

    const urlToken = params.get("t");
    if (urlToken) { try { localStorage.setItem(STORAGE_KEY, urlToken); } catch { /* ignore */ } }
    let t = urlToken;
    if (!t) { try { t = localStorage.getItem(STORAGE_KEY); } catch { /* ignore */ } }
    if (!t) { setState("error"); setMessage("No activation found. Please click Redeem on AppSumo."); return; }

    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setState("signedOut"); return; }
      const { data, error } = await supabase.functions.invoke("appsumo-redeem", { body: { t } });
      if (error || !data?.success) {
        let msg = data?.error;
        try { msg = msg || (await (error as any)?.context?.json())?.error; } catch { /* ignore */ }
        setState("error"); setMessage(msg || "We couldn't activate your license.");
        return;
      }
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
      setState("done");
      setTimeout(() => navigate("/admin"), 2500);
    })();
  }, [params, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-sm space-y-5">
        <h1 className="text-2xl font-semibold text-foreground">Welcome, Sumo-ling!</h1>
        {state === "loading" && (
          <div className="flex flex-col items-center gap-3 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin" />
            <p>Activating your AppSumo license…</p>
          </div>
        )}
        {state === "signedOut" && (
          <>
            <p className="text-muted-foreground">
              Create your EventQuo account (or sign in) and your AppSumo plan will be applied automatically.
            </p>
            <div className="flex flex-col gap-2">
              <Button asChild><Link to="/auth?appsumo=1">Create my account</Link></Button>
              <Button asChild variant="outline"><Link to="/auth?tab=login&appsumo=1">I already have an account</Link></Button>
            </div>
          </>
        )}
        {state === "done" && (
          <div className="flex flex-col items-center gap-3">
            <CheckCircle2 className="h-10 w-10 text-primary" />
            <p className="text-foreground">Your AppSumo license is active. Taking you to your dashboard…</p>
          </div>
        )}
        {state === "error" && (
          <div className="flex flex-col items-center gap-3">
            <AlertTriangle className="h-10 w-10 text-destructive" />
            <p className="text-foreground">{message}</p>
            <Button asChild variant="outline"><Link to="/admin">Go to my dashboard</Link></Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AppSumoActivate;
