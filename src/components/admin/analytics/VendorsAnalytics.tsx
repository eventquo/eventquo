import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Building2, Star, TrendingUp, Users } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Card } from "@/components/ui/card";
import { Loader2 } from "lucide-react";

interface Vendor {
  id: string;
  vendor_type: string;
  category: string | null;
  google_rating: number | null;
  has_portal_access: boolean;
  created_at: string;
}

const TYPE_COLORS: Record<string, string> = {
  preferred: "hsl(var(--chart-1))",
  regular: "hsl(var(--chart-2))",
  new: "hsl(var(--chart-3))",
};

const VendorsAnalytics = () => {
  const { orgId } = useOrgId();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgId) return;
    supabase
      .from("vendors")
      .select("id, vendor_type, category, google_rating, has_portal_access, created_at")
      .eq("org_id", orgId)
      .then(({ data }) => {
        setVendors((data as Vendor[]) || []);
        setLoading(false);
      });
  }, [orgId]);

  const stats = useMemo(() => {
    const total = vendors.length;
    const preferred = vendors.filter(v => v.vendor_type === "preferred").length;
    const withPortal = vendors.filter(v => v.has_portal_access).length;
    const avgRating = vendors.filter(v => v.google_rating).reduce((sum, v) => sum + (v.google_rating || 0), 0) / (vendors.filter(v => v.google_rating).length || 1);
    return { total, preferred, withPortal, avgRating: avgRating ? avgRating.toFixed(1) : "—" };
  }, [vendors]);

  const categoryBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    vendors.forEach(v => {
      const cat = v.category || "Uncategorized";
      counts[cat] = (counts[cat] || 0) + 1;
    });
    const colors = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))", "hsl(var(--chart-5))"];
    return Object.entries(counts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 8)
      .map(([name, value], i) => ({ name, value, color: colors[i % colors.length] }));
  }, [vendors]);

  const monthlyGrowth = useMemo(() => {
    const months: Record<string, number> = {};
    vendors.forEach(v => {
      const d = new Date(v.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      months[key] = (months[key] || 0) + 1;
    });
    return Object.entries(months)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, count]) => {
        const [y, m] = month.split("-");
        return { month: new Date(+y, +m - 1).toLocaleDateString("en-US", { month: "short" }), count };
      });
  }, [vendors]);

  if (loading) {
    return <div className="flex justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  const statCards = [
    { label: "Total Vendors", value: stats.total, icon: Building2, color: "text-primary" },
    { label: "Preferred", value: stats.preferred, icon: Star, color: "text-amber-500" },
    { label: "Portal Access", value: stats.withPortal, icon: Users, color: "text-blue-500" },
    { label: "Avg Rating", value: stats.avgRating, icon: TrendingUp, color: "text-emerald-500" },
  ];

  return (
    <div className="space-y-6 pb-8">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(s => (
          <Card key={s.label} className="p-4 flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg bg-muted flex items-center justify-center ${s.color}`}>
              <s.icon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">Vendors Added (Last 6 Months)</h3>
          {monthlyGrowth.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={monthlyGrowth}>
                <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-8">No data yet</p>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">By Category</h3>
          {categoryBreakdown.length > 0 ? (
            <div className="flex items-center gap-6">
              <ResponsiveContainer width="50%" height={180}>
                <PieChart>
                  <Pie data={categoryBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} strokeWidth={2} stroke="hsl(var(--card))">
                    {categoryBreakdown.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-col gap-2 max-h-[180px] overflow-y-auto">
                {categoryBreakdown.map(t => (
                  <div key={t.name} className="flex items-center gap-2 text-xs">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: t.color }} />
                    <span className="text-muted-foreground truncate">{t.name}</span>
                    <span className="font-semibold text-foreground ml-auto">{t.value}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-8">No data yet</p>
          )}
        </Card>
      </div>
    </div>
  );
};

export default VendorsAnalytics;
