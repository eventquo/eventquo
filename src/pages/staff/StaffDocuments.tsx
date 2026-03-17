import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Helmet } from "react-helmet-async";
import { Loader2, FileText, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { format, parseISO } from "date-fns";

interface StaffDoc {
  id: string;
  name: string;
  created_at: string;
}

const StaffDocuments = () => {
  const { user } = useAuth();
  const [docs, setDocs] = useState<StaffDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const fetch = async () => {
      // List files in the user's folder in the itinerary-files bucket (org-level docs)
      // We'll use staff-specific path convention: staff-docs/{user_id}/
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("org_id")
        .eq("user_id", user.id)
        .eq("role", "staff")
        .maybeSingle();

      if (!roleData?.org_id) {
        setLoading(false);
        return;
      }

      // List files in org staff-docs folder
      const { data: files } = await supabase.storage
        .from("itinerary-files")
        .list(`staff-docs/${roleData.org_id}`, { limit: 100, sortBy: { column: "created_at", order: "desc" } });

      setDocs((files || []).map(f => ({
        id: f.id || f.name,
        name: f.name,
        created_at: f.created_at || new Date().toISOString(),
      })));
      setLoading(false);
    };
    fetch();
  }, [user]);

  const handleDownload = async (fileName: string) => {
    if (!user) return;
    setDownloading(fileName);
    const { data: roleData } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .eq("role", "staff")
      .maybeSingle();

    if (!roleData?.org_id) return;

    const { data } = await supabase.storage
      .from("itinerary-files")
      .download(`staff-docs/${roleData.org_id}/${fileName}`);

    if (data) {
      const url = URL.createObjectURL(data);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
    }
    setDownloading(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>Documents | Staff Portal | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="mb-6">
        <h1 className="text-2xl font-serif font-medium text-foreground">Documents</h1>
        <p className="text-sm text-muted-foreground mt-1">Download company documents and resources.</p>
      </div>

      {docs.length === 0 ? (
        <div className="border-2 border-dashed border-border rounded-lg p-12 text-center">
          <FileText className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground font-sans">No documents available yet.</p>
          <p className="text-xs text-muted-foreground mt-1">Your manager will upload documents here when needed.</p>
        </div>
      ) : (
        <div className="bg-background border border-border rounded-lg divide-y divide-border">
          {docs.map((doc) => (
            <div key={doc.id} className="flex items-center gap-4 px-5 py-4">
              <div className="w-9 h-9 rounded-full bg-[hsl(var(--icon-sky)/0.15)] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4 text-[hsl(var(--icon-sky))]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{doc.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {doc.created_at ? format(parseISO(doc.created_at), "MMM d, yyyy") : ""}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDownload(doc.name)}
                disabled={downloading === doc.name}
                className="gap-1.5"
              >
                {downloading === doc.name ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                Download
              </Button>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

export default StaffDocuments;
