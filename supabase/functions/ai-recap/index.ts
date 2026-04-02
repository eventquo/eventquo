import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing auth");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) throw new Error("Unauthorized");

    // Get user's org_id
    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (!roleRow?.org_id) throw new Error("No org found");
    const orgId = roleRow.org_id;

    // Get last sign-in to determine "while you were gone" window
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceKey);

    const { data: authUser } = await adminClient.auth.admin.getUserById(user.id);
    const lastSignIn = authUser?.user?.last_sign_in_at;
    // Default to 24h ago if no last sign-in
    const sinceDate = lastSignIn
      ? new Date(new Date(lastSignIn).getTime() - 60000).toISOString() // 1min buffer
      : new Date(Date.now() - 86400000).toISOString();

    // Fetch recent activity in parallel
    const [
      { data: newContacts },
      { data: newPayments },
      { data: newEvents },
      { data: completedTodos },
      { data: overdueTodos },
      { data: pipelineContacts },
      { data: flowStepRuns },
      { data: recentEmails },
      { data: contactTodos },
      { data: emailClicks },
      { data: emailOpens },
    ] = await Promise.all([
      adminClient.from("clients").select("id, first_name, last_name, client_type, source, created_at")
        .eq("org_id", orgId).gte("created_at", sinceDate).order("created_at", { ascending: false }).limit(20),
      adminClient.from("payments").select("id, amount, status, created_at, clients!inner(org_id, first_name, last_name)")
        .eq("clients.org_id", orgId).gte("created_at", sinceDate).limit(20),
      adminClient.from("trips").select("id, name, status, start_date, created_at")
        .eq("org_id", orgId).gte("created_at", sinceDate).limit(20),
      adminClient.from("todos").select("id, title, status, completed_at")
        .eq("org_id", orgId).eq("status", "done").gte("completed_at", sinceDate).limit(20),
      adminClient.from("todos").select("id, title, due_date, status")
        .eq("org_id", orgId).in("status", ["open", "in_progress"])
        .lt("due_date", new Date().toISOString().split("T")[0]).limit(20),
      // Pipeline contacts with stages + source for revenue coaching
      adminClient.from("clients").select("id, first_name, last_name, client_type, source, pipeline_stage_id, pipeline_stages(name), email, created_at")
        .eq("org_id", orgId).not("pipeline_stage_id", "is", null).order("created_at", { ascending: false }).limit(30),
      // Automated flow step runs (emails/tasks sent by automations)
      adminClient.from("flow_step_runs").select("id, status, completed_at, scheduled_at, step_id, flow_steps!inner(name, action_type, flow_id, flows!inner(name, org_id))")
        .eq("flow_steps.flows.org_id", orgId).gte("completed_at", sinceDate).eq("status", "completed").limit(30),
      // Recent outbound emails for context (org-scoped via user_id)
      adminClient.from("emails").select("id, subject, recipient, direction, sent_at, client_id, opens_count, clicks_count, last_opened_at, last_clicked_at, user_id")
        .eq("direction", "outbound").eq("user_id", user.id).gte("sent_at", sinceDate).limit(50),
      // Contact-specific todos (open/overdue, assigned to contacts)
      adminClient.from("event_todos").select("id, title, status, due_date, priority, assigned_client_id, clients!event_todos_assigned_client_id_fkey(first_name, last_name)")
        .eq("org_id", orgId).in("status", ["open", "in_progress"]).limit(30),
      // Email click events (engagement signals, org-scoped via client org)
      adminClient.from("email_click_events").select("id, clicked_at, clicked_url, email_id, emails!inner(subject, recipient, client_id, user_id, clients(first_name, last_name, org_id))")
        .eq("emails.clients.org_id", orgId).gte("clicked_at", sinceDate).limit(30),
      // Emails with opens (engagement signals, org-scoped via client org)
      adminClient.from("emails").select("id, subject, recipient, client_id, opens_count, last_opened_at, clients!inner(first_name, last_name, org_id)")
        .eq("direction", "outbound").eq("clients.org_id", orgId).gt("opens_count", 0).gte("last_opened_at", sinceDate).limit(30),
    ]);

    // --- Warning signals (post-main queries) ---
    const warnings: Array<{ type: string; contact: string; detail: string }> = [];

    // 1) Contacts who received 5+ emails in the last 7 days (over-emailed)
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString();
    const { data: recentOutbound } = await adminClient
      .from("emails")
      .select("client_id, clients!inner(id, first_name, last_name, org_id)")
      .eq("direction", "outbound")
      .eq("clients.org_id", orgId)
      .gte("sent_at", sevenDaysAgo);

    if (recentOutbound?.length) {
      const countByClient: Record<string, { count: number; name: string; id: string }> = {};
      for (const e of recentOutbound as any[]) {
        const cid = e.client_id;
        if (!cid) continue;
        if (!countByClient[cid]) countByClient[cid] = { count: 0, name: `${e.clients.first_name} ${e.clients.last_name || ""}`.trim(), id: cid };
        countByClient[cid].count++;
      }
      for (const [cid, info] of Object.entries(countByClient)) {
        if (info.count >= 5) {
          warnings.push({
            type: "over_emailed",
            contact: `[${info.name}](/admin/clients/${cid})`,
            detail: `Received ${info.count} emails in the last 7 days — risk of fatigue.`,
          });
        }
      }
    }

    // 2) Contacts who were emailed 3+ times but never opened (disengaged)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString();
    const { data: noOpeners } = await adminClient
      .from("emails")
      .select("client_id, opens_count, clients!inner(id, first_name, last_name, org_id)")
      .eq("direction", "outbound")
      .eq("clients.org_id", orgId)
      .gte("sent_at", thirtyDaysAgo);

    if (noOpeners?.length) {
      const clientEmails: Record<string, { sent: number; opened: number; name: string; id: string }> = {};
      for (const e of noOpeners as any[]) {
        const cid = e.client_id;
        if (!cid) continue;
        if (!clientEmails[cid]) clientEmails[cid] = { sent: 0, opened: 0, name: `${e.clients.first_name} ${e.clients.last_name || ""}`.trim(), id: cid };
        clientEmails[cid].sent++;
        if (e.opens_count > 0) clientEmails[cid].opened++;
      }
      for (const [cid, info] of Object.entries(clientEmails)) {
        if (info.sent >= 3 && info.opened === 0) {
          warnings.push({
            type: "never_opened",
            contact: `[${info.name}](/admin/clients/${cid})`,
            detail: `Sent ${info.sent} emails in 30 days with zero opens — may need a different approach or channel.`,
          });
        }
      }
    }

    // Build a concise data summary for the AI
    const summary: Record<string, unknown> = {};
    if (newContacts?.length) summary.new_contacts = newContacts.map(c => `[${c.first_name} ${c.last_name || ""}](/admin/clients/${c.id}) (${c.client_type}, source: ${c.source || "unknown"})`);
    if (newPayments?.length) {
      const paid = newPayments.filter((p: any) => p.status === "paid");
      const pending = newPayments.filter((p: any) => p.status === "pending");
      if (paid.length) summary.payments_received = { count: paid.length, total: paid.reduce((s: number, p: any) => s + Number(p.amount || 0), 0) };
      if (pending.length) summary.payments_pending = { count: pending.length, total: pending.reduce((s: number, p: any) => s + Number(p.amount || 0), 0) };
    }
    if (newEvents?.length) summary.new_events = newEvents.map(e => `${e.name} (${e.status})`);
    if (completedTodos?.length) summary.tasks_completed = completedTodos.length;
    if (overdueTodos?.length) summary.overdue_tasks = overdueTodos.map((t: any) => t.title);

    // Pipeline / revenue coaching data with lead source
    if (pipelineContacts?.length) {
      summary.pipeline_contacts = pipelineContacts.map((c: any) => ({
        name: `[${c.first_name} ${c.last_name || ""}](/admin/clients/${c.id})`.trim(),
        type: c.client_type,
        stage: (c.pipeline_stages as any)?.name || "Unknown",
        source: c.source || "unknown",
      }));
    }

    // Automated flow emails/actions
    if (flowStepRuns?.length) {
      summary.automated_actions = flowStepRuns.map((r: any) => ({
        flow: (r.flow_steps as any)?.flows?.name,
        step: (r.flow_steps as any)?.name,
        type: (r.flow_steps as any)?.action_type,
        completed: r.completed_at,
      }));
    }

    // Recent outbound emails
    if (recentEmails?.length) {
      summary.outbound_emails_sent = recentEmails.length;
    }

    // Contact tasks (open/in-progress assigned to contacts)
    if (contactTodos?.length) {
      summary.contact_tasks = contactTodos.map((t: any) => ({
        title: t.title,
        status: t.status,
        priority: t.priority,
        due: t.due_date,
        contact: t.clients && t.assigned_client_id ? `[${(t.clients as any).first_name} ${(t.clients as any).last_name || ""}](/admin/clients/${t.assigned_client_id})`.trim() : null,
      }));
    }

    // Email engagement signals — who opened/clicked (hot leads!)
    if (emailOpens?.length) {
      summary.email_opens = emailOpens.map((e: any) => ({
        contact: e.clients && e.client_id ? `[${(e.clients as any).first_name} ${(e.clients as any).last_name || ""}](/admin/clients/${e.client_id})`.trim() : e.recipient,
        subject: e.subject,
        opens: e.opens_count,
        last_opened: e.last_opened_at,
      }));
    }
    if (emailClicks?.length) {
      summary.email_clicks = emailClicks.map((c: any) => ({
        contact: c.emails?.clients && c.emails?.client_id ? `[${(c.emails.clients as any).first_name} ${(c.emails.clients as any).last_name || ""}](/admin/clients/${c.emails.client_id})`.trim() : c.emails?.recipient,
        subject: c.emails?.subject,
        clicked_url: c.clicked_url,
        clicked_at: c.clicked_at,
      }));
    }

    // Add warnings only if any exist
    if (warnings.length) {
      summary.warnings = warnings;
    }

    const hasActivity = Object.keys(summary).length > 0;

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const prompt = hasActivity
      ? `You are a smart revenue coach and assistant for an event planning CRM called EventQuo. Based on the activity data below, do the following:

1. Briefly summarize what happened since the user was last active (new leads, payments, events, tasks).
2. Give 1-2 specific, actionable revenue coaching tips based on their pipeline contacts and lead sources — suggest who they should follow up with and why. IMPORTANT context about the "source" field: Sources like "Instagram", "Website", "Referral" mean the lead organically found the planner through that channel. However, sources like "Gemini", "CSV Import", or other list/platform names indicate COLD LEADS that were uploaded or imported — these are NOT organic inquiries. Tailor your coaching accordingly: organic leads are warmer and more likely to convert, while cold/imported leads need more nurturing. Example: "Jane came in organically via Instagram — she's warm, follow up now!" vs "The Gemini batch are cold uploads — consider a nurture sequence before direct outreach."
CRITICAL RULE: Before summarizing, COUNT how many leads are organic vs cold imports. If the majority are cold imports, DO NOT say things like "surge of organic activity" or "new leads coming in" — be honest and say most are cold list imports. Only highlight truly organic leads separately.
3. If contacts opened or clicked emails, highlight them as HOT LEADS — these people are actively engaged and should be prioritized for follow-up. Be specific about who and what they engaged with.
4. If any automated emails or flow actions went out, mention them so the user knows (e.g. "Your 'New Lead Welcome' flow automatically sent 3 emails while you were away").
5. If there are open contact tasks, mention the most urgent ones.
6. If the "warnings" array exists in the data, surface each warning as a ⚠️ alert. These are engagement red flags like contacts being over-emailed or never opening emails. Only mention warnings if they exist — do not fabricate warnings.

IMPORTANT: Contact names in the data already contain markdown links like [Name](/admin/clients/id). When mentioning any contact by name, ALWAYS preserve and use these exact markdown links so the name is clickable. Never strip the link or rewrite the URL. 

Be concise (5-8 bullet points max), warm, and actionable. Use emoji sparingly. Don't use headers. Here is the activity data:\n\n${JSON.stringify(summary)}`
      : `You are a smart revenue coach for an event planning CRM called EventQuo. The user just logged in and nothing new has happened since their last visit. Write a brief, warm 1-2 sentence message encouraging them and suggest one proactive thing they could do to move their business forward (e.g. follow up with a lead, send a proposal, check their pipeline).`;

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "You are a helpful, concise CRM revenue coach. Keep responses short and scannable. Use markdown bullet points. Focus on actionable next steps to close revenue." },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (!aiResponse.ok) {
      const status = aiResponse.status;
      if (status === 429) return new Response(JSON.stringify({ error: "Rate limited, please try again later." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (status === 402) return new Response(JSON.stringify({ error: "Credits exhausted." }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      throw new Error("AI gateway error: " + status);
    }

    const aiData = await aiResponse.json();
    const content = aiData.choices?.[0]?.message?.content || "Welcome back! Everything looks good.";

    return new Response(JSON.stringify({ recap: content, since: sinceDate, has_activity: hasActivity }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("ai-recap error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
