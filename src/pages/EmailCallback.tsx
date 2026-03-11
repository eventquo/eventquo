import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";

const EmailCallback = () => {
  const [searchParams] = useSearchParams();
  const status = searchParams.get("status");
  const message = searchParams.get("message") || "";
  const isSuccess = status === "success";

  useEffect(() => {
    // Notify opener (popup flow)
    window.opener?.postMessage(
      { type: `email-oauth-${status}`, message },
      "*"
    );

    // Auto-close popup or redirect after delay
    const timer = setTimeout(() => {
      if (window.opener) {
        window.close();
      } else {
        window.location.href = "/admin/settings?section=email_sync";
      }
    }, 2500);

    return () => clearTimeout(timer);
  }, [status, message]);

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
          {isSuccess ? "Connected!" : "Connection Failed"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isSuccess
            ? "Your inbox has been linked. Redirecting you back..."
            : `${message}. Redirecting...`}
        </p>
        <Loader2 className="h-5 w-5 animate-spin text-primary mx-auto mt-6" />
      </div>
    </div>
  );
};

export default EmailCallback;
