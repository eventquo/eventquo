import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { first_name, last_name, email, company_name } = await req.json();

    if (!first_name?.trim() || !email?.trim()) {
      return new Response(JSON.stringify({ error: "Name and email are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Find the org for swequity10@gmail.com
    // Look up user by email in auth.users, then find their org
    const { data: userData } = await supabase.auth.admin.listUsers();
    const targetUser = userData?.users?.find(
      (u: any) => u.email === "swequity10@gmail.com"
    );

    let orgId: string | null = null;
    if (targetUser) {
      const { data: org } = await supabase
        .from("organizations")
        .select("id")
        .eq("owner_id", targetUser.id)
        .single();
      orgId = org?.id ?? null;
    }

    if (!orgId) {
      console.error("Could not find org for swequity10@gmail.com");
      return new Response(JSON.stringify({ error: "Configuration error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check if contact already exists in this org
    const trimmedEmail = email.trim().toLowerCase();
    const { data: existingClient } = await supabase
      .from("clients")
      .select("id")
      .eq("org_id", orgId)
      .ilike("email", trimmedEmail)
      .single();

    let clientId: string;

    if (existingClient) {
      clientId = existingClient.id;
    } else {
      // Create new contact
      const { data: newClient, error: insertErr } = await supabase
        .from("clients")
        .insert({
          first_name: first_name.trim(),
          last_name: last_name?.trim() || "",
          email: trimmedEmail,
          company_name: company_name?.trim() || null,
          client_type: "lead",
          org_id: orgId,
          notes: "Registered for EventQuo Live Demo Webinar – March 14, 2025",
          source: "webinar_registration",
        })
        .select("id")
        .single();

      if (insertErr) throw insertErr;
      clientId = newClient!.id;
    }

    // Ensure "Webinar Registrant" tag exists for this org
    const TAG_NAME = "Webinar Registrant";
    let { data: tag } = await supabase
      .from("tags")
      .select("id")
      .eq("org_id", orgId)
      .eq("name", TAG_NAME)
      .single();

    if (!tag) {
      const { data: newTag, error: tagErr } = await supabase
        .from("tags")
        .insert({ name: TAG_NAME, org_id: orgId, color: "#c9a96e" })
        .select("id")
        .single();
      if (tagErr) console.error("Tag creation error:", tagErr);
      tag = newTag;
    }

    // Apply tag to contact (ignore duplicate)
    if (tag) {
      await supabase
        .from("contact_tags")
        .upsert(
          { client_id: clientId, tag_id: tag.id },
          { onConflict: "client_id,tag_id", ignoreDuplicates: true }
        );
    }

    // Trigger flow processing
    try {
      await fetch(`${supabaseUrl}/functions/v1/process-flows`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${supabaseKey}`,
        },
        body: JSON.stringify({}),
      });
    } catch (_) { /* best-effort */ }

    // Notify team
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (resendKey) {
      try {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "EventQuo <notifications@eventquo.com>",
            to: ["eventquocrm@gmail.com"],
            subject: `🎥 Webinar Registration: ${first_name.trim()} ${last_name?.trim() || ""}`,
            html: `<p><strong>${first_name.trim()} ${last_name?.trim() || ""}</strong> (${trimmedEmail}) just registered for the EventQuo Live Demo.</p>`,
          }),
        });
      } catch (err) {
        console.error("Notify error:", err);
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Webinar registration error:", e);
    return new Response(JSON.stringify({ error: "Registration failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
