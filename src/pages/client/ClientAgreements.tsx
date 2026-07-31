import { useEffect, useState, useRef, useCallback } from "react";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { supabase } from "@/integrations/supabase/client";
import { useClientPortal } from "@/hooks/useClientPortal";
import OrgSectionHeader from "@/components/client/OrgSectionHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { FileText, Check, Loader2, PenTool, Type } from "lucide-react";
import { toast } from "sonner";

interface Agreement {
  id: string;
  title: string;
  body: string;
  status: string;
  signed_at: string | null;
  signed_by_name: string | null;
  signature_data: string | null;
  signature_method: string | null;
  created_at: string;
  trip_id: string;
  trip_name?: string;
  org_id?: string | null;
}

const ClientAgreements = () => {
  const { clientIds, isPreview, loading: ctxLoading, orgMap, orgIds } = useClientPortal();
  const multiOrg = orgIds.length > 1;
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSign, setShowSign] = useState<Agreement | null>(null);
  const [signMethod, setSignMethod] = useState<"type" | "draw">("type");
  const [typedName, setTypedName] = useState("");
  const [signing, setSigning] = useState(false);

  // Canvas drawing
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  const fetchAgreements = async () => {
    if (ctxLoading || clientIds.length === 0) { setLoading(false); return; }

    // Get trip IDs from direct + trip_clients
    const [{ data: directTrips }, { data: tcTrips }] = await Promise.all([
      supabase.from("trips").select("id, name, org_id").in("client_id", clientIds),
      supabase.from("trip_clients").select("trip_id, trips:trip_id(id, name, org_id)").in("client_id", clientIds),
    ]);

    const tripMap = new Map<string, { name: string; org_id: string | null }>();
    (directTrips || []).forEach(t => tripMap.set(t.id, { name: t.name, org_id: (t as any).org_id }));
    ((tcTrips || []) as any[]).forEach(tc => {
      if (tc.trips) tripMap.set(tc.trips.id, { name: tc.trips.name, org_id: tc.trips.org_id });
    });

    const tripIds = Array.from(tripMap.keys());
    if (tripIds.length === 0) { setLoading(false); return; }

    const { data } = await (supabase.from("agreements" as any).select("*").in("trip_id", tripIds).in("status", ["sent", "signed"]).order("created_at", { ascending: false }) as any);

    const enriched = ((data as Agreement[]) || []).map(a => ({
      ...a,
      trip_name: tripMap.get(a.trip_id)?.name || "Event",
      org_id: tripMap.get(a.trip_id)?.org_id || null,
    }));
    setAgreements(enriched);
    setLoading(false);
  };

  useEffect(() => { fetchAgreements(); }, [clientIds, ctxLoading]);

  const openSign = (a: Agreement) => {
    setShowSign(a);
    setSignMethod("type");
    setTypedName("");
    setHasDrawn(false);
  };

  // Canvas helpers
  const startDraw = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setIsDrawing(true);
    setHasDrawn(true);
    const ctx = canvas.getContext("2d")!;
    const rect = canvas.getBoundingClientRect();
    const pos = "touches" in e ? { x: e.touches[0].clientX - rect.left, y: e.touches[0].clientY - rect.top } : { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  }, []);

  const draw = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const rect = canvas.getBoundingClientRect();
    const pos = "touches" in e ? { x: e.touches[0].clientX - rect.left, y: e.touches[0].clientY - rect.top } : { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#1a1a2e";
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  }, [isDrawing]);

  const stopDraw = useCallback(() => setIsDrawing(false), []);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleSign = async () => {
    if (!showSign) return;
    if (isPreview) { toast.info("Signing disabled in preview mode"); return; }
    let sigData = "";
    let sigName = "";

    if (signMethod === "type") {
      if (!typedName.trim()) { toast.error("Please type your full name"); return; }
      sigData = typedName.trim();
      sigName = typedName.trim();
    } else {
      if (!hasDrawn) { toast.error("Please draw your signature"); return; }
      sigData = canvasRef.current?.toDataURL("image/png") || "";
      sigName = typedName.trim() || "Client";
      if (!typedName.trim()) { toast.error("Please also type your name to confirm"); return; }
    }

    setSigning(true);
    const { error } = await (supabase.from("agreements" as any) as any).update({
      status: "signed",
      signed_at: new Date().toISOString(),
      signed_by_name: sigName,
      signature_data: sigData,
      signature_method: signMethod,
    }).eq("id", showSign.id);

    setSigning(false);
    if (error) { toast.error("Failed to sign agreement"); return; }
    toast.success("Agreement signed successfully!");
    setShowSign(null);
    fetchAgreements();
  };

  if (loading) return <div className="flex items-center justify-center py-12 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…</div>;

  const pending = agreements.filter(a => a.status === "sent");
  const signed = agreements.filter(a => a.status === "signed");

  const groupByOrg = (items: Agreement[]) => {
    if (!multiOrg) return [{ orgId: null, items }];
    const groups: Record<string, Agreement[]> = {};
    items.forEach(a => {
      const oid = a.org_id || "__none__";
      if (!groups[oid]) groups[oid] = [];
      groups[oid].push(a);
    });
    return orgIds
      .filter(oid => groups[oid]?.length)
      .map(oid => ({ orgId: oid, items: groups[oid] }))
      .concat(groups["__none__"]?.length ? [{ orgId: null, items: groups["__none__"] }] : []);
  };

  return (
    <div>
      <h1 className="text-2xl font-serif font-medium text-foreground mb-6">My Agreements</h1>

      {agreements.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <FileText className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">No agreements yet.</p>
        </div>
      ) : (
        <>
          {pending.length > 0 && (
            <div className="mb-8">
              <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-3">Awaiting Your Signature</h2>
              {groupByOrg(pending).map(({ orgId, items }) => (
                <div key={orgId || "none"}>
                  {orgId && orgMap[orgId] && <OrgSectionHeader org={orgMap[orgId]} hide={!multiOrg} />}
                  <div className="space-y-3 mb-4">
                    {items.map(a => (
                      <div key={a.id} className="bg-background border-2 border-accent/30 rounded-sm p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="font-sans font-medium text-foreground">{a.title}</h3>
                            <p className="text-xs text-muted-foreground mt-0.5">{a.trip_name}</p>
                          </div>
                          <Button size="sm" onClick={() => openSign(a)} className="gap-2 shrink-0">
                            <PenTool className="w-4 h-4" /> Review & Sign
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {signed.length > 0 && (
            <div>
              <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-3">Signed Agreements</h2>
              {groupByOrg(signed).map(({ orgId, items }) => (
                <div key={orgId || "none"}>
                  {orgId && orgMap[orgId] && <OrgSectionHeader org={orgMap[orgId]} hide={!multiOrg} />}
                  <div className="space-y-3 mb-4">
                    {items.map(a => (
                      <div key={a.id} className="bg-background border border-border rounded-sm p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-sans font-medium text-foreground">{a.title}</h3>
                              <span className="text-[10px] font-sans font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-accent/10 text-accent">Signed</span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">{a.trip_name}</p>
                            <p className="text-xs text-accent mt-1 flex items-center gap-1">
                              <Check className="w-3 h-3" /> Signed by {a.signed_by_name} on{" "}
                              {new Date(a.signed_at!).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                            </p>
                          </div>
                          <Button size="sm" variant="outline" onClick={() => openSign(a)} className="gap-2 shrink-0">
                            <FileText className="w-4 h-4" /> View
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Sign / View Dialog */}
      <Dialog open={!!showSign} onOpenChange={(open) => { if (!open) setShowSign(null); }}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">{showSign?.title}</DialogTitle>
          </DialogHeader>
          {showSign && (
            <div className="mt-2">
              {/* Contract body */}
              <div className="bg-muted/30 border border-border rounded-sm p-5 mb-6 max-h-[40vh] overflow-y-auto">
                <div
                  className="prose prose-sm max-w-none font-sans text-foreground"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(showSign.body) }}
                />
              </div>

              {showSign.status === "signed" ? (
                <div className="pt-4 border-t border-border">
                  <p className="text-xs text-muted-foreground mb-2">Signature</p>
                  {showSign.signature_method === "draw" && showSign.signature_data ? (
                    <img src={showSign.signature_data} alt="Signature" className="max-h-24 border border-border rounded-sm p-2 bg-background" />
                  ) : (
                    <p className="text-lg font-serif italic text-foreground">{showSign.signature_data}</p>
                  )}
                  <p className="text-xs text-muted-foreground mt-2">
                    Signed by {showSign.signed_by_name} on{" "}
                    {new Date(showSign.signed_at!).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm font-sans font-semibold text-foreground">Sign this agreement</p>

                  {/* Method toggle */}
                  <div className="flex rounded-md border border-border overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setSignMethod("type")}
                      className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium transition-colors ${signMethod === "type" ? "bg-accent text-accent-foreground" : "bg-background text-muted-foreground hover:bg-muted"}`}
                    >
                      <Type className="w-4 h-4" /> Type Name
                    </button>
                    <button
                      type="button"
                      onClick={() => setSignMethod("draw")}
                      className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium transition-colors ${signMethod === "draw" ? "bg-accent text-accent-foreground" : "bg-background text-muted-foreground hover:bg-muted"}`}
                    >
                      <PenTool className="w-4 h-4" /> Draw Signature
                    </button>
                  </div>

                  {/* Name input (always shown) */}
                  <Input
                    placeholder="Type your full legal name *"
                    value={typedName}
                    onChange={(e) => setTypedName(e.target.value)}
                  />

                  {signMethod === "type" && typedName.trim() && (
                    <div className="border border-border rounded-sm p-4 bg-muted/20">
                      <p className="text-xs text-muted-foreground mb-1">Preview</p>
                      <p className="text-2xl font-serif italic text-foreground">{typedName}</p>
                    </div>
                  )}

                  {signMethod === "draw" && (
                    <div>
                      <div className="border border-border rounded-sm bg-background relative">
                        <canvas
                          ref={canvasRef}
                          width={500}
                          height={150}
                          className="w-full h-[150px] cursor-crosshair touch-none"
                          onMouseDown={startDraw}
                          onMouseMove={draw}
                          onMouseUp={stopDraw}
                          onMouseLeave={stopDraw}
                          onTouchStart={startDraw}
                          onTouchMove={draw}
                          onTouchEnd={stopDraw}
                        />
                        {!hasDrawn && (
                          <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground pointer-events-none">
                            Draw your signature here
                          </p>
                        )}
                      </div>
                      <button onClick={clearCanvas} className="text-xs text-muted-foreground hover:text-foreground mt-1 underline">
                        Clear
                      </button>
                    </div>
                  )}

                  <p className="text-xs text-muted-foreground">
                    By clicking "Sign Agreement" you agree to the terms above and confirm your electronic signature is legally binding.
                  </p>

                  <Button onClick={handleSign} disabled={signing || isPreview} className="w-full gap-2">
                    {signing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    {signing ? "Signing…" : "Sign Agreement"}
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ClientAgreements;
