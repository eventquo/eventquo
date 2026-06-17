import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { sendSystemEmail } from "../_shared/system-email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SITE_URL = Deno.env.get("APP_URL") || "https://app.eventquo.com";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // --- Authentication ---
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const anonClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await anonClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = claimsData.claims.sub;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // --- Authorization: must be admin or super_admin ---
    const { data: roles } = await supabase
      .from("user_roles")
      .select("role, org_id")
      .eq("user_id", userId)
      .in("role", ["admin", "super_admin"]);

    if (!roles || roles.length === 0) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const isSuperAdmin = roles.some((r) => r.role === "super_admin");
    const adminOrgId = roles.find((r) => r.role === "admin")?.org_id;

    const { trip_id } = await req.json();
    if (!trip_id) {
      return new Response(JSON.stringify({ error: "trip_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: trip } = await supabase
      .from("trips")
      .select("name, org_id")
      .eq("id", trip_id)
      .maybeSingle();

    if (!trip) {
      return new Response(JSON.stringify({ error: "Trip not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!isSuperAdmin && trip.org_id !== adminOrgId) {
      return new Response(JSON.stringify({ error: "Forbidden: not your organization" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: items } = await supabase
      .from("itinerary_items")
      .select("vendor_id")
      .eq("trip_id", trip_id)
      .not("vendor_id", "is", null);

    if (!items || items.length === 0) {
      return new Response(JSON.stringify({ success: true, invited: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const vendorIds = [...new Set(items.map((i) => i.vendor_id).filter(Boolean))];

    const { data: vendors } = await supabase
      .from("vendors")
      .select("id, name, email, user_id")
      .in("id", vendorIds);

    if (!vendors || vendors.length === 0) {
      return new Response(JSON.stringify({ success: true, invited: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let invited = 0;
    const orgId = trip.org_id;
    const eventLink = `${SITE_URL}/vendor-portal`;

    for (const vendor of vendors) {
      if (!vendor.email) continue;

      if (vendor.user_id) {
        const { data: existingRole } = await supabase
          .from("user_roles")
          .select("id")
          .eq("user_id", vendor.user_id)
          .eq("role", "vendor")
          .maybeSingle();

        if (!existingRole) {
          await supabase.from("user_roles").insert({
            user_id: vendor.user_id,
            role: "vendor",
          });
        }

        await sendSystemEmail({
          org_id: orgId,
          email_key: "vendor_event_assigned",
          to: vendor.email,
          tokens: {
            vendor_name: vendor.name,
            trip_name: trip.name,
            action_link: eventLink,
          },
          supabase,
        });
        invited++;
        continue;
      }

      const { data: existingUsers } = await supabase.auth.admin.listUsers();
      const existingUser = existingUsers?.users?.find((u) => u.email === vendor.email);

      if (existingUser) {
        await supabase.from("vendors").update({ user_id: existingUser.id }).eq("id", vendor.id);

        const { data: existingRole } = await supabase
          .from("user_roles")
          .select("id")
          .eq("user_id", existingUser.id)
          .eq("role", "vendor")
          .maybeSingle();

        if (!existingRole) {
          await supabase.from("user_roles").insert({
            user_id: existingUser.id,
            role: "vendor",
          });
        }

        await sendSystemEmail({
          org_id: orgId,
          email_key: "vendor_event_assigned",
          to: vendor.email,
          tokens: {
            vendor_name: vendor.name,
            trip_name: trip.name,
            action_link: eventLink,
          },
          supabase,
        });
        invited++;
        continue;
      }

      const { data: inviteData, error: inviteError } = await supabase.auth.admin.generateLink({
        type: "invite",
        email: vendor.email,
        options: {
          redirectTo: `${SITE_URL}/auth`,
          data: {
            full_name: vendor.name,
            is_vendor: true,
          },
        },
      });

      if (inviteError) {
        console.error(`[invite-vendor] Invite error for ${vendor.email}:`, inviteError);
        continue;
      }

      const actionLink = inviteData?.properties?.action_link || `${SITE_URL}/auth`;

      await sendSystemEmail({
        org_id: orgId,
        email_key: "vendor_invite",
        to: vendor.email,
        tokens: {
          vendor_name: vendor.name,
          trip_name: trip.name,
          action_link: actionLink,
        },
        supabase,
      });

      invited++;
    }

    return new Response(JSON.stringify({ success: true, invited }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("[invite-vendor] Error:", e);
    return new Response(JSON.stringify({ error: "Failed to invite vendors" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
