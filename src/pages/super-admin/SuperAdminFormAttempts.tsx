import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { CheckCircle2, XCircle, RefreshCw, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

interface FormAttempt {
  id: string;
  form_name: string;
  form_data: Record<string, unknown>;
  status: string;
  error_message: string | null;
  page_url: string | null;
  created_at: string;
}

const SuperAdminFormAttempts = () => {
  const [attempts, setAttempts] = useState<FormAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "error" | "success">("all");

  const fetchAttempts = async () => {
    setLoading(true);
    let query = (supabase.from("form_attempts" as any) as any)
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (filter === "error") query = query.eq("status", "error");
    if (filter === "success") query = query.eq("status", "success");
    const { data } = await query;
    setAttempts((data as FormAttempt[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchAttempts(); }, [filter]);

  const errorCount = attempts.filter((a) => a.status === "error").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-white flex items-center gap-2">
            <FileText className="w-6 h-6 text-[hsl(210,100%,55%)]" />
            Form Attempts
          </h1>
          <p className="text-sm text-[hsl(220,10%,55%)] mt-1">
            Monitor public form submissions across your site
          </p>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
          {(["all", "error", "success"] as const).map((f) => (
            <Button
              key={f}
              size="sm"
              variant={filter === f ? "default" : "outline"}
              onClick={() => setFilter(f)}
              className={filter !== f ? "border-[hsl(220,15%,25%)] text-[hsl(220,10%,60%)] bg-transparent hover:bg-[hsl(220,15%,18%)]" : ""}
            >
              {f === "all" ? "All" : f === "error" ? `Errors${errorCount ? ` (${errorCount})` : ""}` : "Success"}
            </Button>
          ))}
          <Button size="sm" variant="outline" onClick={fetchAttempts} className="border-[hsl(220,15%,25%)] text-[hsl(220,10%,60%)] bg-transparent hover:bg-[hsl(220,15%,18%)]">
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Mobile cards */}
      <div className="lg:hidden space-y-2">
        {loading ? (
          <div className="text-center text-[hsl(220,10%,50%)] py-12">Loading…</div>
        ) : attempts.length === 0 ? (
          <div className="text-center text-[hsl(220,10%,50%)] py-12 rounded-lg border border-[hsl(220,15%,20%)]">No form attempts yet</div>
        ) : (
          attempts.map((a) => (
            <div key={a.id} className="rounded-xl border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-white font-medium text-sm break-words min-w-0">{a.form_name}</p>
                {a.status === "success" ? (
                  <Badge variant="outline" className="border-emerald-500/30 text-emerald-400 bg-emerald-500/10 gap-1 shrink-0">
                    <CheckCircle2 className="w-3 h-3" /> OK
                  </Badge>
                ) : (
                  <Badge variant="outline" className="border-red-500/30 text-red-400 bg-red-500/10 gap-1 shrink-0">
                    <XCircle className="w-3 h-3" /> Error
                  </Badge>
                )}
              </div>
              <p className="text-[hsl(220,10%,55%)] text-xs break-all">{a.page_url || "—"}</p>
              {a.status === "error" ? (
                <p className="text-red-400 text-xs break-words">{a.error_message}</p>
              ) : (
                <p className="text-[hsl(220,10%,45%)] text-xs break-words">
                  {a.form_data && typeof a.form_data === "object"
                    ? Object.entries(a.form_data)
                        .filter(([, v]) => v)
                        .map(([k, v]) => `${k}: ${v}`)
                        .slice(0, 3)
                        .join(" · ")
                    : "—"}
                </p>
              )}
              <p className="text-[hsl(220,10%,50%)] text-[11px]">{format(new Date(a.created_at), "MMM d, h:mm a")}</p>
            </div>
          ))
        )}
      </div>

      <div className="hidden lg:block rounded-lg border border-[hsl(220,15%,20%)] overflow-x-auto">
        <Table className="min-w-[800px]">

          <TableHeader>
            <TableRow className="border-[hsl(220,15%,20%)] hover:bg-transparent">
              <TableHead className="text-[hsl(220,10%,55%)]">Status</TableHead>
              <TableHead className="text-[hsl(220,10%,55%)]">Form</TableHead>
              <TableHead className="text-[hsl(220,10%,55%)]">Page</TableHead>
              <TableHead className="text-[hsl(220,10%,55%)]">Details</TableHead>
              <TableHead className="text-[hsl(220,10%,55%)]">Time</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={5} className="text-center text-[hsl(220,10%,50%)] py-12">Loading…</TableCell></TableRow>
            ) : attempts.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="text-center text-[hsl(220,10%,50%)] py-12">No form attempts yet</TableCell></TableRow>
            ) : (
              attempts.map((a) => (
                <TableRow key={a.id} className="border-[hsl(220,15%,20%)] hover:bg-[hsl(220,15%,14%)]">
                  <TableCell>
                    {a.status === "success" ? (
                      <Badge variant="outline" className="border-emerald-500/30 text-emerald-400 bg-emerald-500/10 gap-1">
                        <CheckCircle2 className="w-3 h-3" /> OK
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="border-red-500/30 text-red-400 bg-red-500/10 gap-1">
                        <XCircle className="w-3 h-3" /> Error
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-white font-medium text-sm">{a.form_name}</TableCell>
                  <TableCell className="text-[hsl(220,10%,55%)] text-sm">{a.page_url || "—"}</TableCell>
                  <TableCell className="text-sm max-w-[300px]">
                    {a.status === "error" ? (
                      <span className="text-red-400 text-xs">{a.error_message}</span>
                    ) : (
                      <span className="text-[hsl(220,10%,45%)] text-xs truncate block">
                        {a.form_data && typeof a.form_data === "object"
                          ? Object.entries(a.form_data)
                              .filter(([, v]) => v)
                              .map(([k, v]) => `${k}: ${v}`)
                              .slice(0, 3)
                              .join(" · ")
                          : "—"}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-[hsl(220,10%,50%)] text-xs whitespace-nowrap">
                    {format(new Date(a.created_at), "MMM d, h:mm a")}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

export default SuperAdminFormAttempts;
