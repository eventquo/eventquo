import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, GripVertical, Pencil, Trash2, BookOpen, Video } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Lesson {
  id: string;
  module_id: string;
  title: string;
  description: string | null;
  youtube_url: string;
  duration_seconds: number | null;
  sort_order: number;
  is_published: boolean;
}

interface Module {
  id: string;
  title: string;
  description: string | null;
  sort_order: number;
  is_published: boolean;
  lessons: Lesson[];
}

const SuperAdminLearning = () => {
  const [modules, setModules] = useState<Module[]>([]);
  const [loading, setLoading] = useState(true);

  // Module dialog
  const [moduleDialog, setModuleDialog] = useState(false);
  const [editingModule, setEditingModule] = useState<Module | null>(null);
  const [moduleForm, setModuleForm] = useState({ title: "", description: "", is_published: false });

  // Lesson dialog
  const [lessonDialog, setLessonDialog] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [lessonModuleId, setLessonModuleId] = useState<string>("");
  const [lessonForm, setLessonForm] = useState({ title: "", description: "", youtube_url: "", duration_seconds: "", is_published: false });

  // Drag state
  const [dragType, setDragType] = useState<"module" | "lesson" | null>(null);
  const [dragModuleId, setDragModuleId] = useState<string | null>(null);
  const [dragLessonId, setDragLessonId] = useState<string | null>(null);
  const [dragOverModuleId, setDragOverModuleId] = useState<string | null>(null);
  const [dragOverLessonId, setDragOverLessonId] = useState<string | null>(null);
  const [dragParentModuleId, setDragParentModuleId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    const [{ data: mods }, { data: lessons }] = await Promise.all([
      supabase.from("learning_modules").select("*").order("sort_order"),
      supabase.from("learning_lessons").select("*").order("sort_order"),
    ]);
    const moduleMap: Module[] = (mods || []).map((m: any) => ({
      ...m,
      lessons: (lessons || []).filter((l: any) => l.module_id === m.id),
    }));
    setModules(moduleMap);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // --- Module drag handlers ---
  const onModuleDragStart = (e: React.DragEvent, modId: string) => {
    setDragType("module");
    setDragModuleId(modId);
    e.dataTransfer.effectAllowed = "move";
  };

  const onModuleDragOver = (e: React.DragEvent, modId: string) => {
    if (dragType !== "module") return;
    e.preventDefault();
    setDragOverModuleId(modId);
  };

  const onModuleDrop = async (e: React.DragEvent, targetModId: string) => {
    e.preventDefault();
    if (dragType !== "module" || !dragModuleId || dragModuleId === targetModId) {
      resetDrag();
      return;
    }
    const oldIndex = modules.findIndex((m) => m.id === dragModuleId);
    const newIndex = modules.findIndex((m) => m.id === targetModId);
    if (oldIndex === -1 || newIndex === -1) { resetDrag(); return; }

    const reordered = [...modules];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);

    setModules(reordered);
    resetDrag();

    const updates = reordered.map((m, i) =>
      supabase.from("learning_modules").update({ sort_order: i }).eq("id", m.id)
    );
    await Promise.all(updates);
    toast.success("Module order updated");
  };

  // --- Lesson drag handlers ---
  const onLessonDragStart = (e: React.DragEvent, modId: string, lessonId: string) => {
    e.stopPropagation();
    setDragType("lesson");
    setDragLessonId(lessonId);
    setDragParentModuleId(modId);
    e.dataTransfer.effectAllowed = "move";
  };

  const onLessonDragOver = (e: React.DragEvent, modId: string, lessonId: string) => {
    if (dragType !== "lesson" || dragParentModuleId !== modId) return;
    e.preventDefault();
    e.stopPropagation();
    setDragOverLessonId(lessonId);
  };

  const onLessonDrop = async (e: React.DragEvent, modId: string, targetLessonId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragType !== "lesson" || !dragLessonId || dragLessonId === targetLessonId || dragParentModuleId !== modId) {
      resetDrag();
      return;
    }

    const mod = modules.find((m) => m.id === modId);
    if (!mod) { resetDrag(); return; }

    const oldIndex = mod.lessons.findIndex((l) => l.id === dragLessonId);
    const newIndex = mod.lessons.findIndex((l) => l.id === targetLessonId);
    if (oldIndex === -1 || newIndex === -1) { resetDrag(); return; }

    const reordered = [...mod.lessons];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);

    setModules((prev) =>
      prev.map((m) => (m.id === modId ? { ...m, lessons: reordered } : m))
    );
    resetDrag();

    const updates = reordered.map((l, i) =>
      supabase.from("learning_lessons").update({ sort_order: i }).eq("id", l.id)
    );
    await Promise.all(updates);
    toast.success("Lesson order updated");
  };

  const resetDrag = () => {
    setDragType(null);
    setDragModuleId(null);
    setDragLessonId(null);
    setDragOverModuleId(null);
    setDragOverLessonId(null);
    setDragParentModuleId(null);
  };

  // Module CRUD
  const openModuleDialog = (mod?: Module) => {
    if (mod) {
      setEditingModule(mod);
      setModuleForm({ title: mod.title, description: mod.description || "", is_published: mod.is_published });
    } else {
      setEditingModule(null);
      setModuleForm({ title: "", description: "", is_published: false });
    }
    setModuleDialog(true);
  };

  const saveModule = async () => {
    if (!moduleForm.title.trim()) return;
    if (editingModule) {
      await supabase.from("learning_modules").update({
        title: moduleForm.title, description: moduleForm.description || null, is_published: moduleForm.is_published,
      }).eq("id", editingModule.id);
    } else {
      const maxSort = modules.length ? Math.max(...modules.map((m) => m.sort_order)) + 1 : 0;
      await supabase.from("learning_modules").insert({
        title: moduleForm.title, description: moduleForm.description || null, is_published: moduleForm.is_published, sort_order: maxSort,
      });
    }
    setModuleDialog(false);
    toast.success(editingModule ? "Module updated" : "Module created");
    fetchData();
  };

  const deleteModule = async (id: string) => {
    if (!confirm("Delete this module and all its lessons?")) return;
    await supabase.from("learning_modules").delete().eq("id", id);
    toast.success("Module deleted");
    fetchData();
  };

  // Lesson CRUD
  const openLessonDialog = (moduleId: string, lesson?: Lesson) => {
    setLessonModuleId(moduleId);
    if (lesson) {
      setEditingLesson(lesson);
      setLessonForm({
        title: lesson.title, description: lesson.description || "",
        youtube_url: lesson.youtube_url, duration_seconds: lesson.duration_seconds?.toString() || "",
        is_published: lesson.is_published,
      });
    } else {
      setEditingLesson(null);
      setLessonForm({ title: "", description: "", youtube_url: "", duration_seconds: "", is_published: false });
    }
    setLessonDialog(true);
  };

  const saveLesson = async () => {
    if (!lessonForm.title.trim() || !lessonForm.youtube_url.trim()) return;
    const mod = modules.find((m) => m.id === lessonModuleId);
    if (editingLesson) {
      await supabase.from("learning_lessons").update({
        title: lessonForm.title, description: lessonForm.description || null,
        youtube_url: lessonForm.youtube_url,
        duration_seconds: lessonForm.duration_seconds ? parseInt(lessonForm.duration_seconds) : null,
        is_published: lessonForm.is_published,
      }).eq("id", editingLesson.id);
    } else {
      const maxSort = mod?.lessons.length ? Math.max(...mod.lessons.map((l) => l.sort_order)) + 1 : 0;
      await supabase.from("learning_lessons").insert({
        module_id: lessonModuleId, title: lessonForm.title, description: lessonForm.description || null,
        youtube_url: lessonForm.youtube_url,
        duration_seconds: lessonForm.duration_seconds ? parseInt(lessonForm.duration_seconds) : null,
        is_published: lessonForm.is_published, sort_order: maxSort,
      });
    }
    setLessonDialog(false);
    toast.success(editingLesson ? "Lesson updated" : "Lesson added");
    fetchData();
  };

  const deleteLesson = async (id: string) => {
    if (!confirm("Delete this lesson?")) return;
    await supabase.from("learning_lessons").delete().eq("id", id);
    toast.success("Lesson deleted");
    fetchData();
  };

  if (loading) return <div className="text-[hsl(220,10%,60%)]">Loading...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Learning Content</h1>
          <p className="text-sm text-[hsl(220,10%,60%)]">Manage training modules and video lessons — drag to reorder</p>
        </div>
        <Button onClick={() => openModuleDialog()} className="gap-1.5">
          <Plus className="w-4 h-4" /> Add Module
        </Button>
      </div>

      {modules.length === 0 && (
        <div className="text-center py-16 text-[hsl(220,10%,50%)]">
          <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p>No modules yet. Create your first module to get started.</p>
        </div>
      )}

      <div className="space-y-4">
        {modules.map((mod) => (
          <div
            key={mod.id}
            draggable
            onDragStart={(e) => onModuleDragStart(e, mod.id)}
            onDragOver={(e) => onModuleDragOver(e, mod.id)}
            onDrop={(e) => onModuleDrop(e, mod.id)}
            onDragEnd={resetDrag}
            className={cn(
              "rounded-lg border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] overflow-hidden transition-all",
              dragOverModuleId === mod.id && dragType === "module" && "ring-2 ring-[hsl(210,100%,55%)] border-[hsl(210,100%,55%)]"
            )}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[hsl(220,15%,20%)]">
              <GripVertical className="w-4 h-4 text-[hsl(220,10%,40%)] shrink-0 cursor-grab active:cursor-grabbing" />
              <BookOpen className="w-4 h-4 text-[hsl(210,100%,55%)] shrink-0" />
              <div className="flex-1 min-w-0">
                <span className="text-sm font-medium text-white">{mod.title}</span>
                {!mod.is_published && <span className="ml-2 text-[10px] uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400">Draft</span>}
              </div>
              <span className="text-xs text-[hsl(220,10%,50%)]">{mod.lessons.length} lessons</span>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openModuleDialog(mod)}><Pencil className="w-3.5 h-3.5" /></Button>
              <Button variant="ghost" size="icon" className="h-7 w-7 text-red-400 hover:text-red-300" onClick={() => deleteModule(mod.id)}><Trash2 className="w-3.5 h-3.5" /></Button>
            </div>
            <div className="divide-y divide-[hsl(220,15%,18%)]">
              {mod.lessons.map((lesson) => (
                <div
                  key={lesson.id}
                  draggable
                  onDragStart={(e) => onLessonDragStart(e, mod.id, lesson.id)}
                  onDragOver={(e) => onLessonDragOver(e, mod.id, lesson.id)}
                  onDrop={(e) => onLessonDrop(e, mod.id, lesson.id)}
                  onDragEnd={resetDrag}
                  className={cn(
                    "flex items-center gap-3 px-4 py-2.5 pl-6 transition-all",
                    dragOverLessonId === lesson.id && dragType === "lesson" && "bg-[hsl(210,100%,55%,0.1)] ring-1 ring-inset ring-[hsl(210,100%,55%,0.3)]"
                  )}
                >
                  <GripVertical className="w-3.5 h-3.5 text-[hsl(220,10%,35%)] shrink-0 cursor-grab active:cursor-grabbing" />
                  <Video className="w-3.5 h-3.5 text-[hsl(220,10%,50%)] shrink-0" />
                  <span className="text-sm text-[hsl(220,10%,75%)] flex-1 truncate">{lesson.title}</span>
                  {!lesson.is_published && <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400">Draft</span>}
                  {lesson.duration_seconds && <span className="text-xs text-[hsl(220,10%,40%)]">{Math.floor(lesson.duration_seconds / 60)}m</span>}
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openLessonDialog(mod.id, lesson)}><Pencil className="w-3.5 h-3.5" /></Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-red-400 hover:text-red-300" onClick={() => deleteLesson(lesson.id)}><Trash2 className="w-3.5 h-3.5" /></Button>
                </div>
              ))}
            </div>
            <div className="px-4 py-2 border-t border-[hsl(220,15%,18%)]">
              <Button variant="ghost" size="sm" className="text-xs gap-1 text-[hsl(210,100%,55%)]" onClick={() => openLessonDialog(mod.id)}>
                <Plus className="w-3 h-3" /> Add Lesson
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* Module Dialog */}
      <Dialog open={moduleDialog} onOpenChange={setModuleDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingModule ? "Edit Module" : "New Module"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Title</Label><Input value={moduleForm.title} onChange={(e) => setModuleForm((p) => ({ ...p, title: e.target.value }))} /></div>
            <div><Label>Description</Label><Textarea value={moduleForm.description} onChange={(e) => setModuleForm((p) => ({ ...p, description: e.target.value }))} rows={2} /></div>
            <div className="flex items-center gap-2">
              <Switch checked={moduleForm.is_published} onCheckedChange={(v) => setModuleForm((p) => ({ ...p, is_published: v }))} />
              <Label>Published</Label>
            </div>
          </div>
          <DialogFooter><Button onClick={saveModule}>Save</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lesson Dialog */}
      <Dialog open={lessonDialog} onOpenChange={setLessonDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingLesson ? "Edit Lesson" : "New Lesson"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Title</Label><Input value={lessonForm.title} onChange={(e) => setLessonForm((p) => ({ ...p, title: e.target.value }))} /></div>
            <div><Label>Description</Label><Textarea value={lessonForm.description} onChange={(e) => setLessonForm((p) => ({ ...p, description: e.target.value }))} rows={2} /></div>
            <div><Label>YouTube URL</Label><Input value={lessonForm.youtube_url} onChange={(e) => setLessonForm((p) => ({ ...p, youtube_url: e.target.value }))} placeholder="https://youtube.com/watch?v=..." /></div>
            <div><Label>Duration (seconds)</Label><Input type="number" value={lessonForm.duration_seconds} onChange={(e) => setLessonForm((p) => ({ ...p, duration_seconds: e.target.value }))} placeholder="e.g. 300 for 5 minutes" /></div>
            <div className="flex items-center gap-2">
              <Switch checked={lessonForm.is_published} onCheckedChange={(v) => setLessonForm((p) => ({ ...p, is_published: v }))} />
              <Label>Published</Label>
            </div>
          </div>
          <DialogFooter><Button onClick={saveLesson}>Save</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SuperAdminLearning;
