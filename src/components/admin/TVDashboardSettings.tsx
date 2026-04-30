import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { Plus, Trash2, Tv, Copy, ExternalLink, Pencil, Check, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

type Board = { id: string; name: string };
type SavedFilter = { id: string; name: string; section: string };
type Goal = {
  id: string;
  board_id: string;
  name: string;
  saved_filter_id: string | null;
  target: number;
  period: "daily" | "weekly" | "monthly" | "custom";
  custom_from: string | null;
  custom_to: string | null;
  color_theme: string;
  sort_order: number;
};
type Device = {
  id: string;
  name: string | null;
  board_id: string | null;
  paired_at: string | null;
  last_seen_at: string | null;
  revoked_at: string | null;
};

const COLOR_THEMES = [
  { key: "primary", label: "Gold" },
  { key: "sage", label: "Sage" },
  { key: "sky", label: "Sky" },
  { key: "lavender", label: "Lavender" },
  { key: "rose", label: "Rose" },
  { key: "champagne", label: "Champagne" },
];

const PERIODS = [
  { key: "daily", label: "Today" },
  { key: "weekly", label: "This Week" },
  { key: "monthly", label: "This Month" },
  { key: "custom", label: "Custom Range" },
];

export default function TVDashboardSettings() {
  const { orgId } = useOrgId();
  const [boards, setBoards] = useState<Board[]>([]);
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [savedFilters, setSavedFilters] = useState<SavedFilter[]>([]);
  const [loading, setLoading] = useState(true);
  const [pairOpen, setPairOpen] = useState(false);
  const [pairCode, setPairCode] = useState("");
  const [pairName, setPairName] = useState("");

  const tvUrl = `${window.location.origin}/tv`;

  useEffect(() => {
    if (!orgId) return;
    void loadAll();
  }, [orgId]);

  useEffect(() => {
    if (activeBoardId) void loadGoals(activeBoardId);
  }, [activeBoardId]);

  async function loadAll() {
    setLoading(true);
    const [b, sf, d] = await Promise.all([
      supabase.from("tv_goal_boards" as any).select("id, name").eq("org_id", orgId).order("created_at"),
      supabase.from("saved_filters").select("id, name, section").eq("org_id", orgId).order("name"),
      supabase.from("tv_devices" as any).select("id, name, board_id, paired_at, last_seen_at, revoked_at").eq("org_id", orgId).order("created_at", { ascending: false }),
    ]);
    const boardList = (b.data as any) || [];
    setBoards(boardList);
    setSavedFilters((sf.data as any) || []);
    setDevices((d.data as any) || []);
    if (boardList.length && !activeBoardId) setActiveBoardId(boardList[0].id);
    setLoading(false);
  }

  async function loadGoals(boardId: string) {
    const { data } = await supabase.from("tv_goals" as any).select("*").eq("board_id", boardId).order("sort_order");
    setGoals((data as any) || []);
  }

  async function createBoard() {
    const name = prompt("Board name (e.g. Sales TV)");
    if (!name?.trim()) return;
    const { data, error } = await supabase.from("tv_goal_boards" as any).insert({ org_id: orgId, name: name.trim() }).select("id, name").single();
    if (error) return toast.error(error.message);
    setBoards([...boards, data as any]);
    setActiveBoardId((data as any).id);
  }

  async function renameBoard(b: Board) {
    const name = prompt("Rename board", b.name);
    if (!name?.trim() || name === b.name) return;
    await supabase.from("tv_goal_boards" as any).update({ name }).eq("id", b.id);
    setBoards(boards.map((x) => (x.id === b.id ? { ...x, name } : x)));
  }

  async function deleteBoard(b: Board) {
    if (!confirm(`Delete board "${b.name}" and all its goals?`)) return;
    await supabase.from("tv_goal_boards" as any).delete().eq("id", b.id);
    const next = boards.filter((x) => x.id !== b.id);
    setBoards(next);
    setActiveBoardId(next[0]?.id || null);
    setGoals([]);
  }

  async function addGoal() {
    if (!activeBoardId) return;
    const { data, error } = await supabase
      .from("tv_goals" as any)
      .insert({
        org_id: orgId,
        board_id: activeBoardId,
        name: "New Goal",
        target: 10,
        period: "weekly",
        color_theme: "primary",
        sort_order: goals.length,
      })
      .select("*")
      .single();
    if (error) return toast.error(error.message);
    setGoals([...goals, data as any]);
  }

  async function updateGoal(id: string, patch: Partial<Goal>) {
    setGoals(goals.map((g) => (g.id === id ? { ...g, ...patch } : g)));
    await supabase.from("tv_goals" as any).update(patch).eq("id", id);
  }

  async function deleteGoal(id: string) {
    if (!confirm("Delete this goal?")) return;
    await supabase.from("tv_goals" as any).delete().eq("id", id);
    setGoals(goals.filter((g) => g.id !== id));
  }

  async function completePairing() {
    if (!pairCode.trim() || !activeBoardId) return toast.error("Enter the code shown on the TV");
    const { data, error } = await supabase.functions.invoke("tv-dashboard", {
      body: { action: "pair_complete", code: pairCode.trim(), board_id: activeBoardId, name: pairName.trim() || "TV" },
    });
    if (error || (data as any)?.error) return toast.error((data as any)?.error || error?.message || "Failed to pair");
    toast.success("TV paired! It should switch to the dashboard within a few seconds.");
    setPairOpen(false);
    setPairCode("");
    setPairName("");
    void loadAll();
  }

  async function revokeDevice(id: string) {
    if (!confirm("Revoke this TV? It will need to be re-paired.")) return;
    await supabase.from("tv_devices" as any).update({ revoked_at: new Date().toISOString() }).eq("id", id);
    void loadAll();
  }

  async function changeDeviceBoard(id: string, boardId: string) {
    await supabase.from("tv_devices" as any).update({ board_id: boardId }).eq("id", id);
    void loadAll();
  }

  async function renameDevice(d: Device) {
    const name = prompt("Rename TV", d.name || "TV");
    if (!name?.trim()) return;
    await supabase.from("tv_devices" as any).update({ name }).eq("id", d.id);
    void loadAll();
  }

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h2 className="text-xl font-serif font-medium flex items-center gap-2">
          <Tv className="w-5 h-5" /> TV Dashboard
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Display real-time goal progress on any TV. Set goals based on your saved filters and watch progress bars fill as your team hits targets.
        </p>
      </div>

      {/* How to use */}
      <Card className="p-5 bg-muted/30">
        <h3 className="font-medium mb-2">How to add a TV</h3>
        <ol className="text-sm text-muted-foreground space-y-1 list-decimal list-inside">
          <li>On the TV's web browser, open: <code className="px-2 py-0.5 bg-background border rounded text-foreground">{tvUrl}</code></li>
          <li>The TV will display a 6-digit pairing code.</li>
          <li>Click "Pair a TV" below, enter the code, and pick which board to display.</li>
        </ol>
        <div className="flex gap-2 mt-3">
          <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(tvUrl); toast.success("URL copied"); }}>
            <Copy className="w-3 h-3 mr-1" /> Copy TV URL
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.open(tvUrl, "_blank")}>
            <ExternalLink className="w-3 h-3 mr-1" /> Open TV View
          </Button>
        </div>
      </Card>

      {/* Boards */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-medium">Boards</h3>
          <Button size="sm" onClick={createBoard}><Plus className="w-3 h-3 mr-1" /> New Board</Button>
        </div>
        {boards.length === 0 ? (
          <Card className="p-6 text-center text-muted-foreground text-sm">
            No boards yet. Create one to start adding goals.
          </Card>
        ) : (
          <div className="flex flex-wrap gap-2">
            {boards.map((b) => (
              <button
                key={b.id}
                onClick={() => setActiveBoardId(b.id)}
                className={`group inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm border transition-colors ${
                  activeBoardId === b.id ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted"
                }`}
              >
                {b.name}
                {activeBoardId === b.id && (
                  <>
                    <Pencil className="w-3 h-3 opacity-70 hover:opacity-100" onClick={(e) => { e.stopPropagation(); renameBoard(b); }} />
                    <Trash2 className="w-3 h-3 opacity-70 hover:opacity-100" onClick={(e) => { e.stopPropagation(); deleteBoard(b); }} />
                  </>
                )}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Goals */}
      {activeBoardId && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-medium">Goals on this board</h3>
            <Button size="sm" onClick={addGoal}><Plus className="w-3 h-3 mr-1" /> Add Goal</Button>
          </div>
          {goals.length === 0 ? (
            <Card className="p-6 text-center text-muted-foreground text-sm">
              No goals yet. Add one below.
            </Card>
          ) : (
            <div className="space-y-3">
              {goals.map((g) => (
                <Card key={g.id} className="p-4">
                  <div className="grid md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-3">
                      <Label className="text-xs">Goal name</Label>
                      <Input value={g.name} onChange={(e) => updateGoal(g.id, { name: e.target.value })} />
                    </div>
                    <div className="md:col-span-3">
                      <Label className="text-xs">Saved filter</Label>
                      <Select value={g.saved_filter_id || ""} onValueChange={(v) => updateGoal(g.id, { saved_filter_id: v })}>
                        <SelectTrigger><SelectValue placeholder="Choose…" /></SelectTrigger>
                        <SelectContent>
                          {savedFilters.map((f) => (
                            <SelectItem key={f.id} value={f.id}>{f.name} <span className="text-muted-foreground">({f.section})</span></SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="md:col-span-2">
                      <Label className="text-xs">Target</Label>
                      <Input type="number" min={1} value={g.target} onChange={(e) => updateGoal(g.id, { target: parseInt(e.target.value) || 1 })} />
                    </div>
                    <div className="md:col-span-2">
                      <Label className="text-xs">Period</Label>
                      <Select value={g.period} onValueChange={(v: any) => updateGoal(g.id, { period: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {PERIODS.map((p) => <SelectItem key={p.key} value={p.key}>{p.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="md:col-span-1">
                      <Label className="text-xs">Color</Label>
                      <Select value={g.color_theme} onValueChange={(v) => updateGoal(g.id, { color_theme: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {COLOR_THEMES.map((c) => <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="md:col-span-1 flex justify-end">
                      <Button variant="ghost" size="icon" onClick={() => deleteGoal(g.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                    </div>
                    {g.period === "custom" && (
                      <>
                        <div className="md:col-span-3">
                          <Label className="text-xs">From</Label>
                          <Input type="date" value={g.custom_from || ""} onChange={(e) => updateGoal(g.id, { custom_from: e.target.value })} />
                        </div>
                        <div className="md:col-span-3">
                          <Label className="text-xs">To</Label>
                          <Input type="date" value={g.custom_to || ""} onChange={(e) => updateGoal(g.id, { custom_to: e.target.value })} />
                        </div>
                      </>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Paired TVs */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-medium">Paired TVs</h3>
          <Button size="sm" onClick={() => setPairOpen(true)} disabled={!activeBoardId}><Plus className="w-3 h-3 mr-1" /> Pair a TV</Button>
        </div>
        {devices.filter((d) => d.paired_at && !d.revoked_at).length === 0 ? (
          <Card className="p-6 text-center text-muted-foreground text-sm">No TVs paired yet.</Card>
        ) : (
          <div className="space-y-2">
            {devices.filter((d) => d.paired_at && !d.revoked_at).map((d) => (
              <Card key={d.id} className="p-3 flex items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{d.name || "TV"}</p>
                  <p className="text-xs text-muted-foreground">
                    Last seen: {d.last_seen_at ? new Date(d.last_seen_at).toLocaleString() : "—"}
                  </p>
                </div>
                <Select value={d.board_id || ""} onValueChange={(v) => changeDeviceBoard(d.id, v)}>
                  <SelectTrigger className="w-48"><SelectValue placeholder="Board" /></SelectTrigger>
                  <SelectContent>
                    {boards.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button variant="ghost" size="sm" onClick={() => renameDevice(d)}><Pencil className="w-3 h-3" /></Button>
                <Button variant="ghost" size="sm" onClick={() => revokeDevice(d.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Pair dialog */}
      <Dialog open={pairOpen} onOpenChange={setPairOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pair a new TV</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Open <code className="px-1.5 py-0.5 bg-muted rounded text-xs">{tvUrl}</code> on the TV browser, then enter the code shown.
            </p>
            <div>
              <Label>6-digit code</Label>
              <Input
                value={pairCode}
                onChange={(e) => setPairCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                className="text-center text-2xl tracking-widest font-mono"
                maxLength={6}
              />
            </div>
            <div>
              <Label>Name this TV (optional)</Label>
              <Input value={pairName} onChange={(e) => setPairName(e.target.value)} placeholder="Sales Floor TV" />
            </div>
            <div className="text-xs text-muted-foreground">
              Will display board: <strong>{boards.find((b) => b.id === activeBoardId)?.name || "—"}</strong>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPairOpen(false)}>Cancel</Button>
            <Button onClick={completePairing}>Pair TV</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
