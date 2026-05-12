import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Loader2, Building2, ArrowRight } from "lucide-react";
import { Navigate, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { clearOrgIdCache } from "@/hooks/useOrgId";
import { toast } from "@/hooks/use-toast";
import logoDark from "@/assets/logo-dark-long.png";

interface AdminOrg {
  org_id: string;
  name: string | null;
  slug: string | null;
  logo_url: string | null;
  brand_color: string | null;
}

const SelectOrg = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [orgs, setOrgs] = useState<AdminOrg[]>([]);
  const [fetching, setFetching] = useState(true);
  const [picking, setPicking] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data, error } = await supabase.rpc("get_user_admin_orgs");
      if (error) {
        console.error(error);
        toast({ title: "Couldn't load your organizations", variant: "destructive" });
        setFetching(false);
        return;
      }
      const list = (data ?? []) as AdminOrg[];
      setOrgs(list);
      // Auto-skip if there's only one
      if (list.length === 1) {
        await pick(list[0].org_id, true);
        return;
      }
      setFetching(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const pick = async (orgId: string, silent = false) => {
    setPicking(orgId);
    const { error } = await supabase.rpc("set_active_org_id", { _org_id: orgId });
    if (error) {
      if (!silent) toast({ title: "Couldn't switch organization", description: error.message, variant: "destructive" });
      setPicking(null);
      return;
    }
    clearOrgIdCache();
    sessionStorage.setItem("org_picked", "1");
    navigate("/admin", { replace: true });
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
    </div>
  );
  if (!user) return <Navigate to="/auth" replace />;

  return (
    <>
      <Helmet>
        <title>Choose an organization | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <main className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="w-full max-w-xl">
          <div className="text-center mb-8">
            <img src={logoDark} alt="EventQuo" className="h-7 mx-auto mb-8" />
            <h1 className="text-2xl sm:text-3xl font-serif font-semibold text-foreground mb-2">
              Choose an organization
            </h1>
            <p className="text-sm text-muted-foreground font-sans">
              You're an admin of multiple organizations. Pick one to continue.
            </p>
          </div>

          {fetching ? (
            <div className="flex justify-center py-10">
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
          ) : orgs.length === 0 ? (
            <div className="bg-muted rounded-md p-8 text-center text-sm text-muted-foreground font-sans">
              No organizations found for your account.
            </div>
          ) : (
            <ul className="space-y-3">
              {orgs.map((o) => (
                <li key={o.org_id}>
                  <button
                    type="button"
                    disabled={picking !== null}
                    onClick={() => pick(o.org_id)}
                    className="w-full flex items-center gap-4 p-4 bg-background border border-border rounded-md hover:border-foreground/40 hover:shadow-sm transition-all disabled:opacity-50 text-left"
                  >
                    <div
                      className="w-12 h-12 rounded-md flex items-center justify-center overflow-hidden shrink-0"
                      style={{ backgroundColor: o.brand_color || "hsl(var(--muted))" }}
                    >
                      {o.logo_url ? (
                        <img src={o.logo_url} alt={o.name ?? ""} className="w-full h-full object-cover" />
                      ) : (
                        <Building2 className="w-5 h-5 text-foreground/70" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-serif text-base text-foreground truncate">{o.name || "Untitled organization"}</div>
                      {o.slug && <div className="text-xs text-muted-foreground font-sans truncate">/{o.slug}</div>}
                    </div>
                    {picking === o.org_id ? (
                      <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                    ) : (
                      <ArrowRight className="w-4 h-4 text-muted-foreground" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </>
  );
};

export default SelectOrg;
