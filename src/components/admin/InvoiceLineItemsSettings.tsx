import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Plus, Loader2, Package, Sparkles } from "lucide-react";
import { toast } from "sonner";
import PackageCard from "./package-builder/PackageCard";
import AddonCard from "./package-builder/AddonCard";
import ItemDetailDrawer from "./package-builder/ItemDetailDrawer";
import type { LineItem, ItemForm } from "./package-builder/types";
import { emptyForm } from "./package-builder/types";

const InvoiceLineItemsSettings = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const [items, setItems] = useState<LineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<LineItem | null>(null);
  const [form, setForm] = useState<ItemForm>({ ...emptyForm });

  const fetchItems = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    const { data } = await supabase
      .from("invoice_line_items")
      .select("*")
      .eq("org_id", orgId)
      .order("item_type")
      .order("sort_order");
    setItems((data as LineItem[]) || []);
    setLoading(false);
  }, [orgId]);

  useEffect(() => { if (orgId) fetchItems(); }, [orgId, fetchItems]);

  const openNew = (type: "package" | "addon") => {
    setEditingItem(null);
    setForm({ ...emptyForm, item_type: type });
    setDrawerOpen(true);
  };

  const openEdit = (item: LineItem) => {
    setEditingItem(item);
    setForm({
      label: item.label,
      price: String(item.price),
      has_quantity: item.has_quantity,
      unit_label: item.unit_label || "",
      item_type: item.item_type,
      description: item.description || "",
      is_popular: item.is_popular || false,
      teaser_text: item.teaser_text || "",
      suggested_slot: item.suggested_slot || "",
      image_url: item.image_url || "",
      show_on_itinerary: item.show_on_itinerary || false,
    });
    setDrawerOpen(true);
  };

  const handleSave = async () => {
    if (!form.label.trim() || !form.price) return;
    setSaving(true);

    const payload = {
      label: form.label.trim(),
      item_type: form.item_type,
      price: parseFloat(form.price),
      has_quantity: form.has_quantity,
      unit_label: form.unit_label.trim() || null,
      description: form.description,
      is_popular: form.is_popular,
      teaser_text: form.teaser_text,
      suggested_slot: form.suggested_slot,
      image_url: form.image_url,
      show_on_itinerary: form.show_on_itinerary,
    };

    if (editingItem) {
      const { error } = await supabase.from("invoice_line_items").update(payload as any).eq("id", editingItem.id);
      if (error) { toast.error("Failed to update"); setSaving(false); return; }
      toast.success("Updated");
    } else {
      const maxOrder = items.filter(i => i.item_type === form.item_type).length;
      const { error } = await supabase.from("invoice_line_items").insert({ ...payload, sort_order: maxOrder } as any);
      if (error) { toast.error("Failed to create"); setSaving(false); return; }
      toast.success("Created");
    }

    setSaving(false);
    setDrawerOpen(false);
    fetchItems();
  };

  const handleDelete = async () => {
    if (!editingItem || !window.confirm("Delete this item?")) return;
    await supabase.from("invoice_line_items").delete().eq("id", editingItem.id);
    toast.success("Deleted");
    setDrawerOpen(false);
    fetchItems();
  };

  const handleToggleActive = async (id: string, isActive: boolean) => {
    await supabase.from("invoice_line_items").update({ is_active: !isActive } as any).eq("id", id);
    fetchItems();
  };

  const packages = items.filter(i => i.item_type === "package");
  const addons = items.filter(i => i.item_type === "addon");

  if (loading && items.length === 0) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading…
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-serif font-semibold text-foreground tracking-tight">Package & Add-on Builder</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Design the packages and à la carte add-ons your clients see when booking.
        </p>
      </div>

      {/* Core Packages */}
      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">Core Packages</h3>
          </div>
          <Button size="sm" variant="outline" onClick={() => openNew("package")} className="gap-1.5 text-xs">
            <Plus className="w-3.5 h-3.5" /> New Package
          </Button>
        </div>

        {packages.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-border bg-muted/10 flex flex-col items-center justify-center py-16 gap-3">
            <Package className="w-8 h-8 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">No packages yet</p>
            <Button size="sm" variant="outline" onClick={() => openNew("package")} className="gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Create Your First Package
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {packages.map(item => (
              <PackageCard
                key={item.id}
                item={item}
                onEdit={openEdit}
                onToggleActive={handleToggleActive}
              />
            ))}
          </div>
        )}
      </section>

      {/* À La Carte Add-ons */}
      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">À La Carte Add-ons</h3>
          </div>
          <Button size="sm" variant="outline" onClick={() => openNew("addon")} className="gap-1.5 text-xs">
            <Plus className="w-3.5 h-3.5" /> New Add-on
          </Button>
        </div>

        {addons.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-border bg-muted/10 flex flex-col items-center justify-center py-12 gap-3">
            <Sparkles className="w-8 h-8 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">No add-ons yet</p>
            <Button size="sm" variant="outline" onClick={() => openNew("addon")} className="gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Create Your First Add-on
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {addons.map(item => (
              <AddonCard
                key={item.id}
                item={item}
                onEdit={openEdit}
                onToggleActive={handleToggleActive}
              />
            ))}
          </div>
        )}
      </section>

      {/* Detail Drawer */}
      <ItemDetailDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        form={form}
        setForm={setForm}
        onSave={handleSave}
        onDelete={editingItem ? handleDelete : undefined}
        saving={saving}
        isNew={!editingItem}
      />
    </div>
  );
};

export default InvoiceLineItemsSettings;
