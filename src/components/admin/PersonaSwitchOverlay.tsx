import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Camera, CalendarHeart, Music, Building2, Sparkles, Sliders } from "lucide-react";

const ICON_MAP: Record<string, React.ElementType> = {
  "calendar-heart": CalendarHeart,
  camera: Camera,
  music: Music,
  "building-2": Building2,
  custom: Sliders,
};

interface PersonaSwitchOverlayProps {
  personaName: string | null;
  icon: string | null;
  color: string | null;
  onComplete: () => void;
}

const PersonaSwitchOverlay = ({ personaName, icon, color, onComplete }: PersonaSwitchOverlayProps) => {
  const [phase, setPhase] = useState<"entering" | "showing" | "exiting">("entering");

  const Icon = ICON_MAP[icon || ""] || Sparkles;

  useEffect(() => {
    const t1 = setTimeout(() => setPhase("showing"), 100);
    const t2 = setTimeout(() => setPhase("exiting"), 1800);
    const t3 = setTimeout(() => onComplete(), 2400);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center"
      style={{ background: "hsl(var(--navy-dark))" }}
    >
      {/* Siri-style animated glow ring */}
      <motion.div
        initial={{ scale: 0.5, opacity: 0 }}
        animate={
          phase === "entering"
            ? { scale: 1, opacity: 1 }
            : phase === "showing"
            ? { scale: [1, 1.15, 1], opacity: 1 }
            : { scale: 1.5, opacity: 0 }
        }
        transition={
          phase === "showing"
            ? { duration: 1.4, repeat: Infinity, ease: "easeInOut" }
            : { duration: 0.5, ease: "easeOut" }
        }
        className="absolute w-56 h-56 rounded-full"
        style={{
          background: `radial-gradient(circle, ${color || "hsl(var(--accent))"}33 0%, transparent 70%)`,
          boxShadow: `0 0 80px 20px ${color || "hsl(var(--accent))"}22`,
        }}
      />

      {/* Icon */}
      <motion.div
        initial={{ scale: 0, rotate: -20 }}
        animate={
          phase === "exiting"
            ? { scale: 0, rotate: 20, opacity: 0 }
            : { scale: 1, rotate: 0, opacity: 1 }
        }
        transition={{ type: "spring", stiffness: 200, damping: 15 }}
        className="relative w-20 h-20 rounded-2xl flex items-center justify-center mb-6"
        style={{ backgroundColor: `${color || "hsl(var(--accent))"}20` }}
      >
        <Icon className="w-10 h-10" style={{ color: color || "hsl(var(--accent))" }} />
      </motion.div>

      {/* Text */}
      <motion.p
        initial={{ opacity: 0, y: 12 }}
        animate={
          phase === "exiting"
            ? { opacity: 0, y: -12 }
            : phase === "showing"
            ? { opacity: 1, y: 0 }
            : { opacity: 0, y: 12 }
        }
        transition={{ duration: 0.4, delay: phase === "entering" ? 0.2 : 0 }}
        className="text-sm font-sans tracking-widest uppercase text-muted-foreground mb-2"
      >
        Switching to
      </motion.p>

      <motion.h2
        initial={{ opacity: 0, y: 16 }}
        animate={
          phase === "exiting"
            ? { opacity: 0, y: -16 }
            : phase === "showing"
            ? { opacity: 1, y: 0 }
            : { opacity: 0, y: 16 }
        }
        transition={{ duration: 0.5, delay: phase === "entering" ? 0.3 : 0 }}
        className="text-3xl font-serif font-medium"
        style={{ color: color || "hsl(var(--accent))" }}
      >
        {personaName} Mode
      </motion.h2>

      {/* Subtle particles */}
      {[...Array(6)].map((_, i) => (
        <motion.div
          key={i}
          className="absolute w-1 h-1 rounded-full"
          style={{ backgroundColor: `${color || "hsl(var(--accent))"}66` }}
          initial={{
            x: 0,
            y: 0,
            opacity: 0,
          }}
          animate={{
            x: Math.cos((i * Math.PI * 2) / 6) * 120,
            y: Math.sin((i * Math.PI * 2) / 6) * 120,
            opacity: [0, 0.8, 0],
          }}
          transition={{
            duration: 2,
            delay: 0.3 + i * 0.1,
            ease: "easeOut",
          }}
        />
      ))}
    </motion.div>
  );
};

export default PersonaSwitchOverlay;
