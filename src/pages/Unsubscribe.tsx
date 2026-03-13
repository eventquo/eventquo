import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MailX, MailCheck, AlertCircle, Loader2 } from "lucide-react";
import eqLogo from "@/assets/logo-dark-long.png";

type Status = "loading" | "confirm" | "unsubscribed" | "resubscribed" | "already_unsubscribed" | "error";

const Unsubscribe = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [status, setStatus] = useState<Status>("loading");
  const [processing, setProcessing] = useState(false);
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      return;
    }

    const checkStatus = async () => {
      try {
        const { data, error } = await supabase.functions.invoke("handle-email-unsubscribe", {
          body: { token, action: "status" },
        });
        if (error || !data) {
          setStatus("error");
          return;
        }
        setEmail(data.email || "");
        setFirstName(data.first_name || "");
        setStatus(data.is_unsubscribed ? "already_unsubscribed" : "confirm");
      } catch {
        setStatus("error");
      }
    };

    checkStatus();
  }, [token]);

  const handleUnsubscribe = async () => {
    setProcessing(true);
    try {
      const { error } = await supabase.functions.invoke("handle-email-unsubscribe", {
        body: { token, action: "unsubscribe" },
      });
      setStatus(error ? "error" : "unsubscribed");
    } catch {
      setStatus("error");
    }
    setProcessing(false);
  };

  const handleResubscribe = async () => {
    setProcessing(true);
    try {
      const { error } = await supabase.functions.invoke("handle-email-unsubscribe", {
        body: { token, action: "resubscribe" },
      });
      setStatus(error ? "error" : "resubscribed");
    } catch {
      setStatus("error");
    }
    setProcessing(false);
  };

  const maskedEmail = email
    ? email.replace(/^(.{2})(.*)(@.*)$/, (_, a, b, c) => a + "*".repeat(Math.min(b.length, 6)) + c)
    : "";

  return (
    <div className="min-h-screen flex items-center justify-center bg-secondary/50 px-4">
      <Card className="w-full max-w-md shadow-lg border-border">
        <CardContent className="pt-8 pb-8 px-8 flex flex-col items-center text-center gap-6">
          <img src={eqLogo} alt="EventQuo" className="h-8 opacity-80" />

          {status === "loading" && (
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              <p className="text-muted-foreground font-sans text-sm">Loading…</p>
            </div>
          )}

          {status === "confirm" && (
            <>
              <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center">
                <MailX className="h-8 w-8 text-destructive" />
              </div>
              <div className="space-y-2">
                <h1 className="text-xl font-heading font-semibold text-foreground">
                  Unsubscribe from emails?
                </h1>
                <p className="text-muted-foreground font-sans text-sm">
                  {firstName ? `Hi ${firstName}, you` : "You"} will no longer receive marketing emails
                  {maskedEmail ? ` at ${maskedEmail}` : ""}.
                </p>
              </div>
              <div className="flex flex-col gap-3 w-full">
                <Button
                  onClick={handleUnsubscribe}
                  disabled={processing}
                  variant="destructive"
                  className="w-full"
                >
                  {processing ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : null}
                  Yes, unsubscribe me
                </Button>
                <Button
                  variant="outline"
                  onClick={() => window.close()}
                  className="w-full"
                >
                  Cancel
                </Button>
              </div>
            </>
          )}

          {status === "unsubscribed" && (
            <>
              <div className="w-16 h-16 rounded-full bg-accent/60 flex items-center justify-center">
                <MailX className="h-8 w-8 text-foreground" />
              </div>
              <div className="space-y-2">
                <h1 className="text-xl font-heading font-semibold text-foreground">
                  You've been unsubscribed
                </h1>
                <p className="text-muted-foreground font-sans text-sm">
                  You won't receive any more marketing emails
                  {maskedEmail ? ` at ${maskedEmail}` : ""}.
                </p>
              </div>
              <Button
                variant="outline"
                onClick={handleResubscribe}
                disabled={processing}
                className="w-full"
              >
                {processing ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : null}
                Changed your mind? Resubscribe
              </Button>
            </>
          )}

          {status === "already_unsubscribed" && (
            <>
              <div className="w-16 h-16 rounded-full bg-accent/60 flex items-center justify-center">
                <MailX className="h-8 w-8 text-foreground" />
              </div>
              <div className="space-y-2">
                <h1 className="text-xl font-heading font-semibold text-foreground">
                  Already unsubscribed
                </h1>
                <p className="text-muted-foreground font-sans text-sm">
                  You're already unsubscribed from marketing emails
                  {maskedEmail ? ` at ${maskedEmail}` : ""}.
                </p>
              </div>
              <Button
                variant="outline"
                onClick={handleResubscribe}
                disabled={processing}
                className="w-full"
              >
                {processing ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : null}
                Resubscribe
              </Button>
            </>
          )}

          {status === "resubscribed" && (
            <>
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                <MailCheck className="h-8 w-8 text-primary" />
              </div>
              <div className="space-y-2">
                <h1 className="text-xl font-heading font-semibold text-foreground">
                  Welcome back!
                </h1>
                <p className="text-muted-foreground font-sans text-sm">
                  You've been resubscribed and will receive emails again
                  {maskedEmail ? ` at ${maskedEmail}` : ""}.
                </p>
              </div>
            </>
          )}

          {status === "error" && (
            <>
              <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center">
                <AlertCircle className="h-8 w-8 text-destructive" />
              </div>
              <div className="space-y-2">
                <h1 className="text-xl font-heading font-semibold text-foreground">
                  Something went wrong
                </h1>
                <p className="text-muted-foreground font-sans text-sm">
                  This unsubscribe link may be invalid or expired. Please contact us if you need help.
                </p>
              </div>
            </>
          )}

          <p className="text-muted-foreground/50 font-sans text-[10px] mt-2">
            Powered by EventQuo
          </p>
        </CardContent>
      </Card>
    </div>
  );
};

export default Unsubscribe;
