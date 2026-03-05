import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface CardDefinition {
  key: string;
  label: string;
}

export function useCardPreferences(page: string, cards: CardDefinition[]) {
  const { user } = useAuth();
  const [hiddenCards, setHiddenCards] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("user_card_preferences" as any)
        .select("hidden_cards")
        .eq("user_id", user.id)
        .eq("page", page)
        .maybeSingle();
      if (data && Array.isArray((data as any).hidden_cards)) {
        setHiddenCards(new Set((data as any).hidden_cards as string[]));
      }
      setLoaded(true);
    })();
  }, [user, page]);

  const toggleCard = useCallback(async (cardKey: string) => {
    if (!user) return;
    const next = new Set(hiddenCards);
    if (next.has(cardKey)) next.delete(cardKey);
    else next.add(cardKey);
    setHiddenCards(next);

    const arr = Array.from(next);
    await (supabase.from("user_card_preferences" as any) as any).upsert(
      { user_id: user.id, page, hidden_cards: arr, updated_at: new Date().toISOString() },
      { onConflict: "user_id,page" }
    );
  }, [user, page, hiddenCards]);

  const isVisible = useCallback((cardKey: string) => !hiddenCards.has(cardKey), [hiddenCards]);

  return { cards, hiddenCards, toggleCard, isVisible, loaded };
}
