import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { analytics } from "npm:@heycatch/sdk@0.8.5/server";

analytics.init({ projectKey: "hck_pk_g_XYigu2lMApCszjnz0j8hPn-PGjBEQ4" });

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const BF_COUPON_ID = "BLACKFRIDAY75_6MO";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing auth" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const anonClient = createClient(
      supabaseUrl,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const {
      data: { user },
      error: userError,
    } = await anonClient.auth.getUser(authHeader.replace(/^Bearer\s+/i, ""));

    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Invalid user" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { org_name, phone, promo_code } = await req.json();

    // Promo typed at signup (stored in auth metadata) or passed in here.
    const rawPromo =
      (typeof promo_code === "string" ? promo_code : "") ||
      (typeof (user.user_metadata as any)?.promo_code === "string"
        ? (user.user_metadata as any).promo_code
        : "");
    const promoCode =
      rawPromo && /^[A-Za-z0-9._-]{1,60}$/.test(rawPromo.trim())
        ? rawPromo.trim().toUpperCase()
        : "";

    // --- Check if user already has roles (returning user) ---
    const { data: existingRoles } = await supabase
      .from("user_roles")
      .select("id, role, org_id")
      .eq("user_id", user.id);

    if (existingRoles && existingRoles.length > 0) {
      return new Response(
        JSON.stringify({ success: true, already_setup: true }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- STEP 1: Check if user was invited as an admin or staff (team invite) ---
    // Team invites are explicit and take full precedence — the inviter chose a role
    const { data: adminInvite } = await supabase
      .from("admin_invites")
      .select("id, org_id, invite_role")
      .eq("email", user.email)
      .eq("status", "pending")
      .maybeSingle();

    if (adminInvite) {
      // Defense-in-depth: only allow admin/staff roles from invites (never super_admin)
      const rawRole = adminInvite.invite_role || "admin";
      const inviteRole = ["admin", "staff"].includes(rawRole) ? rawRole : "admin";

      await supabase.from("user_roles").insert({
        user_id: user.id,
        role: inviteRole,
        org_id: adminInvite.org_id,
      });
      await supabase
        .from("admin_invites")
        .update({ status: "accepted" })
        .eq("id", adminInvite.id);

      return new Response(
        JSON.stringify({ success: true, [`${inviteRole}_invite_accepted`]: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- STEP 2: Fresh signup — ALWAYS create own org + admin role ---
    // This ensures free trial / beta always takes precedence.
    // Any client/vendor/staff links are added as ADDITIONAL roles below.

    const { data: betaTester } = await supabase
      .from("beta_testers")
      .select("id, beta_ends_at")
      .eq("email", user.email)
      .eq("status", "active")
      .is("user_id", null)
      .maybeSingle();

    const displayName = org_name || `${user.email}'s Organization`;
    const rawName = org_name || `${user.email?.split("@")[0]}`;
    const slug = rawName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      || "org";
    const uniqueSlug = `${slug}-${crypto.randomUUID().slice(0, 4)}`;

    // White Glove landing-page signups pay immediately: no 14-day trial.
    // A 1-day window keeps the app unlocked until checkout completes, and is
    // too short for create-checkout to carry over as a Stripe trial.
    const whiteGloveSignup = !betaTester && (user.user_metadata as any)?.white_glove_signup === true;
    // Black Friday signups pay before using the app: no trial window at all,
    // so the app auto-launches checkout with the sale coupon on first login.
    const blackFridaySignup = !betaTester && !whiteGloveSignup && (user.user_metadata as any)?.black_friday_signup === true;
    const orgPlan = betaTester ? "package_three" : "trial";
    const trialEndsAt = betaTester
      ? betaTester.beta_ends_at
      : blackFridaySignup
      ? new Date().toISOString()
      : new Date(Date.now() + (whiteGloveSignup ? 1 : 14) * 24 * 60 * 60 * 1000).toISOString();

    // Resolve the promo to a Stripe coupon so it stays redeemable for 30 days
    // even after the public promo code expires.
    let promoFields: Record<string, unknown> = {};
    if (promoCode) {
      try {
        const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
        if (stripeKey) {
          const res = await fetch(
            `https://api.stripe.com/v1/promotion_codes?code=${encodeURIComponent(promoCode)}&active=true&limit=1`,
            { headers: { Authorization: `Bearer ${stripeKey}` } }
          );
          const body = await res.json();
          const promo = body?.data?.[0];
          if (promo?.coupon?.valid) {
            promoFields = {
              promo_code: promo.code,
              promo_coupon_id: promo.coupon.id,
              promo_percent_off: promo.coupon.percent_off ?? null,
              promo_captured_at: new Date().toISOString(),
              promo_claim_deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
            };
          }
        }
      } catch (e) {
        console.error("[setup-account] promo lookup failed:", e);
      }
    }

    if (blackFridaySignup && !promoFields.promo_coupon_id) {
      try {
        const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
        if (stripeKey) {
          const auth = { Authorization: `Bearer ${stripeKey}` };
          const check = await fetch(`https://api.stripe.com/v1/coupons/${BF_COUPON_ID}`, { headers: auth });
          if (!check.ok) {
            await fetch("https://api.stripe.com/v1/coupons", {
              method: "POST",
              headers: { ...auth, "Content-Type": "application/x-www-form-urlencoded" },
              body: new URLSearchParams({ id: BF_COUPON_ID, percent_off: "75", duration: "repeating", duration_in_months: "6", name: "Black Friday 75% Off (6 months)" }),
            });
          }
          promoFields = {
            promo_code: "BLACKFRIDAY75",
            promo_coupon_id: BF_COUPON_ID,
            promo_percent_off: 75,
            promo_captured_at: new Date().toISOString(),
            promo_claim_deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          };
        }
      } catch (e) {
        console.error("[setup-account] black friday coupon failed:", e);
      }
    }

    // Idempotent: reuse an org this user already owns (double submit / retry)
    const { data: ownedOrg } = await supabase
      .from("organizations")
      .select("id")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    let org: { id: string } | null = ownedOrg ?? null;

    if (!org) {
      const { data: newOrg, error: orgError } = await supabase
        .from("organizations")
        .insert({
          name: displayName,
          owner_id: user.id,
          slug: uniqueSlug,
          plan: orgPlan,
          trial_ends_at: trialEndsAt,
          contact_phone: phone || null,
          ...(whiteGloveSignup ? { white_glove_enabled: true } : {}),
          ...promoFields,
        })
        .select("id")
        .single();

      if (orgError || !newOrg) {
        console.error("[setup-account] org insert failed:", orgError?.message, orgError);
        // Another concurrent request may have just created it — re-check.
        const { data: retryOrg } = await supabase
          .from("organizations")
          .select("id")
          .eq("owner_id", user.id)
          .limit(1)
          .maybeSingle();
        if (!retryOrg) {
          return new Response(JSON.stringify({ error: "Failed to create organization." }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        org = retryOrg;
      } else {
        org = newOrg;
      }
    }

    // Save phone to profile if provided
    if (phone) {
      await supabase
        .from("profiles")
        .update({ phone })
        .eq("id", user.id);
    }

    // Assign admin role for own org (idempotent)
    const { error: roleError } = await supabase.from("user_roles").insert({
      user_id: user.id,
      role: "admin",
      org_id: org.id,
    });

    if (roleError) {
      console.error("[setup-account] role insert failed:", roleError.message, roleError);
      const { data: existingAdminRole } = await supabase
        .from("user_roles")
        .select("id")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .eq("org_id", org.id)
        .maybeSingle();
      if (!existingAdminRole) {
        return new Response(JSON.stringify({ error: "Failed to assign user role." }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Link beta tester to user account
    // A newly created organization and successful role assignment prove signup
    // completed. Returning users and setup retries must not count again.
    if (!ownedOrg && !roleError) {
      await analytics.setIdentity(user.id, {
        email: user.email,
        name: user.user_metadata?.full_name ?? user.user_metadata?.name,
        plan: orgPlan,
      }, { signup_date: user.created_at });
      await analytics.trackEvent("signup_completed", {
        plan: orgPlan,
        white_glove: whiteGloveSignup,
      }, { userId: user.id });
    }

    if (betaTester) {
      await supabase
        .from("beta_testers")
        .update({ user_id: user.id })
        .eq("id", betaTester.id);
    }

    // --- Add trial signup as a warm lead in the EventQuo CRM ---
    try {
      const EVENTQUO_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";
      const FREE_TRIAL_STAGE_ID = "e7e73431-9352-4db6-97b8-a133a76e46ae";
      const trialStartedIso = new Date().toISOString().slice(0, 10);
      const trialEndsIso = trialEndsAt ? new Date(trialEndsAt).toISOString().slice(0, 10) : null;
      const subscriptionDetails = betaTester
        ? `Beta Tester — Business plan active through ${trialEndsIso ?? "n/a"}`
        : `Free Trial (14 days) — Started ${trialStartedIso}${trialEndsIso ? `, Ends ${trialEndsIso}` : ""}`;
      const emailLower = user.email?.toLowerCase() ?? null;

      if (emailLower && user.id !== "40685cc8-1184-4046-b7ff-75ca505c2693") {
        // Fetch full_name from profile
        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name, phone")
          .eq("id", user.id)
          .maybeSingle();

        const fullName = profile?.full_name || user.email!.split("@")[0];
        const [firstName, ...rest] = fullName.trim().split(/\s+/);
        const lastName = rest.join(" ") || null;

        // Upsert client by (org_id, email)
        const { data: existingClient } = await supabase
          .from("clients")
          .select("id")
          .eq("org_id", EVENTQUO_ORG_ID)
          .ilike("email", emailLower)
          .maybeSingle();

        let clientId: string | null = existingClient?.id ?? null;

        if (!clientId) {
          const { data: newClient } = await supabase
            .from("clients")
            .insert({
              org_id: EVENTQUO_ORG_ID,
              first_name: firstName || user.email!,
              last_name: lastName,
              email: user.email,
              phone: profile?.phone ?? phone ?? null,
              company_name: displayName,
              client_type: "warm_leads",
              pipeline_stage_id: FREE_TRIAL_STAGE_ID,
              source: whiteGloveSignup ? "White Glove Signup" : blackFridaySignup ? "Black Friday Signup" : "Free Trial Signup",
              notes: `Started free trial on ${trialStartedIso}`,
            })
            .select("id")
            .single();
          clientId = newClient?.id ?? null;
        } else {
          await supabase
            .from("clients")
            .update({
              client_type: "warm_leads",
              pipeline_stage_id: FREE_TRIAL_STAGE_ID,
            })
            .eq("id", clientId);
        }

        if (clientId) {
          // Set custom fields: Free Trial Started, Trial Start, Trial Ends, Subscription Details
          const { data: cfRows } = await supabase
            .from("custom_fields")
            .select("id, field_name")
            .eq("org_id", EVENTQUO_ORG_ID)
            .eq("entity_type", "contact")
            .in("field_name", ["Free Trial Started", "Trial Start", "Trial Ends", "Subscription Details"]);

          const cfMap = new Map((cfRows ?? []).map((r: any) => [r.field_name, r.id]));
          const cfValues: Array<{ field_name: string; value: string | null }> = [
            { field_name: "Free Trial Started", value: trialStartedIso },
            { field_name: "Trial Start", value: trialStartedIso },
            { field_name: "Trial Ends", value: trialEndsIso },
            { field_name: "Subscription Details", value: subscriptionDetails },
          ];

          for (const { field_name, value } of cfValues) {
            const fid = cfMap.get(field_name);
            if (fid && value != null) {
              await supabase
                .from("custom_field_values")
                .upsert(
                  { custom_field_id: fid, entity_id: clientId, value },
                  { onConflict: "custom_field_id,entity_id" }
                );
            }
          }

          // Add "Free Trial Active" tag
          const { data: tag } = await supabase
            .from("tags")
            .select("id")
            .eq("org_id", EVENTQUO_ORG_ID)
            .eq("name", "Free Trial Active")
            .maybeSingle();

          if (tag?.id) {
            await supabase
              .from("contact_tags")
              .insert({ client_id: clientId, tag_id: tag.id })
              .then(() => null, () => null); // ignore duplicate errors
          }
        }
      }
    } catch (crmErr) {
      console.error("[setup-account] EventQuo CRM sync failed:", crmErr);
    }

    // --- STEP 3: Link any existing client records as additional roles ---
    const { data: clientMatches } = await supabase
      .from("clients")
      .select("id")
      .eq("email", user.email);

    if (clientMatches && clientMatches.length > 0) {
      for (const c of clientMatches) {
        await supabase.from("clients").update({ user_id: user.id }).eq("id", c.id);
      }
      // Add client role (no org_id — cross-org role)
      const { data: existingClientRole } = await supabase
        .from("user_roles")
        .select("id")
        .eq("user_id", user.id)
        .eq("role", "client")
        .maybeSingle();
      if (!existingClientRole) {
        await supabase.from("user_roles").insert({
          user_id: user.id,
          role: "client",
        });
      }
    }

    // --- STEP 4: Link any existing vendor records as additional roles ---
    const { data: vendorMatches } = await supabase
      .from("vendors")
      .select("id")
      .eq("email", user.email)
      .is("user_id", null);

    if (vendorMatches && vendorMatches.length > 0) {
      for (const v of vendorMatches) {
        await supabase.from("vendors").update({ user_id: user.id }).eq("id", v.id);
      }
      const { data: existingVendorRole } = await supabase
        .from("user_roles")
        .select("id")
        .eq("user_id", user.id)
        .eq("role", "vendor")
        .maybeSingle();
      if (!existingVendorRole) {
        await supabase.from("user_roles").insert({
          user_id: user.id,
          role: "vendor",
        });
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        org_id: org.id,
        beta_tester: !!betaTester,
        additional_roles: {
          client: (clientMatches && clientMatches.length > 0) || false,
          vendor: (vendorMatches && vendorMatches.length > 0) || false,
        },
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("[setup-account] unhandled error:", err);
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
