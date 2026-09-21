import { useState, useEffect } from "react";
import { X, Headphones } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useChatAvailability } from "@/components/chat/ChatAvailability";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import SupportChat from "./SupportChat";

// EventQuo CRM org — the hello@eventquo.com / Super Admin team
const SUPPORT_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";

/**
 * Shown to logged-in org admins only while someone on the EventQuo support
 * team has the app open. Nothing renders when the team is offline.
 */
const SupportOnlinePill = () => {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const [isSupportOrg, setIsSupportOrg] = useState(false);
  const { people, loaded } = useChatAvailability(SUPPORT_ORG_ID, true);
  const online = loaded && people.length > 0;

  useEffect(() => {
    if (!user) return;
    supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .eq("org_id", SUPPORT_ORG_ID)
      .maybeSingle()
      .then(({ data }) => setIsSupportOrg(!!data));
  }, [user]);

  if (!online || isSupportOrg) return null;

  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Chat with EventQuo support"
        className="fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-40 flex items-center gap-2 pl-3 pr-4 py-2.5 rounded-full bg-green-600 hover:bg-green-700 text-white shadow-lg transition-colors"
      >
        {open ? (
          <X className="w-4 h-4" />
        ) : (
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white/70" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white" />
          </span>
        )}
        <span className="text-xs sm:text-sm font-sans font-semibold">
          {open ? "Close support chat" : "We're online to help"}
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-36 sm:bottom-24 right-4 sm:right-6 z-40 w-[min(22rem,calc(100vw-2rem))] h-[26rem] bg-background border border-border rounded-xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="bg-primary text-primary-foreground px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Headphones className="w-4 h-4" />
                <div>
                  <p className="text-sm font-sans font-semibold">EventQuo Support</p>
                  <p className="text-[10px] font-sans text-primary-foreground/70">
                    {people.slice(0, 2).map((p) => p.name).join(", ")}
                    {people.length > 2 ? ` +${people.length - 2}` : ""} online now
                  </p>
                </div>
              </div>
              <button onClick={() => setOpen(false)} aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <SupportChat embedded />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default SupportOnlinePill;
