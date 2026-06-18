import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { X, Sun, Moon, Type } from "lucide-react";

export default function PresentationMode() {
  const { tripId } = useParams<{ tripId: string }>();
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [dark, setDark] = useState(false);
  const [fontSize, setFontSize] = useState(28);

  useEffect(() => {
    (async () => {
      const { data } = await (supabase.from("ceremony_scripts" as any) as any)
        .select("content_html").eq("trip_id", tripId).maybeSingle();
      setContent((data as any)?.content_html || "Script is empty.");
      setLoading(false);
    })();
  }, [tripId]);

  // Wake Lock
  useEffect(() => {
    let lock: any = null;
    const acquire = async () => {
      try { if ("wakeLock" in navigator) lock = await (navigator as any).wakeLock.request("screen"); } catch {}
    };
    acquire();
    const onVisibility = () => { if (document.visibilityState === "visible") acquire(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { try { lock?.release?.(); } catch {} document.removeEventListener("visibilitychange", onVisibility); };
  }, []);

  if (loading) return <div className="min-h-screen flex items-center justify-center">Loading…</div>;

  return (
    <div className={`min-h-screen ${dark ? "bg-black text-white" : "bg-[#fdfaf3] text-stone-900"}`}>
      <div className="fixed top-3 left-3 right-3 z-10 flex items-center justify-between">
        <Button asChild variant="ghost" size="icon">
          <Link to={`/admin/events/${tripId}`}><X className="w-5 h-5" /></Link>
        </Button>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => setFontSize(s => Math.max(16, s - 2))}><Type className="w-4 h-4" /></Button>
          <span className="text-xs w-8 text-center">{fontSize}</span>
          <Button variant="ghost" size="icon" onClick={() => setFontSize(s => Math.min(60, s + 2))}><Type className="w-5 h-5" /></Button>
          <Button variant="ghost" size="icon" onClick={() => setDark(d => !d)}>
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </Button>
        </div>
      </div>

      <div
        className="max-w-3xl mx-auto px-6 pt-20 pb-32 font-serif leading-loose whitespace-pre-wrap"
        style={{ fontSize: `${fontSize}px` }}
        dangerouslySetInnerHTML={{ __html: content }}
      />
    </div>
  );
}
