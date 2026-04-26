import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useState, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ImagePlus, X } from "lucide-react";

const CATEGORIES = ["tables", "chairs", "linens", "lighting", "av", "tents", "decor", "kitchenware", "staging", "other"];
const CONDITIONS = ["excellent", "good", "fair", "poor"];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const AddRentalItemDialog = ({ open, onOpenChange }: Props) => {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("other");
  const [dailyRate, setDailyRate] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [condition, setCondition] = useState("good");
  const [storageLocation, setStorageLocation] = useState("");
  const [sku, setSku] = useState("");
  const [description, setDescription] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast.error("Please select an image file"); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error("Image must be under 5MB"); return; }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const create = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error("Name is required");

      let image_url: string | null = null;
      if (imageFile) {
        const { data: orgId, error: orgErr } = await supabase.rpc("get_user_org_id");
        if (orgErr || !orgId) throw new Error("Unable to determine organization");
        const ext = imageFile.name.split(".").pop() || "jpg";
        const path = `${orgId}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadErr } = await supabase.storage.from("rental-images").upload(path, imageFile);
        if (uploadErr) throw uploadErr;
        const { data: urlData } = supabase.storage.from("rental-images").getPublicUrl(path);
        image_url = urlData.publicUrl;
      }

      const { error } = await (supabase.from("rental_inventory") as any).insert({
        name: name.trim(),
        category,
        daily_rate: parseFloat(dailyRate) || 0,
        quantity_owned: parseInt(quantity) || 0,
        condition,
        storage_location: storageLocation || null,
        sku: sku || null,
        description: description || null,
        image_url,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rental-inventory"] });
      toast.success("Item added to inventory");
      onOpenChange(false);
      setName(""); setCategory("other"); setDailyRate(""); setQuantity("1");
      setCondition("good"); setStorageLocation(""); setSku(""); setDescription("");
      clearImage();
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Add Inventory Item</DialogTitle></DialogHeader>
        <div className="space-y-4">
          {/* Image Upload */}
          <div>
            <Label>Photo</Label>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
            {imagePreview ? (
              <div className="relative mt-1 w-full h-32 rounded-lg overflow-hidden border border-border">
                <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                <button onClick={clearImage} className="absolute top-1.5 right-1.5 bg-background/80 rounded-full p-1 hover:bg-background">
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="mt-1 w-full h-24 border-2 border-dashed border-border rounded-lg flex flex-col items-center justify-center gap-1 text-muted-foreground hover:border-primary/50 transition-colors"
              >
                <ImagePlus className="w-6 h-6" />
                <span className="text-xs">Upload photo</span>
              </button>
            )}
          </div>

          <div>
            <Label>Name *</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Gold Chiavari Chair" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map(c => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Condition</Label>
              <Select value={condition} onValueChange={setCondition}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CONDITIONS.map(c => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Daily Rate</Label>
              <Input type="number" step="0.01" value={dailyRate} onChange={e => setDailyRate(e.target.value)} placeholder="0.00" />
            </div>
            <div>
              <Label>Quantity</Label>
              <Input type="number" value={quantity} onChange={e => setQuantity(e.target.value)} />
            </div>
            <div>
              <Label>SKU</Label>
              <Input value={sku} onChange={e => setSku(e.target.value)} />
            </div>
          </div>
          <div>
            <Label>Storage Location</Label>
            <Input value={storageLocation} onChange={e => setStorageLocation(e.target.value)} placeholder="e.g. Warehouse A, Shelf 3" />
          </div>
          <div>
            <Label>Description</Label>
            <Textarea value={description} onChange={e => setDescription(e.target.value)} rows={2} />
          </div>
          <Button className="w-full" onClick={() => create.mutate()} disabled={create.isPending}>
            {create.isPending ? "Adding…" : "Add Item"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AddRentalItemDialog;
