import { invokeTwilio } from "@/lib/invokeTwilio";
import { createContext, useContext, useEffect, useRef, useState, useCallback, ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Device, Call } from "@twilio/voice-sdk";
import { toast } from "sonner";

interface TwilioDeviceCtx {
  device: Device | null;
  deviceReady: boolean;
  initializing: boolean;
  incomingCall: Call | null;
  activeCall: Call | null;
  callDuration: number;
  muted: boolean;
  acceptIncoming: () => void;
  rejectIncoming: () => void;
  hangup: () => void;
  toggleMute: () => void;
  makeCall: (to: string) => Promise<Call | null>;
}

const TwilioDeviceContext = createContext<TwilioDeviceCtx>({
  device: null,
  deviceReady: false,
  initializing: true,
  incomingCall: null,
  activeCall: null,
  callDuration: 0,
  muted: false,
  acceptIncoming: () => {},
  rejectIncoming: () => {},
  hangup: () => {},
  toggleMute: () => {},
  makeCall: async () => null,
});

export const useTwilioDevice = () => useContext(TwilioDeviceContext);

export const TwilioDeviceProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const [deviceReady, setDeviceReady] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [incomingCall, setIncomingCall] = useState<Call | null>(null);
  const [activeCall, setActiveCall] = useState<Call | null>(null);
  const [callDuration, setCallDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const deviceRef = useRef<Device | null>(null);
  const durationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimer = useCallback(() => {
    if (durationTimerRef.current) {
      clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    clearTimer();
    setCallDuration(0);
    durationTimerRef.current = setInterval(() => setCallDuration((d) => d + 1), 1000);
  }, [clearTimer]);

  const setupCallHandlers = useCallback((call: Call) => {
    call.on("accept", () => {
      console.log("[TwilioDevice] Call accepted");
    });

    call.on("disconnect", () => {
      console.log("[TwilioDevice] Call disconnected");
      setActiveCall(null);
      setMuted(false);
      clearTimer();
      toast.success("Call ended");
    });

    call.on("cancel", () => {
      console.log("[TwilioDevice] Call cancelled");
      setActiveCall(null);
      setIncomingCall(null);
      setMuted(false);
      clearTimer();
    });

    call.on("error", (err: any) => {
      console.error("[TwilioDevice] Call error:", err.message || err);
      toast.error("Call error: " + (err.message || "Unknown"));
      setActiveCall(null);
      setMuted(false);
      clearTimer();
    });
  }, [clearTimer]);

  // Initialize device
  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setInitializing(false);
      setDeviceReady(false);
      return;
    }
    setInitializing(true);

    const init = async () => {
      try {
        console.log("[TwilioDevice] Fetching voice token...");
        const { data, error } = await invokeTwilio("twilio-voice-token");
        if (error) {
          console.error("[TwilioDevice] Token fetch error:", error);
          throw error;
        }
        if (data?.error) {
          // Not configured — silently skip
          console.log("[TwilioDevice] Skipping:", data.error);
          return;
        }
        console.log("[TwilioDevice] Token received, identity:", data.identity);

        if (cancelled) return;

        const device = new Device(data.token, {
          codecPreferences: [Call.Codec.Opus, Call.Codec.PCMU],
          logLevel: 1,
        });

        const registerWithRetry = async () => {
          let attempt = 0;
          while (!cancelled && attempt < 3) {
            try {
              attempt += 1;
              console.log(`[TwilioDevice] Calling device.register() (attempt ${attempt})...`);
              await device.register();
              console.log("[TwilioDevice] register() completed");
              return;
            } catch (err: any) {
              console.error(`[TwilioDevice] register() failed (attempt ${attempt}):`, err?.message || err);
              if (attempt >= 3) throw err;
              await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
            }
          }
        };

        device.on("registered", () => {
          console.log("[TwilioDevice] ✅ Device registered");
          if (!cancelled) setDeviceReady(true);
        });

        device.on("unregistered", () => {
          console.log("[TwilioDevice] Device unregistered");
          if (!cancelled) {
            setDeviceReady(false);
            void registerWithRetry().catch((err) => {
              console.error("[TwilioDevice] Re-register failed:", err?.message || err);
            });
          }
        });

        device.on("error", (err) => {
          console.error("[TwilioDevice] Device error:", err.message || err);
        });

        device.on("incoming", (call: Call) => {
          console.log("[TwilioDevice] 📞 Incoming call from:", call.parameters?.From);
          console.log("[TwilioDevice] Call parameters:", JSON.stringify(call.parameters));
          console.log("[TwilioDevice] Call status:", call.status());
          
          // Play ringtone sound to get attention
          try {
            const audio = new Audio("data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQ==");
            audio.play().catch(() => {});
          } catch (e) {}
          
          if (!cancelled) {
            setIncomingCall(call);
            toast.info(`📞 Incoming call from ${call.parameters?.From || "unknown"}`, {
              duration: 30000,
            });
          }

          call.on("cancel", () => {
            console.log("[TwilioDevice] Incoming call cancelled by caller");
            setIncomingCall(null);
          });

          call.on("disconnect", () => {
            console.log("[TwilioDevice] Incoming call disconnected");
            setIncomingCall(null);
            setActiveCall(null);
            setMuted(false);
            clearTimer();
          });
          
          call.on("reject", () => {
            console.log("[TwilioDevice] Incoming call rejected");
            setIncomingCall(null);
          });
        });

        device.on("tokenWillExpire", async () => {
          console.log("[TwilioDevice] Token expiring, refreshing...");
          try {
            const { data: refreshData } = await invokeTwilio("twilio-voice-token");
            if (refreshData?.token) device.updateToken(refreshData.token);
          } catch (e) {
            console.error("[TwilioDevice] Failed to refresh token:", e);
          }
        });

        deviceRef.current = device;
        await registerWithRetry();
      } catch (e: any) {
        console.error("[TwilioDevice] Init failed:", e.message || e);
      } finally {
        if (!cancelled) setInitializing(false);
      }
    };

    init();
    return () => {
      cancelled = true;
      deviceRef.current?.destroy();
      deviceRef.current = null;
      clearTimer();
    };
  }, [clearTimer, user?.id]);

  const acceptIncoming = useCallback(() => {
    if (!incomingCall) return;
    incomingCall.accept();
    setActiveCall(incomingCall);
    setIncomingCall(null);
    startTimer();
    setupCallHandlers(incomingCall);
  }, [incomingCall, startTimer, setupCallHandlers]);

  const rejectIncoming = useCallback(() => {
    incomingCall?.reject();
    setIncomingCall(null);
  }, [incomingCall]);

  const hangup = useCallback(() => {
    activeCall?.disconnect();
    setActiveCall(null);
    setMuted(false);
    clearTimer();
  }, [activeCall, clearTimer]);

  const toggleMute = useCallback(() => {
    if (activeCall) {
      activeCall.mute(!muted);
      setMuted(!muted);
    }
  }, [activeCall, muted]);

  const makeCall = useCallback(async (to: string): Promise<Call | null> => {
    if (!deviceRef.current || !deviceReady) return null;
    try {
      const call = await deviceRef.current.connect({ params: { To: to } });
      setActiveCall(call);
      startTimer();
      setupCallHandlers(call);
      return call;
    } catch (e: any) {
      toast.error("Call failed: " + (e.message || "Unknown error"));
      return null;
    }
  }, [deviceReady, startTimer, setupCallHandlers]);

  return (
    <TwilioDeviceContext.Provider
      value={{
        device: deviceRef.current,
        deviceReady,
        initializing,
        incomingCall,
        activeCall,
        callDuration,
        muted,
        acceptIncoming,
        rejectIncoming,
        hangup,
        toggleMute,
        makeCall,
      }}
    >
      {children}
    </TwilioDeviceContext.Provider>
  );
};
