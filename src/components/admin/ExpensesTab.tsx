import { useEffect, useState, useMemo, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Switch } from "@/components/ui/switch";
import { Plus, Trash2, Receipt, Upload, Search, Pencil, Car, Building, Briefcase, X, Loader2, ExternalLink, Settings, FileUp, ChevronDown, Camera, Wand2, Zap } from "lucide-react";
import ExpenseCsvImportDialog from "./ExpenseCsvImportDialog";
import QuoTopUpModal from "@/components/admin/QuoTopUpModal";
import { useQuos } from "@/hooks/useQuos";

interface ExpenseCategory {
  id: string;
  name: string;
  color: string;
  icon: string;
}

interface Expense {
  id: string;
  description: string;
  amount: number;
  currency: string;
  expense_date: string;
  vendor_name: string | null;
  trip_id: string | null;
  receipt_url: string | null;
  receipt_file_name: string | null;
  notes: string | null;
  is_tax_deductible: boolean;
  tax_amount: number;
  category_id: string | null;
  created_at: string;
  expense_categories?: { name: string; color: string } | null;
  trips?: { name: string } | null;
}

const DEFAULT_CATEGORIES = [
  { name: "Office & Supplies", color: "#3b82f6", icon: "building" },
  { name: "Software & Tools", color: "#8b5cf6", icon: "briefcase" },
  { name: "Travel & Mileage", color: "#f59e0b", icon: "car" },
  { name: "Marketing", color: "#ec4899", icon: "receipt" },
  { name: "Insurance", color: "#10b981", icon: "briefcase" },
  { name: "Meals & Entertainment", color: "#f97316", icon: "receipt" },
  { name: "Professional Services", color: "#6366f1", icon: "briefcase" },
  { name: "Other", color: "#6b7280", icon: "receipt" },
];

interface ExpensesTabProps {
  onAddRef?: React.MutableRefObject<(() => void) | null>;
}

const ExpensesTab = ({ onAddRef }: ExpensesTabProps) => {
  const { user } = useAuth();
  const { orgId } = useOrgId();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [trips, setTrips] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [showDialog, setShowDialog] = useState(false);
  const [showCategoryDialog, setShowCategoryDialog] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [inlineCategoryId, setInlineCategoryId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const receiptScanRef = useRef<HTMLInputElement>(null);
  const { deductQuos, refreshBalance } = useQuos();
  const [showQuoTopUp, setShowQuoTopUp] = useState(false);

  // Form state
  const [form, setForm] = useState({
    description: "",
    amount: "",
    expense_date: new Date().toISOString().split("T")[0],
    vendor_name: "",
    trip_id: "",
    category_id: "",
    notes: "",
    is_tax_deductible: true,
    tax_amount: "",
    receipt_url: "",
    receipt_file_name: "",
  });

  // Expose add trigger to parent
  useEffect(() => {
    if (onAddRef) {
      onAddRef.current = () => { resetForm(); setShowDialog(true); };
      return () => { onAddRef.current = null; };
    }
  });

  // Category form
  const [catForm, setCatForm] = useState({ name: "", color: "#6b7280" });

  const fetchAll = async () => {
    if (!orgId) return;
    setLoading(true);
    const [{ data: expData }, { data: catData }, { data: tripData }] = await Promise.all([
      supabase
        .from("expenses")
        .select("*, expense_categories(name, color), trips(name)")
        .eq("org_id", orgId)
        .order("expense_date", { ascending: false }),
      supabase.from("expense_categories").select("id, name, color, icon").eq("org_id", orgId).order("sort_order"),
      supabase.from("trips").select("id, name").eq("org_id", orgId).order("name"),
    ]);
    setExpenses((expData as any[]) || []);
    setCategories((catData as ExpenseCategory[]) || []);
    setTrips((tripData as any[]) || []);
    setLoading(false);
  };

  useEffect(() => { if (orgId) fetchAll(); }, [orgId]);

  // Seed default categories if none exist
  useEffect(() => {
    if (!orgId || loading || categories.length > 0) return;
    (async () => {
      const inserts = DEFAULT_CATEGORIES.map((c, i) => ({
        org_id: orgId,
        name: c.name,
        color: c.color,
        icon: c.icon,
        is_default: true,
        sort_order: i,
      }));
      await supabase.from("expense_categories").insert(inserts as any);
      fetchAll();
    })();
  }, [orgId, loading, categories.length]);

  const resetForm = () => {
    setForm({
      description: "", amount: "", expense_date: new Date().toISOString().split("T")[0],
      vendor_name: "", trip_id: "", category_id: "", notes: "",
      is_tax_deductible: true, tax_amount: "", receipt_url: "", receipt_file_name: "",
    });
    setEditingId(null);
  };

  const handleEdit = (e: Expense) => {
    setForm({
      description: e.description,
      amount: String(e.amount),
      expense_date: e.expense_date,
      vendor_name: e.vendor_name || "",
      trip_id: e.trip_id || "",
      category_id: e.category_id || "",
      notes: e.notes || "",
      is_tax_deductible: e.is_tax_deductible,
      tax_amount: String(e.tax_amount || ""),
      receipt_url: e.receipt_url || "",
      receipt_file_name: e.receipt_file_name || "",
    });
    setEditingId(e.id);
    setShowDialog(true);
  };

  const handleReceiptUpload = async (file: File) => {
    if (!orgId || !user) return;
    setUploading(true);
    const ext = file.name.split(".").pop();
    const path = `${orgId}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("expense-receipts").upload(path, file);
    if (error) { toast.error("Upload failed"); setUploading(false); return; }
    const { data: urlData } = supabase.storage.from("expense-receipts").getPublicUrl(path);
    // Since bucket is private, we'll store the path and generate signed URLs
    setForm(f => ({ ...f, receipt_url: path, receipt_file_name: file.name }));
    setUploading(false);
    toast.success("Receipt uploaded");
  };

  const handleSave = async () => {
    if (!form.description.trim() || !form.amount) { toast.error("Description and amount required"); return; }
    setSaving(true);
    const payload = {
      description: form.description.trim(),
      amount: parseFloat(form.amount),
      expense_date: form.expense_date,
      vendor_name: form.vendor_name || null,
      trip_id: form.trip_id || null,
      category_id: form.category_id || null,
      notes: form.notes || null,
      is_tax_deductible: form.is_tax_deductible,
      tax_amount: form.tax_amount ? parseFloat(form.tax_amount) : 0,
      receipt_url: form.receipt_url || null,
      receipt_file_name: form.receipt_file_name || null,
    };

    if (editingId) {
      const { error } = await supabase.from("expenses").update(payload).eq("id", editingId);
      if (error) { toast.error("Failed to update"); setSaving(false); return; }
      toast.success("Expense updated");
    } else {
      const { error } = await supabase.from("expenses").insert({ ...payload, created_by: user!.id } as any);
      if (error) { toast.error("Failed to add expense"); setSaving(false); return; }
      toast.success("Expense added");
    }
    setSaving(false);
    setShowDialog(false);
    resetForm();
    fetchAll();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this expense?")) return;
    await supabase.from("expenses").delete().eq("id", id);
    toast.success("Expense deleted");
    fetchAll();
  };

  const handleScanReceipt = async (file: File) => {
    if (!user || !orgId) return;
    // Deduct 1 Quo before scanning
    const canProceed = await deductQuos("scan_receipt", 1);
    if (!canProceed) {
      setShowQuoTopUp(true);
      return;
    }
    setScanning(true);
    toast.info("Scanning receipt…");
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      const imageBase64 = btoa(binary);
      const mimeType = file.type || "image/jpeg";

      // Upload receipt to storage
      const ext = file.name.split(".").pop();
      const receiptPath = `${orgId}/${Date.now()}.${ext}`;
      await supabase.storage.from("expense-receipts").upload(receiptPath, file);

      // Call AI scan
      const { data, error } = await supabase.functions.invoke("scan-receipt", {
        body: { imageBase64, mimeType, categories },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);

      const result = data.data;

      // Match category by name
      let categoryId = "";
      if (result.category) {
        const match = categories.find(c => c.name.toLowerCase() === result.category.toLowerCase());
        if (match) categoryId = match.id;
      }

      // Pre-fill the form with scanned data
      setForm({
        description: result.description || "",
        amount: String(result.amount || ""),
        expense_date: result.expense_date || new Date().toISOString().split("T")[0],
        vendor_name: result.vendor_name || "",
        trip_id: "",
        category_id: categoryId,
        notes: result.notes || "",
        is_tax_deductible: result.is_tax_deductible !== false,
        tax_amount: String(result.tax_amount || ""),
        receipt_url: receiptPath,
        receipt_file_name: file.name,
      });
      setEditingId(null);
      setShowDialog(true);
      toast.success("Receipt scanned! Review and save the expense.");
    } catch (err: any) {
      toast.error(err.message || "Failed to scan receipt");
    }
    setScanning(false);
  };

  const handleAddCategory = async () => {
    if (!catForm.name.trim()) return;
    await supabase.from("expense_categories").insert({ name: catForm.name.trim(), color: catForm.color, sort_order: categories.length } as any);
    setCatForm({ name: "", color: "#6b7280" });
    toast.success("Category added");
    fetchAll();
  };

  const handleInlineCategory = async (expenseId: string, categoryId: string | null) => {
    await supabase.from("expenses").update({ category_id: categoryId } as any).eq("id", expenseId);
    setExpenses(prev => prev.map(e => {
      if (e.id !== expenseId) return e;
      const cat = categories.find(c => c.id === categoryId);
      return { ...e, category_id: categoryId, expense_categories: cat ? { name: cat.name, color: cat.color } : null };
    }));
  setInlineCategoryId(null);
  };

  const handleDeleteCategory = async (id: string) => {
    await supabase.from("expense_categories").delete().eq("id", id);
    toast.success("Category removed");
    fetchAll();
  };

  const filtered = useMemo(() => {
    return expenses.filter(e => {
      if (search) {
        const q = search.toLowerCase();
        if (
          !e.description.toLowerCase().includes(q) &&
          !(e.vendor_name?.toLowerCase().includes(q)) &&
          !(e.expense_categories?.name?.toLowerCase().includes(q))
        ) return false;
      }
      if (filterCategory !== "all" && e.category_id !== filterCategory) return false;
      return true;
    });
  }, [expenses, search, filterCategory]);

  const totalExpenses = filtered.reduce((s, e) => s + Number(e.amount), 0);
  const totalDeductible = filtered.filter(e => e.is_tax_deductible).reduce((s, e) => s + Number(e.amount), 0);
  const totalTax = filtered.reduce((s, e) => s + Number(e.tax_amount || 0), 0);

  if (loading) return <p className="text-muted-foreground text-sm py-8 text-center">Loading expenses…</p>;

  return (
    <div>
      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-6">
        <div className="rounded-xl border bg-card p-5 transition-all hover:shadow-md">
          <p className="text-2xl font-semibold text-foreground">${totalExpenses.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
          <p className="text-xs tracking-widest uppercase text-muted-foreground mt-1">Total Expenses</p>
        </div>
        <div className="rounded-xl border bg-card p-5 transition-all hover:shadow-md">
          <p className="text-2xl font-semibold text-foreground">${totalDeductible.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
          <p className="text-xs tracking-widest uppercase text-muted-foreground mt-1">Tax Deductible</p>
        </div>
        <div className="rounded-xl border bg-card p-5 transition-all hover:shadow-md">
          <p className="text-2xl font-semibold text-foreground">${totalTax.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
          <p className="text-xs tracking-widest uppercase text-muted-foreground mt-1">Tax Paid (HST/GST)</p>
        </div>
      </div>

      {/* Search + filters + actions */}
      <div className="flex flex-col gap-3 mb-4">
        {/* Row 1: Search + Category filter */}
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search expenses…" value={search} onChange={e => setSearch(e.target.value)} className="pl-9 text-[16px] sm:text-sm" />
          </div>
          <Select value={filterCategory} onValueChange={setFilterCategory}>
            <SelectTrigger className="w-[160px] shrink-0"><SelectValue placeholder="All Categories" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {categories.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {/* Row 2: Scan + Categories full-width on mobile */}
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
          <Button
            size="sm"
            disabled={scanning}
            onClick={() => receiptScanRef.current?.click()}
            className="gap-1.5 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white border-0 shadow-md w-full sm:w-auto"
          >
            {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
            {scanning ? "Scanning…" : <><span>Scan Receipt</span><span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[9px] font-bold bg-yellow-400/25 text-yellow-100 border border-yellow-300/30 backdrop-blur-md shadow-inner"><Zap className="w-2.5 h-2.5" />1</span></>}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setShowCategoryDialog(true)} className="gap-1.5 w-full sm:w-auto">
            <Settings className="w-3.5 h-3.5" /> Categories
          </Button>
          <Button size="sm" variant="outline" onClick={() => setShowCsvImport(true)} className="gap-1.5 hidden sm:inline-flex">
            <FileUp className="w-3.5 h-3.5" /> Import CSV
          </Button>
          {!onAddRef && (
            <Button size="sm" onClick={() => { resetForm(); setShowDialog(true); }} className="gap-2 sm:ml-auto col-span-2 sm:col-span-1">
              <Plus className="w-4 h-4" /> Add Expense
            </Button>
          )}
        </div>
        {/* Hidden file input for receipt scanning */}
        <input
          ref={receiptScanRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleScanReceipt(file);
            e.target.value = "";
          }}
        />
      </div>

      {/* Expenses table */}
      {filtered.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <Receipt className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No expenses recorded yet. Add your first expense to start tracking.</p>
        </div>
      ) : (
        <div className="bg-background border border-border rounded-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted">
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Date</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Description</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Category</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Company</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden lg:table-cell">Event</th>
                <th className="text-right px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Amount</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Receipt</th>
                <th className="w-16"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(e => (
                <tr key={e.id} className="border-b border-border last:border-0 hover:bg-muted/50 transition-colors">
                  <td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap">
                    {new Date(e.expense_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                  </td>
                  <td className="px-4 py-3 text-foreground font-medium">
                    {e.description}
                    {e.is_tax_deductible && (
                      <span className="ml-2 text-[9px] font-bold uppercase tracking-wider text-green-600 bg-green-100 dark:bg-green-950/30 dark:text-green-400 px-1.5 py-0.5 rounded-full">Deductible</span>
                    )}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell relative">
                    {inlineCategoryId === e.id ? (
                      <div className="flex flex-wrap gap-1">
                        {categories.map(c => (
                          <button
                            key={c.id}
                            onClick={() => handleInlineCategory(e.id, c.id)}
                            className="text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full transition-all hover:scale-105"
                            style={{ backgroundColor: `${c.color}20`, color: c.color }}
                          >
                            {c.name}
                          </button>
                        ))}
                        <button
                          onClick={() => { handleInlineCategory(e.id, null); }}
                          className="text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-muted text-muted-foreground hover:scale-105 transition-all"
                        >
                          None
                        </button>
                        <button onClick={() => setInlineCategoryId(null)} className="text-muted-foreground hover:text-foreground ml-1">
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setInlineCategoryId(e.id)}
                        className="group/cat"
                      >
                        {e.expense_categories ? (
                          <span className="text-xs font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full inline-flex items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity" style={{ backgroundColor: `${e.expense_categories.color}20`, color: e.expense_categories.color }}>
                            {e.expense_categories.name}
                            <ChevronDown className="w-2.5 h-2.5 opacity-0 group-hover/cat:opacity-100 transition-opacity" />
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground/50 hover:text-muted-foreground cursor-pointer transition-colors flex items-center gap-1">
                            + Categorize
                          </span>
                        )}
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{e.vendor_name || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground hidden lg:table-cell">{e.trips?.name || "—"}</td>
                  <td className="px-4 py-3 text-right font-medium whitespace-nowrap">
                    ${Number(e.amount).toFixed(2)}
                    {Number(e.tax_amount) > 0 && (
                      <span className="block text-[10px] text-muted-foreground">+${Number(e.tax_amount).toFixed(2)} tax</span>
                    )}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    {e.receipt_url ? (
                      <span className="text-xs text-accent flex items-center gap-1">
                        <Receipt className="w-3 h-3" /> {e.receipt_file_name?.substring(0, 15) || "Receipt"}
                      </span>
                    ) : <span className="text-muted-foreground text-xs">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1 justify-end">
                      <button onClick={() => handleEdit(e)} className="text-muted-foreground hover:text-foreground transition-colors p-1"><Pencil className="w-3.5 h-3.5" /></button>
                      <button onClick={() => handleDelete(e.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit Expense Dialog */}
      <Dialog open={showDialog} onOpenChange={(open) => { setShowDialog(open); if (!open) resetForm(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">{editingId ? "Edit Expense" : "Add Expense"}</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto space-y-4 px-6 -mx-6">
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Description *</label>
              <Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="e.g. Adobe Creative Suite subscription" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Amount *</label>
                <Input type="number" step="0.01" min="0" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} placeholder="0.00" />
              </div>
              <div>
                <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Date *</label>
                <Input type="date" value={form.expense_date} onChange={e => setForm(f => ({ ...f, expense_date: e.target.value }))} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Category</label>
                <Select value={form.category_id} onValueChange={v => setForm(f => ({ ...f, category_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>
                    {categories.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Company / Payee</label>
                <Input value={form.vendor_name} onChange={e => setForm(f => ({ ...f, vendor_name: e.target.value }))} placeholder="Company name" />
              </div>
            </div>
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Event (optional)</label>
              <Select value={form.trip_id || "none"} onValueChange={v => setForm(f => ({ ...f, trip_id: v === "none" ? "" : v }))}>
                <SelectTrigger><SelectValue placeholder="Link to event" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {trips.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Tax Amount (HST/GST)</label>
                <Input type="number" step="0.01" min="0" value={form.tax_amount} onChange={e => setForm(f => ({ ...f, tax_amount: e.target.value }))} placeholder="0.00" />
              </div>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <Switch checked={form.is_tax_deductible} onCheckedChange={v => setForm(f => ({ ...f, is_tax_deductible: v }))} />
                  <span className="text-sm text-foreground">Tax Deductible</span>
                </label>
              </div>
            </div>
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Receipt</label>
              {form.receipt_file_name ? (
                <div className="flex items-center gap-2 p-3 rounded-md border border-border bg-muted/30">
                  <Receipt className="w-4 h-4 text-accent shrink-0" />
                  <span className="text-sm text-foreground flex-1 truncate">{form.receipt_file_name}</span>
                  <button onClick={() => setForm(f => ({ ...f, receipt_url: "", receipt_file_name: "" }))} className="text-muted-foreground hover:text-destructive"><X className="w-3.5 h-3.5" /></button>
                </div>
              ) : (
                <label className="flex items-center gap-3 p-4 rounded-md border-2 border-dashed border-border hover:border-accent/40 transition-colors cursor-pointer">
                  {uploading ? <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /> : <Upload className="w-5 h-5 text-muted-foreground" />}
                  <span className="text-sm text-muted-foreground">{uploading ? "Uploading…" : "Upload receipt (image or PDF)"}</span>
                  <input type="file" accept="image/*,.pdf" className="hidden" onChange={e => e.target.files?.[0] && handleReceiptUpload(e.target.files[0])} disabled={uploading} />
                </label>
              )}
            </div>
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Notes</label>
              <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Additional notes…" rows={2} />
            </div>
          </div>
          <div className="border-t border-border pt-4 -mx-6 px-6">
            <Button disabled={saving || !form.description.trim() || !form.amount} onClick={handleSave} className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-sans font-semibold text-xs tracking-widest uppercase gap-2">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4" />}
              {saving ? "Saving…" : editingId ? "Update Expense" : `Add Expense — $${(parseFloat(form.amount) || 0).toFixed(2)}`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Category Management Dialog */}
      <Dialog open={showCategoryDialog} onOpenChange={setShowCategoryDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Manage Expense Categories</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 max-h-[60vh] overflow-y-auto">
            {categories.map(c => (
              <div key={c.id} className="flex items-center gap-3 p-3 rounded-md border border-border">
                <span className="w-4 h-4 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                <span className="text-sm font-medium text-foreground flex-1">{c.name}</span>
                <button onClick={() => handleDeleteCategory(c.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <Input value={catForm.name} onChange={e => setCatForm(f => ({ ...f, name: e.target.value }))} placeholder="New category name…" className="text-sm" />
              </div>
              <input type="color" value={catForm.color} onChange={e => setCatForm(f => ({ ...f, color: e.target.value }))} className="w-9 h-9 rounded border border-border cursor-pointer" />
              <Button size="sm" onClick={handleAddCategory} disabled={!catForm.name.trim()} className="gap-1"><Plus className="w-3.5 h-3.5" /> Add</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <ExpenseCsvImportDialog
        open={showCsvImport}
        onOpenChange={setShowCsvImport}
        onImported={fetchAll}
        categories={categories}
      />
      <QuoTopUpModal open={showQuoTopUp} onOpenChange={setShowQuoTopUp} requiredQuos={1} onPurchaseComplete={refreshBalance} />
    </div>
  );
};

export default ExpensesTab;
