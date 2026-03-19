import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Phone, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { motion } from "framer-motion";

interface DialerPanelProps {
  defaultTo?: string;
  clientId?: string;
  onClose?: () => void;
  onCalled?: () => void;
}

const DialerPanel = ({ defaultTo = "", clientId, onClose, onCalled }: DialerPanelProps) => {
  const [to, setTo] = useState(defaultTo);
  const [calling, setCalling] = useState(false);

  const dialPad = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

  const handleDial = (digit: string) => {
    setTo((prev) => prev + digit);
  };

  const handleCall = async () => {
    if (!to.trim()) return;
    setCalling(true);
    try {
      const { data, error } = await supabase.functions.invoke("make-call", {
        body: { to: to.trim(), client_id: clientId },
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

  return (
    <motion.div
      initial={{ x: "100%" }}
      animate={{ x: 0 }}
      exit={{ x: "100%" }}
      transition={{ type: "spring", damping: 25, stiffness: 300 }}
      className="bg-card border border-border rounded-lg p-5 space-y-4"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Dialer</h3>
        {onClose && (
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div>
        <Label htmlFor="call-to" className="text-xs font-medium">Phone Number</Label>
        <Input
          id="call-to"
          placeholder="+1 (555) 123-4567"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="font-mono text-sm mt-1 text-center text-lg"
        />
      </div>

      <div className="grid grid-cols-3 gap-2">
        {dialPad.map((digit) => (
          <button
            key={digit}
            onClick={() => handleDial(digit)}
            className="h-12 rounded-md bg-muted hover:bg-muted/80 text-foreground font-mono text-lg font-medium transition-colors"
          >
            {digit}
          </button>
        ))}
      </div>

      <Button
        onClick={handleCall}
        disabled={!to.trim() || calling}
        className="w-full bg-green-600 hover:bg-green-700 text-white"
      >
        {calling ? (
          <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Connecting…</>
        ) : (
          <><Phone className="w-4 h-4 mr-2" /> Call</>
        )}
      </Button>
    </motion.div>
  );
};

export default DialerPanel;
