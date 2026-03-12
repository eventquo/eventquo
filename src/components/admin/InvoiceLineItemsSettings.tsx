import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Plus, Loader2, Trash2, GripVertical, Pencil, Check, X } from "lucide-react";
import { toast } from "sonner";

interface LineItem {
  id: string;
  label: string;
  item_type: string;
  price: number;
  has_quantity: boolean;
  unit_label: string;
  sort_order: number;
  is_active: boolean;
}

const InvoiceLineItemsSettings = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const [items, setItems] = useState<LineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ label: "", price: "", has_quantity: false, unit_label: "", item_type: "package" });
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({ label: "", price: "", has_quantity: false, unit_label: "", item_type: "package" });
  const [saving, setSaving] = useState(false);

  const fetchItems = async () => {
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
  };

  useEffect(() => { if (orgId) fetchItems(); }, [orgId]);

  const handleAdd = async () => {
    if (!addForm.label.trim() || !addForm.price) return;
    setSaving(true);
    const maxOrder = items.filter(i => i.item_type === addForm.item_type).length;
    const { error } = await supabase.from("invoice_line_items").insert({
      label: addForm.label.trim(),
      item_type: addForm.item_type,
      price: parseFloat(addForm.price),
      has_quantity: addForm.has_quantity,
      unit_label: addForm.unit_label.trim(),
      sort_order: maxOrder,
    } as any);
    setSaving(false);
    if (error) { toast.error("Failed to add item"); return; }
    toast.success("Line item added");
    setAddForm({ label: "", price: "", has_quantity: false, unit_label: "", item_type: "package" });
    setShowAdd(false);
    fetchItems();
  };

  const handleEdit = (item: LineItem) => {
    setEditingId(item.id);
    setEditForm({
      label: item.label,
      price: String(item.price),
      has_quantity: item.has_quantity,
      unit_label: item.unit_label || "",
      item_type: item.item_type,
    });
  };

  const handleSaveEdit = async () => {
    if (!editingId || !editForm.label.trim() || !editForm.price) return;
    setSaving(true);
    const { error } = await supabase.from("invoice_line_items").update({
      label: editForm.label.trim(),
      item_type: editForm.item_type,
      price: parseFloat(editForm.price),
      has_quantity: editForm.has_quantity,
      unit_label: editForm.unit_label.trim(),
    } as any).eq("id", editingId);
    setSaving(false);
    if (error) { toast.error("Failed to update"); return; }
    toast.success("Updated");
    setEditingId(null);
    fetchItems();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this line item?")) return;
    await supabase.from("invoice_line_items").delete().eq("id", id);
    toast.success("Deleted");
    fetchItems();
  };

  const handleToggleActive = async (id: string, isActive: boolean) => {
    await supabase.from("invoice_line_items").update({ is_active: !isActive } as any).eq("id", id);
    fetchItems();
  };

  const packages = items.filter(i => i.item_type === "package");
  const addons = items.filter(i => i.item_type === "addon");

  const renderItem = (item: LineItem) => {
    if (editingId === item.id) {
      return (
        <div key={item.id} className="border border-accent rounded-sm p-4 space-y-3 bg-accent/5">
          <div className="grid grid-cols-2 gap-3">
            <Input placeholder="Label" value={editForm.label} onChange={e => setEditForm({ ...editForm, label: e.target.value })} />
            <Input type="number" step="0.01" min="0" placeholder="Price" value={editForm.price} onChange={e => setEditForm({ ...editForm, price: e.target.value })} />
          </div>
          <div className="flex items-center gap-4">
            <Select value={editForm.item_type} onValueChange={v => setEditForm({ ...editForm, item_type: v })}>
              <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="package">Package</SelectItem>
                <SelectItem value="addon">Add-on</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2">
              <Switch checked={editForm.has_quantity} onCheckedChange={v => setEditForm({ ...editForm, has_quantity: v })} />
              <span className="text-xs text-muted-foreground">Has Quantity</span>
            </div>
            {editForm.has_quantity && (
              <Input placeholder="Unit (e.g. /day)" value={editForm.unit_label} onChange={e => setEditForm({ ...editForm, unit_label: e.target.value })} className="w-[120px]" />
            )}
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" size="sm" onClick={() => setEditingId(null)}><X className="w-3 h-3 mr-1" /> Cancel</Button>
            <Button size="sm" onClick={handleSaveEdit} disabled={saving}><Check className="w-3 h-3 mr-1" /> Save</Button>
          </div>
        </div>
      );
    }

    return (
      <div key={item.id} className={`flex items-center justify-between bg-muted rounded-sm px-4 py-3 group ${!item.is_active ? "opacity-50" : ""}`}>
        <div className="flex items-center gap-3 min-w-0">
          <GripVertical className="w-4 h-4 text-muted-foreground shrink-0" />
          <div className="min-w-0">
            <span className="text-sm font-medium text-foreground">{item.label}</span>
            {item.has_quantity && item.unit_label && (
              <span className="text-xs text-muted-foreground ml-1">({item.unit_label})</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-accent">${Number(item.price).toFixed(2)}</span>
          <Switch checked={item.is_active} onCheckedChange={() => handleToggleActive(item.id, item.is_active)} />
          <button onClick={() => handleEdit(item)} className="text-muted-foreground hover:text-foreground transition-colors">
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => handleDelete(item.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-serif font-medium text-foreground">Invoice Line Items</h2>
          <Button size="sm" onClick={() => setShowAdd(true)} className="gap-2">
            <Plus className="w-4 h-4" /> Add Item
          </Button>
        </div>
        <p className="text-sm text-muted-foreground mb-6">
          Define the packages and add-ons that appear when you create invoices for your contacts.
        </p>
      </div>

      {/* Add form */}
      {showAdd && (
        <div className="border border-border rounded-sm p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input placeholder="Label (e.g. Full Day Package)" value={addForm.label} onChange={e => setAddForm({ ...addForm, label: e.target.value })} />
            <Input type="number" step="0.01" min="0" placeholder="Price" value={addForm.price} onChange={e => setAddForm({ ...addForm, price: e.target.value })} />
          </div>
          <div className="flex items-center gap-4 flex-wrap">
            <Select value={addForm.item_type} onValueChange={v => setAddForm({ ...addForm, item_type: v })}>
              <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="package">Package</SelectItem>
                <SelectItem value="addon">Add-on</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2">
              <Switch checked={addForm.has_quantity} onCheckedChange={v => setAddForm({ ...addForm, has_quantity: v })} />
              <span className="text-xs text-muted-foreground">Has Quantity</span>
            </div>
            {addForm.has_quantity && (
              <Input placeholder="Unit (e.g. /day, /guest)" value={addForm.unit_label} onChange={e => setAddForm({ ...addForm, unit_label: e.target.value })} className="w-[140px]" />
            )}
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" size="sm" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button size="sm" onClick={handleAdd} disabled={saving || !addForm.label.trim() || !addForm.price}>
              {saving ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Plus className="w-3 h-3 mr-1" />} Add
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-3 h-3 animate-spin" /> Loading…</p>
      ) : items.length === 0 && !showAdd ? (
        <div className="text-center py-12 border border-dashed border-border rounded-sm">
          <p className="text-muted-foreground text-sm mb-3">No line items yet. Add your first package or add-on.</p>
          <Button size="sm" onClick={() => setShowAdd(true)} className="gap-2">
            <Plus className="w-4 h-4" /> Add Item
          </Button>
        </div>
      ) : (
        <>
          {packages.length > 0 && (
            <div>
              <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2">Packages</h3>
              <div className="space-y-2">{packages.map(renderItem)}</div>
            </div>
          )}
          {addons.length > 0 && (
            <div>
              <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2">Add-ons</h3>
              <div className="space-y-2">{addons.map(renderItem)}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default InvoiceLineItemsSettings;
