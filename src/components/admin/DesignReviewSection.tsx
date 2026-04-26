import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getProofFileSignedUrl } from "@/lib/proofFileUrl";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import {
  Eye, Plus, Loader2, Trash2, ImagePlus, CheckCircle2,
  MessageSquare, Clock, ChevronRight, AlertCircle,
} from "lucide-react";

interface ProofSet {
  id: string;
  title: string;
  description: string | null;
  status: string;
  created_at: string;
  imageCount?: number;
  approvedCount?: number;
  commentCount?: number;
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

interface DesignReviewSectionProps {
  tripId: string;
}

const DesignReviewSection = ({ tripId }: DesignReviewSectionProps) => {
  const { user } = useAuth();
  const { orgId } = useOrgId();
  const [proofSets, setProofSets] = useState<ProofSet[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  // Detail view state
  const [selectedSet, setSelectedSet] = useState<ProofSet | null>(null);
  const [images, setImages] = useState<ProofImage[]>([]);
  const [loadingImages, setLoadingImages] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<ProofImage | null>(null);
  const [newComment, setNewComment] = useState("");
  const [sendingComment, setSendingComment] = useState(false);

  const fetchSets = useCallback(async () => {
    const { data, error } = await (supabase.from("proof_sets" as any) as any)
      .select("id, title, description, status, created_at")
      .eq("trip_id", tripId)
      .order("created_at", { ascending: false });
    if (error) { console.error(error); setLoading(false); return; }

    // Get counts per set
    const enriched = await Promise.all((data || []).map(async (s: any) => {
      const { count: imageCount } = await (supabase.from("proof_images" as any) as any)
        .select("id", { count: "exact", head: true }).eq("proof_set_id", s.id);
      const { count: approvedCount } = await (supabase.from("proof_images" as any) as any)
        .select("id", { count: "exact", head: true }).eq("proof_set_id", s.id).eq("status", "approved");
      const { data: imgIds } = await (supabase.from("proof_images" as any) as any)
        .select("id").eq("proof_set_id", s.id);
      let commentCount = 0;
      if (imgIds && imgIds.length > 0) {
        const { count } = await (supabase.from("proof_comments" as any) as any)
          .select("id", { count: "exact", head: true })
          .in("proof_image_id", imgIds.map((i: any) => i.id));
        commentCount = count || 0;
      }
      return { ...s, imageCount: imageCount || 0, approvedCount: approvedCount || 0, commentCount };
    }));

    setProofSets(enriched);
    setLoading(false);
  }, [tripId]);

  useEffect(() => { fetchSets(); }, [fetchSets]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || !user) return;
    setCreating(true);
    const { error } = await (supabase.from("proof_sets" as any) as any).insert({
      trip_id: tripId,
      org_id: orgId,
      title,
      description: description || null,
      created_by: user.id,
    });
    if (error) { toast.error("Failed to create proof set"); console.error(error); }
    else { toast.success("Proof set created"); setTitle(""); setDescription(""); setShowCreate(false); fetchSets(); }
    setCreating(false);
  };

  const deleteSet = async (id: string) => {
    if (!window.confirm("Delete this proof set and all its images?")) return;
    const { error } = await (supabase.from("proof_sets" as any) as any).delete().eq("id", id);
    if (error) toast.error("Failed to delete");
    else { toast.success("Deleted"); fetchSets(); if (selectedSet?.id === id) setSelectedSet(null); }
  };

  // Image management
  const fetchImages = useCallback(async (setId: string) => {
    setLoadingImages(true);
    const { data, error } = await (supabase.from("proof_images" as any) as any)
      .select("id, file_url, file_name, sort_order, status, approved_at")
      .eq("proof_set_id", setId)
      .order("sort_order");
    if (error) console.error(error);

    const enriched = await Promise.all((data || []).map(async (img: any) => {
      const { data: comments } = await (supabase.from("proof_comments" as any) as any)
        .select("id, content, sender_role, created_at, user_id")
        .eq("proof_image_id", img.id)
        .order("created_at");
      const signed_url = await getProofFileSignedUrl(img.file_url);
      return { ...img, signed_url, comments: comments || [] };
    }));

    setImages(enriched);
    setLoadingImages(false);
    if (enriched.length > 0 && !selectedImage) setSelectedImage(enriched[0]);
  }, [selectedImage]);

  useEffect(() => {
    if (selectedSet) fetchImages(selectedSet.id);
  }, [selectedSet]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !selectedSet || !orgId) return;
    setUploading(true);
    const files = Array.from(e.target.files);
    let sortStart = images.length;
    for (const file of files) {
      const ext = file.name.split(".").pop();
      const path = `${orgId}/${selectedSet.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: uploadErr } = await supabase.storage.from("proof-files").upload(path, file);
      if (uploadErr) { toast.error(`Upload failed: ${file.name}`); continue; }
      // Store the storage path (bucket is private — render via signed URL)
      await (supabase.from("proof_images" as any) as any).insert({
        proof_set_id: selectedSet.id,
        org_id: orgId,
        file_url: path,
        file_name: file.name,
        sort_order: sortStart++,
      });
    }
    toast.success(`${files.length} image(s) uploaded`);
    fetchImages(selectedSet.id);
    fetchSets();
    setUploading(false);
    e.target.value = "";
  };

  const deleteImage = async (imgId: string) => {
    await (supabase.from("proof_images" as any) as any).delete().eq("id", imgId);
    toast.success("Image removed");
    if (selectedImage?.id === imgId) setSelectedImage(null);
    fetchImages(selectedSet!.id);
    fetchSets();
  };

  const addComment = async () => {
    if (!newComment.trim() || !selectedImage || !user || !orgId) return;
    setSendingComment(true);
    const { error } = await (supabase.from("proof_comments" as any) as any).insert({
      proof_image_id: selectedImage.id,
      org_id: orgId,
      user_id: user.id,
      sender_role: "admin",
      content: newComment.trim(),
    });
    if (error) toast.error("Failed to send comment");
    else {
      setNewComment("");
      fetchImages(selectedSet!.id);
      // Fire email notification
      supabase.functions.invoke("notify-proof-comment", {
        body: { proof_image_id: selectedImage.id, comment: newComment.trim(), sender_role: "admin" },
      }).catch(() => {});
    }
    setSendingComment(false);
  };

  // List view
  if (!selectedSet) {
    return (
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary/10">
              <Eye className="w-4 h-4 text-primary" />
            </span>
            Design Review
          </h2>
          <Button size="sm" variant="outline" onClick={() => setShowCreate(true)} className="gap-2">
            <Plus className="w-4 h-4" /> New Proof Set
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
        ) : proofSets.length === 0 ? (
          <p className="text-sm text-muted-foreground">No proof sets yet. Upload designs for client review.</p>
        ) : (
          <div className="space-y-2">
            {proofSets.map((s) => {
              const allApproved = s.imageCount! > 0 && s.approvedCount === s.imageCount;
              return (
                <button
                  key={s.id}
                  onClick={() => { setSelectedSet(s); setSelectedImage(null); }}
                  className="w-full text-left group p-4 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{s.title}</span>
                        {allApproved && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-green-500/10 text-green-600 font-semibold uppercase tracking-wider">
                            All Approved
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground">
                        <span>{s.imageCount} page{s.imageCount !== 1 ? "s" : ""}</span>
                        <span className="flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> {s.approvedCount}/{s.imageCount} approved
                        </span>
                        {s.commentCount! > 0 && (
                          <span className="flex items-center gap-1">
                            <MessageSquare className="w-3 h-3" /> {s.commentCount}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(s.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={(e) => { e.stopPropagation(); deleteSet(s.id); }}
                        className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="font-semibold">New Proof Set</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-3">
              <Input placeholder="Title (e.g. Wedding Album Draft 1) *" required value={title} onChange={(e) => setTitle(e.target.value)} />
              <Textarea placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
              <Button type="submit" disabled={creating} className="w-full">
                {creating ? "Creating…" : "Create Proof Set"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // Detail view
  const currentIndex = selectedImage ? images.findIndex((i) => i.id === selectedImage.id) : -1;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <button onClick={() => { setSelectedSet(null); setSelectedImage(null); }} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← Back
          </button>
          <h2 className="text-sm font-semibold text-foreground">{selectedSet.title}</h2>
          <span className="text-xs text-muted-foreground">
            {images.filter((i) => i.status === "approved").length}/{images.length} approved
          </span>
        </div>
        <label className={`cursor-pointer ${uploading ? "pointer-events-none opacity-50" : ""}`}>
          <span className="inline-flex items-center gap-2 h-8 px-3 text-xs font-medium rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />} Upload Pages
          </span>
          <input type="file" multiple accept="image/*" className="hidden" onChange={handleUpload} disabled={uploading} />
        </label>
      </div>

      {loadingImages ? (
        <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
      ) : images.length === 0 ? (
        <p className="text-sm text-muted-foreground">Upload images to start the review process.</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4">
          {/* Main image viewer */}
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
                    Page {currentIndex + 1} of {images.length} — {selectedImage.file_name}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={currentIndex <= 0}
                      onClick={() => setSelectedImage(images[currentIndex - 1])}
                    >
                      ← Prev
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={currentIndex >= images.length - 1}
                      onClick={() => setSelectedImage(images[currentIndex + 1])}
                    >
                      Next →
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Thumbnails */}
            <div className="flex gap-2 overflow-x-auto pb-2 mt-3">
              {images.map((img, idx) => (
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
                  {img.comments && img.comments.length > 0 && (
                    <span className="absolute bottom-0.5 right-0.5 bg-primary text-primary-foreground text-[9px] rounded-full w-4 h-4 flex items-center justify-center font-bold">
                      {img.comments.length}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Comments panel */}
          <div className="border rounded-lg bg-background flex flex-col max-h-[600px]">
            <div className="p-3 border-b flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Comments {selectedImage?.comments?.length ? `(${selectedImage.comments.length})` : ""}
              </span>
              {selectedImage && (
                <button
                  onClick={() => deleteImage(selectedImage.id)}
                  className="text-muted-foreground hover:text-destructive transition-colors"
                  title="Delete this page"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {selectedImage?.comments?.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-4">No comments yet on this page.</p>
              )}
              {selectedImage?.comments?.map((c) => (
                <div
                  key={c.id}
                  className={`rounded-lg p-3 text-sm ${
                    c.sender_role === "admin"
                      ? "bg-primary/5 border border-primary/10 ml-4"
                      : "bg-muted/50 mr-4"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {c.sender_role === "admin" ? "You" : "Client"}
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

export default DesignReviewSection;
