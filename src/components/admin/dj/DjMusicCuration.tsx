import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Music, Plus, Trash2, Ban, Star, ListMusic } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

interface Track {
  id: string;
  title: string;
  artist: string;
  category: string;
  genre_tag: string;
  notes: string;
  sort_order: number;
}

const CATEGORY_CONFIG: Record<string, { label: string; color: string; icon: typeof Star; max?: number }> = {
  must_play: { label: "Must-Play", color: "bg-green-100 text-green-800 border-green-200", icon: Star, max: 20 },
  play_if_possible: { label: "Play If Possible", color: "bg-blue-100 text-blue-800 border-blue-200", icon: ListMusic },
  do_not_play: { label: "Do Not Play", color: "bg-red-100 text-red-800 border-red-200", icon: Ban },
};

const GENRE_OPTIONS = ["Top 40", "90s Hip Hop", "Country", "R&B", "EDM", "Latin", "Rock", "Jazz", "Reggae", "Indie", "80s", "Motown", "Disco"];

const DjMusicCuration = ({ tripId }: { tripId: string }) => {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>("must_play");
  const [addingTrack, setAddingTrack] = useState(false);
  const [newTrack, setNewTrack] = useState({ title: "", artist: "", genre_tag: "" });

  const fetchTracks = async () => {
    const { data } = await (supabase.from("dj_music_tracks" as any).select("*").eq("trip_id", tripId).order("sort_order") as any);
    setTracks((data || []) as Track[]);
    setLoading(false);
  };

  useEffect(() => { fetchTracks(); }, [tripId]);

  const addTrack = async () => {
    if (!newTrack.title.trim()) return;
    const mustPlayCount = tracks.filter(t => t.category === "must_play").length;
    if (activeCategory === "must_play" && mustPlayCount >= 20) {
      toast.error("Must-Play list is capped at 20 tracks to protect your creative flow");
      return;
    }
    await (supabase.from("dj_music_tracks" as any).insert({
      trip_id: tripId,
      title: newTrack.title,
      artist: newTrack.artist,
      category: activeCategory,
      genre_tag: newTrack.genre_tag,
      sort_order: tracks.filter(t => t.category === activeCategory).length,
    }) as any);
    setNewTrack({ title: "", artist: "", genre_tag: "" });
    setAddingTrack(false);
    fetchTracks();
    toast.success("Track added");
  };

  const deleteTrack = async (id: string) => {
    await (supabase.from("dj_music_tracks" as any).delete().eq("id", id) as any);
    fetchTracks();
    toast.success("Track removed");
  };

  if (loading) return <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;

  const filteredTracks = tracks.filter(t => t.category === activeCategory);
  const mustPlayCount = tracks.filter(t => t.category === "must_play").length;

  // Genre heatmap
  const genreCounts: Record<string, number> = {};
  tracks.filter(t => t.category !== "do_not_play" && t.genre_tag).forEach(t => {
    genreCounts[t.genre_tag] = (genreCounts[t.genre_tag] || 0) + 1;
  });
  const totalGenre = Object.values(genreCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><Music className="w-4 h-4 text-accent" /></span>
          Vibe & Music Curation
        </h2>
      </div>

      {/* Genre Heatmap */}
      {totalGenre > 0 && (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Genre Breakdown</p>
          <div className="flex rounded-lg overflow-hidden h-6">
            {Object.entries(genreCounts).sort((a, b) => b[1] - a[1]).map(([genre, count], i) => {
              const pct = Math.round((count / totalGenre) * 100);
              const colors = ["bg-accent", "bg-primary", "bg-green-500", "bg-blue-500", "bg-purple-500", "bg-orange-500", "bg-pink-500", "bg-yellow-500"];
              return (
                <div
                  key={genre}
                  className={`${colors[i % colors.length]} flex items-center justify-center text-[10px] font-bold text-white transition-all`}
                  style={{ width: `${pct}%`, minWidth: pct > 5 ? "auto" : "20px" }}
                  title={`${genre}: ${pct}%`}
                >
                  {pct >= 15 && `${genre} ${pct}%`}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2 mt-2">
            {Object.entries(genreCounts).sort((a, b) => b[1] - a[1]).map(([genre, count], i) => {
              const pct = Math.round((count / totalGenre) * 100);
              const colors = ["bg-accent", "bg-primary", "bg-green-500", "bg-blue-500", "bg-purple-500", "bg-orange-500", "bg-pink-500", "bg-yellow-500"];
              return (
                <span key={genre} className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <span className={`w-2 h-2 rounded-full ${colors[i % colors.length]}`} />
                  {genre} ({pct}%)
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Category Tabs */}
      <div className="flex gap-1 bg-muted/50 rounded-lg p-1">
        {Object.entries(CATEGORY_CONFIG).map(([key, cfg]) => {
          const count = tracks.filter(t => t.category === key).length;
          return (
            <button
              key={key}
              onClick={() => setActiveCategory(key)}
              className={`flex-1 flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-all ${
                activeCategory === key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <cfg.icon className="w-3.5 h-3.5" />
              {cfg.label}
              <span className="text-[10px] opacity-60">({count}{cfg.max ? `/${cfg.max}` : ""})</span>
            </button>
          );
        })}
      </div>

      {/* Track List */}
      <div className="space-y-1.5">
        {filteredTracks.length === 0 && !addingTrack && (
          <p className="text-sm text-muted-foreground py-4 text-center">
            {activeCategory === "do_not_play" ? "No blocked songs yet. Add songs the DJ should never play." : "No tracks added yet."}
          </p>
        )}
        {filteredTracks.map((track, idx) => (
          <div key={track.id} className={`flex items-center gap-3 p-3 rounded-lg border ${activeCategory === "do_not_play" ? "border-destructive/20 bg-destructive/5" : "border-border bg-card"}`}>
            <span className="text-xs text-muted-foreground w-5 text-right font-mono">{idx + 1}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">{track.title}</p>
              {track.artist && <p className="text-[11px] text-muted-foreground">{track.artist}</p>}
            </div>
            {track.genre_tag && (
              <Badge variant="outline" className="text-[10px] shrink-0">{track.genre_tag}</Badge>
            )}
            <button onClick={() => deleteTrack(track.id)} className="text-muted-foreground hover:text-destructive transition-colors shrink-0">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}

        {/* Add Track Form */}
        {addingTrack ? (
          <div className="p-3 rounded-lg border border-accent/30 bg-accent/5 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Song title *" value={newTrack.title} onChange={(e) => setNewTrack({ ...newTrack, title: e.target.value })} autoFocus />
              <Input placeholder="Artist" value={newTrack.artist} onChange={(e) => setNewTrack({ ...newTrack, artist: e.target.value })} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {GENRE_OPTIONS.map((g) => (
                <button
                  key={g}
                  onClick={() => setNewTrack({ ...newTrack, genre_tag: newTrack.genre_tag === g ? "" : g })}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition-all ${
                    newTrack.genre_tag === g ? "bg-accent text-accent-foreground border-accent" : "border-border text-muted-foreground hover:border-accent/40"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={addTrack} disabled={!newTrack.title.trim()}>Add</Button>
              <Button size="sm" variant="ghost" onClick={() => { setAddingTrack(false); setNewTrack({ title: "", artist: "", genre_tag: "" }); }}>Cancel</Button>
            </div>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setAddingTrack(true)} className="gap-1.5 w-full mt-2">
            <Plus className="w-3.5 h-3.5" /> Add Track
          </Button>
        )}
      </div>
    </div>
  );
};

export default DjMusicCuration;
