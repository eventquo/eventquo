import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet-async";
import { Bug, Clock, CheckCircle2, AlertTriangle, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

interface KnownIssue {
  id: string;
  admin_title: string | null;
  admin_description: string | null;
  estimated_fix_date: string | null;
  status: string;
  report_count: number;
  subject: string;
}

const SECTION_CONFIG = [
  {
    status: "Working On",
    label: "Currently Working On",
    icon: AlertTriangle,
    iconColor: "text-orange-500",
    borderColor: "border-orange-200",
    bgColor: "bg-orange-50",
    badgeColor: "bg-orange-100 text-orange-700",
    emptyMessage: "No issues currently being worked on.",
  },
  {
    status: "Pending",
    label: "Pending",
    icon: Clock,
    iconColor: "text-amber-500",
    borderColor: "border-amber-200",
    bgColor: "bg-amber-50",
    badgeColor: "bg-amber-100 text-amber-700",
    emptyMessage: "No pending issues at this time.",
  },
  {
    status: "Resolved",
    label: "Recently Resolved",
    icon: CheckCircle2,
    iconColor: "text-emerald-500",
    borderColor: "border-emerald-200",
    bgColor: "bg-emerald-50",
    badgeColor: "bg-emerald-100 text-emerald-700",
    emptyMessage: "No recently resolved issues.",
  },
];

const KnownIssues = () => {
  const [issues, setIssues] = useState<KnownIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [votedIds, setVotedIds] = useState<Set<string>>(new Set());

  const fetchIssues = async () => {
    const { data, error } = await supabase
      .from("bug_reports" as any)
      .select("id, admin_title, admin_description, estimated_fix_date, status, report_count, subject")
      .eq("is_known_issue", true)
      .is("parent_bug_id", null)
      .order("report_count", { ascending: false });
    if (error) console.error(error.message);
    setIssues((data as any as KnownIssue[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchIssues();
    // Load voted IDs from localStorage
    try {
      const stored = localStorage.getItem("known_issue_votes");
      if (stored) setVotedIds(new Set(JSON.parse(stored)));
    } catch {}
  }, []);

  const handleVote = async (issueId: string) => {
    if (votedIds.has(issueId)) return;
    const { error } = await supabase.rpc("increment_known_issue_count" as any, { issue_id: issueId });
    if (error) { toast.error("Could not register your vote"); return; }
    const newVoted = new Set(votedIds);
    newVoted.add(issueId);
    setVotedIds(newVoted);
    localStorage.setItem("known_issue_votes", JSON.stringify([...newVoted]));
    setIssues(prev => prev.map(i => i.id === issueId ? { ...i, report_count: i.report_count + 1 } : i));
    toast.success("Thanks! We've noted your report.");
  };

  const grouped = useMemo(() => {
    const map: Record<string, KnownIssue[]> = {};
    SECTION_CONFIG.forEach(s => { map[s.status] = []; });
    issues.forEach(i => {
      if (map[i.status]) map[i.status].push(i);
    });
    return map;
  }, [issues]);

  return (
    <>
      <Helmet>
        <title>Known Issues | EventQuo</title>
        <meta name="description" content="View currently known issues, their status, and estimated resolution dates." />
      </Helmet>
      <Navbar />
      <main className="min-h-screen bg-background pt-24 pb-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          {/* Header */}
          <div className="text-center mb-12">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-primary/10 mb-4">
              <Bug className="w-7 h-7 text-primary" />
            </div>
            <h1 className="text-3xl sm:text-4xl font-serif font-semibold text-foreground">Known Issues</h1>
            <p className="text-muted-foreground mt-2 max-w-lg mx-auto">
              We're transparent about bugs we're tracking. Here's what we know about and what we're doing to fix them.
            </p>
          </div>

          {loading ? (
            <div className="text-center text-muted-foreground py-12">Loading…</div>
          ) : (
            <div className="space-y-10">
              {SECTION_CONFIG.map((section) => {
                const sectionIssues = grouped[section.status] || [];
                const Icon = section.icon;
                return (
                  <div key={section.status}>
                    <div className="flex items-center gap-2 mb-4">
                      <Icon className={`w-5 h-5 ${section.iconColor}`} />
                      <h2 className="text-lg font-semibold text-foreground">{section.label}</h2>
                      <span className={`ml-2 px-2 py-0.5 rounded-full text-xs font-medium ${section.badgeColor}`}>
                        {sectionIssues.length}
                      </span>
                    </div>

                    {sectionIssues.length === 0 ? (
                      <div className={`rounded-lg border ${section.borderColor} ${section.bgColor} p-8 text-center`}>
                        <p className="text-muted-foreground text-sm">{section.emptyMessage}</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {sectionIssues.map((issue) => (
                          <div
                            key={issue.id}
                            className={`rounded-lg border ${section.borderColor} bg-card p-5 transition-shadow hover:shadow-sm`}
                          >
                            <div className="flex items-start justify-between gap-4">
                              <div className="min-w-0 flex-1">
                                <h3 className="text-sm font-semibold text-foreground">
                                  {issue.admin_title || issue.subject}
                                </h3>
                                {issue.admin_description && (
                                  <p className="text-sm text-muted-foreground mt-1 whitespace-pre-line">
                                    {issue.admin_description}
                                  </p>
                                )}
                                <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-muted-foreground">
                                  {issue.estimated_fix_date && (
                                    <span className="flex items-center gap-1">
                                      <Clock className="w-3 h-3" />
                                      ETA: {new Date(issue.estimated_fix_date).toLocaleDateString()}
                                    </span>
                                  )}
                                  <span>
                                    Experienced by {issue.report_count} {issue.report_count === 1 ? "user" : "users"}
                                  </span>
                                </div>
                              </div>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={votedIds.has(issue.id)}
                                onClick={() => handleVote(issue.id)}
                                className="shrink-0 text-xs gap-1"
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                                {votedIds.has(issue.id) ? "Reported" : "I have this too"}
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
};

export default KnownIssues;
