import { useEffect, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import confetti from "canvas-confetti";
import { Tv, WifiOff } from "lucide-react";

const STORAGE_KEY = "tv_device_token_v1";
const POLL_KEY = "tv_pair_poll_v1";
const CELEBRATED_KEY = "tv_celebrated_v1";

const COLOR_HEX: Record<string, string> = {
  primary: "#e2dad4",
  sage: "#a8c4a2",
  sky: "#9ec5e8",
  lavender: "#c8b6e2",
  rose: "#f0a8b8",
  champagne: "#e8d4a0",
};

const PERIOD_LABEL: Record<string, string> = {
  daily: "Today",
  weekly: "This Week",
  monthly: "This Month",
  custom: "This Period",
};

interface Goal {
  id: string;
  name: string;
  target: number;
  count: number;
  period: string;
  color_theme: string;
}
interface BoardData {
  board: { id: string; name: string };
  org: { name: string; logo_url: string | null };
  device: { id: string; name: string };
  goals: Goal[];
  served_at: string;
}

export default function TVDashboard() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(STORAGE_KEY));
  const [pairing, setPairing] = useState<{ code: string; expires_at: string } | null>(null);
  const [data, setData] = useState<BoardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [now, setNow] = useState(new Date());
  const rotateRef = useRef<number | null>(null);
  const refreshRef = useRef<number | null>(null);
  const pollRef = useRef<number | null>(null);

  // Tick clock
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // Start pairing if no token
  useEffect(() => {
    if (token) return;
    void startPairing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function startPairing() {
    setError(null);
    // Reuse poll info if still valid
    const stored = localStorage.getItem(POLL_KEY);
    let pollData: any = null;
    if (stored) {
      try { pollData = JSON.parse(stored); } catch { /* ignore */ }
      if (pollData && new Date(pollData.expires_at) < new Date()) pollData = null;
    }
    if (!pollData) {
      const { data: res, error: err } = await supabase.functions.invoke("tv-dashboard", { body: { action: "pair_start" } });
      if (err || (res as any)?.error) { setError("Could not connect. Retrying…"); setTimeout(startPairing, 5000); return; }
      pollData = res;
      localStorage.setItem(POLL_KEY, JSON.stringify(pollData));
    }
    setPairing({ code: pollData.pairing_code, expires_at: pollData.expires_at });
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(async () => {
      const { data: res } = await supabase.functions.invoke("tv-dashboard", {
        body: { action: "pair_poll", poll_token: pollData.poll_token, device_id: pollData.device_id },
      });
      if ((res as any)?.status === "paired" && (res as any).device_token) {
        const t = (res as any).device_token as string;
        localStorage.setItem(STORAGE_KEY, t);
        localStorage.removeItem(POLL_KEY);
        if (pollRef.current) window.clearInterval(pollRef.current);
        setPairing(null);
        setToken(t);
      }
    }, 3000);
  }

  // Fetch board data
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const fetchData = async () => {
      const { data: res, error: err } = await supabase.functions.invoke("tv-dashboard", {
        body: { action: "board_data", device_token: token },
      });
      if (cancelled) return;
      if (err || (res as any)?.error) {
        const msg = (res as any)?.error || err?.message || "Connection error";
        if (msg === "Unauthorized") {
          // Token revoked — restart pairing
          localStorage.removeItem(STORAGE_KEY);
          setToken(null);
          return;
        }
        setError(msg);
        return;
      }
      setError(null);
      setData(res as BoardData);
    };
    void fetchData();
    refreshRef.current = window.setInterval(fetchData, 60_000);
    return () => {
      cancelled = true;
      if (refreshRef.current) window.clearInterval(refreshRef.current);
    };
  }, [token]);

  // (Auto-rotate removed — all goals shown together)

  // Trigger confetti when a goal hits ≥100% (once per period)
  useEffect(() => {
    if (!data) return;
    const celebrated = JSON.parse(localStorage.getItem(CELEBRATED_KEY) || "{}") as Record<string, string>;
    const periodKey = (g: Goal) => {
      const d = new Date();
      if (g.period === "daily") return d.toISOString().slice(0, 10);
      if (g.period === "monthly") return d.toISOString().slice(0, 7);
      if (g.period === "weekly") {
        const day = d.getDay();
        const diff = (day + 6) % 7;
        const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - diff);
        return monday.toISOString().slice(0, 10);
      }
      return "custom";
    };
    let changed = false;
    for (const g of data.goals) {
      if (g.count >= g.target && g.target > 0) {
        const key = `${g.id}:${periodKey(g)}`;
        if (celebrated[g.id] !== key) {
          fireConfetti(COLOR_HEX[g.color_theme] || "#e2dad4");
          celebrated[g.id] = key;
          changed = true;
        }
      }
    }
    if (changed) localStorage.setItem(CELEBRATED_KEY, JSON.stringify(celebrated));
  }, [data]);

  function fireConfetti(color: string) {
    const burst = (origin: { x: number; y: number }) =>
      confetti({ particleCount: 120, spread: 80, origin, colors: [color, "#ffffff", "#e2dad4"], scalar: 1.4 });
    burst({ x: 0.2, y: 0.6 });
    burst({ x: 0.8, y: 0.6 });
    setTimeout(() => burst({ x: 0.5, y: 0.4 }), 250);
  }

  // ---- Render ----
  if (!token) {
    return (
      <PairingScreen code={pairing?.code} error={error} />
    );
  }

  if (error && !data) {
    return (
      <div className="min-h-screen bg-[#0a0e0e] text-white flex items-center justify-center">
        <div className="text-center">
          <WifiOff className="w-12 h-12 mx-auto mb-4 text-white/40" />
          <p className="text-white/60">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#0a0e0e] text-white flex items-center justify-center">
        <div className="animate-pulse text-white/40">Loading…</div>
      </div>
    );
  }

  if (data.goals.length === 0) {
    return (
      <div className="min-h-screen bg-[#0a0e0e] text-white flex items-center justify-center px-8">
        <div className="text-center max-w-2xl">
          <Tv className="w-16 h-16 mx-auto mb-6 text-white/30" />
          <h1 className="text-4xl font-serif mb-4">{data.board.name}</h1>
          <p className="text-white/60 text-lg">No goals set on this board yet.</p>
        </div>
      </div>
    );
  }

  // Pick a grid that fits all goals nicely
  const n = data.goals.length;
  const cols = n === 1 ? 1 : n === 2 ? 2 : n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const gridCls =
    cols === 1 ? "grid-cols-1" :
    cols === 2 ? "grid-cols-1 md:grid-cols-2" :
    cols === 3 ? "grid-cols-1 md:grid-cols-2 xl:grid-cols-3" :
                 "grid-cols-1 md:grid-cols-2 xl:grid-cols-4";
  // Scale text down as goal count grows
  const sizeTier: "xl" | "lg" | "md" | "sm" =
    n === 1 ? "xl" : n <= 2 ? "lg" : n <= 4 ? "md" : "sm";

  return (
    <>
      <Helmet>
        <title>{data.board.name} — TV Dashboard</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <div className="min-h-screen bg-[#0a0e0e] text-white overflow-hidden relative">
        {/* Header */}
        <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-12 py-8">
          <div className="flex items-center gap-4">
            {data.org.logo_url && <img src={data.org.logo_url} alt="" className="h-10 opacity-90" />}
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-white/40">{data.org.name}</p>
              <p className="text-lg font-serif">{data.board.name}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-2xl font-mono tabular-nums">
              {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </p>
            <p className="text-xs uppercase tracking-[0.3em] text-white/40">
              {now.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })}
            </p>
          </div>
        </div>

        {/* All goals grid */}
        <div className="min-h-screen flex items-center justify-center px-8 pt-32 pb-12">
          <div className={`grid ${gridCls} gap-8 w-full max-w-[1800px]`}>
            {data.goals.map((g) => (
              <GoalCard key={g.id} goal={g} sizeTier={sizeTier} />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

function GoalCard({ goal, sizeTier }: { goal: Goal; sizeTier: "xl" | "lg" | "md" | "sm" }) {
  const pct = Math.min(100, goal.target > 0 ? (goal.count / goal.target) * 100 : 0);
  const hit = goal.count >= goal.target && goal.target > 0;
  const color = COLOR_HEX[goal.color_theme] || "#e2dad4";

  const numberCls =
    sizeTier === "xl" ? "text-[12rem] md:text-[18rem]" :
    sizeTier === "lg" ? "text-[8rem] md:text-[12rem]" :
    sizeTier === "md" ? "text-[6rem] md:text-[8rem]" :
                        "text-[4rem] md:text-[6rem]";
  const titleCls =
    sizeTier === "xl" ? "text-3xl md:text-5xl" :
    sizeTier === "lg" ? "text-2xl md:text-4xl" :
    sizeTier === "md" ? "text-xl md:text-3xl" :
                        "text-lg md:text-2xl";
  const targetCls =
    sizeTier === "xl" ? "text-2xl md:text-3xl" :
    sizeTier === "lg" ? "text-xl md:text-2xl" :
                        "text-base md:text-xl";
  const barCls = sizeTier === "sm" ? "h-3" : sizeTier === "md" ? "h-4" : "h-5 md:h-6";

  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.02] p-8 flex flex-col items-center text-center">
      <p className="text-xs md:text-sm uppercase tracking-[0.4em] text-white/50 mb-3">
        {PERIOD_LABEL[goal.period] || goal.period}
      </p>
      <h2 className={`${titleCls} font-serif mb-6`}>{goal.name}</h2>

      <div className="flex items-baseline gap-3 mb-1">
        <span
          className={`${numberCls} leading-none font-bold tabular-nums transition-all`}
          style={{ color: hit ? color : "#ffffff", textShadow: hit ? `0 0 60px ${color}80` : "none" }}
        >
          {goal.count.toLocaleString()}
        </span>
      </div>
      <p className={`${targetCls} text-white/50 mb-6`}>of {goal.target.toLocaleString()}</p>

      <div className="w-full">
        <div className={`${barCls} bg-white/5 rounded-full overflow-hidden border border-white/10`}>
          <div
            className={`h-full rounded-full transition-all duration-1000 ease-out ${hit ? "animate-pulse" : ""}`}
            style={{ width: `${pct}%`, background: hit ? color : `linear-gradient(90deg, ${color}80, ${color})` }}
          />
        </div>
        <div className="flex justify-between mt-2 text-xs md:text-sm text-white/40">
          <span>{Math.round(pct)}%</span>
          <span>{Math.max(0, goal.target - goal.count).toLocaleString()} to go</span>
        </div>
      </div>

      {hit && (
        <p
          className="mt-6 text-2xl md:text-3xl font-serif tracking-wide animate-scale-in"
          style={{ color, textShadow: `0 0 40px ${color}` }}
        >
          🎉 GOAL HIT
        </p>
      )}
    </div>
  );
}

function PairingScreen({ code, error }: { code?: string; error: string | null }) {
  return (
    <>
      <Helmet>
        <title>Pair TV — EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <div className="min-h-screen bg-[#0a0e0e] text-white flex flex-col items-center justify-center px-8">
        <Tv className="w-16 h-16 mb-8 text-white/40" />
        <p className="text-sm uppercase tracking-[0.4em] text-white/40 mb-4">Pair this TV</p>
        <p className="text-xl text-white/60 mb-8 text-center max-w-xl">
          Go to <strong>Settings → TV Dashboard</strong> in your admin and enter the code below
        </p>
        {code ? (
          <div className="text-[10rem] md:text-[14rem] font-mono tracking-widest tabular-nums leading-none"
               style={{ textShadow: "0 0 80px rgba(226,218,212,0.4)" }}>
            {code.slice(0, 3)}-{code.slice(3)}
          </div>
        ) : (
          <div className="text-xl text-white/40 animate-pulse">Generating code…</div>
        )}
        {error && <p className="mt-8 text-sm text-red-400">{error}</p>}
        <p className="mt-12 text-xs uppercase tracking-[0.3em] text-white/30">Waiting for pairing…</p>
      </div>
    </>
  );
}
