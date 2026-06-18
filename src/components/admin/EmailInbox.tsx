import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Mail, Send, Eye, MousePointerClick, Loader2, Search, ArrowLeft,
  CheckCheck, Plus, Trash2, Tag, X, ChevronDown, Check, Reply, Forward,
  UserPlus, RefreshCw,
} from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useConnectedInbox } from "@/hooks/useConnectedInbox";
import EmailComposer from "./EmailComposer";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { toast } from "sonner";
import EmailFolderRail from "./EmailFolderRail";
import { useEmailActions } from "@/hooks/useEmailActions";


interface Email {
  id: string;
  subject: string | null;
  body: string | null;
  sender: string;
  recipient: string;
  direction: string;
  opens_count: number;
  clicks_count: number;
  last_opened_at: string | null;
  last_clicked_at: string | null;
  sent_at: string | null;
  received_at: string | null;
  created_at: string;
  client_id: string | null;
  thread_id: string | null;
  is_read: boolean;
}

interface Client {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
}

interface TagRow {
  id: string;
  name: string;
  color: string;
}

/* ─── Swipeable Email Row ─── */
const SwipeableEmailRow = ({
  email,
  isSelected,
  isSelectMode,
  isActive,
  isUnread,
  client,
  emailTags,
  allTags,
  onSelect,
  onTap,
  onLongPress,
  onDelete,
  onTagSwipe,
  onToggleTag,
  onDragStart,
}: {
  email: Email;
  isSelected: boolean;
  isSelectMode: boolean;
  isActive: boolean;
  isUnread: boolean;
  client: Client | null;
  emailTags: Set<string>;
  allTags: TagRow[];
  onSelect: () => void;
  onTap: () => void;
  onLongPress: () => void;
  onDelete: () => void;
  onTagSwipe: () => void;
  onToggleTag: (emailId: string, tagId: string, assign: boolean) => void;
  onDragStart?: (e: React.DragEvent, emailId: string) => void;
}) => {
  const [swipeX, setSwipeX] = useState(0);
  const [swiping, setSwiping] = useState(false);
  const [showTagPicker, setShowTagPicker] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const longPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();

  const SWIPE_THRESHOLD = 80;

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    longPressRef.current = setTimeout(() => {
      onLongPress();
      touchStartRef.current = null;
    }, 500);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.touches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;

    // Cancel long press if moved
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
      if (longPressRef.current) { clearTimeout(longPressRef.current); longPressRef.current = null; }
    }

    // If vertical scroll dominates, don't swipe
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dx) < 15) return;

    if (Math.abs(dx) > 10 && !isSelectMode) {
      setSwiping(true);
      // Clamp swipe between -140 and 140
      setSwipeX(Math.max(-140, Math.min(140, dx)));
    }
  };

  const handleTouchEnd = () => {
    if (longPressRef.current) { clearTimeout(longPressRef.current); longPressRef.current = null; }

    if (swiping) {
      if (swipeX < -SWIPE_THRESHOLD) {
        // Swiped left → delete
        setSwipeX(-300);
        setTimeout(() => onDelete(), 200);
      } else if (swipeX > SWIPE_THRESHOLD) {
        // Swiped right → tag
        setSwipeX(0);
        setSwiping(false);
        setShowTagPicker(true);
      } else {
        setSwipeX(0);
        setSwiping(false);
      }
    }
    touchStartRef.current = null;
  };

  const isOutbound = email.direction === "outbound";
  const timestamp = email.sent_at || email.received_at || email.created_at;
  const stripHtml = (html: string) => {
    if (!html) return "";
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll("style, script").forEach((el) => el.remove());
    return doc.body.textContent?.replace(/\s+/g, " ").trim() || "";
  };

  return (
    <>
      <div
        ref={rowRef}
        className="group relative overflow-hidden border-b border-border/40"
        draggable={!isMobile && !!onDragStart}
        onDragStart={!isMobile && onDragStart ? (e) => onDragStart(e, email.id) : undefined}
      >
        {/* Swipe backgrounds — only on mobile, shown conditionally */}
        {isMobile && swiping && swipeX > 0 && (
          <div className="absolute inset-y-0 left-0 w-full z-0 flex items-center pl-5 bg-accent/20">
            <Tag className="w-5 h-5 text-accent-foreground" />
            <span className="ml-2 text-sm font-medium text-accent-foreground">Tag</span>
          </div>
        )}
        {isMobile && swiping && swipeX < 0 && (
          <div className="absolute inset-y-0 right-0 w-full z-0 flex items-center justify-end pr-5 bg-destructive text-destructive-foreground">
            <span className="mr-2 text-sm font-medium">Delete</span>
            <Trash2 className="w-5 h-5" />
          </div>
        )}

        {/* Main row content — Gmail-style single-line */}
        <div
          className={`relative z-10 flex items-center gap-0 transition-transform ${
            swiping ? "" : "duration-200"
          } ${isActive ? "bg-accent/10" : isUnread ? "bg-card" : "bg-muted/40"} hover:shadow-sm`}
          style={{ transform: isMobile ? `translateX(${swipeX}px)` : undefined }}
          onTouchStart={isMobile ? handleTouchStart : undefined}
          onTouchMove={isMobile ? handleTouchMove : undefined}
          onTouchEnd={isMobile ? handleTouchEnd : undefined}
        >
          {/* Selection circle — mobile select mode only (desktop uses the avatar itself) */}
          {isMobile && isSelectMode && (
            <div
              className="flex items-center justify-center pl-3 shrink-0"
              onClick={(e) => { e.stopPropagation(); onSelect(); }}
            >
              <div
                className={`flex items-center justify-center rounded-full border-2 transition-all cursor-pointer w-7 h-7
                  ${isSelected
                    ? "bg-primary border-primary text-primary-foreground"
                    : "border-muted-foreground/40 hover:border-primary"
                  }`}
              >
                {isSelected && <Check className="w-4 h-4" />}
              </div>
            </div>
          )}

          <button
            onClick={() => {
              if (isSelectMode) { onSelect(); return; }
              onTap();
            }}
            className="w-full text-left px-3 py-2.5 sm:py-2 min-w-0 flex items-center gap-3"
          >
            {/* Avatar circle (Gmail-style) — doubles as checkbox on desktop */}
            {!isMobile && (() => {
              const from = isOutbound ? email.recipient : email.sender;
              const cleanName = from.replace(/<.*>/, "").trim() || from;
              const initial = (cleanName[0] || "?").toUpperCase();
              // Stable color from string hash
              const hash = Array.from(from).reduce((a, c) => a + c.charCodeAt(0), 0);
              const palette = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6"];
              const bg = palette[hash % palette.length];
              return (
                <div
                  role="checkbox"
                  aria-checked={isSelected}
                  title={isSelected ? "Deselect" : "Select"}
                  className={`group/avatar shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-semibold cursor-pointer transition-all ${isSelected ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : "hover:ring-2 hover:ring-primary/50 hover:ring-offset-2 hover:ring-offset-background"}`}
                  style={{ backgroundColor: isSelected ? "hsl(var(--primary))" : bg }}
                  onClick={(e) => { e.stopPropagation(); onSelect(); }}
                >
                  {isSelected ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <>
                      <span className="group-hover/avatar:hidden">{initial}</span>
                      <Check className="w-4 h-4 hidden group-hover/avatar:block" />
                    </>
                  )}
                </div>
              );
            })()}

            <div className="min-w-0 flex-1">
              {/* Line 1: sender + time */}
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  {isOutbound && (
                    <Send className="w-3 h-3 text-muted-foreground shrink-0" />
                  )}
                  <span className={`text-sm truncate min-w-0 ${isUnread ? "font-bold text-foreground" : "font-medium text-foreground/90"}`}>
                    {(isOutbound ? email.recipient : email.sender).replace(/<.*>/, "").trim() || (isOutbound ? email.recipient : email.sender)}
                  </span>
                </div>
                <span className={`text-[11px] whitespace-nowrap shrink-0 ${isUnread ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
                  {new Date(timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
              </div>

              {/* Line 2: subject */}
              <p className={`text-sm truncate min-w-0 ${isUnread ? "font-bold text-foreground" : "font-semibold text-foreground"}`}>
                {email.subject || "(no subject)"}
              </p>

              {/* Line 3: snippet + client */}
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-sm text-muted-foreground truncate min-w-0">
                  {stripHtml(email.body || "").substring(0, 100)}
                </span>
                {client && (
                  <span className="text-[10px] text-primary truncate min-w-0">
                    · {client.first_name} {client.last_name}
                  </span>
                )}
              </div>


              {/* Line 3: tags + tracking (compact) */}
              {(emailTags.size > 0 || (isOutbound && (email.opens_count > 0 || email.clicks_count > 0))) && (
                <div className="flex items-center gap-1 mt-1 flex-wrap">
                  {allTags.filter(t => emailTags.has(t.id)).map(tag => (
                    <span
                      key={tag.id}
                      className="inline-flex items-center gap-1 px-1.5 py-0 rounded-full text-[9px] font-medium border border-border"
                      style={{ backgroundColor: `${tag.color}18` }}
                    >
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: tag.color }} />
                      {tag.name}
                    </span>
                  ))}
                  {isOutbound && !isMobile && (
                    <TooltipProvider>
                      <div className="flex items-center gap-1.5 ml-1">
                        {email.opens_count > 0 && (
                          <Tooltip>
                            <TooltipTrigger>
                              <div className="flex items-center gap-0.5 text-emerald-600">
                                <Eye className="w-3 h-3" />
                                <span className="text-[10px] font-medium">{email.opens_count}</span>
                              </div>
                            </TooltipTrigger>
                            <TooltipContent side="left" className="text-xs">
                              Opened {email.opens_count} time{email.opens_count !== 1 ? "s" : ""}
                            </TooltipContent>
                          </Tooltip>
                        )}
                        {email.clicks_count > 0 && (
                          <Tooltip>
                            <TooltipTrigger>
                              <div className="flex items-center gap-0.5 text-blue-600">
                                <MousePointerClick className="w-3 h-3" />
                                <span className="text-[10px] font-medium">{email.clicks_count}</span>
                              </div>
                            </TooltipTrigger>
                            <TooltipContent side="left" className="text-xs">
                              {email.clicks_count} link click{email.clicks_count !== 1 ? "s" : ""}
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                    </TooltipProvider>
                  )}
                </div>
              )}
            </div>

            {!isMobile && (
              <div className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                <InlineEmailTagPicker
                  emailId={email.id}
                  allTags={allTags}
                  assignedTagIds={emailTags}
                  onToggle={onToggleTag}
                />
              </div>
            )}
          </button>
        </div>
      </div>

      {/* Tag picker popover after swipe-right */}
      {showTagPicker && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowTagPicker(false)} />
          <div className="relative z-50 mx-3 -mt-1 mb-1 bg-popover border border-border rounded-lg shadow-lg p-2 animate-in fade-in-0 zoom-in-95">
            <p className="text-xs font-medium text-muted-foreground mb-2 px-1">Apply tag</p>
            <div className="max-h-48 overflow-y-auto space-y-0.5">
              {allTags.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-2">No tags available</p>
              ) : (
                allTags.map(tag => {
                  const isAssigned = emailTags.has(tag.id);
                  return (
                    <button
                      key={tag.id}
                      onClick={() => {
                        onToggleTag(email.id, tag.id, !isAssigned);
                        setShowTagPicker(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2.5 rounded-lg text-sm transition-colors text-left ${
                        isAssigned ? "bg-accent/10 text-accent" : "hover:bg-muted text-foreground active:bg-muted"
                      }`}
                    >
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: tag.color || "#6b7280" }} />
                      <span className="truncate flex-1">{tag.name}</span>
                      {isAssigned && <Check className="w-4 h-4 text-accent" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
};

/* ─── Inline Email Tag Picker (desktop) ─── */
const InlineEmailTagPicker = ({
  emailId,
  allTags,
  assignedTagIds,
  onToggle,
}: {
  emailId: string;
  allTags: TagRow[];
  assignedTagIds: Set<string>;
  onToggle: (emailId: string, tagId: string, assign: boolean) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const filtered = allTags.filter(t => t.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          onClick={(e) => e.stopPropagation()}
          className="text-muted-foreground hover:text-accent transition-colors p-0.5 rounded-md"
          title="Manage tags"
        >
          <Tag className="w-3 h-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-52 p-2" align="start" onClick={(e) => e.stopPropagation()}>
        <Input
          placeholder="Search tags…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-7 text-xs mb-2"
        />
        <div className="max-h-40 overflow-y-auto space-y-0.5">
          {filtered.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-2">No tags found</p>
          ) : (
            filtered.map(tag => {
              const isAssigned = assignedTagIds.has(tag.id);
              return (
                <button
                  key={tag.id}
                  onClick={() => onToggle(emailId, tag.id, !isAssigned)}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors text-left ${
                    isAssigned ? "bg-accent/10 text-accent" : "hover:bg-muted text-foreground"
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: tag.color || "#6b7280" }} />
                  <span className="truncate flex-1">{tag.name}</span>
                  {isAssigned && <span className="text-accent text-[10px]">✓</span>}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};

/* ─── Filter Bar ─── */
const InboxFilterBar = ({
  activeFilter,
  setActiveFilter,
  filterTagId,
  setFilterTagId,
  allTags,
}: {
  activeFilter: "all" | "unread" | "tag";
  setActiveFilter: (f: "all" | "unread" | "tag") => void;
  filterTagId: string | null;
  setFilterTagId: (id: string | null) => void;
  allTags: TagRow[];
}) => {
  const [tagOpen, setTagOpen] = useState(false);

  return (
    <div className="flex items-center gap-1.5 sm:gap-1.5 flex-wrap">
      <button
        onClick={() => setActiveFilter("all")}
        className={`px-3 py-1.5 sm:px-2 sm:py-1 rounded-lg sm:rounded-md text-xs sm:text-[11px] font-medium transition-colors ${
          activeFilter === "all"
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-muted-foreground hover:text-foreground"
        }`}
      >
        All
      </button>
      <button
        onClick={() => setActiveFilter("unread")}
        className={`px-3 py-1.5 sm:px-2 sm:py-1 rounded-lg sm:rounded-md text-xs sm:text-[11px] font-medium transition-colors ${
          activeFilter === "unread"
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-muted-foreground hover:text-foreground"
        }`}
      >
        Unread
      </button>
      <Popover open={tagOpen} onOpenChange={setTagOpen}>
        <PopoverTrigger asChild>
          <button
            className={`px-3 py-1.5 sm:px-2 sm:py-1 rounded-lg sm:rounded-md text-xs sm:text-[11px] font-medium flex items-center gap-1.5 sm:gap-1 transition-colors ${
              activeFilter === "tag"
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            <Tag className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
            {activeFilter === "tag" && filterTagId
              ? allTags.find(t => t.id === filterTagId)?.name || "Tag"
              : "By Tag"}
            <ChevronDown className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-52 p-2" align="start">
          <div className="max-h-48 overflow-y-auto space-y-0.5">
            {allTags.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-2">No tags</p>
            ) : (
              allTags.map(tag => (
                <button
                  key={tag.id}
                  onClick={() => {
                    setActiveFilter("tag");
                    setFilterTagId(tag.id);
                    setTagOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-md text-xs transition-colors text-left ${
                    filterTagId === tag.id && activeFilter === "tag"
                      ? "bg-accent/10 text-accent"
                      : "hover:bg-muted text-foreground"
                  }`}
                >
                  <span className="w-3 h-3 sm:w-2.5 sm:h-2.5 rounded-full shrink-0" style={{ backgroundColor: tag.color || "#6b7280" }} />
                  <span className="truncate flex-1">{tag.name}</span>
                </button>
              ))
            )}
          </div>
        </PopoverContent>
      </Popover>
      {activeFilter !== "all" && (
        <button
          onClick={() => { setActiveFilter("all"); setFilterTagId(null); }}
          className="text-muted-foreground hover:text-destructive transition-colors p-1"
        >
          <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
        </button>
      )}
    </div>
  );
};

/* ═══ Main EmailInbox ═══ */
const EmailInbox = ({ accentColor }: { accentColor?: string }) => {
  const { user } = useAuth();
  const { orgId } = useOrgId();
  const isMobile = useIsMobile();
  const { hasConnectedInbox } = useConnectedInbox();
  const [emails, setEmails] = useState<Email[]>([]);
  const [clients, setClients] = useState<Map<string, Client>>(new Map());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showComposer, setShowComposer] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [replyMode, setReplyMode] = useState<"reply" | "forward" | null>(null);
  const [selectedFolder, setSelectedFolder] = useState<{ id: string; type: string } | null>(null);
  const { run: runAction } = useEmailActions();


  const [creatingContact, setCreatingContact] = useState(false);

  // Tags state
  const [allTags, setAllTags] = useState<TagRow[]>([]);
  const [emailTagMap, setEmailTagMap] = useState<Map<string, Set<string>>>(new Map());

  // Filter state
  const [activeFilter, setActiveFilter] = useState<"all" | "unread" | "tag">("all");
  const [filterTagId, setFilterTagId] = useState<string | null>(null);

  // Resizable list width (desktop)
  const LIST_WIDTH_KEY = "eq.emailInbox.listWidth";
  const [listWidth, setListWidth] = useState<number>(() => {
    if (typeof window === "undefined") return 420;
    const saved = parseInt(localStorage.getItem(LIST_WIDTH_KEY) || "", 10);
    return Number.isFinite(saved) && saved >= 280 && saved <= 900 ? saved : 420;
  });
  const resizingRef = useRef(false);
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!resizingRef.current) return;
      // width is from the start of the list container; we approximate via clientX minus rail width
      const rail = document.getElementById("email-list-container");
      if (!rail) return;
      const rect = rail.getBoundingClientRect();
      const w = Math.min(900, Math.max(280, e.clientX - rect.left));
      setListWidth(w);
    };
    const onUp = () => {
      if (resizingRef.current) {
        resizingRef.current = false;
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        try { localStorage.setItem(LIST_WIDTH_KEY, String(listWidth)); } catch {}
      }
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [listWidth]);

  const fetchTags = useCallback(async () => {
    const { data } = await (supabase.from("tags" as any).select("id, name, color").order("name") as any);
    setAllTags((data as TagRow[]) || []);
  }, []);

  const fetchEmailTags = useCallback(async (emailIds: string[]) => {
    if (emailIds.length === 0) { setEmailTagMap(new Map()); return; }
    const { data } = await (supabase.from("email_tags" as any).select("email_id, tag_id").in("email_id", emailIds) as any);
    const map = new Map<string, Set<string>>();
    for (const row of (data || [])) {
      if (!map.has(row.email_id)) map.set(row.email_id, new Set());
      map.get(row.email_id)!.add(row.tag_id);
    }
    setEmailTagMap(map);
  }, []);

  // Show skeleton immediately when the user switches folders
  useEffect(() => {
    setLoading(true);
    setEmails([]);
  }, [selectedFolder?.id]);

  const fetchEmails = useCallback(async () => {
    if (!user) return;


    let query = supabase
      .from("emails")
      .select("*");

    const folderType = selectedFolder?.type ?? "inbox";
    // System folders always use the fast direction/flag query — only custom labels
    // need the email_message_folders join. This avoids a slow re-fetch when the
    // rail swaps the synthetic Inbox for the provider's real Inbox folder id.
    const SYSTEM_TYPES = ["inbox", "sent", "drafts", "trash", "archive", "starred", "all"];
    const useSyntheticFallback = !selectedFolder || selectedFolder.id.startsWith("synthetic:") || SYSTEM_TYPES.includes(folderType);

    if (useSyntheticFallback) {
      if (folderType === "inbox") {
        query = query
          .eq("direction", "inbound")
          .not("is_trashed", "is", "true")
          .not("is_draft", "is", "true")
          .not("is_archived", "is", "true");
      } else if (folderType === "sent") {
        query = query
          .eq("direction", "outbound")
          .not("is_trashed", "is", "true")
          .not("is_draft", "is", "true");
      } else if (folderType === "drafts") {
        query = query.eq("is_draft", true);
      } else if (folderType === "trash") {
        query = query.eq("is_trashed", true);
      } else if (folderType === "archive") {
        query = query.eq("is_archived", true).not("is_trashed", "is", "true");
      } else if (folderType === "starred") {
        query = query.eq("is_starred", true).not("is_trashed", "is", "true");
      } else if (folderType === "all") {
        query = query.not("is_trashed", "is", "true");
      }
    } else {
      query = (supabase as any)
        .from("emails")
        .select("*, email_message_folders!inner(folder_id)")
        .eq("email_message_folders.folder_id", selectedFolder.id);
    }

    const { data, error } = await query
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error("Fetch emails error:", error);
      setLoading(false);
    } else {
      const emailData = (data as Email[]) || [];
      setEmails(emailData);
      setLoading(false);

      // Defer secondary fetches so the list paints first
      const emailIds = emailData.map(e => e.id);
      fetchEmailTags(emailIds);

      const clientIds = [...new Set(emailData.map(e => e.client_id).filter(Boolean))] as string[];
      if (clientIds.length > 0) {
        supabase
          .from("clients")
          .select("id, first_name, last_name, email")
          .in("id", clientIds)
          .then(({ data: clientData }) => {
            if (clientData) {
              setClients(new Map(clientData.map(c => [c.id, c as Client])));
            }
          });
      }
    }
  }, [user, fetchEmailTags, selectedFolder]);

  // Debounce realtime refetches so a burst of changes triggers a single reload
  const refetchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRefetch = useCallback(() => {
    if (refetchTimer.current) clearTimeout(refetchTimer.current);
    refetchTimer.current = setTimeout(() => { fetchEmails(); }, 800);
  }, [fetchEmails]);

  useEffect(() => {
    fetchEmails();
    fetchTags();
    const channel = supabase
      .channel("inbox-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "emails" }, () => scheduleRefetch())
      .subscribe();
    return () => {
      if (refetchTimer.current) clearTimeout(refetchTimer.current);
      supabase.removeChannel(channel);
    };
  }, [fetchEmails, fetchTags, scheduleRefetch]);

  const stripHtml = (html: string) => {
    if (!html) return "";
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll("style, script").forEach((el) => el.remove());
    return doc.body.textContent?.replace(/\s+/g, " ").trim() || "";
  };

  const q = search.toLowerCase().trim();

  const filtered = emails
    .filter(e =>
      !q ||
      (e.subject && e.subject.toLowerCase().includes(q)) ||
      (e.body && stripHtml(e.body).toLowerCase().includes(q)) ||
      e.sender.toLowerCase().includes(q) ||
      e.recipient.toLowerCase().includes(q)
    )
    .filter(e => {
      if (activeFilter === "unread") return !e.is_read;
      if (activeFilter === "tag" && filterTagId) {
        const tags = emailTagMap.get(e.id);
        return tags ? tags.has(filterTagId) : false;
      }
      return true;
    })
    .filter(e => {
      // Folder filter — folder selection is the single source of truth for which
      // emails to show (Gmail/Outlook parity). Default selection is Inbox.
      if (!selectedFolder) {
        // Until the rail finishes loading, default view is Inbox.
        return e.direction === "inbound" && !(e as any).is_trashed && !(e as any).is_draft && !(e as any).is_archived;
      }
      if (selectedFolder.id.startsWith("synthetic:") || ["inbox","sent","drafts","trash","archive","starred","all"].includes(selectedFolder.type)) {
        if (selectedFolder.type === "inbox") return e.direction === "inbound" && !(e as any).is_trashed && !(e as any).is_draft && !(e as any).is_archived;
        if (selectedFolder.type === "sent") return e.direction === "outbound" && !(e as any).is_draft && !(e as any).is_trashed;
        if (selectedFolder.type === "drafts") return (e as any).is_draft === true;
        if (selectedFolder.type === "trash") return (e as any).is_trashed === true;
        if (selectedFolder.type === "archive") return (e as any).is_archived === true && !(e as any).is_trashed;
        if (selectedFolder.type === "starred") return (e as any).is_starred === true && !(e as any).is_trashed;
        if (selectedFolder.type === "all") return !(e as any).is_trashed;
      }
      return true;
    });


  const unreadCount = selectedFolder?.type === "inbox" || !selectedFolder
    ? emails.filter(e => e.direction === "inbound" && !e.is_read && !(e as any).is_trashed).length
    : 0;

  const markAsRead = async (emailId: string) => {
    setEmails(prev => prev.map(e => e.id === emailId ? { ...e, is_read: true } : e));
    await supabase.from("emails").update({ is_read: true } as any).eq("id", emailId);
    // Push to Gmail/Outlook so it shows as read there too
    runAction([emailId], "mark_read").catch(() => {});
  };

  const handleSelectEmail = (email: Email) => {
    setSelectedEmail(email);
    if (!email.is_read && email.direction === "inbound") {
      markAsRead(email.id);
    }
  };

  const handleMarkSelectedAsRead = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setEmails(prev => prev.map(e => ids.includes(e.id) ? { ...e, is_read: true } : e));
    setSelectedIds(new Set());
    setSelectMode(false);
    for (let i = 0; i < ids.length; i += 50) {
      const batch = ids.slice(i, i + 50);
      await supabase.from("emails").update({ is_read: true } as any).in("id", batch);
    }
    // Sync to provider in the background
    runAction(ids, "mark_read").catch(() => {});
  };

  // Drag-to-folder: drop an email (or selection) onto a label/folder in the rail.
  const handleEmailDragStart = (e: React.DragEvent, emailId: string) => {
    const ids = selectedIds.has(emailId) && selectedIds.size > 0
      ? Array.from(selectedIds)
      : [emailId];
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("application/x-eventquo-emails", JSON.stringify(ids));
    e.dataTransfer.setData("text/plain", ids.join(","));
  };

  const handleFolderDrop = async (folder: { id: string; type: string; display_name: string | null; name: string }, ids: string[]) => {
    if (ids.length === 0) return;
    const label = folder.display_name || folder.name || folder.type;
    // System-folder destinations get the matching semantic action; labels get add_folder.
    if (folder.type === "trash") {
      setEmails(prev => prev.filter(e => !ids.includes(e.id)));
      setSelectedIds(new Set());
      const tid = toast.loading(`Moving ${ids.length} to Trash…`);
      try {
        await runAction(ids, "trash");
        toast.success("Moved to Trash & synced to your mailbox.", { id: tid });
      } catch { toast.error("Could not move to Trash", { id: tid }); }
      return;
    }
    if (folder.type === "inbox") {
      const tid = toast.loading(`Moving ${ids.length} to Inbox…`);
      try {
        await runAction(ids, "untrash");
        toast.success("Moved to Inbox & synced.", { id: tid });
      } catch { toast.error("Could not move to Inbox", { id: tid }); }
      return;
    }
    const tid = toast.loading(`Adding "${label}" to ${ids.length} email${ids.length === 1 ? "" : "s"}…`);
    try {
      await runAction(ids, "add_folder", { folder_ids: [folder.id] });
      toast.success(`Labeled with "${label}" & synced to your mailbox.`, { id: tid });
    } catch { toast.error(`Could not apply "${label}"`, { id: tid }); }
  };



  const isViewingTrash = selectedFolder?.type === "trash";

  const handleDeleteSingle = async (emailId: string) => {
    setEmails(prev => prev.filter(e => e.id !== emailId));
    if (selectedEmail?.id === emailId) setSelectedEmail(null);
    if (isViewingTrash) {
      // Already in Trash → permanent delete on provider + local
      await supabase.from("emails").delete().eq("id", emailId);
      runAction([emailId], "delete").catch(() => {});
      toast.success("Email permanently deleted");
    } else {
      // Move to provider Trash; webhook will reconcile
      await supabase.from("emails").update({ is_trashed: true } as any).eq("id", emailId);
      runAction([emailId], "trash").catch(() => {});
      toast.success("Moved to Trash");
    }
  };

  const handleDeleteSelected = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setDeleting(true);
    setSelectedIds(new Set());
    setSelectMode(false);
    setEmails(prev => prev.filter(e => !ids.includes(e.id)));
    if (selectedEmail && ids.includes(selectedEmail.id)) setSelectedEmail(null);

    if (isViewingTrash) {
      for (let i = 0; i < ids.length; i += 50) {
        const batch = ids.slice(i, i + 50);
        await supabase.from("emails").delete().in("id", batch);
      }
      runAction(ids, "delete").catch(() => {});
      toast.success(`Permanently deleted ${ids.length} email${ids.length > 1 ? "s" : ""}`);
    } else {
      for (let i = 0; i < ids.length; i += 50) {
        const batch = ids.slice(i, i + 50);
        await supabase.from("emails").update({ is_trashed: true } as any).in("id", batch);
      }
      runAction(ids, "trash").catch(() => {});
      toast.success(`Moved ${ids.length} email${ids.length > 1 ? "s" : ""} to Trash`);
    }
    setDeleting(false);
  };

  const handleToggleEmailTag = async (emailId: string, tagId: string, assign: boolean) => {
    if (assign) {
      await (supabase.from("email_tags" as any) as any).insert({ email_id: emailId, tag_id: tagId });
      setEmailTagMap(prev => {
        const next = new Map(prev);
        if (!next.has(emailId)) next.set(emailId, new Set());
        next.get(emailId)!.add(tagId);
        return next;
      });
    } else {
      await (supabase.from("email_tags" as any) as any).delete().eq("email_id", emailId).eq("tag_id", tagId);
      setEmailTagMap(prev => {
        const next = new Map(prev);
        next.get(emailId)?.delete(tagId);
        return next;
      });
    }
  };

  const handleBulkTagApply = async (tagId: string) => {
    const ids = Array.from(selectedIds);
    const rows = ids.map(id => ({ email_id: id, tag_id: tagId }));
    for (let i = 0; i < rows.length; i += 50) {
      await (supabase.from("email_tags" as any) as any).insert(rows.slice(i, i + 50));
    }
    setEmailTagMap(prev => {
      const next = new Map(prev);
      for (const id of ids) {
        if (!next.has(id)) next.set(id, new Set());
        next.get(id)!.add(tagId);
      }
      return next;
    });
    toast.success(`Tag applied to ${ids.length} email${ids.length > 1 ? "s" : ""}`);
  };

  const toggleSelectAll = () => {
    const filteredIds = filtered.map(e => e.id);
    const allSelected = filteredIds.every(id => selectedIds.has(id));
    setSelectedIds(allSelected ? new Set() : new Set(filteredIds));
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const enterSelectMode = (emailId: string) => {
    setSelectMode(true);
    setSelectedIds(new Set([emailId]));
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  useEffect(() => { setSelectedIds(new Set()); setSelectMode(false); }, [selectedFolder?.id]);

  const handleCreateContactFromEmail = async (email: Email) => {
    if (!orgId) { toast.error("Organization not found"); return; }
    setCreatingContact(true);
    try {
      const senderEmail = email.direction === "inbound" ? email.sender : email.recipient;
      // Extract name from email address pattern "Name <email>" or just use email
      const nameMatch = senderEmail.match(/^(.+?)\s*<(.+)>$/);
      let firstName = "";
      let contactEmail = senderEmail;
      if (nameMatch) {
        firstName = nameMatch[1].trim();
        contactEmail = nameMatch[2].trim();
      } else {
        firstName = senderEmail.split("@")[0];
        contactEmail = senderEmail;
      }

      const { data: newClient, error } = await supabase
        .from("clients")
        .insert({ first_name: firstName, email: contactEmail, org_id: orgId })
        .select("id, first_name, last_name, email")
        .limit(1);

      if (error) throw error;
      if (newClient && newClient.length > 0) {
        const client = newClient[0] as Client;
        // Link the email to the new contact
        await supabase.from("emails").update({ client_id: client.id } as any).eq("id", email.id);
        // Also link any other emails from/to this address
        await supabase.from("emails").update({ client_id: client.id } as any)
          .or(`sender.eq.${contactEmail},recipient.eq.${contactEmail}`)
          .is("client_id", null);

        setClients(prev => new Map(prev).set(client.id, client));
        setEmails(prev => prev.map(e =>
          (e.sender === contactEmail || e.recipient === contactEmail) && !e.client_id
            ? { ...e, client_id: client.id }
            : e
        ));
        setSelectedEmail(prev => prev ? { ...prev, client_id: client.id } : prev);
        toast.success(`Contact "${firstName}" created`);
      }
    } catch (err) {
      console.error("Create contact error:", err);
      toast.error("Failed to create contact");
    } finally {
      setCreatingContact(false);
    }
  };

  const showList = !isMobile || !selectedEmail;
  const showDetail = !isMobile || !!selectedEmail;

  if (loading && emails.length === 0) {
    return (
      <div className="h-full flex flex-col overflow-hidden bg-card">
        <div className="divide-y">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3 animate-pulse">
              <div className="h-4 w-4 rounded bg-muted" />
              <div className="h-8 w-8 rounded-full bg-muted" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-1/3 bg-muted rounded" />
                <div className="h-3 w-2/3 bg-muted/70 rounded" />
              </div>
              <div className="h-3 w-12 bg-muted rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const allFilteredSelected = filtered.length > 0 && filtered.every(e => selectedIds.has(e.id));

  return (
    <div className="h-full flex flex-col overflow-hidden bg-card">
      {/* Compose Panel */}
      {showComposer && (
        <div className="border-b p-4 bg-muted/30">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-foreground">New Email</h3>
            <Button variant="ghost" size="sm" onClick={() => setShowComposer(false)} className="h-7 text-xs">
              Cancel
            </Button>
          </div>
          <EmailComposer
            defaultTo=""
            onSent={() => { fetchEmails(); setShowComposer(false); }}
          />
        </div>
      )}
      <div className="flex-1 flex overflow-hidden min-h-0 bg-muted/30">
        {!isMobile && (
          <EmailFolderRail
            selectedFolderId={selectedFolder?.id ?? null}
            onSelect={(f) => setSelectedFolder(f ? { id: f.id, type: f.type } : null)}
            onCompose={hasConnectedInbox ? () => { setShowComposer(true); setSelectedEmail(null); } : undefined}
            accentColor={accentColor}
            onDropEmails={(folder, ids) => handleFolderDrop(folder, ids)}
          />
        )}
        {/* Email List */}

        {showList && (
          <div
            id="email-list-container"
            className={`${isMobile ? "w-full min-w-0 bg-card" : "shrink-0 min-w-0 bg-card border-l border-t border-border relative"} flex flex-col overflow-hidden`}
            style={!isMobile ? { width: `${listWidth}px` } : undefined}
          >
            <div className="px-3 sm:px-4 pt-3 pb-2 border-b border-border space-y-2">
              {/* Select mode header on mobile */}
              {isMobile && selectMode ? (
                <div className="flex items-center justify-between">
                  <button onClick={exitSelectMode} className="text-sm text-primary font-medium">
                    Cancel
                  </button>
                  <span className="text-sm font-semibold text-foreground">
                    {selectedIds.size} selected
                  </span>
                  <button onClick={toggleSelectAll} className="text-sm text-primary font-medium">
                    {allFilteredSelected ? "Deselect All" : "Select All"}
                  </button>
                </div>
              ) : (
                <>
                  {/* Mobile-only Compose row */}
                  {isMobile && hasConnectedInbox && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="default"
                        size="sm"
                        className="h-9 text-xs gap-1.5 rounded-full"
                        style={accentColor ? { backgroundColor: accentColor, borderColor: accentColor, color: "#fff" } : undefined}
                        onClick={() => { setShowComposer(!showComposer); setSelectedEmail(null); }}
                      >
                        <Plus className="w-4 h-4" />
                        Compose
                      </Button>
                      <div className="flex-1" />
                      {unreadCount > 0 && (
                        <span className="text-[11px] font-semibold text-muted-foreground">
                          {unreadCount} unread
                        </span>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* Row 2: Search */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-3.5 sm:h-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search emails…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 sm:h-8 text-base sm:text-sm rounded-lg"
                />
              </div>

              {/* Row 3: Filters */}
              {!selectMode && (
                <InboxFilterBar
                  activeFilter={activeFilter}
                  setActiveFilter={setActiveFilter}
                  filterTagId={filterTagId}
                  setFilterTagId={setFilterTagId}
                  allTags={allTags}
                />
              )}

              {/* Desktop select all + bulk actions */}
              {!isMobile && filtered.length > 0 && (
                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-2 cursor-pointer py-1">
                    <div
                      onClick={toggleSelectAll}
                      className={`flex items-center justify-center rounded-full border-2 w-5 h-5 transition-all cursor-pointer ${
                        allFilteredSelected
                          ? "bg-primary border-primary text-primary-foreground"
                          : "border-muted-foreground/40 hover:border-primary"
                      }`}
                    >
                      {allFilteredSelected && <Check className="w-3 h-3" />}
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {selectedIds.size > 0 ? `${selectedIds.size} selected` : "Select all"}
                    </span>
                  </label>
                  {selectedIds.size > 0 && (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 text-[11px] gap-1 px-2 text-muted-foreground hover:text-foreground"
                        onClick={handleMarkSelectedAsRead}
                      >
                        <CheckCheck className="w-3 h-3" /> Read
                      </Button>
                      <BulkTagButton allTags={allTags} onApply={handleBulkTagApply} />
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 text-[11px] gap-1 px-2 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={handleDeleteSelected}
                        disabled={deleting}
                      >
                        {deleting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                        Delete
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Mobile select-mode bottom bar */}
            {isMobile && selectMode && selectedIds.size > 0 && (
              <div className="flex items-center justify-around border-b bg-muted/50 py-2">
                <button
                  onClick={handleMarkSelectedAsRead}
                  className="flex flex-col items-center gap-1 text-foreground active:text-primary px-3 py-1"
                >
                  <CheckCheck className="w-5 h-5" />
                  <span className="text-[10px] font-medium">Read</span>
                </button>
                <BulkTagButton allTags={allTags} onApply={handleBulkTagApply} isMobile />
                <button
                  onClick={handleDeleteSelected}
                  disabled={deleting}
                  className="flex flex-col items-center gap-1 text-destructive active:opacity-70 px-3 py-1"
                >
                  {deleting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Trash2 className="w-5 h-5" />}
                  <span className="text-[10px] font-medium">Delete</span>
                </button>
              </div>
            )}

            {/* Swipe hint for mobile */}
            {isMobile && !selectMode && filtered.length > 0 && (
              <div className="text-center py-1.5 bg-muted/30 border-b">
                <p className="text-[10px] text-muted-foreground">
                  Swipe left to delete · Swipe right to tag · Hold to select
                </p>
              </div>
            )}

            <div className="flex-1 overflow-y-auto">
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <Mail className="w-8 h-8 mb-2 opacity-40" />
                  <p className="text-sm">{q || activeFilter !== "all" ? "No emails match your filters" : "No emails yet"}</p>
                  {!q && activeFilter === "all" && <p className="text-xs mt-1">Connect your inbox in Settings to start syncing.</p>}
                </div>
              ) : (
                filtered.map((email) => {
                  const isOutbound = email.direction === "outbound";
                  const isUnread = !isOutbound && !email.is_read;
                  const client = email.client_id ? clients.get(email.client_id) : null;
                  const emailTags = emailTagMap.get(email.id) || new Set<string>();

                  return (
                    <SwipeableEmailRow
                      key={email.id}
                      email={email}
                      isSelected={selectedIds.has(email.id)}
                      isSelectMode={selectMode}
                      isActive={selectedEmail?.id === email.id}
                      isUnread={isUnread}
                      client={client}
                      emailTags={emailTags}
                      allTags={allTags}
                      onSelect={() => toggleSelect(email.id)}
                      onTap={() => handleSelectEmail(email)}
                      onLongPress={() => enterSelectMode(email.id)}
                      onDelete={() => handleDeleteSingle(email.id)}
                      onTagSwipe={() => {}}
                      onToggleTag={handleToggleEmailTag}
                      onDragStart={handleEmailDragStart}
                    />
                  );
                })
              )}
            </div>
            {!isMobile && (
              <div
                role="separator"
                aria-orientation="vertical"
                title="Drag to resize"
                onMouseDown={(e) => {
                  e.preventDefault();
                  resizingRef.current = true;
                  document.body.style.cursor = "col-resize";
                  document.body.style.userSelect = "none";
                }}
                onDoubleClick={() => setListWidth(420)}
                className="absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-primary/30 active:bg-primary/50 z-20"
              />
            )}
          </div>
        )}

        {/* Email Detail */}
        {showDetail && (
          <div className={`flex-1 min-w-0 flex flex-col ${isMobile ? "bg-card" : "bg-card border-l border-t border-border ml-px overflow-hidden"}`}>

            {selectedEmail ? (
              <>
                <div className="px-3 sm:px-4 py-3.5 sm:py-3 border-b flex items-center gap-3">
                  {isMobile && (
                    <button onClick={() => { setSelectedEmail(null); setReplyMode(null); }} className="text-muted-foreground hover:text-foreground p-1 -ml-1 rounded-lg active:bg-muted">
                      <ArrowLeft className="w-6 h-6" />
                    </button>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground truncate">
                      {selectedEmail.subject || "(no subject)"}
                    </p>
                    <p className="text-xs text-muted-foreground break-words">
                      {selectedEmail.direction === "outbound"
                        ? `To: ${selectedEmail.recipient}`
                        : `From: ${selectedEmail.sender}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {selectedEmail.direction === "outbound" && (
                      <TooltipProvider>
                        <div className="flex items-center gap-1.5 mr-1">
                          {selectedEmail.opens_count > 0 && (
                            <Tooltip>
                              <TooltipTrigger>
                                <div className="flex items-center gap-0.5 text-emerald-600">
                                  <Eye className="w-3.5 h-3.5" />
                                  <span className="text-[10px] font-medium">{selectedEmail.opens_count}x</span>
                                </div>
                              </TooltipTrigger>
                              <TooltipContent className="text-xs">
                                Opened {selectedEmail.opens_count} time{selectedEmail.opens_count !== 1 ? "s" : ""}
                                {selectedEmail.last_opened_at && <span className="block text-muted-foreground">Last: {new Date(selectedEmail.last_opened_at).toLocaleString()}</span>}
                              </TooltipContent>
                            </Tooltip>
                          )}
                          {selectedEmail.clicks_count > 0 && (
                            <Tooltip>
                              <TooltipTrigger>
                                <div className="flex items-center gap-0.5 text-blue-600">
                                  <MousePointerClick className="w-3.5 h-3.5" />
                                  <span className="text-[10px] font-medium">{selectedEmail.clicks_count}</span>
                                </div>
                              </TooltipTrigger>
                              <TooltipContent className="text-xs">
                                {selectedEmail.clicks_count} click{selectedEmail.clicks_count !== 1 ? "s" : ""}
                              </TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                      </TooltipProvider>
                    )}
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                            onClick={() => setReplyMode(replyMode === "reply" ? null : "reply")}
                          >
                            <Reply className="w-4 h-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent className="text-xs">Reply</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                            onClick={() => setReplyMode(replyMode === "forward" ? null : "forward")}
                          >
                            <Forward className="w-4 h-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent className="text-xs">Forward</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                            onClick={() => handleDeleteSingle(selectedEmail.id)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent className="text-xs">Delete</TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-4">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground mb-4 flex-wrap">
                    <span>{selectedEmail.direction === "outbound" ? "Sent" : "Received"}</span>
                    <span>•</span>
                    <span>{new Date(selectedEmail.sent_at || selectedEmail.received_at || selectedEmail.created_at).toLocaleString()}</span>
                    {selectedEmail.client_id && clients.has(selectedEmail.client_id) ? (
                      <>
                        <span>•</span>
                        <Link to={`/admin/clients/${selectedEmail.client_id}`} className="text-primary hover:underline truncate min-w-0">
                          {clients.get(selectedEmail.client_id)!.first_name} {clients.get(selectedEmail.client_id)!.last_name}
                        </Link>
                      </>
                    ) : (
                      <>
                        <span>•</span>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 text-xs gap-1 px-2 text-primary hover:text-primary"
                          onClick={() => handleCreateContactFromEmail(selectedEmail)}
                          disabled={creatingContact}
                        >
                          {creatingContact ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <UserPlus className="w-3 h-3" />
                          )}
                          Create Contact
                        </Button>
                      </>
                    )}
                  </div>
                  {/* Detail tags */}
                  {(() => {
                    const tags = emailTagMap.get(selectedEmail.id);
                    if (!tags || tags.size === 0) return null;
                    return (
                      <div className="flex items-center gap-1.5 mb-4 flex-wrap">
                        {allTags.filter(t => tags.has(t.id)).map(tag => (
                          <span
                            key={tag.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border border-border"
                            style={{ backgroundColor: `${tag.color}18` }}
                          >
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: tag.color }} />
                            {tag.name}
                            <button
                              onClick={() => handleToggleEmailTag(selectedEmail.id, tag.id, false)}
                              className="text-muted-foreground hover:text-destructive ml-0.5"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    );
                  })()}
                  <div
                    className="prose prose-sm max-w-none text-foreground break-words"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(selectedEmail.body) }}
                  />
                  {/* Reply / Forward Composer */}
                  {replyMode && (
                    <div className="mt-6 pt-4 border-t border-border">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-sm font-semibold text-foreground">
                          {replyMode === "reply" ? "Reply" : "Forward"}
                        </h4>
                        <Button variant="ghost" size="sm" onClick={() => setReplyMode(null)} className="h-7 text-xs">
                          Cancel
                        </Button>
                      </div>
                      <EmailComposer
                        clientId={selectedEmail.client_id || undefined}
                        defaultTo={
                          replyMode === "reply"
                            ? (selectedEmail.direction === "outbound" ? selectedEmail.recipient : selectedEmail.sender)
                            : ""
                        }
                        defaultSubject={
                          replyMode === "reply"
                            ? `Re: ${selectedEmail.subject || ""}`
                            : `Fwd: ${selectedEmail.subject || ""}`
                        }
                        defaultBody={
                          replyMode === "forward"
                            ? `<br/><br/>---------- Forwarded message ----------<br/>From: ${selectedEmail.sender}<br/>To: ${selectedEmail.recipient}<br/>Subject: ${selectedEmail.subject || ""}<br/><br/>${selectedEmail.body || ""}`
                            : undefined
                        }
                        onSent={() => {
                          fetchEmails();
                          setReplyMode(null);
                        }}
                      />
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center">
                <p className="text-muted-foreground text-sm">Select an email to view</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* ─── Bulk Tag Button ─── */
const BulkTagButton = ({ allTags, onApply, isMobile }: { allTags: TagRow[]; onApply: (tagId: string) => void; isMobile?: boolean }) => {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {isMobile ? (
          <button className="flex flex-col items-center gap-1 text-foreground active:text-primary px-3 py-1">
            <Tag className="w-5 h-5" />
            <span className="text-[10px] font-medium">Tag</span>
          </button>
        ) : (
          <Button variant="ghost" size="sm" className="h-6 text-[11px] gap-1 px-2 text-muted-foreground hover:text-foreground">
            <Tag className="w-3 h-3" /> Tag
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-48 p-2" align="end">
        <div className="max-h-48 overflow-y-auto space-y-0.5">
          {allTags.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-2">No tags</p>
          ) : (
            allTags.map(tag => (
              <button
                key={tag.id}
                onClick={() => { onApply(tag.id); setOpen(false); }}
                className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-md text-xs hover:bg-muted text-foreground text-left active:bg-muted"
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: tag.color || "#6b7280" }} />
                <span className="truncate flex-1">{tag.name}</span>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default EmailInbox;
