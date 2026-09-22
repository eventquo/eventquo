import { useState, useEffect, useRef } from "react";
import { MessageCircle, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import ChatLeadForm from "./ChatLeadForm";
import ChatWindow from "./ChatWindow";
import ChatAvailabilityHeader, { useChatAvailability } from "./ChatAvailability";
// Main website chat routes to the EventQuo CRM org
const MAIN_SITE_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";

const ChatBubble = () => {
  const { user, role } = useAuth();
  const [open, setOpen] = useState(false);
  const [clientId, setClientId] = useState<string | null>(null);
  const [clientName, setClientName] = useState<string>("");
  const isGuest = !user;

  // For authenticated clients, find their client_id
  useEffect(() => {
    if (user && role !== "admin") {
      supabase
        .from("clients")
        .select("id, first_name")
        .eq("user_id", user.id)
        .maybeSingle()
        .then(({ data }) => {
          if (data) {
            setClientId(data.id);
            setClientName(data.first_name || "");
          }
        });
    }
  }, [user, role]);

  // For guests, restore session from sessionStorage
  useEffect(() => {
    if (!user) {
      const saved = sessionStorage.getItem("guest_chat_client_id");
      const savedName = sessionStorage.getItem("guest_chat_client_name");
      if (saved) setClientId(saved);
      if (savedName) setClientName(savedName);
    }
  }, [user]);

  const { people: availablePeople, loaded: availabilityLoaded } = useChatAvailability(
    MAIN_SITE_ORG_ID,
    true
  );
  const someoneOnline = availabilityLoaded && availablePeople.length > 0;

  // Someone is online: skip the contact form and let the visitor chat right away.
  // The conversation is only created once they actually send a message.
  const startingAnon = useRef(false);
  const startAnonSession = async (): Promise<string | null> => {
    if (clientId) return clientId;
    if (startingAnon.current) return null;
    startingAnon.current = true;
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/guest-chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ action: "start_session", anonymous: true, org_id: MAIN_SITE_ORG_ID }),
      });
      const data = await res.json();
      if (data?.client_id) {
        sessionStorage.setItem("guest_chat_client_id", data.client_id);
        sessionStorage.setItem("guest_chat_session_token", data.session_token);
        setClientId(data.client_id);
        return data.client_id as string;
      }
    } catch {
      /* ignore */
    } finally {
      startingAnon.current = false;
    }
    return null;
  };

  // Don't show chat for admins, super admins, staff, or vendors
  if (role === "admin" || role === "super_admin" || role === "staff" || role === "vendor") return null;

  const handleSessionStart = (id: string, firstName: string) => {
    setClientId(id);
    setClientName(firstName);
  };

  const showLeadForm = isGuest && !clientId && !someoneOnline;
  const showInstantChat = clientId || (isGuest && someoneOnline);



  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => setOpen(!open)}
        aria-label="Toggle chat"
        className={`fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full shadow-lg transition-colors flex items-center justify-center ${
          someoneOnline
            ? "bg-green-500 hover:bg-green-600 text-white"
            : "bg-primary text-primary-foreground hover:bg-navy-light"
        }`}
      >
        {open ? <X className="w-6 h-6" /> : <MessageCircle className="w-6 h-6" />}
      </button>

      {/* Chat panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-24 right-6 z-50 w-80 sm:w-96 h-[28rem] bg-background border border-border rounded-lg shadow-xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="bg-primary text-primary-foreground px-4 py-3 flex items-center justify-between">
              <div>
                <p className="text-sm font-sans font-semibold">Chat with us</p>
                <p className="text-[10px] font-sans text-primary-foreground/60">
                  We typically reply within minutes
                </p>
              </div>
              <button onClick={() => setOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Availability */}
            {availabilityLoaded && <ChatAvailabilityHeader people={availablePeople} />}

            {/* Body */}
            <div className="flex-1 overflow-hidden">
              {showLeadForm ? (
                <ChatLeadForm onSessionStart={handleSessionStart} orgId={MAIN_SITE_ORG_ID} />
              ) : showInstantChat ? (
                <ChatWindow
                  clientId={clientId || ""}
                  isGuest={isGuest}
                  clientName={clientName}
                  onStartSession={isGuest ? startAnonSession : undefined}
                />
              ) : (
                <div className="flex items-center justify-center h-full">
                  <p className="text-muted-foreground text-sm font-sans">
                    No chat session available.
                  </p>
                </div>
              )}

            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default ChatBubble;
