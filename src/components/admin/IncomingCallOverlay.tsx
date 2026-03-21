import { useTwilioDevice } from "@/hooks/useTwilioDevice";
import { Phone, PhoneOff, PhoneIncoming, Mic, MicOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

const IncomingCallOverlay = () => {
  const { incomingCall, activeCall, callDuration, muted, acceptIncoming, rejectIncoming, hangup, toggleMute } = useTwilioDevice();

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const showIncoming = !!incomingCall && !activeCall;
  const showActive = !!activeCall;

  if (!showIncoming && !showActive) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ y: -80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -80, opacity: 0 }}
        className="fixed top-4 right-4 z-[9999] w-80"
      >
        {showIncoming && (
          <div className="bg-card border border-border rounded-2xl shadow-2xl p-5 backdrop-blur-xl">
            <div className="flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center animate-pulse">
                <PhoneIncoming className="w-6 h-6 text-primary" />
              </div>
              <div className="text-center">
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-1">Incoming Call</p>
                <p className="text-lg font-medium text-foreground">{incomingCall?.parameters?.From || "Unknown"}</p>
              </div>
              <div className="flex items-center gap-4 mt-2">
                <button
                  onClick={acceptIncoming}
                  className="w-14 h-14 rounded-full flex items-center justify-center bg-green-600 hover:bg-green-500 active:scale-95 text-white shadow-lg shadow-green-600/20 transition-all duration-200"
                >
                  <Phone className="w-6 h-6" />
                </button>
                <button
                  onClick={rejectIncoming}
                  className="w-14 h-14 rounded-full flex items-center justify-center bg-red-600 hover:bg-red-500 active:scale-95 text-white shadow-lg shadow-red-600/20 transition-all duration-200"
                >
                  <PhoneOff className="w-6 h-6" />
                </button>
              </div>
            </div>
          </div>
        )}

        {showActive && (
          <div className="bg-card border border-border rounded-2xl shadow-2xl p-5 backdrop-blur-xl">
            <div className="flex flex-col items-center gap-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">On Call</p>
              <p className="text-2xl font-mono text-foreground">{formatDuration(callDuration)}</p>
              <div className="flex items-center gap-4">
                <button
                  onClick={toggleMute}
                  className={cn(
                    "w-12 h-12 rounded-full flex items-center justify-center transition-all duration-200",
                    muted ? "bg-amber-500/20 text-amber-600" : "bg-muted/60 text-muted-foreground hover:text-foreground"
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
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
};

export default IncomingCallOverlay;
