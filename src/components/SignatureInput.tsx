import { useEffect, useRef, useState } from "react";
import { Pencil, Type, Check, RotateCcw } from "lucide-react";
import SignaturePad from "./SignaturePad";
import { Input } from "@/components/ui/input";

export type SignatureMethod = "drawn" | "typed";

interface SignatureInputProps {
  /** Existing signature (data URL). */
  value?: string | null;
  /** Emits the signature data URL + method whenever it changes; null when cleared. */
  onChange: (dataUrl: string | null, method: SignatureMethod) => void;
  /** Suggested name to pre-fill the typed signature input. */
  defaultName?: string;
  height?: number;
}

/**
 * Renders a Draw / Type signature picker. Both modes emit a PNG data URL so
 * the rest of the pipeline (audit trail, storage) is identical.
 */
const SignatureInput = ({ value, onChange, defaultName = "", height = 180 }: SignatureInputProps) => {
  const [mode, setMode] = useState<SignatureMethod>("drawn");
  const [typedName, setTypedName] = useState(defaultName);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);

  // Render a typed name to a PNG so the data shape matches a drawn signature.
  const rasterizeTyped = (name: string): string | null => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    if (!offscreenRef.current) {
      offscreenRef.current = document.createElement("canvas");
    }
    const canvas = offscreenRef.current;
    const dpr = window.devicePixelRatio || 1;
    const w = 600;
    const h = height;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    // Pick a font size that fits horizontally
    const fontFamily = `'Caveat', 'Dancing Script', 'Brush Script MT', cursive`;
    let fontSize = Math.floor(h * 0.55);
    ctx.fillStyle = "#131919";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.font = `${fontSize}px ${fontFamily}`;
    while (ctx.measureText(trimmed).width > w - 40 && fontSize > 18) {
      fontSize -= 4;
      ctx.font = `${fontSize}px ${fontFamily}`;
    }
    ctx.fillText(trimmed, w / 2, h / 2);
    return canvas.toDataURL("image/png");
  };

  // Re-emit when the typed name changes
  useEffect(() => {
    if (mode !== "typed") return;
    const dataUrl = rasterizeTyped(typedName);
    onChange(dataUrl, "typed");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typedName, mode]);

  const handleModeChange = (next: SignatureMethod) => {
    if (next === mode) return;
    setMode(next);
    // Reset the previous mode's value so the active method owns the signature.
    if (next === "drawn") {
      onChange(null, "drawn");
    }
    // For typed, the effect above will re-emit based on typedName.
  };

  return (
    <div className="space-y-3">
      {/* Mode toggle */}
      <div className="inline-flex p-1 rounded-lg bg-muted border border-border" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "drawn"}
          onClick={() => handleModeChange("drawn")}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
            mode === "drawn"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Pencil className="w-3.5 h-3.5" /> Draw
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "typed"}
          onClick={() => handleModeChange("typed")}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
            mode === "typed"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Type className="w-3.5 h-3.5" /> Type
        </button>
      </div>

      {mode === "drawn" ? (
        <SignaturePad
          value={value || null}
          onChange={(dataUrl) => onChange(dataUrl, "drawn")}
          height={height}
        />
      ) : (
        <div className="space-y-2">
          <Input
            value={typedName}
            onChange={(e) => setTypedName(e.target.value)}
            placeholder="Type your full name"
            className="text-base"
            autoComplete="off"
            maxLength={80}
          />
          <div
            className="rounded-lg border-2 border-dashed border-border bg-white flex items-center justify-center overflow-hidden"
            style={{ height }}
          >
            {typedName.trim() ? (
              <span
                style={{
                  fontFamily: "'Caveat', 'Dancing Script', 'Brush Script MT', cursive",
                  fontSize: Math.floor(height * 0.55),
                  color: "#131919",
                  lineHeight: 1,
                  padding: "0 16px",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  maxWidth: "100%",
                }}
              >
                {typedName}
              </span>
            ) : (
              <span className="text-muted-foreground/60 text-sm italic">Your typed signature will appear here</span>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            {typedName.trim() ? (
              <span className="text-green-600 dark:text-green-400 font-semibold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Signature captured
              </span>
            ) : (
              <span className="text-muted-foreground">Type your full legal name above.</span>
            )}
            {typedName && (
              <button
                type="button"
                onClick={() => setTypedName("")}
                className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Clear
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SignatureInput;
