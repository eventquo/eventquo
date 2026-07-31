import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { sendSystemEmail } from "../_shared/system-email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SITE_URL = Deno.env.get("APP_URL") || "https://app.eventquo.com";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { client_id, amount, currency, package_type, due_date, trip_id } = await req.json();

    if (!client_id || !amount) {
      return new Response(JSON.stringify({ error: "client_id and amount are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Require an authenticated caller who is an admin/staff of the client's org
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const anonClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user: caller } } = await anonClient.auth.getUser();
    if (!caller) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: client, error: clientError } = await supabase
      .from("clients")
      .select("first_name, last_name, email, org_id")
      .eq("id", client_id)
      .maybeSingle();

    if (clientError || !client) {
      return new Response(JSON.stringify({ error: "Client not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: callerRoles } = await supabase
      .from("user_roles").select("org_id, role").eq("user_id", caller.id);
    const allowed = (callerRoles || []).some((r: any) =>
      r.role === "super_admin" || (r.org_id === client.org_id && ["admin", "staff"].includes(r.role)));
    if (!allowed) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!client.email) {
      return new Response(JSON.stringify({ success: true, skipped: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let tripName = "";
    if (trip_id) {
      const { data: trip } = await supabase.from("trips").select("name").eq("id", trip_id).maybeSingle();
      if (trip) tripName = trip.name;
    }

    const formattedAmount = new Intl.NumberFormat("en-CA", {
      style: "currency",
      currency: (currency || "cad").toUpperCase(),
    }).format(amount);

    const dueDateFormatted = due_date
      ? new Date(due_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
      : "";

    const result = await sendSystemEmail({
      org_id: client.org_id,
      email_key: "invoice_created",
      to: client.email,
      tokens: {
        client_first_name: client.first_name || "",
        client_full_name: `${client.first_name || ""} ${client.last_name || ""}`.trim(),
        amount: formattedAmount,
        due_date: dueDateFormatted,
        trip_name: tripName,
        package_type: package_type || "",
        action_link: `${SITE_URL}/my-trips`,
      },
      supabase,
    });

    return new Response(JSON.stringify({ success: true, result }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("notify-invoice error:", e);
    return new Response(JSON.stringify({ error: "Failed to send notification" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
