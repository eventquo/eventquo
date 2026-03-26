import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function escapeHtml(str: string | null | undefined): string {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function formatTime(t: string | null): string {
  if (!t) return "";
  const [h, m] = t.split(":");
  const hour = parseInt(h, 10);
  const ampm = hour >= 12 ? "PM" : "AM";
  const h12 = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  return `${h12}:${m} ${ampm}`;
}

function formatDate(d: string): string {
  const date = new Date(d + "T00:00:00");
  return date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { tripId, vendorId } = await req.json();
    const filterByVendor = vendorId || null;
    if (!tripId) throw new Error("tripId is required");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) throw new Error("Not authenticated");

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await userClient.auth.getUser(token);
    if (userError || !user) throw new Error("Not authenticated");

    const userId = user.id;

    const serviceClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

    // Auth check
    const { data: roleRows } = await serviceClient
      .from("user_roles").select("role").eq("user_id", userId);
    const roles = (roleRows || []).map((r: any) => r.role);
    const isAdmin = roles.includes("admin") || roles.includes("super_admin");

    // Fetch trip
    const { data: trip } = await serviceClient
      .from("trips")
      .select("*, clients(first_name, last_name)")
      .eq("id", tripId)
      .maybeSingle();
    if (!trip) throw new Error("Trip not found");

    if (!isAdmin) {
      const { data: clientRecord } = await serviceClient
        .from("clients").select("id").eq("user_id", userId).maybeSingle();
      if (!clientRecord || clientRecord.id !== trip.client_id) throw new Error("Access denied");
    }

    // Fetch org branding
    let org: any = null;
    if (trip.org_id) {
      const { data } = await serviceClient
        .from("organizations")
        .select("name, header_image_url, footer_image_url, brand_color, contact_email, contact_phone, tagline, logo_url")
        .eq("id", trip.org_id)
        .maybeSingle();
      org = data;
    }

    // Fetch itinerary blocks + events
    const { data: blocks } = await serviceClient
      .from("itinerary_blocks")
      .select("*, block_events(*, vendors(name))")
      .eq("trip_id", tripId)
      .order("item_date")
      .order("sort_order");

    // Filter and enrich blocks
    const enrichedBlocks = (blocks || []).map((b: any) => {
      let evts = (b.block_events || []).sort((a: any, b2: any) => (a.sort_order ?? 0) - (b2.sort_order ?? 0));
      if (filterByVendor) {
        evts = evts.filter((e: any) => e.vendor_id === filterByVendor);
      }
      return { ...b, block_events: evts };
    }).filter((b: any) => !filterByVendor || b.block_events.length > 0);

    // Get vendor name for title if filtering
    let vendorFilterName = "";
    if (filterByVendor) {
      const { data: vd } = await serviceClient.from("vendors").select("name").eq("id", filterByVendor).maybeSingle();
      vendorFilterName = vd?.name || "";
    }

    // Group blocks by date
    const grouped: Record<string, any[]> = {};
    for (const block of enrichedBlocks) {
      const key = block.item_date || "Unscheduled";
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(block);
    }

    const clientName = trip.clients ? `${trip.clients.first_name} ${trip.clients.last_name}` : "Guest";
    const brandColor = org?.brand_color || "#c9a96e";
    const companyName = org?.name || "EventQuo";

    // Build header HTML
    let headerHtml = "";
    if (org?.header_image_url) {
      headerHtml = `<div style="text-align:center;margin-bottom:24px;"><img src="${escapeHtml(org.header_image_url)}" style="max-width:100%;max-height:120px;object-fit:contain;" alt="Header" /></div>`;
    } else {
      headerHtml = `<div style="text-align:center;margin-bottom:24px;padding:20px 0;">
        <h1 style="font-size:28px;font-weight:700;color:#2E3D4F;margin:0;">${escapeHtml(companyName)}</h1>
        ${org?.tagline ? `<p style="color:#888;font-size:13px;margin:6px 0 0;">${escapeHtml(org.tagline)}</p>` : ""}
      </div>`;
    }

    // Build footer HTML
    let footerHtml = "";
    if (org?.footer_image_url) {
      footerHtml = `<div style="text-align:center;margin-top:32px;padding-top:16px;border-top:1px solid #eee;"><img src="${escapeHtml(org.footer_image_url)}" style="max-width:100%;max-height:100px;object-fit:contain;" alt="Footer" /></div>`;
    } else {
      const parts: string[] = [];
      if (org?.contact_email) parts.push(escapeHtml(org.contact_email));
      if (org?.contact_phone) parts.push(escapeHtml(org.contact_phone));
      footerHtml = `<div style="text-align:center;margin-top:32px;padding-top:16px;border-top:1px solid #eee;">
        <p style="font-size:13px;color:#888;margin:0;">${escapeHtml(companyName)}${parts.length ? " | " + parts.join(" | ") : ""}</p>
        ${org?.tagline ? `<p style="font-size:12px;color:#aaa;margin:4px 0 0;font-style:italic;">${escapeHtml(org.tagline)}</p>` : ""}
      </div>`;
    }

    // Build trip info
    const tripDates = trip.start_date
      ? `${formatDate(trip.start_date)}${trip.end_date ? " — " + formatDate(trip.end_date) : ""}`
      : "Dates TBD";

    // Build itinerary tables
    let itineraryHtml = "";
    const sortedDates = Object.keys(grouped).sort();

    for (const dateKey of sortedDates) {
      const dateLabel = dateKey === "Unscheduled" ? "Unscheduled" : formatDate(dateKey);
      const dayBlocks = grouped[dateKey];

      itineraryHtml += `<h2 style="font-size:16px;color:${brandColor};margin:24px 0 8px;border-bottom:2px solid ${brandColor};padding-bottom:4px;">${escapeHtml(dateLabel)}</h2>`;

      for (const block of dayBlocks) {
        const timeRange = block.start_time
          ? `${formatTime(block.start_time)}${block.end_time ? " – " + formatTime(block.end_time) : ""}`
          : "";
        const locationName = block.location_name || "";

        itineraryHtml += `<h3 style="font-size:14px;color:#2E3D4F;margin:16px 0 4px;">
          ${escapeHtml(block.title)}${timeRange ? ` <span style="color:#888;font-weight:400;font-size:12px;">(${escapeHtml(timeRange)})</span>` : ""}
          ${locationName ? `<span style="color:#888;font-weight:400;font-size:12px;"> @ ${escapeHtml(locationName)}</span>` : ""}
        </h3>`;

        if (block.block_events.length > 0) {
          itineraryHtml += `<table style="width:100%;border-collapse:collapse;margin-bottom:12px;font-size:12px;">
            <thead>
              <tr style="background:${brandColor}22;">
                <th style="text-align:left;padding:6px 8px;border:1px solid #ddd;color:#2E3D4F;">Activity</th>
                <th style="text-align:left;padding:6px 8px;border:1px solid #ddd;color:#2E3D4F;width:80px;">Time</th>
                <th style="text-align:left;padding:6px 8px;border:1px solid #ddd;color:#2E3D4F;">Vendor</th>
                <th style="text-align:left;padding:6px 8px;border:1px solid #ddd;color:#2E3D4F;">Details</th>
                <th style="text-align:left;padding:6px 8px;border:1px solid #ddd;color:#2E3D4F;width:100px;">Confirmation</th>
              </tr>
            </thead>
            <tbody>`;

          for (const evt of block.block_events) {
            itineraryHtml += `<tr>
              <td style="padding:6px 8px;border:1px solid #eee;">${escapeHtml(evt.title)}</td>
              <td style="padding:6px 8px;border:1px solid #eee;">${evt.start_time ? formatTime(evt.start_time) : ""}</td>
              <td style="padding:6px 8px;border:1px solid #eee;">${escapeHtml(evt.vendors?.name)}</td>
              <td style="padding:6px 8px;border:1px solid #eee;">${escapeHtml(evt.description)}</td>
              <td style="padding:6px 8px;border:1px solid #eee;">${escapeHtml(evt.confirmation_number)}</td>
            </tr>`;
          }

          itineraryHtml += `</tbody></table>`;
        }
      }
    }

    if (!sortedDates.length) {
      itineraryHtml = `<p style="color:#888;text-align:center;padding:40px 0;">No itinerary items yet.</p>`;
    }

    // Assemble full HTML
    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(trip.name)} - Itinerary</title>
  <style>
    @page { size: letter; margin: 0.75in; }
    body { font-family: 'Segoe UI', Arial, Helvetica, sans-serif; color: #333; margin: 0; padding: 40px; max-width: 800px; margin: 0 auto; }
    * { box-sizing: border-box; }
  </style>
</head>
<body>
  ${headerHtml}
  <div style="text-align:center;margin-bottom:24px;">
    <h1 style="font-size:22px;color:#2E3D4F;margin:0 0 4px;">${escapeHtml(trip.name)}${vendorFilterName ? ` — ${escapeHtml(vendorFilterName)}` : ""}</h1>
    <p style="color:#666;font-size:14px;margin:0;">${vendorFilterName ? `Itinerary for ${escapeHtml(vendorFilterName)}` : `Prepared for ${escapeHtml(clientName)}`}</p>
    ${trip.destination ? `<p style="color:#888;font-size:13px;margin:4px 0 0;">${escapeHtml(trip.destination)}</p>` : ""}
    <p style="color:#888;font-size:13px;margin:4px 0 0;">${escapeHtml(tripDates)}</p>
  </div>
  ${itineraryHtml}
  ${footerHtml}
</body>
</html>`;

    return new Response(JSON.stringify({ html }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("PDF generation error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
