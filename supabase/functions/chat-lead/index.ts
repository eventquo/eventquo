import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { action, first_name, last_name, email, phone, client_id, content } = await req.json();

    if (action === "create_lead") {
      if (!first_name?.trim() || !last_name?.trim() || !email?.trim() || !phone?.trim()) {
        return new Response(JSON.stringify({ error: "All fields are required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Check if client with this email already exists
      const { data: existing } = await supabase
        .from("clients")
        .select("id")
        .eq("email", email.trim())
        .maybeSingle();

      let leadClientId: string;

      if (existing) {
        leadClientId = existing.id;
      } else {
        const { data: newClient, error } = await supabase
          .from("clients")
          .insert({
            first_name: first_name.trim(),
            last_name: last_name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            client_type: "lead",
          })
          .select("id")
          .single();

        if (error) throw error;
        leadClientId = newClient.id;
      }

      return new Response(JSON.stringify({ client_id: leadClientId }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "send_message") {
      if (!client_id || !content?.trim()) {
        return new Response(JSON.stringify({ error: "client_id and content are required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { error } = await supabase.from("chat_messages").insert({
        client_id,
        sender_role: "client",
        content: content.trim(),
      });

      if (error) throw error;

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "get_messages") {
      if (!client_id) {
        return new Response(JSON.stringify({ error: "client_id is required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data, error } = await supabase
        .from("chat_messages")
        .select("id, content, sender_role, created_at")
        .eq("client_id", client_id)
        .order("created_at", { ascending: true });

      if (error) throw error;

      return new Response(JSON.stringify({ messages: data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Invalid action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Chat lead error:", e);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
