import { useState } from "react";
import { X } from "lucide-react";

const StickyBanner = ({ onSubscribeClick }: { onSubscribeClick: () => void }) => {
  const [visible, setVisible] = useState(true);

  if (!visible) return null;

  return (
    <div className="fixed top-0 left-0 right-0 z-[60] bg-accent text-accent-foreground">
      <div className="container mx-auto flex items-center justify-center gap-3 px-6 py-2.5 text-center">
        <p className="font-sans text-xs md:text-sm font-medium tracking-wide">
          🌟{" "}
          <button onClick={onSubscribeClick} className="underline underline-offset-2 hover:no-underline font-semibold">
            Click here to subscribe
          </button>{" "}
          and receive <strong>50% off</strong> your first itinerary draft!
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
