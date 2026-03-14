import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Calendar, ArrowRight, X } from "lucide-react";

function getNextEventDate(): Date {
  const now = new Date();
  const pstOffset = -8 * 60;
  const localOffset = now.getTimezoneOffset();
  const pstNow = new Date(now.getTime() + (localOffset + pstOffset) * 60000);
  const day = pstNow.getDay();
  let daysUntilFriday = (5 - day + 7) % 7;
  if (daysUntilFriday === 0 && pstNow.getHours() >= 12) daysUntilFriday = 7;
  const nextFri = new Date(pstNow);
  nextFri.setDate(nextFri.getDate() + daysUntilFriday);
  nextFri.setHours(11, 0, 0, 0);
  return nextFri;
}

function getDaysUntil(d: Date): number {
  const now = new Date();
  const pstOffset = -8 * 60;
  const localOffset = now.getTimezoneOffset();
  const pstNow = new Date(now.getTime() + (localOffset + pstOffset) * 60000);
  return Math.max(0, Math.ceil((d.getTime() - pstNow.getTime()) / (1000 * 60 * 60 * 24)));
}

const EXCLUDED_PATHS = ["/webinar", "/admin", "/portal", "/vendor-portal", "/staff", "/super-admin"];

const WebinarBanner = () => {
  const [dismissed, setDismissed] = useState(false);
  const location = useLocation();

  if (dismissed) return null;
  if (EXCLUDED_PATHS.some((p) => location.pathname.startsWith(p))) return null;

  const eventDate = getNextEventDate();
  const daysUntil = getDaysUntil(eventDate);
  const dateStr = eventDate.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  return (
    <div className="bg-accent text-accent-foreground relative z-50">
      <div className="container mx-auto px-6 py-2 flex items-center justify-center gap-3 text-center">
        <Calendar className="w-3.5 h-3.5 shrink-0" />
        <p className="font-sans text-[11px] sm:text-xs font-semibold">
          Live Demo: <span className="underline underline-offset-2">{dateStr}</span> at 11 AM PST
          {daysUntil === 0 ? " — Today!" : ` — ${daysUntil}d away`}
        </p>
        <Link
          to="/webinar"
          className="hidden sm:inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-accent-foreground/15 hover:bg-accent-foreground/25 text-[10px] font-semibold tracking-widest uppercase transition-colors"
        >
          Register <ArrowRight className="w-3 h-3" />
        </Link>
        <button
          onClick={() => setDismissed(true)}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-accent-foreground/50 hover:text-accent-foreground transition-colors"
          aria-label="Dismiss"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
};

export default WebinarBanner;
