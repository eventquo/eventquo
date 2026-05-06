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

// Allow a small subset of safe HTML tags for rich-text descriptions
function sanitizeRichHtml(html: string | null | undefined): string {
  if (!html) return "";
  // Strip script/style tags + on* attributes + javascript: URLs
  return String(html)
    .replace(/<\s*(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s(href|src)\s*=\s*("javascript:[^"]*"|'javascript:[^']*')/gi, "");
}

function statusPill(s: string | null | undefined): string {
  const map: Record<string, { label: string; color: string; bg: string }> = {
    confirmed: { label: "Confirmed", color: "#15803d", bg: "#dcfce7" },
    pending: { label: "Pending", color: "#b45309", bg: "#fef3c7" },
    drafting: { label: "Drafting", color: "#475569", bg: "#e2e8f0" },
  };
  const meta = map[s || "drafting"] || map.drafting;
  return `<span class="status-pill" style="background:${meta.bg};color:${meta.color}">${meta.label}</span>`;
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

function formatShortDate(d: string): string {
  const date = new Date(d + "T00:00:00");
  return date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" });
}

function validateCssColor(c: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : "#c9a96e";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { tripId, vendorId, includeItinerary = true, includeVendorList = false, attachmentMode = "link", audience = "admin", hideInternalNotes = true, designId = null } = await req.json();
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
    const { data: roleRows } = await serviceClient.from("user_roles").select("role").eq("user_id", userId);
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

    // Load itinerary design (explicit, or org default)
    let design: any = null;
    if (designId) {
      const { data } = await serviceClient.from("itinerary_designs").select("*").eq("id", designId).maybeSingle();
      design = data;
    } else if (trip.org_id) {
      const { data } = await serviceClient.from("itinerary_designs").select("*").eq("org_id", trip.org_id).eq("is_default", true).maybeSingle();
      design = data;
    }
    const designCanvas: any = design?.canvas || null;
    // Support both v1 (pages[].blocks[]) and v2 (template.elements[]) canvas formats
    const designBlockTypes: Set<string> | null = designCanvas?.template?.elements
      ? new Set((designCanvas.template.elements as any[]).map((e: any) => e.type))
      : designCanvas?.pages
      ? new Set(designCanvas.pages.flatMap((p: any) => (p.blocks || []).map((b: any) => b.type)))
      : null;
    const designSettings = designCanvas?.settings || {};
    const useDesign = !!designBlockTypes;
    // Override section toggles when a design is supplied
    const showItineraryList = useDesign ? designBlockTypes!.has("itinerary_list") && includeItinerary : includeItinerary;
    const showVendorList = useDesign ? (designBlockTypes!.has("contacts_vendors") || includeVendorList) : includeVendorList;
    const showInternalBlock = useDesign ? designBlockTypes!.has("internal_notes") && !hideInternalNotes : !hideInternalNotes;
    const showSunsetBlock = useDesign ? designBlockTypes!.has("sunset_time") : false;
    const showPlannerDetails = useDesign ? designBlockTypes!.has("planner_details") : true;
    const showPageNumbers = useDesign ? designBlockTypes!.has("page_numbers") : false;
    const designTimeFormat = (designSettings.timeFormat as string) || "12h";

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

    // Fetch vendor assignments from junction table
    const allBlockEvents = (blocks || []).flatMap((b: any) => b.block_events || []);
    const allEventIds = allBlockEvents.map((e: any) => e.id);
    let eventVendorMap: Record<string, string[]> = {};
    if (allEventIds.length > 0) {
      const { data: bevData } = await serviceClient
        .from("block_event_vendors")
        .select("block_event_id, vendor_id, vendors(name)")
        .in("block_event_id", allEventIds);
      for (const row of (bevData || []) as any[]) {
        if (!eventVendorMap[row.block_event_id]) eventVendorMap[row.block_event_id] = [];
        eventVendorMap[row.block_event_id].push(row.vendor_id);
      }
    }

    // Build a vendor name lookup from junction data
    let vendorNameMap: Record<string, string> = {};
    if (allEventIds.length > 0) {
      const { data: bevNames } = await serviceClient
        .from("block_event_vendors")
        .select("vendor_id, vendors(name)")
        .in("block_event_id", allEventIds);
      for (const row of (bevNames || []) as any[]) {
        if (row.vendors?.name) vendorNameMap[row.vendor_id] = row.vendors.name;
      }
    }

    // Filter and enrich blocks (apply audience filters)
    const enrichedBlocks = (blocks || []).map((b: any) => {
      let evts = (b.block_events || []).sort((a: any, b2: any) => (a.sort_order ?? 0) - (b2.sort_order ?? 0));
      if (filterByVendor || audience === "vendor") {
        const vid = filterByVendor;
        evts = evts.filter((e: any) => {
          if (!vid) return true;
          const assignedVendors = eventVendorMap[e.id] || [];
          return assignedVendors.includes(vid);
        });
      }
      if (audience === "client") {
        evts = evts.filter((e: any) => e.client_visible !== false);
      }
      return { ...b, block_events: evts };
    }).filter((b: any) => {
      if (audience === "client" && b.client_visible === false) return false;
      if (filterByVendor) return b.block_events.length > 0;
      return true;
    });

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
    const brandColor = validateCssColor(org?.brand_color || "#c9a96e");
    const companyName = org?.name || "EventQuo";

    // Build header HTML
    let headerHtml = "";
    if (org?.header_image_url) {
      const headerUrl = /^https:\/\//.test(org.header_image_url) ? escapeHtml(org.header_image_url) : "";
      if (headerUrl) {
        headerHtml = `<div class="header-img"><img src="${headerUrl}" alt="Header" /></div>`;
      }
    }
    if (!headerHtml) {
      headerHtml = `<div class="header-text">
        ${org?.logo_url && /^https:\/\//.test(org.logo_url) ? `<img src="${escapeHtml(org.logo_url)}" class="logo" alt="Logo" />` : ""}
        <h1 class="company-name">${escapeHtml(companyName)}</h1>
        ${org?.tagline ? `<p class="tagline">${escapeHtml(org.tagline)}</p>` : ""}
      </div>`;
    }

    // Build footer HTML
    let footerHtml = "";
    if (org?.footer_image_url && /^https:\/\//.test(org.footer_image_url)) {
      footerHtml = `<div class="footer-img"><img src="${escapeHtml(org.footer_image_url)}" alt="Footer" /></div>`;
    } else {
      const parts: string[] = [];
      if (org?.contact_email) parts.push(escapeHtml(org.contact_email));
      if (org?.contact_phone) parts.push(escapeHtml(org.contact_phone));
      footerHtml = `<div class="footer">
        <p>${escapeHtml(companyName)}${parts.length ? " &nbsp;·&nbsp; " + parts.join(" &nbsp;·&nbsp; ") : ""}</p>
        ${org?.tagline ? `<p class="footer-tagline">${escapeHtml(org.tagline)}</p>` : ""}
      </div>`;
    }

    // Trip dates
    const tripDates = trip.start_date
      ? `${formatShortDate(trip.start_date)}${trip.end_date ? " — " + formatShortDate(trip.end_date) : ""}`
      : "Dates TBD";

    // Build itinerary rows - modern two-column layout
    let itineraryHtml = "";
    const sortedDates = Object.keys(grouped).sort();

    for (const dateKey of sortedDates) {
      const dayBlocks = grouped[dateKey];

      // Skip date groups that only contain empty default blocks
      const hasContent = dayBlocks.some((b: any) =>
        (b.title !== "__default__" && b.title) || (b.block_events && b.block_events.length > 0)
      );
      if (!hasContent) continue;

      // Only show date header if there's a real date (skip "Unscheduled" if all events have times)
      const dateLabel = dateKey === "Unscheduled" ? null : formatShortDate(dateKey);
      if (dateLabel) {
        itineraryHtml += `<div class="date-header"><span>${escapeHtml(dateLabel)}</span></div>`;
      }

      for (const block of dayBlocks) {
        const isDefault = block.title === "__default__";

        // Only render the block header row if it's NOT the __default__ internal block
        if (!isDefault) {
          const blockStartTime = block.start_time ? formatTime(block.start_time) : "";
          const blockEndTime = block.end_time ? formatTime(block.end_time) : "";
          const locationName = block.location_name || "";

          itineraryHtml += `<div class="timeline-row block-row">
            <div class="time-col">
              <span class="time-start">${escapeHtml(blockStartTime)}</span>
              ${blockEndTime ? `<span class="time-end">${escapeHtml(blockEndTime)}</span>` : ""}
            </div>
            <div class="content-col">
              <div class="block-title">${escapeHtml(block.title)}</div>
              ${locationName ? `<span class="location-pill">📍 ${escapeHtml(locationName)}</span>` : ""}
            </div>
          </div>`;
        }

        // Render each event within the block
        for (const evt of block.block_events) {
          const evtTime = evt.start_time ? formatTime(evt.start_time) : "";
          // Get vendor names from junction table
          const assignedVendorIds = eventVendorMap[evt.id] || [];
          const vendorNames = assignedVendorIds.map((vid: string) => vendorNameMap[vid]).filter(Boolean);
          // Fallback to legacy vendor_id
          if (vendorNames.length === 0 && evt.vendors?.name) vendorNames.push(evt.vendors.name);
          const description = evt.description || "";
          const confirmation = evt.confirmation_number || "";
          const fileName = evt.file_name || "";
          const fileUrl = evt.file_url || "";

          const vendorPillsHtml = vendorNames.map((vn: string) => `<span class="vendor-pill">${escapeHtml(vn)}</span>`).join(" ");

          itineraryHtml += `<div class="timeline-row event-row">
            <div class="time-col">
              <span class="time-start">${escapeHtml(evtTime)}</span>
            </div>
            <div class="content-col">
              <div class="event-title">${escapeHtml(evt.title)} ${audience === "admin" ? statusPill(evt.status) : ""}</div>
              ${vendorPillsHtml}
              ${confirmation ? `<span class="conf-pill">Conf# ${escapeHtml(confirmation)}</span>` : ""}
              ${description ? `<div class="event-details">${sanitizeRichHtml(description)}</div>` : ""}
              ${audience === "admin" && evt.cost ? `<div class="event-cost">$${Number(evt.cost).toFixed(2)}</div>` : ""}
              ${audience === "admin" && !hideInternalNotes && evt.internal_notes ? `<div class="internal-note">📝 ${escapeHtml(evt.internal_notes)}</div>` : ""}
              ${audience === "admin" && !hideInternalNotes && evt.notes ? `<div class="internal-note">${escapeHtml(evt.notes)}</div>` : ""}
              ${fileName && fileUrl && /^https:\/\//.test(fileUrl) ? (
                attachmentMode === "image" && /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(fileName)
                  ? `<div class="attachment-image"><img src="${escapeHtml(fileUrl)}" alt="${escapeHtml(fileName)}" /></div>`
                  : `<div class="attachment"><span class="attach-icon">📎</span> <a href="${escapeHtml(fileUrl)}" class="attach-link">${escapeHtml(fileName)}</a></div>`
              ) : ""}
              <div class="divider"></div>
            </div>
          </div>`;
        }
      }
    }

    // Conditionally include itinerary
    if (!showItineraryList) {
      itineraryHtml = "";
    } else if (!sortedDates.length) {
      itineraryHtml = `<p class="empty-msg">No itinerary items yet.</p>`;
    }

    // Build vendor list HTML if requested
    let vendorListHtml = "";
    if (showVendorList) {
      const allVendorIds = new Set<string>();

      // Pull vendors assigned directly to itinerary events
      for (const ids of Object.values(eventVendorMap)) {
        for (const vid of ids) allVendorIds.add(vid);
      }

      // Also support legacy event vendor_id rows
      for (const evt of allBlockEvents) {
        if (evt.vendor_id) allVendorIds.add(evt.vendor_id);
      }

      // And include vendors assigned at the trip level so the PDF matches the Event Vendors section
      const { data: tripVendorRows } = await serviceClient
        .from("trip_vendors")
        .select("vendor_id")
        .eq("trip_id", tripId);

      for (const row of (tripVendorRows || []) as Array<{ vendor_id: string | null }>) {
        if (row.vendor_id) allVendorIds.add(row.vendor_id);
      }

      if (filterByVendor) {
        for (const vendorId of Array.from(allVendorIds)) {
          if (vendorId !== filterByVendor) allVendorIds.delete(vendorId);
        }
      }

      vendorListHtml += `<div class="vendor-list-section">`;
      vendorListHtml += `<div class="vendor-list-header"><span>Vendor List</span></div>`;

      if (allVendorIds.size > 0) {
        const { data: vendorRows, error: vendorError } = await serviceClient
          .from("vendors")
          .select("id, name, category, email, phone, website, instagram, facebook, x_handle, linkedin, tiktok")
          .in("id", Array.from(allVendorIds));

        if (vendorRows && vendorRows.length > 0) {
          // Sort by category then name
          vendorRows.sort((a: any, b: any) => {
            const catA = (a.category || "").toLowerCase();
            const catB = (b.category || "").toLowerCase();
            if (catA !== catB) return catA.localeCompare(catB);
            return (a.name || "").localeCompare(b.name || "");
          });

          vendorListHtml += `<table class="vendor-table"><thead><tr>
            <th>Vendor</th><th>Category</th><th>Contact</th><th>Phone / Email</th><th>Socials</th>
          </tr></thead><tbody>`;

          for (const v of vendorRows as any[]) {
            const contactParts: string[] = [];
            if (v.phone) contactParts.push(escapeHtml(v.phone));
            if (v.email) contactParts.push(escapeHtml(v.email));
            const socialParts: string[] = [];
            if (v.instagram) {
              const handle = v.instagram.replace(/^@/, "");
              socialParts.push(`<a href="https://instagram.com/${escapeHtml(handle)}" style="color:${brandColor};text-decoration:none;">@${escapeHtml(handle)}</a>`);
            }
            if (v.facebook) {
              const fbDisplay = v.facebook.replace(/^https?:\/\/(www\.)?facebook\.com\/?/, "").replace(/\/$/, "") || v.facebook;
              socialParts.push(`<a href="${v.facebook.startsWith("http") ? escapeHtml(v.facebook) : "https://facebook.com/" + escapeHtml(v.facebook)}" style="color:${brandColor};text-decoration:none;">FB: ${escapeHtml(fbDisplay)}</a>`);
            }
            if (v.x_handle) {
              const xHandle = v.x_handle.replace(/^@/, "");
              socialParts.push(`<a href="https://x.com/${escapeHtml(xHandle)}" style="color:${brandColor};text-decoration:none;">@${escapeHtml(xHandle)}</a>`);
            }
            if (v.linkedin) {
              const liDisplay = v.linkedin.replace(/^https?:\/\/(www\.)?linkedin\.com\/in\/?/, "").replace(/\/$/, "") || v.linkedin;
              socialParts.push(`<a href="${v.linkedin.startsWith("http") ? escapeHtml(v.linkedin) : "https://linkedin.com/in/" + escapeHtml(v.linkedin)}" style="color:${brandColor};text-decoration:none;">LI: ${escapeHtml(liDisplay)}</a>`);
            }
            if (v.tiktok) {
              const ttHandle = v.tiktok.replace(/^@/, "");
              socialParts.push(`<a href="https://tiktok.com/@${escapeHtml(ttHandle)}" style="color:${brandColor};text-decoration:none;">@${escapeHtml(ttHandle)}</a>`);
            }
            if (v.website) socialParts.push(`<a href="${v.website.startsWith("http") ? escapeHtml(v.website) : "https://" + escapeHtml(v.website)}" style="color:${brandColor};text-decoration:none;">${escapeHtml(v.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</a>`);
            vendorListHtml += `<tr>
              <td class="vendor-name-cell">${escapeHtml(v.name)}</td>
              <td>${escapeHtml(v.category || "—")}</td>
              <td>—</td>
              <td class="vendor-contact-cell">${contactParts.join("<br/>") || "—"}</td>
              <td style="font-size:10px;">${socialParts.join(" · ") || "—"}</td>
            </tr>`;
          }

          vendorListHtml += `</tbody></table>`;
        } else {
          vendorListHtml += `<p class="empty-msg">No vendor details were available for this event.</p>`;
        }
      } else {
        vendorListHtml += `<p class="empty-msg">No vendors assigned yet.</p>`;
      }

      vendorListHtml += `</div>`;
    }

    // Assemble full HTML with modern styling
    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(trip.name)} - Itinerary</title>
  ${org?.logo_url && /^https:\/\//.test(org.logo_url) ? `<link rel="icon" href="${escapeHtml(org.logo_url)}" type="image/x-icon">` : `<link rel="icon" href="data:," />`}
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
    @page { size: letter; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      color: #1a1a2e;
      max-width: 100%;
      margin: 0;
      padding: 0;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    .page-content {
      flex: 1;
      max-width: 780px;
      margin: 0 auto;
      padding: 0 40px 36px;
      width: 100%;
    }

    /* Header */
    .header-img { width: 100%; margin-bottom: 0; }
    .header-img img { width: 100%; height: auto; display: block; object-fit: cover; }
    .header-text { text-align: center; margin-bottom: 28px; padding: 24px 40px 16px; }
    .logo { max-height: 48px; object-fit: contain; margin-bottom: 8px; }
    .company-name { font-size: 24px; font-weight: 700; color: #1a1a2e; letter-spacing: -0.5px; }
    .tagline { color: #888; font-size: 12px; margin-top: 4px; font-weight: 300; letter-spacing: 0.5px; text-transform: uppercase; }

    /* Title block */
    .title-block { text-align: center; margin-bottom: 32px; padding-bottom: 20px; border-bottom: 2px solid ${brandColor}; }
    .trip-name { font-size: 20px; font-weight: 700; color: #1a1a2e; margin-bottom: 4px; letter-spacing: -0.3px; }
    .trip-subtitle { font-size: 13px; color: #666; font-weight: 400; }
    .trip-meta { font-size: 12px; color: #999; margin-top: 4px; font-weight: 300; }

    /* Date header */
    .date-header {
      margin: 28px 0 12px;
      padding: 8px 16px;
      background: ${brandColor};
      border-radius: 6px;
      display: inline-block;
    }
    .date-header span {
      font-size: 13px;
      font-weight: 600;
      color: #fff;
      letter-spacing: 0.3px;
      text-transform: uppercase;
    }

    /* Timeline rows */
    .timeline-row {
      display: flex;
      align-items: flex-start;
      min-height: 36px;
    }
    .time-col {
      width: 100px;
      min-width: 100px;
      padding: 10px 16px 10px 0;
      text-align: right;
      border-right: 2px solid #e8e8ee;
      position: relative;
    }
    .time-col::after {
      content: '';
      position: absolute;
      right: -5px;
      top: 16px;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: ${brandColor};
    }
    .block-row .time-col::after {
      width: 10px;
      height: 10px;
      right: -6px;
      top: 14px;
      border: 2px solid ${brandColor};
      background: #fff;
    }
    .time-start { display: block; font-size: 13px; font-weight: 600; color: #1a1a2e; }
    .time-end { display: block; font-size: 11px; font-weight: 400; color: #999; }

    .content-col {
      flex: 1;
      padding: 8px 0 8px 20px;
    }

    /* Block title (time block header) */
    .block-title {
      font-size: 15px;
      font-weight: 700;
      color: #1a1a2e;
      margin-bottom: 4px;
      letter-spacing: -0.2px;
    }
    .location-pill {
      display: inline-block;
      font-size: 11px;
      color: #666;
      background: #f0f0f5;
      padding: 2px 10px;
      border-radius: 12px;
      font-weight: 500;
    }

    /* Event rows */
    .event-title {
      font-size: 14px;
      font-weight: 600;
      color: #2d2d44;
      margin-bottom: 5px;
    }
    .vendor-pill {
      display: inline-block;
      font-size: 11px;
      font-weight: 500;
      color: ${brandColor};
      background: ${brandColor}15;
      border: 1px solid ${brandColor}40;
      padding: 2px 10px;
      border-radius: 12px;
      margin-right: 6px;
      margin-bottom: 4px;
    }
    .conf-pill {
      display: inline-block;
      font-size: 10px;
      font-weight: 500;
      color: #888;
      background: #f5f5f8;
      border: 1px solid #e0e0e8;
      padding: 2px 8px;
      border-radius: 10px;
      margin-bottom: 4px;
    }
    .event-details {
      font-size: 11px;
      color: #555;
      line-height: 1.6;
      margin: 6px 0 0;
      font-weight: 400;
    }
    .event-details p { margin: 2px 0; }
    .event-details a { color: ${brandColor}; text-decoration: underline; }
    .event-details strong { font-weight: 600; }
    .status-pill { display:inline-block; font-size:9px; font-weight:600; padding:1px 6px; border-radius:8px; margin-left:6px; vertical-align:middle; }
    .event-cost { font-size: 10px; color: #555; margin-top: 4px; font-weight: 500; }
    .internal-note { font-size: 10px; color: #92400e; background: #fef3c7; padding: 4px 8px; border-radius: 4px; margin-top: 4px; border-left: 2px solid #d97706; }
    .attachment {
      margin-top: 6px;
      font-size: 11px;
    }
    .attach-icon { font-size: 12px; }
    .attach-link { color: ${brandColor}; text-decoration: none; font-weight: 500; }
    .attach-link:hover { text-decoration: underline; }
    .attachment-image {
      margin-top: 8px;
    }
    .attachment-image img {
      max-width: 100%;
      max-height: 300px;
      border-radius: 6px;
      border: 1px solid #e8e8ee;
      object-fit: contain;
    }

    .divider {
      height: 1px;
      background: #ececf0;
      margin: 10px 0 2px;
    }
    /* Hide divider on last event before next block */
    .timeline-row:last-child .divider,
    .block-row + .block-row .divider { display: none; }

    /* Footer */
    .footer { text-align: center; padding: 16px 40px; border-top: 1px solid #e8e8ee; margin-top: auto; }
    .footer p { font-size: 11px; color: #999; font-weight: 400; }
    .footer-tagline { font-style: italic; margin-top: 2px; font-size: 10px !important; color: #bbb !important; }
    .footer-img { width: 100%; margin-top: auto; }
    .footer-img img { width: 100%; height: auto; display: block; object-fit: cover; }

    .empty-msg { color: #999; text-align: center; padding: 60px 0; font-size: 13px; }

    /* Vendor list table */
    .vendor-list-section { margin-top: 36px; }
    .vendor-list-header {
      margin: 28px 0 12px;
      padding: 8px 16px;
      background: ${brandColor};
      border-radius: 6px;
      display: inline-block;
    }
    .vendor-list-header span {
      font-size: 13px;
      font-weight: 600;
      color: #fff;
      letter-spacing: 0.3px;
      text-transform: uppercase;
    }
    .vendor-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
      font-size: 12px;
    }
    .vendor-table th {
      text-align: left;
      padding: 8px 10px;
      border-bottom: 2px solid ${brandColor};
      font-weight: 600;
      color: #1a1a2e;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }
    .vendor-table td {
      padding: 8px 10px;
      border-bottom: 1px solid #ececf0;
      vertical-align: top;
      color: #444;
    }
    .vendor-name-cell { font-weight: 600; color: #1a1a2e; }
    .vendor-contact-cell { font-size: 11px; word-break: break-all; }

    @media print {
      body { padding: 0; }
      .date-header { break-after: avoid; }
      .timeline-row { break-inside: avoid; }
    }
  </style>
</head>
<body>
  ${headerHtml}
  <div class="page-content">
  <div class="title-block">
    <div class="trip-name">${escapeHtml(trip.name)}${vendorFilterName ? ` — ${escapeHtml(vendorFilterName)}` : ""}</div>
    <div class="trip-subtitle">${vendorFilterName ? `Itinerary for ${escapeHtml(vendorFilterName)}` : `Prepared for ${escapeHtml(clientName)}`}</div>
    ${trip.destination ? `<div class="trip-meta">${escapeHtml(trip.destination)}</div>` : ""}
    <div class="trip-meta">${escapeHtml(tripDates)}</div>
    ${showSunsetBlock && (trip as any).sunset_time ? `<div class="trip-meta">☀ Sunset · ${escapeHtml((trip as any).sunset_time)}</div>` : ""}
  </div>
  ${itineraryHtml}
  ${vendorListHtml}
  ${showPlannerDetails && org ? `<div class="footer" style="margin-top:24px"><p>${escapeHtml(org.name || "")}${org.contact_email ? " · " + escapeHtml(org.contact_email) : ""}${org.contact_phone ? " · " + escapeHtml(org.contact_phone) : ""}</p></div>` : ""}
  ${showPageNumbers ? `<div class="footer" style="text-align:center;font-size:10px;color:#888">Page 1</div>` : ""}
  </div>
  ${footerHtml}
</body>
</html>`;

    return new Response(JSON.stringify({ html }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown PDF generation error";
    console.error("PDF generation error:", message);
    return new Response(JSON.stringify({ error: message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
