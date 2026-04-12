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

    const { client_id } = await req.json();
    if (!client_id) throw new Error("Missing client_id");

    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    // Get user's org
    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();
    if (!roleRow?.org_id) throw new Error("No org found");

    // Fetch all contact data in parallel
    const [
      { data: client },
      { data: notes },
      { data: emails },
      { data: clickEvents },
      { data: payments },
      { data: trips },
      { data: todos },
      { data: tags },
      { data: flowEnrollments },
      { data: customFields },
    ] = await Promise.all([
      // Full client record
      admin.from("clients").select("*, pipeline_stages(name), companies(name)").eq("id", client_id).single(),
      // All notes/communications
      admin.from("client_comments").select("content, comm_type, subject, created_at").eq("client_id", client_id).order("created_at", { ascending: false }).limit(30),
      // All emails (inbound + outbound)
      admin.from("emails").select("subject, direction, sent_at, opens_count, clicks_count, last_opened_at, last_clicked_at, recipient, sender").eq("client_id", client_id).order("sent_at", { ascending: false }).limit(50),
      // Click events via emails
      admin.from("email_click_events").select("clicked_at, clicked_url, emails!inner(subject, client_id)").eq("emails.client_id", client_id).order("clicked_at", { ascending: false }).limit(20),
      // Payments
      admin.from("payments").select("amount, status, created_at, description").eq("client_id", client_id).order("created_at", { ascending: false }).limit(20),
      // Associated trips/events
      admin.from("trips").select("name, status, start_date, end_date, package_type").eq("org_id", roleRow.org_id).limit(20),
      // Todos
      admin.from("event_todos").select("title, status, due_date, priority").eq("assigned_client_id", client_id).limit(20),
      // Tags
      admin.from("contact_tags").select("tags(name)").eq("client_id", client_id),
      // Flow enrollments
      admin.from("flow_enrollments").select("status, enrolled_at, completed_at, flows(name)").eq("entity_id", client_id).eq("entity_type", "contact").limit(10),
      // Custom field values
      admin.from("custom_field_values").select("value, custom_fields(field_name)").eq("entity_id", client_id).limit(20),
    ]);

    if (!client) throw new Error("Client not found");

    // Build comprehensive data object
    const contactData: Record<string, unknown> = {
      name: `${client.first_name} ${client.last_name || ""}`.trim(),
      type: client.client_type,
      email: client.email,
      phone: client.phone,
      source: client.source,
      location: client.location,
      pipeline_stage: (client.pipeline_stages as any)?.name || null,
      company: (client.companies as any)?.name || null,
      about: client.notes,
      socials: {
        instagram: client.instagram,
        facebook: client.facebook,
        x: client.x_handle,
        linkedin: client.linkedin,
        tiktok: client.tiktok,
        website: client.website,
      },
      created_at: client.created_at,
    };

    if (tags?.length) {
      contactData.tags = tags.map((t: any) => (t.tags as any)?.name).filter(Boolean);
    }

    if (notes?.length) {
      contactData.recent_communications = notes.map(n => ({
        type: n.comm_type,
        subject: n.subject,
        snippet: n.content?.substring(0, 200),
        date: n.created_at,
      }));
    }

    if (emails?.length) {
      const outbound = emails.filter((e: any) => e.direction === "outbound");
      const inbound = emails.filter((e: any) => e.direction === "inbound");
      contactData.email_activity = {
        total_outbound: outbound.length,
        total_inbound: inbound.length,
        total_opens: outbound.reduce((s: number, e: any) => s + (e.opens_count || 0), 0),
        total_clicks: outbound.reduce((s: number, e: any) => s + (e.clicks_count || 0), 0),
        recent_subjects: outbound.slice(0, 5).map((e: any) => ({
          subject: e.subject,
          opens: e.opens_count,
          clicks: e.clicks_count,
          sent: e.sent_at,
        })),
        last_reply_date: inbound[0]?.sent_at || null,
      };
    }

    if (clickEvents?.length) {
      contactData.clicked_links = clickEvents.map((c: any) => ({
        url: c.clicked_url,
        date: c.clicked_at,
      }));
    }

    if (payments?.length) {
      const paid = payments.filter((p: any) => p.status === "paid");
      const pending = payments.filter((p: any) => p.status === "pending");
      contactData.payments = {
        total_paid: paid.reduce((s: number, p: any) => s + Number(p.amount || 0), 0),
        pending_amount: pending.reduce((s: number, p: any) => s + Number(p.amount || 0), 0),
        count: payments.length,
      };
    }

    if (todos?.length) {
      contactData.tasks = todos.map((t: any) => ({
        title: t.title,
        status: t.status,
        due: t.due_date,
        priority: t.priority,
      }));
    }

    if (flowEnrollments?.length) {
      contactData.automations = flowEnrollments.map((f: any) => ({
        flow: (f.flows as any)?.name,
        status: f.status,
        enrolled: f.enrolled_at,
      }));
    }

    if (customFields?.length) {
      contactData.custom_fields = customFields
        .filter((cf: any) => cf.value)
        .map((cf: any) => ({
          field: (cf.custom_fields as any)?.field_name,
          value: cf.value,
        }));
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const prompt = `You are an expert sales coach for an event planning CRM called EventQuo. Analyze the following contact's complete profile and activity data, then provide specific, actionable advice on what the user can do RIGHT NOW to help close this sale or strengthen the relationship.

Consider:
1. **Engagement signals**: Email opens, clicks, replies — are they engaged or going cold?
2. **Communication history**: What topics have been discussed? What's the sentiment?
3. **Pipeline position**: Where are they in the funnel? What's the logical next step?
4. **Social presence**: If they have social profiles, suggest how to leverage them (e.g. engage with their posts, reference their content in outreach).
5. **Payment history**: Have they paid anything? Are there outstanding payments?
6. **Timing**: When were they last active? Is there urgency?
7. **Red flags**: Over-emailing, no responses, stale lead, etc.

Format your response as:
- **🎯 Quick Assessment** (1-2 sentences on where this contact stands)
- **🔥 Top 3 Actions Right Now** (specific, actionable steps they can take today)
- **💡 Personalization Tips** (how to make outreach feel personal based on their data)
- **⚠️ Watch Out** (any red flags or risks to be aware of)

Be specific — reference actual data points (email subjects they clicked, payment amounts, etc). Be concise and actionable. Use emoji sparingly.

Contact Data:
${JSON.stringify(contactData)}`;

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "You are an expert sales coach. Be specific, actionable, and reference real data. Keep it scannable with bullet points." },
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
    const content = aiData.choices?.[0]?.message?.content || "Unable to generate analysis.";

    return new Response(JSON.stringify({ analysis: content }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("ai-sales-coach error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
