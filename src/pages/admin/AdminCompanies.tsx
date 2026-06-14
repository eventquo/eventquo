import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Search, Building2, Phone, Mail, Globe, MapPin } from "lucide-react";
import { toast } from "sonner";
import AddCompanyDialog from "@/components/admin/AddCompanyDialog";
import { cn } from "@/lib/utils";

interface Company {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  industry: string | null;
  created_at: string;
  contact_count?: number;
}

const AdminCompanies = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);

  const fetchCompanies = async () => {
    if (!orgId) return;
    const { data, error } = await (supabase.from("companies") as any)
      .select("*")
      .eq("org_id", orgId)
      .order("name");
    if (error) { toast.error("Failed to load companies"); return; }

    // Get contact counts
    const { data: contacts } = await supabase
      .from("clients")
      .select("id, company_id")
      .eq("org_id", orgId)
      .not("company_id", "is", null);

    const countMap: Record<string, number> = {};
    (contacts || []).forEach((c: any) => {
      countMap[c.company_id] = (countMap[c.company_id] || 0) + 1;
    });

    setCompanies((data || []).map((co: any) => ({
      ...co,
      contact_count: countMap[co.id] || 0,
    })));
    setLoading(false);
  };

  useEffect(() => {
    if (!orgLoading && orgId) fetchCompanies();
    if (!orgLoading && !orgId) setLoading(false);
  }, [orgId, orgLoading]);

  const filtered = useMemo(() => {
    if (!search.trim()) return companies;
    const q = search.toLowerCase();
    return companies.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.email?.toLowerCase().includes(q) ||
      c.industry?.toLowerCase().includes(q)
    );
  }, [companies, search]);

  return (
    <div>
      <AdminPageHeader
        title="Your Companies List"
        icon={Building2}
        subtitle="Manage your companies and their linked contacts."
      />

      <div className="flex items-center gap-3 mb-6">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search companies..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Button onClick={() => setShowAdd(true)} aria-label="Add Company" className="gap-2 px-2 sm:px-4">
          <Plus className="w-4 h-4" /> <span className="hidden sm:inline">Add Company</span>
        </Button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map(i => <div key={i} className="h-20 rounded-xl bg-muted animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16">
          <Building2 className="w-12 h-12 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-muted-foreground">{search ? "No companies match your search" : "No companies yet. Add your first one!"}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(company => (
            <Link
              key={company.id}
              to={`/admin/companies/${company.id}`}
              className="group rounded-xl border border-border bg-card p-5 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                    {company.name}
                  </h3>
                  {company.industry && (
                    <p className="text-xs text-muted-foreground mt-0.5">{company.industry}</p>
                  )}
                </div>
                <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full shrink-0">
                  {company.contact_count} {company.contact_count === 1 ? "contact" : "contacts"}
                </span>
              </div>

              <div className="mt-3.5 space-y-1">
                {company.email && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Mail className="w-3.5 h-3.5" /> <span className="truncate">{company.email}</span>
                  </div>
                )}
                {company.phone && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Phone className="w-3.5 h-3.5" /> {company.phone}
                  </div>
                )}
                {company.address && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <MapPin className="w-3.5 h-3.5" /> <span className="truncate">{company.address}</span>
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}

      <AddCompanyDialog
        open={showAdd}
        onOpenChange={setShowAdd}
        onCreated={fetchCompanies}
      />
    </div>
  );
};

export default AdminCompanies;
