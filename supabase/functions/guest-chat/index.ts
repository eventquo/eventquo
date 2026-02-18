import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  try {
    const { action, ...body } = await req.json();

    // Action: start_session — create a lead client and return client_id
    if (action === "start_session") {
      const { first_name, last_name, email, phone } = body;
      if (!first_name || !last_name || !email) {
        return new Response(
          JSON.stringify({ error: "Name and email are required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Check if client with this email already exists
      const { data: existing } = await supabase
        .from("clients")
        .select("id")
        .eq("email", email)
        .maybeSingle();

      if (existing) {
        return new Response(
          JSON.stringify({ client_id: existing.id }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: client, error } = await supabase
        .from("clients")
        .insert({
          first_name,
          last_name,
          email,
          phone: phone || null,
          client_type: "lead",
        })
        .select("id")
        .single();

      if (error) throw error;

      return new Response(
        JSON.stringify({ client_id: client.id }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: send_message — guest sends a message
    if (action === "send_message") {
      const { client_id, content } = body;
      if (!client_id || !content?.trim()) {
        return new Response(
          JSON.stringify({ error: "client_id and content are required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { error } = await supabase.from("chat_messages").insert({
        client_id,
        content: content.trim(),
        sender_role: "client",
      });

      if (error) throw error;

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: get_messages — guest fetches messages
    if (action === "get_messages") {
      const { client_id } = body;
      if (!client_id) {
        return new Response(
          JSON.stringify({ error: "client_id is required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data, error } = await supabase
        .from("chat_messages")
        .select("id, content, sender_role, created_at")
        .eq("client_id", client_id)
        .order("created_at", { ascending: true });

      if (error) throw error;

      return new Response(
        JSON.stringify({ messages: data }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ error: "Invalid action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
