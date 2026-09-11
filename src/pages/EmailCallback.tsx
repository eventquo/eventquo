import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, XCircle, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

const EmailCallback = () => {
  const [searchParams] = useSearchParams();
  const status = searchParams.get("status");
  const message = searchParams.get("message") || "";
  const kind = searchParams.get("kind") === "calendar" ? "calendar" : "email";
  const isSuccess = status === "success";
  const returnPath = "/admin/settings?section=connections";

  const returnToSettings = () => {
    window.location.assign(returnPath);
  };

  useEffect(() => {
    // Notify opener (popup flow)
    if (window.opener && kind === "email") {
      window.opener.postMessage(
        { type: `email-oauth-${status}`, message },
        window.location.origin
      );
    }

    // Close a successful popup when possible. If the provider removed the
    // opener reference, the visible return button remains available.
    const timer = setTimeout(() => {
      if (window.opener && kind === "email" && isSuccess) {
        window.close();
      }
    }, 2500);

    return () => clearTimeout(timer);
  }, [status, message, kind, isSuccess]);

  return (
    <div className="flex items-center justify-center min-h-screen bg-background">
      <div className="bg-card border border-border rounded-xl p-12 text-center max-w-sm w-[90%] shadow-lg">
        <div className="mb-5">
          {isSuccess ? (
            <CheckCircle2 className="h-12 w-12 text-green-500 mx-auto" />
          ) : (
            <XCircle className="h-12 w-12 text-destructive mx-auto" />
          )}
        </div>
        <h1 className="text-xl font-semibold text-foreground mb-2">
          {isSuccess ? `${kind === "calendar" ? "Calendar" : "Inbox"} connected` : "Connection failed"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isSuccess
            ? `Your ${kind} is ready to use in EventQuo.`
            : message || `We couldn't connect your ${kind}. Please return to Settings and try again.`}
        </p>
        <Button className="mt-6 w-full gap-2" onClick={returnToSettings}>
          Return to Settings
          <ArrowRight className="h-4 w-4" />
        </Button>
        {window.opener && kind === "email" && (
          <p className="mt-3 text-xs text-muted-foreground">You can also close this window.</p>
        )}
      </div>
    </div>
  );
};

export default EmailCallback;
