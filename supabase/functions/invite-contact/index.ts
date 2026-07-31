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
    const { client_id, trip_id, trip_name, portal_only } = await req.json();

    if (!client_id) {
      return new Response(JSON.stringify({ error: "client_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get client info
    const { data: client, error: clientError } = await supabase
      .from("clients")
      .select("first_name, last_name, email, user_id, has_portal_access, org_id")
      .eq("id", client_id)
      .maybeSingle();

    if (clientError || !client) {
      return new Response(JSON.stringify({ error: "Contact not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Require an authenticated admin/staff of the contact's org (or super_admin)
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const anonClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller } } = await anonClient.auth.getUser();
    if (!caller) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: callerRoles } = await supabase
      .from("user_roles").select("org_id, role").eq("user_id", caller.id);
    const allowed = (callerRoles || []).some((r: any) =>
      r.role === "super_admin" || (r.org_id === client.org_id && ["admin", "staff"].includes(r.role)));
    if (!allowed) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!client.email) {
      return new Response(JSON.stringify({ success: true, skipped: true, reason: "no_email" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const fullName = `${client.first_name} ${client.last_name || ""}`.trim();

    // Portal-only invitation flow
    if (portal_only) {
      // If they already have a user account, send portal access reminder
      if (client.user_id) {
        await sendSystemEmail({
          org_id: client.org_id,
          email_key: "portal_reminder",
          to: client.email,
          tokens: {
            client_first_name: client.first_name,
            client_full_name: fullName,
            action_link: `${SITE_URL}/auth`,
          },
          supabase,
        });
        await supabase.from("clients").update({ portal_invite_sent_at: new Date().toISOString() }).eq("id", client_id);
        return new Response(JSON.stringify({ success: true, already_registered: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Generate a signup invitation link
      const { data: inviteData, error: inviteError } = await supabase.auth.admin.generateLink({
        type: "invite",
        email: client.email,
        options: {
          redirectTo: `${SITE_URL}/auth`,
          data: { full_name: fullName },
        },
      });

      if (inviteError) {
        console.error("[invite-contact] Invite error:", inviteError);
        if (inviteError.message?.includes("already been registered")) {
          const { data: existingUsers } = await supabase.auth.admin.listUsers();
          const existingUser = existingUsers?.users?.find((u: any) => u.email === client.email);
          if (existingUser) {
            await supabase.from("clients").update({ user_id: existingUser.id }).eq("id", client_id);
          }
          await sendSystemEmail({
            org_id: client.org_id,
            email_key: "portal_reminder",
            to: client.email,
            tokens: {
              client_first_name: client.first_name,
              client_full_name: fullName,
              action_link: `${SITE_URL}/auth`,
            },
            supabase,
          });
          await supabase.from("clients").update({ portal_invite_sent_at: new Date().toISOString() }).eq("id", client_id);
          return new Response(JSON.stringify({ success: true, already_registered: true }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ error: inviteError.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const actionLink = inviteData?.properties?.action_link || `${SITE_URL}/auth`;

      await sendSystemEmail({
        org_id: client.org_id,
        email_key: "portal_invite",
        to: client.email,
        tokens: {
          client_first_name: client.first_name,
          client_full_name: fullName,
          action_link: actionLink,
        },
        supabase,
      });

      await supabase.from("clients").update({ portal_invite_sent_at: new Date().toISOString() }).eq("id", client_id);

      return new Response(JSON.stringify({ success: true, invited: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- Original event-based invitation flow ----

    // If they already have a user account, send event_added notification
    if (client.user_id) {
      await sendSystemEmail({
        org_id: client.org_id,
        email_key: "event_added",
        to: client.email,
        tokens: {
          client_first_name: client.first_name,
          trip_name: trip_name || "an event",
          action_link: trip_id ? `${SITE_URL}/my-trips/${trip_id}` : `${SITE_URL}/my-trips`,
        },
        supabase,
      });
      return new Response(JSON.stringify({ success: true, already_registered: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Generate a signup invitation link
    const { data: inviteData, error: inviteError } = await supabase.auth.admin.generateLink({
      type: "invite",
      email: client.email,
      options: {
        redirectTo: `${SITE_URL}/auth`,
        data: {
          full_name: fullName,
          invited_for_event: trip_name || "",
        },
      },
    });

    if (inviteError) {
      console.error("[invite-contact] Invite error:", inviteError);
      if (inviteError.message?.includes("already been registered")) {
        const { data: existingUsers } = await supabase.auth.admin.listUsers();
        const existingUser = existingUsers?.users?.find((u: any) => u.email === client.email);
        if (existingUser) {
          await supabase.from("clients").update({ user_id: existingUser.id }).eq("id", client_id);
        }
        await sendSystemEmail({
          org_id: client.org_id,
          email_key: "event_added",
          to: client.email,
          tokens: {
            client_first_name: client.first_name,
            trip_name: trip_name || "an event",
            action_link: trip_id ? `${SITE_URL}/my-trips/${trip_id}` : `${SITE_URL}/my-trips`,
          },
          supabase,
        });
        return new Response(JSON.stringify({ success: true, already_registered: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: inviteError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const actionLink = inviteData?.properties?.action_link || `${SITE_URL}/auth`;

    await sendSystemEmail({
      org_id: client.org_id,
      email_key: "portal_invite",
      to: client.email,
      tokens: {
        client_first_name: client.first_name,
        client_full_name: fullName,
        trip_name: trip_name || "",
        action_link: actionLink,
      },
      supabase,
    });

    await supabase.from("clients").update({ portal_invite_sent_at: new Date().toISOString() }).eq("id", client_id);

    return new Response(JSON.stringify({ success: true, invited: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("[invite-contact] Error:", e);
    return new Response(JSON.stringify({ error: "Failed to send invite" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
