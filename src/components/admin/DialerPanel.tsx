import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Phone, Loader2, X, Delete, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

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

const DialerPanel = ({ defaultTo = "", clientId, onClose, onCalled }: DialerPanelProps) => {
  const [to, setTo] = useState(defaultTo);
  const [calling, setCalling] = useState(false);
  const [contactSearch, setContactSearch] = useState("");
  const [contacts, setContacts] = useState<ContactResult[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [selectedContactId, setSelectedContactId] = useState<string | undefined>(clientId);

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
    setTo((prev) => prev + digit);
    setContactSearch("");
    setContacts([]);
  };

  const handleBackspace = () => {
    setTo((prev) => prev.slice(0, -1));
  };

  const selectContact = (contact: ContactResult) => {
    setTo(contact.phone || "");
    setSelectedContactId(contact.id);
    setContactSearch("");
    setContacts([]);
  };

  const handleCall = async () => {
    if (!to.trim()) return;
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

  const getInitials = (c: ContactResult) => {
    return `${c.first_name?.[0] || ""}${c.last_name?.[0] || ""}`.toUpperCase();
  };

  const getRandomColor = (id: string) => {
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
      initial={{ x: "100%" }}
      animate={{ x: 0 }}
      exit={{ x: "100%" }}
      transition={{ type: "spring", damping: 25, stiffness: 300 }}
      className="bg-card border border-border rounded-xl p-4 flex flex-col max-h-[600px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-foreground">Dialer</h3>
        {onClose && (
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Contact Search */}
      <div className="relative mb-3">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
        <Input
          placeholder="Search contacts…"
          value={contactSearch}
          onChange={(e) => setContactSearch(e.target.value)}
          className="pl-8 h-8 text-sm"
        />
      </div>

      {/* Contact suggestions */}
      {(contacts.length > 0 || loadingContacts) && (
        <div className="border border-border rounded-lg mb-3 max-h-44 overflow-y-auto bg-background">
          {loadingContacts ? (
            <div className="flex justify-center py-3">
              <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
            </div>
          ) : (
            contacts.map((c) => (
              <button
                key={c.id}
                onClick={() => selectContact(c)}
                className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-muted/50 transition-colors border-b last:border-b-0"
              >
                <div className={cn("w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0", getRandomColor(c.id))}>
                  {getInitials(c)}
                </div>
                <div className="text-left min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">
                    {c.first_name} {c.last_name}
                  </p>
                  <p className="text-[11px] text-muted-foreground font-mono">{c.phone}</p>
                </div>
                <Phone className="w-4 h-4 text-muted-foreground ml-auto shrink-0" />
              </button>
            ))
          )}
        </div>
      )}

      {/* Phone number display */}
      <div className="text-center mb-2">
        <p className={cn(
          "font-mono tracking-wider transition-all",
          to ? "text-xl text-foreground" : "text-lg text-muted-foreground"
        )}>
          {to || "Enter number"}
        </p>
      </div>

      {/* Backspace */}
      <div className="flex justify-end mb-1 h-6">
        {to && (
          <button onClick={handleBackspace} className="text-muted-foreground hover:text-foreground transition-colors p-0.5">
            <Delete className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Dial pad */}
      <div className="grid grid-cols-3 gap-1.5 mb-3">
        {DIAL_PAD.map(({ digit, letters }) => (
          <button
            key={digit}
            onClick={() => handleDial(digit)}
            className="h-14 rounded-xl bg-muted hover:bg-muted/70 active:bg-muted/50 text-foreground flex flex-col items-center justify-center transition-colors"
          >
            <span className="text-xl font-medium leading-none">{digit}</span>
            {letters && (
              <span className="text-[9px] font-medium text-muted-foreground tracking-[0.15em] mt-0.5">{letters}</span>
            )}
          </button>
        ))}
      </div>

      {/* Call button */}
      <Button
        onClick={handleCall}
        disabled={!to.trim() || calling}
        className="w-full h-12 rounded-full bg-green-600 hover:bg-green-700 text-white text-base font-semibold"
      >
        {calling ? (
          <><Loader2 className="w-5 h-5 mr-2 animate-spin" /> Connecting…</>
        ) : (
          <><Phone className="w-5 h-5 mr-2" /> Call</>
        )}
      </Button>
    </motion.div>
  );
};

export default DialerPanel;
