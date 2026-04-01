import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Phone, PhoneOff, Loader2, X, Delete, Search, Mic, MicOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { useTwilioDevice } from "@/hooks/useTwilioDevice";
import { useIsMobile } from "@/hooks/use-mobile";

interface DialerPanelProps {
  defaultTo?: string;
  clientId?: string;
  onClose?: () => void;
  onCalled?: () => void;
}

interface ContactResult {
  id: string;
  first_name: string;
  last_name: string | null;
  phone: string | null;
}

const DIAL_PAD: { digit: string; letters: string }[] = [
  { digit: "1", letters: "" },
  { digit: "2", letters: "ABC" },
  { digit: "3", letters: "DEF" },
  { digit: "4", letters: "GHI" },
  { digit: "5", letters: "JKL" },
  { digit: "6", letters: "MNO" },
  { digit: "7", letters: "PQRS" },
  { digit: "8", letters: "TUV" },
  { digit: "9", letters: "WXYZ" },
  { digit: "*", letters: "" },
  { digit: "0", letters: "+" },
  { digit: "#", letters: "" },
];

const VALID_KEYS = new Set(["0","1","2","3","4","5","6","7","8","9","*","#","+"]);

const DialerPanel = ({ defaultTo = "", clientId, onClose, onCalled }: DialerPanelProps) => {
  const [to, setTo] = useState(defaultTo);
  const [calling, setCalling] = useState(false);
  const [contactSearch, setContactSearch] = useState("");
  const [contacts, setContacts] = useState<ContactResult[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [selectedContactId, setSelectedContactId] = useState<string | undefined>(clientId);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isMobile = useIsMobile();

  const { deviceReady, initializing, activeCall, callDuration, muted, makeCall, hangup, toggleMute } = useTwilioDevice();
  const preferBrowserCalling = deviceReady && !isMobile;

  // Keyboard input for dialing
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement === searchInputRef.current) return;
      if (VALID_KEYS.has(e.key)) {
        e.preventDefault();
        setTo(prev => prev + e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        setTo(prev => prev.slice(0, -1));
      } else if (e.key === "Enter" && to.trim()) {
        e.preventDefault();
        handleCall();
      }
    };
    const el = containerRef.current;
    if (el) {
      el.addEventListener("keydown", handleKeyDown);
      el.focus();
    }
    return () => { el?.removeEventListener("keydown", handleKeyDown); };
  }, [to]);

  const searchContacts = useCallback(async (q: string) => {
    if (!q.trim()) { setContacts([]); return; }
    setLoadingContacts(true);
    const { data } = await supabase
      .from("clients")
      .select("id, first_name, last_name, phone")
      .or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,phone.ilike.%${q}%`)
      .not("phone", "is", null)
      .limit(8);
    setContacts((data as ContactResult[]) || []);
    setLoadingContacts(false);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => searchContacts(contactSearch), 250);
    return () => clearTimeout(timer);
  }, [contactSearch, searchContacts]);

  const handleDial = (digit: string) => {
    setTo(prev => prev + digit);
    setContactSearch("");
    setContacts([]);
    containerRef.current?.focus();
  };

  const handleBackspace = () => {
    setTo(prev => prev.slice(0, -1));
    containerRef.current?.focus();
  };

  const selectContact = (contact: ContactResult) => {
    setTo(contact.phone || "");
    setSelectedContactId(contact.id);
    setContactSearch("");
    setContacts([]);
    containerRef.current?.focus();
  };

  const handleCall = async () => {
    if (!to.trim()) return;

    if (preferBrowserCalling) {
      setCalling(true);
      try {
        const call = await makeCall(to.trim());
        if (call) {
          // Log the call
          await supabase.functions.invoke("make-call", {
            body: { to: to.trim(), client_id: selectedContactId, browser_call: true },
          });
          setCalling(false);
          onCalled?.();
        } else {
          setCalling(false);
        }
      } catch (e: any) {
        toast.error(e.message || "Failed to initiate call");
        setCalling(false);
      }
      return;
    }

    // Fallback: old click-to-call bridge
    setCalling(true);
    try {
      const { data, error } = await supabase.functions.invoke("make-call", {
        body: { to: to.trim(), client_id: selectedContactId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Call initiated!");
      onCalled?.();
    } catch (e: any) {
      toast.error(e.message || "Failed to initiate call");
    } finally {
      setCalling(false);
    }
  };

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const getInitials = (c: ContactResult) =>
    `${c.first_name?.[0] || ""}${c.last_name?.[0] || ""}`.toUpperCase();

  const getAvatarColor = (id: string) => {
    const colors = [
      "bg-emerald-600", "bg-blue-600", "bg-violet-600",
      "bg-pink-600", "bg-amber-600", "bg-cyan-600",
    ];
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = id.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
  };

  return (
    <motion.div
      ref={containerRef}
      tabIndex={-1}
      initial={{ y: 40, opacity: 0, scale: 0.96 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: 40, opacity: 0, scale: 0.96 }}
      transition={{ type: "spring", damping: 28, stiffness: 340 }}
      className="bg-card/95 backdrop-blur-xl border border-border/60 rounded-2xl p-5 flex flex-col max-h-[640px] shadow-2xl outline-none"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Dialer</h3>
          {initializing ? (
            <span className="text-[10px] text-muted-foreground/60">connecting…</span>
          ) : preferBrowserCalling ? (
            <span className="w-1.5 h-1.5 rounded-full bg-green-500" title="Browser calling active" />
          ) : (
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" title={isMobile ? "Using phone bridge on mobile" : "Using phone bridge"} />
          )}
        </div>
        {onClose && (
          <button onClick={onClose} className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Contact Search */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
        <Input
          ref={searchInputRef}
          placeholder="Search contacts…"
          value={contactSearch}
          onChange={(e) => setContactSearch(e.target.value)}
          className="pl-9 h-9 text-sm rounded-xl bg-muted/40 border-border/40 focus-visible:ring-primary/30"
        />
      </div>

      {/* Contact suggestions */}
      {(contacts.length > 0 || loadingContacts) && (
        <div className="rounded-xl mb-4 max-h-40 overflow-y-auto bg-muted/30 border border-border/40">
          {loadingContacts ? (
            <div className="flex justify-center py-3">
              <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
            </div>
          ) : (
            contacts.map((c) => (
              <button
                key={c.id}
                onClick={() => selectContact(c)}
                className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-muted/60 transition-colors border-b border-border/20 last:border-b-0"
              >
                <div className={cn("w-8 h-8 rounded-full flex items-center justify-center text-white text-[11px] font-bold shrink-0", getAvatarColor(c.id))}>
                  {getInitials(c)}
                </div>
                <div className="text-left min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">
                    {c.first_name} {c.last_name}
                  </p>
                  <p className="text-[11px] text-muted-foreground tracking-wide">{c.phone}</p>
                </div>
                <Phone className="w-3.5 h-3.5 text-muted-foreground/60 ml-auto shrink-0" />
              </button>
            ))
          )}
        </div>
      )}

      {/* Phone number display */}
      <div className="text-center mb-1 min-h-[2.5rem] flex items-center justify-center">
        <p className={cn(
          "tracking-[0.12em] transition-all font-light",
          to ? "text-2xl text-foreground" : "text-base text-muted-foreground/60"
        )}>
          {to || "Enter a number"}
        </p>
      </div>

      {/* Backspace */}
      <div className="flex justify-end mb-2 h-5">
        {to && (
          <button onClick={handleBackspace} className="text-muted-foreground/60 hover:text-foreground transition-colors">
            <Delete className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Dial pad */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        {DIAL_PAD.map(({ digit, letters }) => (
          <button
            key={digit}
            onClick={() => handleDial(digit)}
            className={cn(
              "h-[3.25rem] rounded-2xl flex flex-col items-center justify-center transition-all duration-150",
              "bg-muted/50 hover:bg-muted active:scale-95 active:bg-muted/80",
              "text-foreground select-none"
            )}
          >
            <span className="text-lg font-light leading-none">{digit}</span>
            {letters && (
              <span className="text-[8px] font-medium text-muted-foreground/70 tracking-[0.2em] mt-0.5 uppercase">{letters}</span>
            )}
          </button>
        ))}
      </div>

      {/* Active call controls */}
      {activeCall ? (
        <div className="flex flex-col items-center gap-3 mb-2">
          <p className="text-sm font-mono text-foreground">{formatDuration(callDuration)}</p>
          <div className="flex items-center gap-4">
            <button
              onClick={toggleMute}
              className={cn(
                "w-12 h-12 rounded-full flex items-center justify-center transition-all duration-200",
                muted
                  ? "bg-amber-500/20 text-amber-600"
                  : "bg-muted/60 text-muted-foreground hover:text-foreground"
              )}
            >
              {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
            <button
              onClick={hangup}
              className="w-14 h-14 rounded-full flex items-center justify-center bg-red-600 hover:bg-red-500 active:scale-95 text-white shadow-lg shadow-red-600/20 transition-all duration-200"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={handleCall}
          disabled={!to.trim() || calling}
          className={cn(
            "w-14 h-14 mx-auto rounded-full flex items-center justify-center transition-all duration-200",
            "bg-green-600 hover:bg-green-500 active:scale-95 text-white shadow-lg shadow-green-600/20",
            "disabled:opacity-40 disabled:pointer-events-none"
          )}
        >
          {calling ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : (
            <Phone className="w-6 h-6" />
          )}
        </button>
      )}
    </motion.div>
  );
};

export default DialerPanel;
