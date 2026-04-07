import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ImageIcon, Loader2, Trash2, Sparkles, Upload, X } from "lucide-react";
import type { ItemForm } from "./types";
import { SUGGESTED_SLOTS } from "./types";
import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: ItemForm;
  setForm: (form: ItemForm) => void;
  onSave: () => void;
  onDelete?: () => void;
  saving: boolean;
  isNew: boolean;
}

const ItemDetailDrawer = ({ open, onOpenChange, form, setForm, onSave, onDelete, saving, isNew }: Props) => {
  const isAddon = form.item_type === "addon";
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `line-items/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("avatars").upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(path);
      setForm({ ...form, image_url: urlData.publicUrl });
      toast.success("Image uploaded");
    } catch (err: any) {
      toast.error("Upload failed: " + (err.message || "Unknown error"));
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader className="pb-4">
          <SheetTitle className="text-lg font-semibold">
            {isNew ? "New" : "Edit"} {isAddon ? "Add-on" : "Package"}
          </SheetTitle>
        </SheetHeader>

        <div className="space-y-6 pb-8">
          {/* Type selector */}
          <div className="space-y-2">
            <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Type</Label>
            <Select value={form.item_type} onValueChange={v => setForm({ ...form, item_type: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="package">Core Package</SelectItem>
                <SelectItem value="addon">À La Carte Add-on</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Image placeholder */}
          <div className="space-y-2">
            <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Cover Image</Label>
            <input ref={fileRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            <div
              onClick={() => !uploading && fileRef.current?.click()}
              className="h-32 rounded-lg border-2 border-dashed border-border bg-muted/20 flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-primary/30 transition-colors relative"
            >
              {uploading ? (
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              ) : form.image_url ? (
                <>
                  <img src={form.image_url} alt="" className="w-full h-full object-cover rounded-lg" />
                  <button
                    onClick={(e) => { e.stopPropagation(); setForm({ ...form, image_url: "" }); }}
                    className="absolute top-2 right-2 w-6 h-6 rounded-full bg-background/80 flex items-center justify-center hover:bg-destructive/20 transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </>
              ) : (
                <>
                  <Upload className="w-6 h-6 text-muted-foreground/40" />
                  <span className="text-xs text-muted-foreground/60">Click to upload</span>
                </>
              )}
            </div>
          </div>

          {/* Title & Price */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Title</Label>
              <Input placeholder="e.g. Full Day Package" value={form.label} onChange={e => setForm({ ...form, label: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Price</Label>
              <Input type="number" step="0.01" min="0" placeholder="0.00" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} />
            </div>
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Description</Label>
            <Textarea
              placeholder="Describe what's included in this package…"
              value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })}
              rows={4}
              className="resize-none"
            />
          </div>

          {/* Popular toggle (packages only) */}
          {form.item_type === "package" && (
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium text-foreground">Mark as Popular</p>
                <p className="text-xs text-muted-foreground">Highlighted with a badge for clients</p>
              </div>
              <Switch checked={form.is_popular} onCheckedChange={v => setForm({ ...form, is_popular: v })} />
            </div>
          )}

          {/* Quantity */}
          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-medium text-foreground">Enable Quantity</p>
              <p className="text-xs text-muted-foreground">Allow clients to select a quantity</p>
            </div>
            <Switch checked={form.has_quantity} onCheckedChange={v => setForm({ ...form, has_quantity: v })} />
          </div>

          {form.has_quantity && (
            <div className="space-y-2">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Unit Label</Label>
              <Input placeholder="e.g. /hour, /person, /day" value={form.unit_label} onChange={e => setForm({ ...form, unit_label: e.target.value })} />
            </div>
          )}

          {/* Upsell section (add-ons) */}
          {isAddon && (
            <>
              <Separator />
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <h4 className="text-sm font-semibold text-foreground">Itinerary Upsell</h4>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-border p-3">
                  <div>
                    <p className="text-sm font-medium text-foreground">Show on Itinerary</p>
                    <p className="text-xs text-muted-foreground">Display as an upsell suggestion to clients</p>
                  </div>
                  <Switch checked={form.show_on_itinerary} onCheckedChange={v => setForm({ ...form, show_on_itinerary: v })} />
                </div>

                {form.show_on_itinerary && (
                  <>
                    <div className="space-y-2">
                      <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Teaser Text</Label>
                      <Textarea
                        placeholder="A short, enticing description to hook the client…"
                        value={form.teaser_text}
                        onChange={e => setForm({ ...form, teaser_text: e.target.value })}
                        rows={2}
                        className="resize-none"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Suggested Slot</Label>
                      <Select value={form.suggested_slot} onValueChange={v => setForm({ ...form, suggested_slot: v })}>
                        <SelectTrigger><SelectValue placeholder="Choose a slot…" /></SelectTrigger>
                        <SelectContent>
                          {SUGGESTED_SLOTS.map(s => (
                            <SelectItem key={s} value={s}>{s}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-border">
            {onDelete ? (
              <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive hover:bg-destructive/10 gap-1.5" onClick={onDelete}>
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </Button>
            ) : <div />}
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button size="sm" onClick={onSave} disabled={saving || !form.label.trim() || !form.price}>
                {saving && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
                {isNew ? "Create" : "Save Changes"}
              </Button>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default ItemDetailDrawer;
