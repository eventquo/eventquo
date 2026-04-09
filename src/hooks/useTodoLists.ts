import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import type { TodoList } from "@/types/todoList";

export const useTodoLists = () => {
  const { orgId } = useOrgId();
  const { user } = useAuth();
  const [lists, setLists] = useState<TodoList[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLists = useCallback(async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("todo_lists" as any) as any)
      .select("*")
      .eq("org_id", orgId)
      .order("sort_order", { ascending: true });

    // Get task counts per list
    const { data: todos } = await (supabase.from("todos" as any) as any)
      .select("id, list_id, status")
      .eq("org_id", orgId)
      .in("status", ["open", "in_progress"]);

    const countMap: Record<string, number> = {};
    (todos || []).forEach((t: any) => {
      const lid = t.list_id || "unassigned";
      countMap[lid] = (countMap[lid] || 0) + 1;
    });

    const enriched = (data || []).map((l: any) => ({
      ...l,
      task_count: countMap[l.id] || 0,
    }));

    setLists(enriched);
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    fetchLists();
  }, [fetchLists]);

  const ensureSystemLists = useCallback(async () => {
    if (!orgId || !user) return;
    // Check if system lists exist
    const { data: existing } = await (supabase.from("todo_lists" as any) as any)
      .select("system_key")
      .eq("org_id", orgId)
      .eq("list_type", "system");

    const existingKeys = (existing || []).map((l: any) => l.system_key);
    const toCreate: any[] = [];

    if (!existingKeys.includes("general")) {
      toCreate.push({
        org_id: orgId,
        name: "General",
        list_type: "system",
        system_key: "general",
        icon: "inbox",
        color: "#6366f1",
        sort_order: 0,
        created_by: user.id,
      });
    }

    if (!existingKeys.includes("event_todos")) {
      toCreate.push({
        org_id: orgId,
        name: "Event To Dos",
        list_type: "system",
        system_key: "event_todos",
        icon: "calendar-check",
        color: "#f59e0b",
        sort_order: 1,
        created_by: user.id,
      });
    }

    if (toCreate.length > 0) {
      await (supabase.from("todo_lists" as any) as any).insert(toCreate);
      await fetchLists();
    }
  }, [orgId, user, fetchLists]);

  const createList = useCallback(async (name: string, color?: string, icon?: string) => {
    if (!orgId || !user) return null;
    const maxSort = lists.reduce((max, l) => Math.max(max, l.sort_order), 0);
    const { data, error } = await (supabase.from("todo_lists" as any) as any)
      .insert({
        org_id: orgId,
        name: name.trim(),
        list_type: "custom",
        icon: icon || "list",
        color: color || "#6366f1",
        sort_order: maxSort + 1,
        created_by: user.id,
      })
      .select("*")
      .single();

    if (error) { toast.error("Failed to create list"); return null; }
    toast.success("List created");
    await fetchLists();
    return data;
  }, [orgId, user, lists, fetchLists]);

  const updateList = useCallback(async (id: string, updates: Partial<Pick<TodoList, "name" | "color" | "icon">>) => {
    const { error } = await (supabase.from("todo_lists" as any) as any)
      .update(updates)
      .eq("id", id);
    if (error) { toast.error("Failed to update list"); return; }
    await fetchLists();
  }, [fetchLists]);

  const deleteList = useCallback(async (id: string) => {
    // Move tasks to general before deleting
    const generalList = lists.find(l => l.system_key === "general");
    if (generalList) {
      await (supabase.from("todos" as any) as any)
        .update({ list_id: generalList.id })
        .eq("list_id", id);
    }
    const { error } = await (supabase.from("todo_lists" as any) as any)
      .delete()
      .eq("id", id);
    if (error) { toast.error("Failed to delete list"); return; }
    toast.success("List deleted");
    await fetchLists();
  }, [lists, fetchLists]);

  return { lists, loading, fetchLists, ensureSystemLists, createList, updateList, deleteList };
};
