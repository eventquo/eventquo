import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

const DISMISS_KEY = "eq-learn-dismissed";

export function useLearnProgress() {
  const { user } = useAuth();
  const [totalLessons, setTotalLessons] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(DISMISS_KEY) === "true"; } catch { return false; }
  });

  useEffect(() => {
    if (!user) return;
    const fetch = async () => {
      const [{ count: total }, { data: progress }] = await Promise.all([
        supabase.from("learning_lessons").select("id", { count: "exact", head: true }).eq("is_published", true),
        supabase.from("learning_progress").select("lesson_id").eq("user_id", user.id),
      ]);
      setTotalLessons(total ?? 0);
      setCompletedCount(progress?.length ?? 0);
      setLoading(false);
    };
    fetch();
  }, [user]);

  const isFullyCompleted = !loading && totalLessons > 0 && completedCount >= totalLessons;
  const progressPct = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

  /** Whether Learn should show in sidebar (not dismissed AND not fully completed) */
  const showInSidebar = !loading && totalLessons > 0 && !dismissed && !isFullyCompleted;

  /** Whether Learn should appear in Settings (dismissed OR fully completed) */
  const showInSettings = !loading && totalLessons > 0 && (dismissed || isFullyCompleted);

  const dismiss = useCallback(() => {
    setDismissed(true);
    try { localStorage.setItem(DISMISS_KEY, "true"); } catch {}
  }, []);

  return { totalLessons, completedCount, progressPct, isFullyCompleted, dismissed, showInSidebar, showInSettings, dismiss, loading };
}
