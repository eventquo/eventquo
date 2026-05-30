import { useEffect, useState, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Loader2, Save, Trash2, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";

interface Partner {
  id: string;
  name: string;
  slug: string;
  code: string;
  logo_url: string | null;
  badge_label: string;
  badge_color: string;
  info_title: string | null;
  info_description: string | null;
  info_logo_url: string | null;
  referrer_id: string | null;
  discount_percent: number;
  discount_unit: string;
  discount_count: number;
  discount_eligibility: string;
  student_program_enabled: boolean;
  student_free_months: number;
  student_after_percent: number;
  student_after_unit: string;
  student_after_count: number;
  members_portal_enabled: boolean;
  students_portal_enabled: boolean;
  featured_on_homepage: boolean;
  homepage_sort_order: number;
  is_active: boolean;
}

interface Member {
  id: string;
  email: string;
  full_name: string | null;
  status: string;
}

interface Student {
  id: string;
  email: string;
  full_name: string | null;
  status: string;
  expected_graduation_date: string | null;
  actual_graduation_date: string | null;
  school: string | null;
}

interface OrgLink {
  id: string;
  org_id: string;
  linked_via: string;
  org_name?: string;
}

interface Referrer { id: string; name: string | null; email: string | null; referral_code: string; }

interface PartnerUser {
  id: string;
  user_id: string;
  email: string;
  full_name: string | null;
  created_at: string;
}

const SuperAdminPartnerDetail = () => {
  const { id } = useParams();
  const [partner, setPartner] = useState<Partner | null>(null);
  const [referrers, setReferrers] = useState<Referrer[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [members, setMembers] = useState<Member[]>([]);
  const [memberEmail, setMemberEmail] = useState("");
  const [memberName, setMemberName] = useState("");

  const [students, setStudents] = useState<Student[]>([]);
  const [studentEmail, setStudentEmail] = useState("");
  const [studentName, setStudentName] = useState("");

  const [orgs, setOrgs] = useState<OrgLink[]>([]);
  const [orgSearch, setOrgSearch] = useState("");
  const [orgResults, setOrgResults] = useState<{ id: string; name: string }[]>([]);
  const [searchingOrgs, setSearchingOrgs] = useState(false);

  const [partnerUsers, setPartnerUsers] = useState<PartnerUser[]>([]);
  const [adminEmail, setAdminEmail] = useState("");
  const [invitingAdmin, setInvitingAdmin] = useState(false);

  const loadPartnerUsers = useCallback(async (pid: string) => {
    const { data } = await supabase
      .from("partner_users" as any)
      .select("id,user_id,email,full_name,created_at")
      .eq("partner_id", pid)
      .order("created_at", { ascending: false });
    setPartnerUsers(((data as unknown) as PartnerUser[]) || []);
  }, []);

  const inviteAdmin = async () => {
    if (!adminEmail.trim() || !id) return;
    setInvitingAdmin(true);
    try {
      const email = adminEmail.trim().toLowerCase();
      const { data: users, error: ue } = await supabase.rpc("get_all_auth_users" as any);
      if (ue) throw ue;
      const match = ((users as any[]) || []).find((u) => (u.email || "").toLowerCase() === email);
      if (!match) {
        toast.error("No user with that email. They must sign up first, then come back here to add them.");
        return;
      }
      const { error } = await (supabase.from("partner_users" as any).insert({
        partner_id: id,
        user_id: match.id,
        email,
      }) as any);
      if (error) throw error;
      toast.success(`Added ${email} as partner admin. They can now log in and visit /partner.`);
      setAdminEmail("");
      loadPartnerUsers(id);
    } catch (e: any) {
      toast.error(e.message || "Failed to add partner admin");
    } finally {
      setInvitingAdmin(false);
    }
  };

  const removeAdmin = async (uid: string) => {
    if (!confirm("Remove partner admin access for this user?")) return;
    await (supabase.from("partner_users" as any).delete().eq("id", uid) as any);
    if (id) loadPartnerUsers(id);
  };

  const searchOrgs = useCallback(async (q: string) => {
    if (!q.trim()) { setOrgResults([]); return; }
    setSearchingOrgs(true);
    const { data } = await supabase
      .from("organizations")
      .select("id,name")
      .ilike("name", `%${q.trim()}%`)
      .order("name")
      .limit(20);
    setOrgResults(((data as any) || []) as { id: string; name: string }[]);
    setSearchingOrgs(false);
  }, []);

  const linkOrg = async (orgId: string, orgName: string) => {
    if (!id) return;
    const { error } = await (supabase.from("org_partners" as any).insert({
      org_id: orgId, partner_id: id, linked_via: "manual",
    }) as any);
    if (error) { toast.error(error.message); return; }
    toast.success(`Linked ${orgName}`);
    setOrgSearch(""); setOrgResults([]);
    load();
  };

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    const [{ data: p }, { data: m }, { data: s }, { data: op }, { data: refs }] = await Promise.all([
      supabase.from("partners" as any).select("*").eq("id", id).maybeSingle(),
      supabase.from("partner_members" as any).select("*").eq("partner_id", id).order("created_at", { ascending: false }),
      supabase.from("partner_students" as any).select("*").eq("partner_id", id).order("created_at", { ascending: false }),
      supabase.from("org_partners" as any).select("id,org_id,linked_via,organizations(name)").eq("partner_id", id),
      supabase.from("referrers").select("id,name,email,referral_code").order("created_at", { ascending: false }),
    ]);
    setPartner((p as unknown) as Partner);
    setMembers(((m as unknown) as Member[]) || []);
    setStudents(((s as unknown) as Student[]) || []);
    setOrgs((((op as unknown) as any[]) || []).map((r) => ({
      id: r.id, org_id: r.org_id, linked_via: r.linked_via, org_name: r.organizations?.name,
    })));
    setReferrers((refs as Referrer[]) || []);
    loadPartnerUsers(id);
    setLoading(false);
  }, [id, loadPartnerUsers]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!partner) return;
    setSaving(true);
    const { error } = await (supabase.from("partners" as any).update({
      name: partner.name,
      code: partner.code,
      logo_url: partner.logo_url,
      badge_label: partner.badge_label,
      badge_color: partner.badge_color,
      info_title: partner.info_title,
      info_description: partner.info_description,
      info_logo_url: partner.info_logo_url,
      referrer_id: partner.referrer_id || null,
      discount_percent: partner.discount_percent,
      discount_unit: partner.discount_unit,
      discount_count: partner.discount_count,
      discount_eligibility: partner.discount_eligibility,
      student_program_enabled: partner.student_program_enabled,
      student_free_months: partner.student_free_months,
      student_after_percent: partner.student_after_percent,
      student_after_unit: partner.student_after_unit,
      student_after_count: partner.student_after_count,
      members_portal_enabled: partner.members_portal_enabled,
      students_portal_enabled: partner.students_portal_enabled,
      featured_on_homepage: partner.featured_on_homepage,
      homepage_sort_order: partner.homepage_sort_order,
      is_active: partner.is_active,
    }).eq("id", partner.id) as any);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Saved");
  };

  const addMember = async () => {
    if (!memberEmail.trim() || !id) return;
    const { error } = await (supabase.from("partner_members" as any).insert({
      partner_id: id, email: memberEmail.trim().toLowerCase(), full_name: memberName.trim() || null,
    }) as any);
    if (error) { toast.error(error.message); return; }
    setMemberEmail(""); setMemberName("");
    load();
  };

  const removeMember = async (mid: string) => {
    await (supabase.from("partner_members" as any).delete().eq("id", mid) as any);
    load();
  };

  const setMemberStatus = async (mid: string, status: string) => {
    await (supabase.from("partner_members" as any).update({ status }).eq("id", mid) as any);
    load();
  };

  const addStudent = async () => {
    if (!studentEmail.trim() || !id) return;
    const { error } = await (supabase.from("partner_students" as any).insert({
      partner_id: id, email: studentEmail.trim().toLowerCase(), full_name: studentName.trim() || null,
    }) as any);
    if (error) { toast.error(error.message); return; }
    setStudentEmail(""); setStudentName("");
    load();
  };

  const updateStudent = async (sid: string, patch: Partial<Student>) => {
    await (supabase.from("partner_students" as any).update(patch).eq("id", sid) as any);
    load();
  };

  const removeStudent = async (sid: string) => {
    await (supabase.from("partner_students" as any).delete().eq("id", sid) as any);
    load();
  };

  const unlinkOrg = async (oid: string) => {
    await (supabase.from("org_partners" as any).delete().eq("id", oid) as any);
    load();
  };

  if (loading || !partner) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 text-white/40 animate-spin" /></div>;
  }

  const update = <K extends keyof Partner>(k: K, v: Partner[K]) => setPartner({ ...partner, [k]: v });

  return (
    <div className="space-y-6 max-w-5xl [&_input]:bg-white/[0.04] [&_input]:border-white/10 [&_input]:text-white [&_input]:placeholder:text-white/40 [&_textarea]:bg-white/[0.04] [&_textarea]:border-white/10 [&_textarea]:text-white [&_textarea]:placeholder:text-white/40 [&_[role=combobox]]:bg-white/[0.04] [&_[role=combobox]]:border-white/10 [&_[role=combobox]]:text-white [&_input[type=color]]:bg-transparent [&_input[type=color]]:p-0">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/super-admin/partners" className="text-white/60 hover:text-white">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider text-white"
                style={{ backgroundColor: partner.badge_color }}
              >
                {partner.code}
              </span>
              {partner.name}
            </h1>
          </div>
        </div>
        <Button onClick={save} disabled={saving} className="gap-1.5">
          <Save className="w-4 h-4" /> {saving ? "Saving…" : "Save"}
        </Button>
      </div>

      <Tabs defaultValue="branding" className="space-y-4">
        <TabsList className="bg-white/[0.04]">
          <TabsTrigger value="branding">Branding</TabsTrigger>
          <TabsTrigger value="discount">Discount</TabsTrigger>
          <TabsTrigger value="members">Members ({members.length})</TabsTrigger>
          <TabsTrigger value="students">Students ({students.length})</TabsTrigger>
          <TabsTrigger value="orgs">Linked Orgs ({orgs.length})</TabsTrigger>
          <TabsTrigger value="admins">Partner Admins ({partnerUsers.length})</TabsTrigger>
        </TabsList>

        {/* BRANDING */}
        <TabsContent value="branding" className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-white">Name</Label>
                <Input value={partner.name} onChange={(e) => update("name", e.target.value)} />
              </div>
              <div>
                <Label className="text-white">Code</Label>
                <Input value={partner.code} onChange={(e) => update("code", e.target.value.toUpperCase())} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-white">Badge Label</Label>
                <Input value={partner.badge_label} onChange={(e) => update("badge_label", e.target.value)} placeholder="ABC Approved" />
              </div>
              <div>
                <Label className="text-white">Badge Color</Label>
                <div className="flex gap-2">
                  <Input type="color" value={partner.badge_color} onChange={(e) => update("badge_color", e.target.value)} className="w-16 p-1" />
                  <Input value={partner.badge_color} onChange={(e) => update("badge_color", e.target.value)} />
                </div>
              </div>
            </div>
            <div>
              <Label className="text-white">Logo URL</Label>
              <Input value={partner.logo_url || ""} onChange={(e) => update("logo_url", e.target.value)} placeholder="https://..." />
            </div>
            <div className="border-t border-white/10 pt-4">
              <h3 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-400" /> "What is X Approved?" Card
              </h3>
              <div className="space-y-3">
                <div>
                  <Label className="text-white">Card Title</Label>
                  <Input value={partner.info_title || ""} onChange={(e) => update("info_title", e.target.value)} placeholder="What is ABC Approved?" />
                </div>
                <div>
                  <Label className="text-white">Card Description</Label>
                  <Textarea value={partner.info_description || ""} onChange={(e) => update("info_description", e.target.value)} rows={4} placeholder="This means the templates have been..." />
                </div>
                <div>
                  <Label className="text-white">Card Logo URL (optional, falls back to main logo)</Label>
                  <Input value={partner.info_logo_url || ""} onChange={(e) => update("info_logo_url", e.target.value)} placeholder="https://..." />
                </div>
              </div>
            </div>
            <div className="border-t border-white/10 pt-4 grid grid-cols-2 gap-4">
              <div className="flex items-center justify-between">
                <Label className="text-white">Active</Label>
                <Switch checked={partner.is_active} onCheckedChange={(v) => update("is_active", v)} />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-white">Featured on Homepage</Label>
                <Switch checked={partner.featured_on_homepage} onCheckedChange={(v) => update("featured_on_homepage", v)} />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-white">Members Portal</Label>
                <Switch checked={partner.members_portal_enabled} onCheckedChange={(v) => update("members_portal_enabled", v)} />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-white">Students Portal</Label>
                <Switch checked={partner.students_portal_enabled} onCheckedChange={(v) => update("students_portal_enabled", v)} />
              </div>
            </div>
            <div>
              <Label className="text-white">Linked Referrer (auto-link signups via this referrer code)</Label>
              <Select value={partner.referrer_id || "none"} onValueChange={(v) => update("referrer_id", v === "none" ? null : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— None —</SelectItem>
                  {referrers.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name || r.email || r.referral_code} ({r.referral_code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </TabsContent>

        {/* DISCOUNT */}
        <TabsContent value="discount" className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">Standard Discount</h3>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label className="text-white">Percent Off</Label>
                <Input type="number" min={0} max={100} value={partner.discount_percent} onChange={(e) => update("discount_percent", parseFloat(e.target.value) || 0)} />
              </div>
              <div>
                <Label className="text-white">Duration</Label>
                <Select value={partner.discount_unit} onValueChange={(v) => update("discount_unit", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="months">Months</SelectItem>
                    <SelectItem value="years">Years</SelectItem>
                    <SelectItem value="lifetime">Lifetime</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-white">Count</Label>
                <Input type="number" min={0} value={partner.discount_count} disabled={partner.discount_unit === "lifetime"} onChange={(e) => update("discount_count", parseInt(e.target.value) || 0)} />
              </div>
            </div>
            <div>
              <Label className="text-white">Eligibility</Label>
              <Select value={partner.discount_eligibility} onValueChange={(v) => update("discount_eligibility", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all_referrals">All Referrals</SelectItem>
                  <SelectItem value="active_members_only">Active Members Only</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="border-t border-white/10 pt-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-white">Student Program</h3>
                <Switch checked={partner.student_program_enabled} onCheckedChange={(v) => update("student_program_enabled", v)} />
              </div>
              {partner.student_program_enabled && (
                <div className="space-y-3">
                  <div>
                    <Label className="text-white">Free Months</Label>
                    <Input type="number" min={0} value={partner.student_free_months} onChange={(e) => update("student_free_months", parseInt(e.target.value) || 0)} />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <Label className="text-white">Then % Off</Label>
                      <Input type="number" min={0} max={100} value={partner.student_after_percent} onChange={(e) => update("student_after_percent", parseFloat(e.target.value) || 0)} />
                    </div>
                    <div>
                      <Label className="text-white">For</Label>
                      <Select value={partner.student_after_unit} onValueChange={(v) => update("student_after_unit", v)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="months">Months</SelectItem>
                          <SelectItem value="years">Years</SelectItem>
                          <SelectItem value="lifetime">Lifetime</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-white">Count</Label>
                      <Input type="number" min={0} value={partner.student_after_count} disabled={partner.student_after_unit === "lifetime"} onChange={(e) => update("student_after_count", parseInt(e.target.value) || 0)} />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* MEMBERS */}
        <TabsContent value="members" className="space-y-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
              <Input placeholder="email@example.com" value={memberEmail} onChange={(e) => setMemberEmail(e.target.value)} />
              <Input placeholder="Full name (optional)" value={memberName} onChange={(e) => setMemberName(e.target.value)} />
              <Button onClick={addMember} className="gap-1.5"><Plus className="w-4 h-4" /> Add</Button>
            </div>
          </div>
          <div className="space-y-1.5">
            {members.map((m) => (
              <div key={m.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-white">{m.full_name || m.email}</div>
                  <div className="text-[11px] text-white/40">{m.email}</div>
                </div>
                <Select value={m.status} onValueChange={(v) => setMemberStatus(m.id, v)}>
                  <SelectTrigger className="w-32 h-8"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-red-400" onClick={() => removeMember(m.id)}>
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))}
            {members.length === 0 && <p className="text-sm text-white/40 text-center py-6">No members yet.</p>}
          </div>
        </TabsContent>

        {/* STUDENTS */}
        <TabsContent value="students" className="space-y-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
              <Input placeholder="email@example.com" value={studentEmail} onChange={(e) => setStudentEmail(e.target.value)} />
              <Input placeholder="Full name (optional)" value={studentName} onChange={(e) => setStudentName(e.target.value)} />
              <Button onClick={addStudent} className="gap-1.5"><Plus className="w-4 h-4" /> Add</Button>
            </div>
          </div>
          <div className="space-y-1.5">
            {students.map((s) => (
              <div key={s.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 grid grid-cols-[1fr_auto_auto_auto] gap-3 items-center">
                <div className="min-w-0">
                  <div className="text-sm text-white">{s.full_name || s.email}</div>
                  <div className="text-[11px] text-white/40">{s.email}</div>
                </div>
                <Select value={s.status} onValueChange={(v) => updateStudent(s.id, { status: v })}>
                  <SelectTrigger className="w-36 h-8"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="registered">Registered</SelectItem>
                    <SelectItem value="enrolled">Enrolled</SelectItem>
                    <SelectItem value="graduated">Graduated</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  type="date"
                  className="w-40 h-8"
                  value={s.expected_graduation_date || ""}
                  onChange={(e) => updateStudent(s.id, { expected_graduation_date: e.target.value || null })}
                />
                <Button variant="ghost" size="icon" className="h-8 w-8 text-red-400" onClick={() => removeStudent(s.id)}>
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))}
            {students.length === 0 && <p className="text-sm text-white/40 text-center py-6">No students yet.</p>}
          </div>
        </TabsContent>

        {/* LINKED ORGS */}
        <TabsContent value="orgs" className="space-y-3">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
            <Label className="text-white text-sm">Manually link an organization</Label>
            <div className="flex gap-2">
              <Input
                value={orgSearch}
                onChange={(e) => { setOrgSearch(e.target.value); searchOrgs(e.target.value); }}
                placeholder="Search organizations by name…"
                className="bg-white/5 border-white/10 text-white"
              />
            </div>
            {searchingOrgs && <p className="text-xs text-white/40">Searching…</p>}
            {orgResults.length > 0 && (
              <div className="space-y-1 max-h-64 overflow-y-auto">
                {orgResults.map((o) => {
                  const already = orgs.some((x) => x.org_id === o.id);
                  return (
                    <div key={o.id} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2">
                      <span className="text-sm text-white">{o.name}</span>
                      <Button size="sm" variant="ghost" disabled={already} onClick={() => linkOrg(o.id, o.name)} className="text-blue-300 hover:text-blue-200">
                        {already ? "Linked" : <><Plus className="w-3.5 h-3.5 mr-1" />Link</>}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {orgs.map((o) => (
            <div key={o.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 flex items-center gap-3">
              <div className="flex-1">
                <div className="text-sm text-white">{o.org_name || o.org_id}</div>
                <div className="text-[11px] text-white/40">Linked via {o.linked_via}</div>
              </div>
              <Button variant="ghost" size="sm" className="text-red-400" onClick={() => unlinkOrg(o.id)}>Unlink</Button>
            </div>
          ))}
          {orgs.length === 0 && <p className="text-sm text-white/40 text-center py-6">No organizations linked yet.</p>}
          <p className="text-xs text-white/40 mt-2">
            Orgs are also auto-linked when they sign up through the configured referrer.
          </p>
        </TabsContent>

        {/* PARTNER ADMINS */}
        <TabsContent value="admins" className="space-y-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
            <Label className="text-white text-sm">Give a user login access to the partner portal</Label>
            <p className="text-xs text-white/50">
              The user must already have an EventQuo account. They'll be able to log in and manage members &amp; students at <code className="text-blue-300">/partner</code>.
            </p>
            <div className="flex gap-2 pt-1">
              <Input
                placeholder="user@example.com"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && inviteAdmin()}
              />
              <Button onClick={inviteAdmin} disabled={invitingAdmin || !adminEmail.trim()} className="gap-1.5">
                <Plus className="w-4 h-4" /> {invitingAdmin ? "Adding…" : "Add"}
              </Button>
            </div>
          </div>
          <div className="space-y-1.5">
            {partnerUsers.map((pu) => (
              <div key={pu.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-white truncate">{pu.full_name || pu.email}</div>
                  <div className="text-[11px] text-white/40 truncate">{pu.email}</div>
                </div>
                <Button variant="ghost" size="sm" className="text-red-400" onClick={() => removeAdmin(pu.id)}>
                  <Trash2 className="w-3.5 h-3.5 mr-1" /> Remove
                </Button>
              </div>
            ))}
            {partnerUsers.length === 0 && <p className="text-sm text-white/40 text-center py-6">No partner admins yet.</p>}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default SuperAdminPartnerDetail;
