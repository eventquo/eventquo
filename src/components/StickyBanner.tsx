import { useState } from "react";
import { X, Rocket } from "lucide-react";
import { Link } from "react-router-dom";

const StickyBanner = ({ onSubscribeClick }: { onSubscribeClick?: () => void }) => {
  const [visible, setVisible] = useState(true);

  if (!visible) return null;

  return (
    <div className="fixed top-0 left-0 right-0 z-[60] bg-accent text-accent-foreground">
      <div className="container mx-auto flex items-center justify-center gap-3 px-6 py-2.5 text-center">
        <Rocket className="w-4 h-4 shrink-0 hidden sm:block" />
        <p className="font-sans text-xs md:text-sm font-medium tracking-wide">
          🚀 We're a startup — today's prices won't last forever.{" "}
          <Link to="/auth?tab=signup" className="underline underline-offset-2 hover:no-underline font-semibold">
            Sign up now
          </Link>{" "}
          and your rate is <strong>locked in for life</strong>.
        </p>
        <button
          onClick={() => setVisible(false)}
          className="ml-2 text-accent-foreground/60 hover:text-accent-foreground transition-colors shrink-0"
          aria-label="Close banner"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
};

export default StickyBanner;
