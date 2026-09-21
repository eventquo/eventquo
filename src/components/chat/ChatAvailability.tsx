import { useEffect, useState } from "react";

export interface AvailablePerson {
  name: string;
  avatar_url: string | null;
}

interface Props {
  orgId: string;
}

const POLL_MS = 45_000;

export const useChatAvailability = (orgId: string, enabled: boolean) => {
  const [people, setPeople] = useState<AvailablePerson[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!enabled || !orgId) return;
    let cancelled = false;

    const fetchAvailability = async () => {
      try {
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/guest-chat`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            },
            body: JSON.stringify({ action: "get_availability", org_id: orgId }),
          }
        );
        const data = await res.json();
        if (!cancelled) setPeople(Array.isArray(data.people) ? data.people : []);
      } catch {
        if (!cancelled) setPeople([]);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    };

    fetchAvailability();
    const interval = setInterval(fetchAvailability, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [orgId, enabled]);

  return { people, loaded };
};

const initials = (name: string) => name.trim().charAt(0).toUpperCase() || "?";

const ChatAvailabilityHeader = ({ people }: { people: AvailablePerson[] }) => {
  const online = people.length > 0;
  const shown = people.slice(0, 3);
  const extra = people.length - shown.length;

  const names = shown.map((p) => p.name);
  let label = "We're away right now";
  if (online) {
    if (names.length === 1) label = `${names[0]} is available now`;
    else if (extra > 0) label = `${names.join(", ")} +${extra} more are available now`;
    else label = `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]} are available now`;
  }

  return (
    <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-muted/40">
      {online && (
        <div className="flex -space-x-2">
          {shown.map((p, i) =>
            p.avatar_url ? (
              <img
                key={i}
                src={p.avatar_url}
                alt={p.name}
                className="w-6 h-6 rounded-full border-2 border-background object-cover"
              />
            ) : (
              <div
                key={i}
                className="w-6 h-6 rounded-full border-2 border-background bg-accent text-accent-foreground text-[10px] font-semibold flex items-center justify-center"
              >
                {initials(p.name)}
              </div>
            )
          )}
        </div>
      )}
      <span
        className={`w-2 h-2 rounded-full shrink-0 ${online ? "bg-green-500" : "bg-muted-foreground/50"}`}
      />
      <p className="text-[11px] font-sans text-muted-foreground leading-tight">
        {label}
        {!online && (
          <span className="block">Leave a message and we'll reply by email.</span>
        )}
      </p>
    </div>
  );
};

export default ChatAvailabilityHeader;
export type { Props };
