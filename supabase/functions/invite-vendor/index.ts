import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SITE_URL = Deno.env.get("APP_URL") || "https://eventquo.com";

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

    // Get trip info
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

    // Verify org ownership
    if (!isSuperAdmin && trip.org_id !== adminOrgId) {
      return new Response(JSON.stringify({ error: "Forbidden: not your organization" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get vendors on this trip's itinerary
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

    const resendKey = Deno.env.get("RESEND_API_KEY");
    let invited = 0;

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

        if (resendKey) {
          await sendNotificationEmail(resendKey, vendor.email, vendor.name, trip.name);
        }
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

        if (resendKey) {
          await sendNotificationEmail(resendKey, vendor.email, vendor.name, trip.name);
        }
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

      if (resendKey) {
        await sendInviteEmail(resendKey, vendor.email, vendor.name, trip.name, actionLink);
      }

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

async function sendNotificationEmail(resendKey: string, email: string, vendorName: string, tripName: string) {
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "EventQuo <notifications@eventquo.com>",
      to: [email],
      subject: `You've been assigned to ${tripName}`,
      html: buildNotificationEmail(vendorName, tripName),
    }),
  }).catch((err) => console.error("[invite-vendor] Notification email failed:", err));
}

async function sendInviteEmail(resendKey: string, email: string, vendorName: string, tripName: string, actionLink: string) {
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "EventQuo <notifications@eventquo.com>",
      to: [email],
      subject: `You've been assigned to ${tripName} — Set up your Vendor Portal`,
      html: buildInviteEmail(vendorName, tripName, actionLink),
    }),
  }).catch((err) => console.error("[invite-vendor] Invite email failed:", err));
}

function buildInviteEmail(name: string, tripName: string, actionLink: string): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f5f3ef;font-family:Georgia,'Times New Roman',serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f3ef;padding:40px 20px;"><tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
<tr><td style="background-color:#1a2238;padding:32px 40px;text-align:center;border-radius:2px 2px 0 0;">
<p style="margin:0;font-family:Georgia,serif;font-size:11px;letter-spacing:4px;text-transform:uppercase;color:#c9a96e;">EventQuo</p>
<div style="margin:12px auto 0;width:40px;height:1px;background-color:#c9a96e;opacity:0.5;"></div>
<p style="margin:12px 0 0;font-family:Georgia,serif;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#8a9ab5;">Vendor Portal Invitation</p>
</td></tr>
<tr><td style="background-color:#ffffff;padding:40px;border-left:1px solid #e5e2db;border-right:1px solid #e5e2db;">
<p style="margin:0 0 20px;font-size:16px;color:#1a2238;line-height:1.6;">Hi ${name},</p>
<p style="margin:0 0 24px;font-size:15px;color:#4a5568;line-height:1.7;">You've been assigned as a vendor for <strong>${tripName}</strong>. A Vendor Portal has been set up for you where you can view the full event itinerary and planner contact information.</p>
<p style="margin:0 0 28px;font-size:15px;color:#4a5568;line-height:1.7;">Click below to create your account and access your portal:</p>
<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 32px;"><tr><td align="center">
<a href="${actionLink}" style="display:inline-block;background-color:#c9a96e;color:#1a2238;padding:14px 36px;text-decoration:none;font-family:sans-serif;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;border-radius:2px;">Set Up My Account</a>
</td></tr></table>
<div style="background-color:#f5f3ef;border-left:3px solid #c9a96e;padding:14px 18px;margin:0 0 24px;border-radius:0 2px 2px 0;">
<p style="margin:0;font-family:sans-serif;font-size:11px;color:#6b7280;line-height:1.6;">If the button doesn't work, copy and paste this link:</p>
<p style="margin:8px 0 0;font-family:sans-serif;font-size:11px;color:#c9a96e;word-break:break-all;">${actionLink}</p>
</div>
</td></tr>
<tr><td style="background-color:#1a2238;padding:24px 40px;text-align:center;border-radius:0 0 2px 2px;">
<p style="margin:0;font-family:sans-serif;font-size:10px;color:#4a5568;">© ${new Date().getFullYear()} EventQuo</p>
</td></tr>
</table></td></tr></table></body></html>`;
}

function buildNotificationEmail(name: string, tripName: string): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f5f3ef;font-family:Georgia,'Times New Roman',serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f3ef;padding:40px 20px;"><tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
<tr><td style="background-color:#1a2238;padding:32px 40px;text-align:center;border-radius:2px 2px 0 0;">
<p style="margin:0;font-family:Georgia,serif;font-size:11px;letter-spacing:4px;text-transform:uppercase;color:#c9a96e;">EventQuo</p>
<div style="margin:12px auto 0;width:40px;height:1px;background-color:#c9a96e;opacity:0.5;"></div>
<p style="margin:12px 0 0;font-family:Georgia,serif;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#8a9ab5;">New Assignment</p>
</td></tr>
<tr><td style="background-color:#ffffff;padding:40px;border-left:1px solid #e5e2db;border-right:1px solid #e5e2db;">
<p style="margin:0 0 20px;font-size:16px;color:#1a2238;line-height:1.6;">Hi ${name},</p>
<p style="margin:0 0 24px;font-size:15px;color:#4a5568;line-height:1.7;">You've been assigned to <strong>${tripName}</strong>. Log in to your Vendor Portal to view the full itinerary.</p>
<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 32px;"><tr><td align="center">
<a href="${SITE_URL}/vendor-portal" style="display:inline-block;background-color:#c9a96e;color:#1a2238;padding:14px 36px;text-decoration:none;font-family:sans-serif;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;border-radius:2px;">View My Portal</a>
</td></tr></table>
</td></tr>
<tr><td style="background-color:#1a2238;padding:24px 40px;text-align:center;border-radius:0 0 2px 2px;">
<p style="margin:0;font-family:sans-serif;font-size:10px;color:#4a5568;">© ${new Date().getFullYear()} EventQuo</p>
</td></tr>
</table></td></tr></table></body></html>`;
}
