import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getProofFileSignedUrl } from "@/lib/proofFileUrl";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Eye, Loader2, CheckCircle2, MessageSquare, Clock,
  ChevronRight, AlertCircle,
} from "lucide-react";

interface ProofSet {
  id: string;
  title: string;
  description: string | null;
  status: string;
  created_at: string;
  imageCount?: number;
  approvedCount?: number;
}

interface ProofImage {
  id: string;
  file_url: string;
  signed_url?: string | null;
  file_name: string;
  sort_order: number;
  status: string;
  approved_at: string | null;
  comments?: ProofComment[];
}

interface ProofComment {
  id: string;
  content: string;
  sender_role: string;
  created_at: string;
  user_id: string;
}

interface ClientDesignReviewProps {
  tripId: string;
}

const ClientDesignReview = ({ tripId }: ClientDesignReviewProps) => {
  const { user } = useAuth();
  const [proofSets, setProofSets] = useState<ProofSet[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedSet, setSelectedSet] = useState<ProofSet | null>(null);
  const [images, setImages] = useState<ProofImage[]>([]);
  const [loadingImages, setLoadingImages] = useState(false);
  const [selectedImage, setSelectedImage] = useState<ProofImage | null>(null);
  const [newComment, setNewComment] = useState("");
  const [sendingComment, setSendingComment] = useState(false);
  const [approving, setApproving] = useState(false);

  const fetchSets = useCallback(async () => {
    const { data: sets } = await (supabase.from("proof_sets" as any) as any)
      .select("id, title, description, status, created_at")
      .eq("trip_id", tripId)
      .eq("status", "in_review")
      .order("created_at", { ascending: false });

    const setIds = (sets || []).map((s: any) => s.id);
    const countsBySet: Record<string, { total: number; approved: number }> = {};

    if (setIds.length > 0) {
      // Single query: fetch all images for all sets, then aggregate client-side
      const { data: allImages } = await (supabase.from("proof_images" as any) as any)
        .select("proof_set_id, status")
        .in("proof_set_id", setIds);

      (allImages || []).forEach((img: any) => {
        const sid = img.proof_set_id;
        if (!countsBySet[sid]) countsBySet[sid] = { total: 0, approved: 0 };
        countsBySet[sid].total += 1;
        if (img.status === "approved") countsBySet[sid].approved += 1;
      });
    }

    const enriched = (sets || []).map((s: any) => ({
      ...s,
      imageCount: countsBySet[s.id]?.total || 0,
      approvedCount: countsBySet[s.id]?.approved || 0,
    }));

    setProofSets(enriched);
    setLoading(false);
  }, [tripId]);

  useEffect(() => { fetchSets(); }, [fetchSets]);

  const fetchImages = useCallback(async (setId: string) => {
    setLoadingImages(true);
    const { data } = await (supabase.from("proof_images" as any) as any)
      .select("id, file_url, file_name, sort_order, status, approved_at")
      .eq("proof_set_id", setId)
      .order("sort_order");

    const imageIds = (data || []).map((i: any) => i.id);
    const commentsByImage: Record<string, ProofComment[]> = {};

    if (imageIds.length > 0) {
      const { data: allComments } = await (supabase.from("proof_comments" as any) as any)
        .select("id, content, sender_role, created_at, user_id, proof_image_id")
        .in("proof_image_id", imageIds)
        .order("created_at");

      (allComments || []).forEach((c: any) => {
        if (!commentsByImage[c.proof_image_id]) commentsByImage[c.proof_image_id] = [];
        commentsByImage[c.proof_image_id].push(c);
      });
    }

    const enriched = await Promise.all((data || []).map(async (img: any) => ({
      ...img,
      signed_url: await getProofFileSignedUrl(img.file_url),
      comments: commentsByImage[img.id] || [],
    })));

    setImages(enriched);
    setLoadingImages(false);
    if (enriched.length > 0 && !selectedImage) setSelectedImage(enriched[0]);
  }, [selectedImage]);

  useEffect(() => {
    if (selectedSet) fetchImages(selectedSet.id);
  }, [selectedSet]);

  // Realtime comments
  useEffect(() => {
    if (!selectedSet) return;
    const channel = supabase
      .channel(`proof-comments-${selectedSet.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "proof_comments" }, () => {
        fetchImages(selectedSet.id);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [selectedSet]);

  const addComment = async () => {
    if (!newComment.trim() || !selectedImage || !user) return;
    setSendingComment(true);
    // Get org_id from the proof image
    const { data: imgData } = await (supabase.from("proof_images" as any) as any)
      .select("org_id").eq("id", selectedImage.id).limit(1);
    const orgId = imgData?.[0]?.org_id;
    if (!orgId) { toast.error("Unable to post comment"); setSendingComment(false); return; }

    const { error } = await (supabase.from("proof_comments" as any) as any).insert({
      proof_image_id: selectedImage.id,
      org_id: orgId,
      user_id: user.id,
      sender_role: "client",
      content: newComment.trim(),
    });
    if (error) toast.error("Failed to send comment");
    else {
      setNewComment("");
      fetchImages(selectedSet!.id);
      supabase.functions.invoke("notify-proof-comment", {
        body: { proof_image_id: selectedImage.id, comment: newComment.trim(), sender_role: "client" },
      }).catch(() => {});
    }
    setSendingComment(false);
  };

  const approveImage = async () => {
    if (!selectedImage || !user) return;
    if (!window.confirm("Are you sure you want to approve this page? This confirms the design is final and ready for production.")) return;
    setApproving(true);

    // Fetch client name for the approval record
    const { data: profileData } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .single();
    const clientName = profileData?.full_name || user.email || "Client";
    const approvedAt = new Date();
    const formattedDate = approvedAt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

    const { error } = await (supabase.from("proof_images" as any) as any)
      .update({ status: "approved", approved_at: approvedAt.toISOString(), approved_by: user.id })
      .eq("id", selectedImage.id);
    if (error) toast.error("Failed to approve");
    else {
      // Leave a permanent approval comment
      const { data: imgData } = await (supabase.from("proof_images" as any) as any)
        .select("org_id").eq("id", selectedImage.id).limit(1);
      const orgId = imgData?.[0]?.org_id;
      if (orgId) {
        await (supabase.from("proof_comments" as any) as any).insert({
          proof_image_id: selectedImage.id,
          org_id: orgId,
          user_id: user.id,
          sender_role: "system_approval",
          content: `✅ Approved on ${formattedDate} by ${clientName}`,
        });
      }

      toast.success("Page approved ✓");
      fetchImages(selectedSet!.id);
      fetchSets();
      // Notify planner
      supabase.functions.invoke("notify-proof-comment", {
        body: { proof_image_id: selectedImage.id, comment: `Page "${selectedImage.file_name}" approved on ${formattedDate} by ${clientName}.`, sender_role: "system_approval" },
      }).catch(() => {});
    }
    setApproving(false);
  };

  if (loading) return <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  if (proofSets.length === 0) return null; // Hide section if no proofs

  if (!selectedSet) {
    return (
      <div className="rounded-xl border bg-card p-6">
        <h2 className="text-sm font-semibold tracking-widest uppercase text-foreground flex items-center gap-2 mb-4">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary/10">
            <Eye className="w-4 h-4 text-primary" />
          </span>
          Design Review
        </h2>
        <p className="text-xs text-muted-foreground mb-4">
          Review and approve designs below. Comment on individual pages and approve when you're happy with the result.
        </p>
        <div className="space-y-2">
          {proofSets.map((s) => {
            const allApproved = s.imageCount! > 0 && s.approvedCount === s.imageCount;
            return (
              <button
                key={s.id}
                onClick={() => { setSelectedSet(s); setSelectedImage(null); }}
                className="w-full text-left p-4 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm font-semibold text-foreground">{s.title}</span>
                    {allApproved && (
                      <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-green-500/10 text-green-600 font-semibold uppercase">
                        All Approved
                      </span>
                    )}
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                      <span>{s.imageCount} page{s.imageCount !== 1 ? "s" : ""}</span>
                      <span><CheckCircle2 className="w-3 h-3 inline mr-0.5" />{s.approvedCount}/{s.imageCount}</span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const currentIndex = selectedImage ? images.findIndex((i) => i.id === selectedImage.id) : -1;

  return (
    <div className="rounded-xl border bg-card p-6">
      <div className="flex items-center gap-2 mb-4">
        <button onClick={() => { setSelectedSet(null); setSelectedImage(null); }} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
          ← Back
        </button>
        <h2 className="text-sm font-semibold text-foreground">{selectedSet.title}</h2>
      </div>

      {selectedSet.description && (
        <p className="text-sm text-muted-foreground mb-4">{selectedSet.description}</p>
      )}

      {loadingImages ? (
        <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
      ) : images.length === 0 ? (
        <p className="text-sm text-muted-foreground">No pages uploaded yet.</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4">
          {/* Image viewer */}
          <div>
            {selectedImage && (
              <div className="space-y-3">
                <div className="rounded-lg overflow-hidden bg-muted/30 border relative">
                  <img
                    src={selectedImage.signed_url || selectedImage.file_url}
                    alt={selectedImage.file_name}
                    className="w-full max-h-[500px] object-contain"
                  />
                  {selectedImage.status === "approved" && (
                    <div className="absolute top-3 right-3 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-green-500 text-white text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approved
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    Page {currentIndex + 1} of {images.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="ghost" disabled={currentIndex <= 0} onClick={() => setSelectedImage(images[currentIndex - 1])}>
                      ← Prev
                    </Button>
                    <Button size="sm" variant="ghost" disabled={currentIndex >= images.length - 1} onClick={() => setSelectedImage(images[currentIndex + 1])}>
                      Next →
                    </Button>
                  </div>
                </div>
                {/* Approve button */}
                {selectedImage.status !== "approved" && (
                  <Button
                    onClick={approveImage}
                    disabled={approving}
                    className="w-full gap-2 bg-green-600 hover:bg-green-700 text-white"
                  >
                    {approving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    Approve This Page
                  </Button>
                )}
                {selectedImage.status === "approved" && selectedImage.approved_at && (
                  <div className="flex items-center gap-2 text-xs text-green-600 bg-green-50 dark:bg-green-500/10 rounded-lg p-3">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Approved on {new Date(selectedImage.approved_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</span>
                  </div>
                )}
              </div>
            )}

            {/* Thumbnails */}
            <div className="flex gap-2 overflow-x-auto pb-2 mt-3">
              {images.map((img) => (
                <button
                  key={img.id}
                  onClick={() => setSelectedImage(img)}
                  className={`relative shrink-0 w-16 h-16 rounded-md overflow-hidden border-2 transition-colors ${
                    selectedImage?.id === img.id ? "border-primary" : "border-transparent hover:border-muted-foreground/30"
                  }`}
                >
                  <img src={img.signed_url || img.file_url} alt={img.file_name} className="w-full h-full object-cover" />
                  {img.status === "approved" && (
                    <div className="absolute inset-0 bg-green-500/20 flex items-center justify-center">
                      <CheckCircle2 className="w-4 h-4 text-green-600" />
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Comments panel */}
          <div className="border rounded-lg bg-background flex flex-col max-h-[600px]">
            <div className="p-3 border-b">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Comments {selectedImage?.comments?.length ? `(${selectedImage.comments.length})` : ""}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {selectedImage?.comments?.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-4">No comments yet. Start the conversation!</p>
              )}
              {selectedImage?.comments?.map((c) => (
                <div
                  key={c.id}
                  className={`rounded-lg p-3 text-sm ${
                    c.sender_role === "client"
                      ? "bg-primary/5 border border-primary/10 ml-4"
                      : c.sender_role === "system_approval"
                        ? "bg-green-50 dark:bg-green-500/10 border border-green-500/20 text-center"
                        : "bg-muted/50 mr-4"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {c.sender_role === "client" ? "You" : c.sender_role === "system_approval" ? "System" : "Planner"}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {new Date(c.created_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                    </span>
                  </div>
                  <p className="text-foreground">{c.content}</p>
                </div>
              ))}
            </div>

            <div className="p-3 border-t">
              <div className="flex gap-2">
                <Input
                  placeholder="Add a comment…"
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); addComment(); } }}
                  className="text-sm"
                />
                <Button size="sm" onClick={addComment} disabled={!newComment.trim() || sendingComment}>
                  {sendingComment ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ClientDesignReview;
