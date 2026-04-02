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
    ] = await Promise.all([
      adminClient.from("clients").select("id, first_name, last_name, client_type, created_at")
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
    ]);

    // Build a concise data summary for the AI
    const summary: Record<string, unknown> = {};
    if (newContacts?.length) summary.new_contacts = newContacts.map(c => `${c.first_name} ${c.last_name || ""} (${c.client_type})`);
    if (newPayments?.length) {
      const paid = newPayments.filter((p: any) => p.status === "paid");
      const pending = newPayments.filter((p: any) => p.status === "pending");
      if (paid.length) summary.payments_received = { count: paid.length, total: paid.reduce((s: number, p: any) => s + Number(p.amount || 0), 0) };
      if (pending.length) summary.payments_pending = { count: pending.length, total: pending.reduce((s: number, p: any) => s + Number(p.amount || 0), 0) };
    }
    if (newEvents?.length) summary.new_events = newEvents.map(e => `${e.name} (${e.status})`);
    if (completedTodos?.length) summary.tasks_completed = completedTodos.length;
    if (overdueTodos?.length) summary.overdue_tasks = overdueTodos.map((t: any) => t.title);

    const hasActivity = Object.keys(summary).length > 0;

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const prompt = hasActivity
      ? `You are an assistant for an event planning CRM called EventQuo. Summarize what happened since the user was last active. Be concise (3-5 bullet points max), warm, and actionable. Use emoji sparingly. Don't use headers. Here is the activity data:\n\n${JSON.stringify(summary)}`
      : `You are an assistant for an event planning CRM called EventQuo. The user just logged in and nothing new has happened since their last visit. Write a brief, warm 1-2 sentence message encouraging them. Be concise.`;

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "You are a helpful, concise CRM assistant. Keep responses short and scannable. Use markdown bullet points." },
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
