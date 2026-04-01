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

function emailShell(heading: string, bodyContent: string, footerNote?: string): string {
  const logoUrl = "https://wbidlizbdvoqneagxddb.supabase.co/storage/v1/object/public/email-assets/logo.png";
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"></head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:'Poppins','Raleway','Helvetica Neue',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#ffffff;padding:40px 20px;"><tr><td align="center">
<table width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background-color:#ffffff;border:1px solid #e2dad4;border-radius:8px;padding:40px 32px;">
<tr><td style="text-align:center;padding-bottom:24px;"><img src="${logoUrl}" alt="EventQuo" width="160" style="display:block;margin:0 auto;" /></td></tr>
<tr><td style="border-top:1px solid #f0ece8;height:1px;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding-top:24px;">
<h1 style="font-size:24px;font-weight:600;color:#131919;margin:0 0 16px;letter-spacing:-0.01em;">${heading}</h1>
${bodyContent}
</td></tr>
<tr><td style="border-top:1px solid #f0ece8;padding-top:24px;">
${footerNote ? `<p style="font-size:12px;color:#8a8f8f;margin:0 0 8px;line-height:1.5;">${footerNote}</p>` : ""}
<p style="font-size:11px;color:#b0b5b5;margin:0;letter-spacing:0.02em;">© EventQuo · Thoughtfully planned. Locally curated.</p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

function buildInviteEmail(name: string, tripName: string, actionLink: string): string {
  return emailShell(`You've been assigned to ${tripName}`, `
<p style="font-size:15px;color:#4a4f4f;line-height:1.6;margin:0 0 16px;">Hi ${name},</p>
<p style="font-size:15px;color:#4a4f4f;line-height:1.6;margin:0 0 16px;">You've been assigned as a vendor for <strong>${tripName}</strong>. A Vendor Portal has been set up for you where you can view the full event itinerary and planner contact information.</p>
<p style="font-size:15px;color:#4a4f4f;line-height:1.6;margin:0 0 16px;">Click below to create your account and access your portal:</p>
<table width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0;"><tr><td align="center">
<a href="${actionLink}" style="display:inline-block;background-color:#131919;color:#e2dad4;font-size:14px;font-weight:600;border-radius:6px;padding:14px 28px;text-decoration:none;letter-spacing:0.02em;">Set Up My Account</a>
</td></tr></table>
<p style="font-size:12px;color:#8a8f8f;margin:0 0 16px;line-height:1.5;">If the button doesn't work, copy and paste this link: <a href="${actionLink}" style="color:#131919;">${actionLink}</a></p>
  `, "If you weren't expecting this invitation, you can safely ignore this email.");
}

function buildNotificationEmail(name: string, tripName: string): string {
  return emailShell(`You've been assigned to ${tripName}`, `
<p style="font-size:15px;color:#4a4f4f;line-height:1.6;margin:0 0 16px;">Hi ${name},</p>
<p style="font-size:15px;color:#4a4f4f;line-height:1.6;margin:0 0 16px;">You've been assigned to <strong>${tripName}</strong>. Log in to your Vendor Portal to view the full itinerary.</p>
<table width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0;"><tr><td align="center">
<a href="${SITE_URL}/vendor-portal" style="display:inline-block;background-color:#131919;color:#e2dad4;font-size:14px;font-weight:600;border-radius:6px;padding:14px 28px;text-decoration:none;letter-spacing:0.02em;">View My Portal</a>
</td></tr></table>
  `);
}