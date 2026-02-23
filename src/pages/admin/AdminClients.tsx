import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { formatPhone } from "@/lib/utils";
import { Plus, Search, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import AddClientDialog from "@/components/admin/AddClientDialog";
import CsvImportDialog from "@/components/admin/CsvImportDialog";

interface Client {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  created_at: string;
  client_type: string;
  is_read: boolean;
}

const TYPE_LABELS: Record<string, string> = {
  lead: "Lead",
  booked: "Booked",
  current: "Current Contact",
  past: "Past Contact",
};

const ALL_TYPES = ["all", "lead", "booked", "current", "past"] as const;

const AdminClients = () => {
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchClients = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("clients")
      .select("id, first_name, last_name, email, phone, created_at, client_type, is_read")
      .order("created_at", { ascending: false });
    setClients((data as Client[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchClients(); }, []);

  const deleteClient = async (id: string) => {
    if (!window.confirm("Delete this contact and all associated data?")) return;
    await supabase.from("clients").delete().eq("id", id);
    fetchClients();
  };

  const filtered = clients.filter((c) => {
    const q = search.toLowerCase();
    const matchesSearch =
      c.first_name.toLowerCase().includes(q) ||
      c.last_name.toLowerCase().includes(q) ||
      (c.email?.toLowerCase().includes(q) ?? false);
    const matchesType = typeFilter === "all" || c.client_type === typeFilter;
    return matchesSearch && matchesType;
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif font-medium text-foreground">Contacts</h1>
        <div className="flex gap-2">
          <Button onClick={() => setShowImport(true)} size="sm" variant="outline" className="gap-2">
            <Upload className="w-4 h-4" /> Import CSV
          </Button>
          <Button onClick={() => setShowAdd(true)} size="sm" className="gap-2">
            <Plus className="w-4 h-4" /> Add Contact
          </Button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search contacts…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {ALL_TYPES.map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 text-xs font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors ${
                typeFilter === t
                  ? "bg-accent text-accent-foreground border-accent"
                  : "bg-background text-muted-foreground border-border hover:border-accent/50"
              }`}
            >
              {t === "all" ? "All" : TYPE_LABELS[t] || t}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-muted-foreground text-sm">Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="text-muted-foreground text-sm">No contacts found.</p>
      ) : (
        <div className="bg-background border border-border rounded-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted">
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Name</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Type</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Email</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Phone</th>
                <th className="w-10"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id} className={`border-b border-border last:border-0 hover:bg-muted/50 transition-colors ${!c.is_read ? "bg-accent/5" : ""}`}>
                  <td className="px-4 py-3">
                    <Link to={`/admin/clients/${c.id}`} className="font-sans font-medium text-foreground hover:text-accent transition-colors flex items-center gap-2">
                      {!c.is_read && <span className="w-2 h-2 rounded-full bg-accent shrink-0" />}
                      {c.first_name} {c.last_name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
                    <span className="text-xs font-sans font-semibold tracking-widest uppercase px-2 py-0.5 bg-muted rounded-full">
                      {TYPE_LABELS[c.client_type] || c.client_type}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{c.email || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{formatPhone(c.phone)}</td>
                  <td className="px-2 py-3">
                    <button onClick={() => deleteClient(c.id)} className="text-muted-foreground hover:text-destructive transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AddClientDialog open={showAdd} onOpenChange={setShowAdd} onCreated={fetchClients} />
      <CsvImportDialog
        open={showImport}
        onOpenChange={setShowImport}
        onImported={fetchClients}
        table="clients"
        title="Import Contacts from CSV"
        fieldMappings={[
          { dbColumn: "first_name", label: "First Name", required: true },
          { dbColumn: "last_name", label: "Last Name", required: true },
          { dbColumn: "email", label: "Email" },
          { dbColumn: "phone", label: "Phone" },
          { dbColumn: "notes", label: "Notes" },
        ]}
      />
    </div>
  );
};

export default AdminClients;
