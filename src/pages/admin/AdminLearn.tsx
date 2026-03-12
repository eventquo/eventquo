import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { BookOpen, CheckCircle2, Circle, Play, ChevronDown, ChevronRight } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface Lesson {
  id: string;
  title: string;
  description: string | null;
  youtube_url: string;
  duration_seconds: number | null;
  sort_order: number;
}

interface Module {
  id: string;
  title: string;
  description: string | null;
  sort_order: number;
  lessons: Lesson[];
}

const extractYouTubeId = (url: string): string | null => {
  const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([^&?\s]+)/);
  return match?.[1] || null;
};

const formatDuration = (seconds: number | null) => {
  if (!seconds) return "";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
};

const AdminLearn = () => {
  const { user } = useAuth();
  const [modules, setModules] = useState<Module[]>([]);
  const [completedLessons, setCompletedLessons] = useState<Set<string>>(new Set());
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      const [{ data: mods }, { data: lessons }, { data: progress }] = await Promise.all([
        supabase.from("learning_modules").select("*").eq("is_published", true).order("sort_order"),
        supabase.from("learning_lessons").select("*").eq("is_published", true).order("sort_order"),
        supabase.from("learning_progress").select("lesson_id").eq("user_id", user!.id),
      ]);

      const completedIds = new Set((progress || []).map((p: any) => p.lesson_id));
      setCompletedLessons(completedIds);

      const moduleMap: Module[] = (mods || []).map((m: any) => ({
        ...m,
        lessons: (lessons || []).filter((l: any) => l.module_id === m.id),
      }));
      setModules(moduleMap);

      // Expand all modules by default, auto-select first incomplete lesson
      const allIds = new Set(moduleMap.map((m) => m.id));
      setExpandedModules(allIds);

      if (!activeLesson) {
        for (const mod of moduleMap) {
          const next = mod.lessons.find((l) => !completedIds.has(l.id));
          if (next) { setActiveLesson(next); break; }
        }
        if (!activeLesson && moduleMap[0]?.lessons[0]) {
          setActiveLesson(moduleMap[0].lessons[0]);
        }
      }

      setLoading(false);
    };
    if (user) fetchData();
  }, [user]);

  const toggleModule = (id: string) => {
    setExpandedModules((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const markComplete = async (lessonId: string) => {
    if (!user) return;
    const { error } = await supabase.from("learning_progress").insert({ user_id: user.id, lesson_id: lessonId });
    if (error && error.code !== "23505") { toast.error("Failed to save progress"); return; }
    setCompletedLessons((prev) => new Set(prev).add(lessonId));
    toast.success("Lesson completed!");

    // Auto-advance to next lesson
    for (const mod of modules) {
      for (let i = 0; i < mod.lessons.length; i++) {
        if (mod.lessons[i].id === lessonId && mod.lessons[i + 1]) {
          setActiveLesson(mod.lessons[i + 1]);
          return;
        }
      }
    }
  };

  const markIncomplete = async (lessonId: string) => {
    if (!user) return;
    await supabase.from("learning_progress").delete().eq("user_id", user.id).eq("lesson_id", lessonId);
    setCompletedLessons((prev) => { const next = new Set(prev); next.delete(lessonId); return next; });
  };

  const totalLessons = modules.reduce((sum, m) => sum + m.lessons.length, 0);
  const completedCount = completedLessons.size;
  const progressPct = totalLessons ? Math.round((completedCount / totalLessons) * 100) : 0;

  if (loading) {
    return (
      <div>
        <AdminPageHeader title="Learn" subtitle="Video tutorials and training modules" />
        <div className="flex items-center justify-center py-20 text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (modules.length === 0) {
    return (
      <div>
        <AdminPageHeader title="Learn" subtitle="Video tutorials and training modules" />
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <BookOpen className="w-12 h-12 text-muted-foreground/40 mb-3" />
          <p className="text-muted-foreground">No learning content available yet.</p>
          <p className="text-sm text-muted-foreground/60">Check back soon!</p>
        </div>
      </div>
    );
  }

  const youtubeId = activeLesson ? extractYouTubeId(activeLesson.youtube_url) : null;

  return (
    <div>
      <AdminPageHeader title="Learn" subtitle="Video tutorials and training modules" />

      {/* Progress bar */}
      <div className="mb-6 rounded-lg border border-border bg-card p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-foreground">Your Progress</span>
          <span className="text-sm text-muted-foreground">{completedCount}/{totalLessons} lessons · {progressPct}%</span>
        </div>
        <Progress value={progressPct} className="h-2" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Video player */}
        <div className="lg:col-span-2 space-y-4">
          {activeLesson && youtubeId ? (
            <>
              <div className="rounded-lg overflow-hidden border border-border bg-black aspect-video">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&modestbranding=1&showinfo=0&iv_load_policy=3&color=white&playsinline=1&controls=1&disablekb=0&fs=1&cc_load_policy=0&origin=${window.location.origin}`}
                  title={activeLesson.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full"
                />
              </div>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">{activeLesson.title}</h2>
                  {activeLesson.description && (
                    <p className="text-sm text-muted-foreground mt-1">{activeLesson.description}</p>
                  )}
                </div>
                {completedLessons.has(activeLesson.id) ? (
                  <Button variant="outline" size="sm" onClick={() => markIncomplete(activeLesson.id)} className="shrink-0 gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Completed
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => markComplete(activeLesson.id)} className="shrink-0 gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Mark Complete
                  </Button>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-border bg-muted aspect-video flex items-center justify-center">
              <p className="text-muted-foreground">Select a lesson to start watching</p>
            </div>
          )}
        </div>

        {/* Module list */}
        <div className="space-y-2">
          {modules.map((mod) => {
            const modCompleted = mod.lessons.filter((l) => completedLessons.has(l.id)).length;
            const isExpanded = expandedModules.has(mod.id);
            return (
              <div key={mod.id} className="rounded-lg border border-border bg-card overflow-hidden">
                <button
                  onClick={() => toggleModule(mod.id)}
                  className="flex items-center gap-2 w-full px-4 py-3 text-left hover:bg-accent/50 transition-colors"
                >
                  {isExpanded ? <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground truncate">{mod.title}</p>
                    <p className="text-xs text-muted-foreground">{modCompleted}/{mod.lessons.length} complete</p>
                  </div>
                </button>
                {isExpanded && (
                  <div className="border-t border-border divide-y divide-border">
                    {mod.lessons.map((lesson) => {
                      const isComplete = completedLessons.has(lesson.id);
                      const isActive = activeLesson?.id === lesson.id;
                      return (
                        <button
                          key={lesson.id}
                          onClick={() => setActiveLesson(lesson)}
                          className={cn(
                            "flex items-center gap-2.5 w-full px-4 py-2.5 text-left transition-colors text-sm",
                            isActive ? "bg-primary/10 text-primary" : "hover:bg-accent/50 text-foreground"
                          )}
                        >
                          {isComplete ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : isActive ? (
                            <Play className="w-4 h-4 text-primary shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-muted-foreground/40 shrink-0" />
                          )}
                          <span className={cn("flex-1 truncate", isComplete && "line-through text-muted-foreground")}>{lesson.title}</span>
                          {lesson.duration_seconds && (
                            <span className="text-xs text-muted-foreground shrink-0">{formatDuration(lesson.duration_seconds)}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default AdminLearn;
