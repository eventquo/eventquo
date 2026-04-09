import { useState } from "react";
import { trackEvent } from "@/lib/fbpixel";
import { Loader2 } from "lucide-react";
import { logFormAttempt } from "@/lib/logFormAttempt";

interface ChatLeadFormProps {
  onSessionStart: (clientId: string, firstName: string) => void;
  orgId?: string;
}

const ChatLeadForm = ({ onSessionStart, orgId }: ChatLeadFormProps) => {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/guest-chat`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
          body: JSON.stringify({
            action: "start_session",
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            email: email.trim(),
            phone: phone.trim(),
            org_id: orgId || undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to start session");
      sessionStorage.setItem("guest_chat_client_id", data.client_id);
      sessionStorage.setItem("guest_chat_session_token", data.session_token);
      sessionStorage.setItem("guest_chat_client_name", firstName.trim());
      trackEvent("Lead", { content_name: "Chat Widget" });
      logFormAttempt({ form_name: "Chat Lead Form", form_data: { email: email.trim() }, status: "success" });
      onSessionStart(data.client_id, firstName.trim());
    } catch (err: any) {
      setError(err.message);
      logFormAttempt({ form_name: "Chat Lead Form", form_data: { email: email.trim() }, status: "error", error_message: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 space-y-3">
      <p className="text-sm font-sans text-foreground font-medium">
        Before we chat, tell us a bit about yourself:
      </p>
      <input
        type="text"
        placeholder="First Name *"
        value={firstName}
        onChange={(e) => setFirstName(e.target.value)}
        required
        className="w-full px-3 py-2 border border-border rounded-sm text-base font-sans bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
      />
      <input
        type="text"
        placeholder="Last Name *"
        value={lastName}
        onChange={(e) => setLastName(e.target.value)}
        required
        className="w-full px-3 py-2 border border-border rounded-sm text-base font-sans bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
      />
      <input
        type="email"
        placeholder="Email *"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        className="w-full px-3 py-2 border border-border rounded-sm text-base font-sans bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
      />
      <input
        type="tel"
        placeholder="Phone (optional)"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        className="w-full px-3 py-2 border border-border rounded-sm text-base font-sans bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
      />
      {error && <p className="text-destructive text-xs font-sans">{error}</p>}
      <button
        type="submit"
        disabled={submitting}
        className="w-full py-2.5 bg-primary text-primary-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
      >
        {submitting && <Loader2 className="w-3 h-3 animate-spin" />}
        Start Chat
      </button>
    </form>
  );
};

export default ChatLeadForm;
