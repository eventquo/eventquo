import { useRef, useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { RotateCcw, Check } from "lucide-react";

interface SignaturePadProps {
  /** Called with a PNG data URL when the signer clicks Adopt, or null when cleared. */
  onChange: (dataUrl: string | null) => void;
  /** Optional pre-filled signature (data URL) — read-only display. */
  value?: string | null;
  /** Show the "Adopt and Sign" button, otherwise auto-emit on every stroke change. */
  showAdoptButton?: boolean;
  /** Height of the pad in px (width is responsive). */
  height?: number;
  /** Disable drawing. */
  disabled?: boolean;
}

/**
 * Canvas-based drawn signature pad. Supports mouse, touch, and pen via
 * Pointer Events. Exports the result as a base64 PNG via canvas.toDataURL.
 */
const SignaturePad = ({
  onChange,
  value,
  showAdoptButton = true,
  height = 180,
  disabled = false,
}: SignaturePadProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [isEmpty, setIsEmpty] = useState(true);
  const [adopted, setAdopted] = useState(!!value);

  // Resize canvas to match its container, preserving DPR for crisp lines
  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = wrapper.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#131919";
      ctx.lineWidth = 2.2;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }, [height]);

  useEffect(() => {
    resizeCanvas();
    const handler = () => resizeCanvas();
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, [resizeCanvas]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled || adopted) return;
    e.preventDefault();
    canvasRef.current?.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastPointRef.current = getPoint(e);
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || disabled || adopted) return;
    e.preventDefault();
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx || !lastPointRef.current) return;
    const p = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    lastPointRef.current = p;
    if (isEmpty) setIsEmpty(false);
  };

  const end = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    canvasRef.current?.releasePointerCapture(e.pointerId);
    if (!showAdoptButton) {
      const dataUrl = canvasRef.current?.toDataURL("image/png") || null;
      onChange(dataUrl);
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setIsEmpty(true);
    setAdopted(false);
    onChange(null);
  };

  const adopt = () => {
    if (isEmpty) return;
    const dataUrl = canvasRef.current?.toDataURL("image/png") || null;
    if (dataUrl) {
      setAdopted(true);
      onChange(dataUrl);
    }
  };

  // If a value is pre-filled, render it instead of the canvas
  if (value && adopted) {
    return (
      <div className="space-y-2">
        <div
          ref={wrapperRef}
          className="rounded-lg border-2 border-green-500/60 bg-white p-3"
          style={{ minHeight: height }}
        >
          <img
            src={value}
            alt="Adopted signature"
            className="max-h-full mx-auto"
            style={{ maxHeight: height - 24 }}
          />
        </div>
        {!disabled && (
          <div className="flex justify-between items-center text-xs">
            <span className="text-green-600 dark:text-green-400 font-semibold flex items-center gap-1">
              <Check className="w-3.5 h-3.5" /> Signature adopted
            </span>
            <button
              type="button"
              onClick={clear}
              className="text-muted-foreground hover:text-foreground underline"
            >
              Re-draw
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div
        ref={wrapperRef}
        className="relative rounded-lg border-2 border-dashed border-border bg-white overflow-hidden"
        style={{ height }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onPointerLeave={end}
          className="touch-none cursor-crosshair w-full h-full"
        />
        {isEmpty && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-muted-foreground/60 text-sm italic">Sign here</span>
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={clear}
          disabled={isEmpty || disabled}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-40"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Clear
        </button>
        {showAdoptButton && (
          <Button
            type="button"
            onClick={adopt}
            disabled={isEmpty || disabled}
            size="sm"
            className="gap-1.5"
          >
            <Check className="w-4 h-4" /> Adopt and Sign
          </Button>
        )}
      </div>
    </div>
  );
};

export default SignaturePad;
