import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useState, useRef } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ImagePlus, X, Upload } from "lucide-react";

interface Props {
  itemId: string | null;
  onClose: () => void;
}

const RentalItemDetailSheet = ({ itemId, onClose }: Props) => {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const { data: item } = useQuery({
    queryKey: ["rental-inventory-item", itemId],
    queryFn: async () => {
      const { data, error } = await supabase.from("rental_inventory").select("*").eq("id", itemId!).limit(1);
      if (error) throw error;
      return data?.[0] ?? null;
    },
    enabled: !!itemId,
  });

  const { data: logs = [] } = useQuery({
    queryKey: ["rental-maintenance-log", itemId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rental_maintenance_log")
        .select("*")
        .eq("inventory_item_id", itemId!)
        .order("performed_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!itemId,
  });

  const [logType, setLogType] = useState("inspection");
  const [logDesc, setLogDesc] = useState("");
  const [logCost, setLogCost] = useState("");

  const addLog = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase.from("rental_maintenance_log") as any).insert({
        inventory_item_id: itemId!,
        log_type: logType,
        description: logDesc || null,
        cost: logCost ? parseFloat(logCost) : null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rental-maintenance-log", itemId] });
      toast.success("Log added");
      setLogDesc(""); setLogCost("");
    },
  });

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !itemId) return;
    if (!file.type.startsWith("image/")) { toast.error("Please select an image file"); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error("Image must be under 5MB"); return; }

    setUploading(true);
    try {
      const { data: orgId, error: orgErr } = await supabase.rpc("get_user_org_id");
      if (orgErr || !orgId) throw new Error("Unable to determine organization");
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${orgId}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadErr } = await supabase.storage.from("rental-images").upload(path, file);
      if (uploadErr) throw uploadErr;
      const { data: urlData } = supabase.storage.from("rental-images").getPublicUrl(path);

      const { error } = await (supabase.from("rental_inventory") as any)
        .update({ image_url: urlData.publicUrl })
        .eq("id", itemId);
      if (error) throw error;

      qc.invalidateQueries({ queryKey: ["rental-inventory-item", itemId] });
      qc.invalidateQueries({ queryKey: ["rental-inventory"] });
      toast.success("Photo updated");
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const removePhoto = async () => {
    if (!itemId) return;
    const { error } = await (supabase.from("rental_inventory") as any)
      .update({ image_url: null })
      .eq("id", itemId);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["rental-inventory-item", itemId] });
    qc.invalidateQueries({ queryKey: ["rental-inventory"] });
    toast.success("Photo removed");
  };

  if (!itemId) return null;

  return (
    <Sheet open={!!itemId} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{item?.name || "Loading…"}</SheetTitle>
        </SheetHeader>

        {item && (
          <Tabs defaultValue="details" className="mt-4">
            <TabsList>
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="maintenance">Maintenance</TabsTrigger>
            </TabsList>

            <TabsContent value="details" className="space-y-3 mt-3">
              {/* Photo section */}
              <div>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                {item.image_url ? (
                  <div className="relative w-full h-40 rounded-lg overflow-hidden border border-border">
                    <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                    <div className="absolute top-1.5 right-1.5 flex gap-1">
                      <button
                        onClick={() => fileRef.current?.click()}
                        disabled={uploading}
                        className="bg-background/80 rounded-full p-1.5 hover:bg-background"
                      >
                        <Upload className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={removePhoto} className="bg-background/80 rounded-full p-1.5 hover:bg-background">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="w-full h-28 border-2 border-dashed border-border rounded-lg flex flex-col items-center justify-center gap-1 text-muted-foreground hover:border-primary/50 transition-colors"
                  >
                    <ImagePlus className="w-6 h-6" />
                    <span className="text-xs">{uploading ? "Uploading…" : "Add photo"}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Category:</span> <span className="capitalize">{item.category}</span></div>
                <div><span className="text-muted-foreground">Condition:</span> <span className="capitalize">{item.condition}</span></div>
                <div><span className="text-muted-foreground">Stock:</span> {item.quantity_owned}</div>
                <div><span className="text-muted-foreground">Daily Rate:</span> ${Number(item.daily_rate).toFixed(2)}</div>
                {item.hourly_rate && <div><span className="text-muted-foreground">Hourly Rate:</span> ${Number(item.hourly_rate).toFixed(2)}</div>}
                {item.sku && <div><span className="text-muted-foreground">SKU:</span> {item.sku}</div>}
                {item.storage_location && <div className="col-span-2"><span className="text-muted-foreground">Location:</span> {item.storage_location}</div>}
              </div>
              {item.description && <p className="text-sm text-muted-foreground">{item.description}</p>}
            </TabsContent>

            <TabsContent value="maintenance" className="space-y-4 mt-3">
              <div className="space-y-3 border border-border rounded-lg p-3">
                <Label className="text-xs font-semibold">Add Maintenance Log</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Input placeholder="Type (inspection, repair...)" value={logType} onChange={e => setLogType(e.target.value)} />
                  <Input placeholder="Cost" type="number" step="0.01" value={logCost} onChange={e => setLogCost(e.target.value)} />
                </div>
                <Textarea placeholder="Description" value={logDesc} onChange={e => setLogDesc(e.target.value)} rows={2} />
                <Button size="sm" onClick={() => addLog.mutate()} disabled={addLog.isPending}>Add Log</Button>
              </div>

              {logs.length === 0 ? (
                <p className="text-sm text-muted-foreground">No maintenance logs yet</p>
              ) : (
                <div className="space-y-2">
                  {logs.map((log: any) => (
                    <div key={log.id} className="border border-border rounded-lg p-3 text-sm">
                      <div className="flex justify-between items-start">
                        <Badge variant="outline" className="capitalize">{log.log_type}</Badge>
                        <span className="text-xs text-muted-foreground">{new Date(log.performed_at).toLocaleDateString()}</span>
                      </div>
                      {log.description && <p className="mt-1 text-muted-foreground">{log.description}</p>}
                      {log.cost && <p className="mt-1 font-medium">Cost: ${Number(log.cost).toFixed(2)}</p>}
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default RentalItemDetailSheet;
