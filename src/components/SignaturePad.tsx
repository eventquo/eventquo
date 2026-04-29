import { useRef, useState, useEffect, useCallback } from "react";
import { RotateCcw, Check } from "lucide-react";

interface SignaturePadProps {
  /** Called with a PNG data URL whenever the drawing changes (auto-emits on stroke end), or null when cleared. */
  onChange: (dataUrl: string | null) => void;
  /** Optional pre-filled signature (data URL) — read-only display. */
  value?: string | null;
  /** Height of the pad in px (width is responsive). */
  height?: number;
  /** Disable drawing. */
  disabled?: boolean;
}

/**
 * Canvas-based drawn signature pad. Supports mouse, touch, and pen via
 * Pointer Events. Auto-emits a base64 PNG on every stroke completion — no
 * manual "adopt" step required.
 */
const SignaturePad = ({
  onChange,
  value,
  height = 180,
  disabled = false,
}: SignaturePadProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [isEmpty, setIsEmpty] = useState(!value);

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
    if (disabled) return;
    e.preventDefault();
    canvasRef.current?.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastPointRef.current = getPoint(e);
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || disabled) return;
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
    // Auto-adopt: emit the latest signature whenever a stroke completes.
    const dataUrl = canvasRef.current?.toDataURL("image/png") || null;
    onChange(dataUrl);
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setIsEmpty(true);
    onChange(null);
  };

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
      <div className="flex items-center justify-between gap-2 text-xs">
        {isEmpty ? (
          <span className="text-muted-foreground">Use your finger, stylus, or mouse.</span>
        ) : (
          <span className="text-green-600 dark:text-green-400 font-semibold flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> Signature captured
          </span>
        )}
        <button
          type="button"
          onClick={clear}
          disabled={isEmpty || disabled}
          className="flex items-center gap-1 text-muted-foreground hover:text-foreground disabled:opacity-40"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Clear
        </button>
      </div>
    </div>
  );
};

export default SignaturePad;
