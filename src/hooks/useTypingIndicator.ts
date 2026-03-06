import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

interface UseTypingIndicatorOptions {
  channelName: string;
  userId: string | undefined;
  userName?: string;
}

export function useTypingIndicator({ channelName, userId, userName }: UseTypingIndicatorOptions) {
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const clearTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    if (!userId || !channelName) return;

    const channel = supabase.channel(`typing-${channelName}`);
    channelRef.current = channel;

    channel
      .on("broadcast", { event: "typing" }, (payload) => {
        const senderId = payload.payload?.user_id;
        const senderName = payload.payload?.user_name || "Someone";
        if (senderId === userId) return;

        setTypingUsers((prev) => {
          if (!prev.includes(senderName)) return [...prev, senderName];
          return prev;
        });

        // Clear existing timeout for this user
        const existing = clearTimeoutsRef.current.get(senderId);
        if (existing) clearTimeout(existing);

        // Remove after 3s of no typing
        const timeout = setTimeout(() => {
          setTypingUsers((prev) => prev.filter((n) => n !== senderName));
          clearTimeoutsRef.current.delete(senderId);
        }, 3000);
        clearTimeoutsRef.current.set(senderId, timeout);
      })
      .on("broadcast", { event: "stop_typing" }, (payload) => {
        const senderId = payload.payload?.user_id;
        const senderName = payload.payload?.user_name || "Someone";
        if (senderId === userId) return;
        setTypingUsers((prev) => prev.filter((n) => n !== senderName));
        const existing = clearTimeoutsRef.current.get(senderId);
        if (existing) clearTimeout(existing);
        clearTimeoutsRef.current.delete(senderId);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
      clearTimeoutsRef.current.forEach((t) => clearTimeout(t));
      clearTimeoutsRef.current.clear();
    };
  }, [channelName, userId]);

  const sendTyping = useCallback(() => {
    if (!channelRef.current || !userId) return;
    channelRef.current.send({
      type: "broadcast",
      event: "typing",
      payload: { user_id: userId, user_name: userName || "Someone" },
    });

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      channelRef.current?.send({
        type: "broadcast",
        event: "stop_typing",
        payload: { user_id: userId, user_name: userName || "Someone" },
      });
    }, 2000);
  }, [userId, userName]);

  const stopTyping = useCallback(() => {
    if (!channelRef.current || !userId) return;
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    channelRef.current.send({
      type: "broadcast",
      event: "stop_typing",
      payload: { user_id: userId, user_name: userName || "Someone" },
    });
  }, [userId, userName]);

  return { typingUsers, sendTyping, stopTyping };
}
