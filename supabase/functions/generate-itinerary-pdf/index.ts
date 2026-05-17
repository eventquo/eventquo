import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function escapeHtml(str: string | null | undefined): string {
  if (str === null || str === undefined) return "";
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function sanitizeRichHtml(html: string | null | undefined): string {
  if (!html) return "";
  return String(html)
    .replace(/<\s*(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s(href|src)\s*=\s*("javascript:[^"]*"|'javascript:[^']*')/gi, "");
}

function safeColor(c: string | undefined | null, fb = "#131919"): string {
  return typeof c === "string" && /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : fb;
}

function formatTime(t: string | null, fmt: "12h" | "24h" = "12h"): string {
  if (!t) return "";
  const [h, m] = t.split(":");
  const hour = parseInt(h, 10);
  if (fmt === "24h") return `${String(hour).padStart(2, "0")}:${m}`;
  const ampm = hour >= 12 ? "PM" : "AM";
  const h12 = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  return `${h12}:${m} ${ampm}`;
}

function formatShortDate(d: string): string {
  const date = new Date(d + "T00:00:00");
  return date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" });
}

function formatLongDate(d: string): string {
  const date = new Date(d + "T00:00:00");
  return date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

function statusPill(s: string | null | undefined): string {
  const map: Record<string, { label: string; color: string; bg: string }> = {
    confirmed: { label: "Confirmed", color: "#15803d", bg: "#dcfce7" },
    pending: { label: "Pending", color: "#b45309", bg: "#fef3c7" },
    drafting: { label: "Drafting", color: "#475569", bg: "#e2e8f0" },
  };
  const meta = map[s || "drafting"] || map.drafting;
  return `<span style="display:inline-block;font-size:9px;font-weight:600;padding:1px 6px;border-radius:8px;margin-left:6px;vertical-align:middle;background:${meta.bg};color:${meta.color}">${meta.label}</span>`;
}

function boxStyle(p: any, extra = ""): string {
  const parts: string[] = [];
  if (p.bgColor && p.bgColor !== "transparent") parts.push(`background:${p.bgColor}`);
  if (p.borderColor && p.borderColor !== "transparent" && (p.borderWidth ?? 0) > 0) {
    parts.push(`border:${p.borderWidth}px solid ${p.borderColor}`);
  }
  if (p.borderRadius) parts.push(`border-radius:${p.borderRadius}px`);
  if (p.paddingTop || p.paddingRight || p.paddingBottom || p.paddingLeft) {
    parts.push(`padding:${p.paddingTop || 0}px ${p.paddingRight || 0}px ${p.paddingBottom || 0}px ${p.paddingLeft || 0}px`);
  }
  if (p.opacity !== undefined && p.opacity !== 1) parts.push(`opacity:${p.opacity}`);
  if (p.shadow && p.shadow !== "none") {
    const sh = p.shadow === "sm" ? "0 1px 2px rgba(0,0,0,.08)" : p.shadow === "md" ? "0 4px 8px rgba(0,0,0,.10)" : "0 8px 24px rgba(0,0,0,.15)";
    parts.push(`box-shadow:${sh}`);
  }
  return parts.concat(extra ? [extra] : []).join(";");
}

function textStyle(p: any, extra = ""): string {
  const parts: string[] = [];
  if (p.fontFamily) parts.push(`font-family:${p.fontFamily}`);
  if (p.fontSize) parts.push(`font-size:${p.fontSize}px`);
  if (p.fontWeight) parts.push(`font-weight:${p.fontWeight}`);
  if (p.fontStyle && p.fontStyle !== "normal") parts.push(`font-style:${p.fontStyle}`);
  if (p.textDecoration && p.textDecoration !== "none") parts.push(`text-decoration:${p.textDecoration}`);
  if (p.letterSpacing) parts.push(`letter-spacing:${p.letterSpacing}px`);
  if (p.lineHeight) parts.push(`line-height:${p.lineHeight}`);
  if (p.textTransform && p.textTransform !== "none") parts.push(`text-transform:${p.textTransform}`);
  if (p.color) parts.push(`color:${p.color}`);
  if (p.align) parts.push(`text-align:${p.align}`);
  return parts.concat(extra ? [extra] : []).join(";");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const {
      tripId,
      vendorId,
      includeItinerary = true,
      includeVendorList = false,
      attachmentMode = "link",
      audience = "admin",
      hideInternalNotes = true,
      designId = null,
    } = await req.json();
    const filterByVendor = vendorId || null;
    if (!tripId) throw new Error("tripId is required");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) throw new Error("Not authenticated");

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await userClient.auth.getUser(token);
    if (userError || !user) throw new Error("Not authenticated");

    const userId = user.id;
    const serviceClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

    const { data: roleRows } = await serviceClient.from("user_roles").select("role").eq("user_id", userId);
    const roles = (roleRows || []).map((r: any) => r.role);
    const isAdmin = roles.includes("admin") || roles.includes("super_admin");

    const { data: trip } = await serviceClient
      .from("trips")
      .select("*, clients(first_name, last_name)")
      .eq("id", tripId)
      .maybeSingle();
    if (!trip) throw new Error("Trip not found");

    if (!isAdmin) {
      const { data: clientRecord } = await serviceClient
        .from("clients").select("id").eq("user_id", userId).maybeSingle();
      if (!clientRecord || clientRecord.id !== trip.client_id) {
        // Allow vendor users assigned to the trip
        const { data: vendorRows } = await serviceClient
          .from("vendors").select("id").eq("user_id", userId);
        const vendorIds = (vendorRows || []).map((v: any) => v.id);
        if (vendorIds.length === 0) throw new Error("Access denied");
      }
    }

    // === Resolve design: explicit > published target > org default > none ===
    const targetKey = audience === "client" ? "itinerary_client"
      : audience === "vendor" || filterByVendor ? "itinerary_vendor"
      : "itinerary_admin";

    let design: any = null;
    if (designId) {
      const { data } = await serviceClient.from("itinerary_designs").select("*").eq("id", designId).maybeSingle();
      design = data;
    } else if (trip.org_id) {
      const { data: pub } = await serviceClient
        .from("pdf_target_publications")
        .select("design_id")
        .eq("org_id", trip.org_id)
        .eq("target", targetKey)
        .maybeSingle();
      if (pub?.design_id) {
        const { data } = await serviceClient.from("itinerary_designs").select("*").eq("id", pub.design_id).maybeSingle();
        design = data;
      }
      if (!design) {
        const { data } = await serviceClient.from("itinerary_designs")
          .select("*").eq("org_id", trip.org_id).eq("is_default", true).maybeSingle();
        design = data;
      }
    }
    const designCanvas: any = design?.canvas || null;
    const elements: any[] = designCanvas?.template?.elements || [];
    const flowOrder: string[] = designCanvas?.flowOrder || [];
    const designSettings: any = designCanvas?.settings || {};
    const timeFmt = (designSettings.timeFormat as "12h" | "24h") || "12h";
    const hasDesign = elements.length > 0;

    // Org branding
    let org: any = null;
    if (trip.org_id) {
      const { data } = await serviceClient
        .from("organizations")
        .select("name, header_image_url, footer_image_url, brand_color, contact_email, contact_phone, tagline, logo_url")
        .eq("id", trip.org_id)
        .maybeSingle();
      org = data;
    }
    const brandColor = safeColor(org?.brand_color, "#131919");
    const companyName = org?.name || "EventQuo";

    // Itinerary data
    const { data: blocks } = await serviceClient
      .from("itinerary_blocks")
      .select("*, block_events(*, vendors(name))")
      .eq("trip_id", tripId)
      .order("item_date")
      .order("sort_order");

    const allBlockEvents = (blocks || []).flatMap((b: any) => b.block_events || []);
    const allEventIds = allBlockEvents.map((e: any) => e.id);
    const eventVendorMap: Record<string, string[]> = {};
    const vendorNameMap: Record<string, string> = {};
    if (allEventIds.length > 0) {
      const { data: bevData } = await serviceClient
        .from("block_event_vendors")
        .select("block_event_id, vendor_id, vendors(name)")
        .in("block_event_id", allEventIds);
      for (const row of (bevData || []) as any[]) {
        (eventVendorMap[row.block_event_id] ||= []).push(row.vendor_id);
        if (row.vendors?.name) vendorNameMap[row.vendor_id] = row.vendors.name;
      }
    }

    // Audience filtering
    const enrichedBlocks = (blocks || []).map((b: any) => {
      let evts = (b.block_events || []).sort((a: any, b2: any) => (a.sort_order ?? 0) - (b2.sort_order ?? 0));
      if (filterByVendor || audience === "vendor") {
        const vid = filterByVendor;
        evts = evts.filter((e: any) => {
          if (!vid) return true;
          return (eventVendorMap[e.id] || []).includes(vid);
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

    let vendorFilterName = "";
    if (filterByVendor) {
      const { data: vd } = await serviceClient.from("vendors").select("name").eq("id", filterByVendor).maybeSingle();
      vendorFilterName = vd?.name || "";
    }

    const clientName = trip.clients ? `${trip.clients.first_name || ""} ${trip.clients.last_name || ""}`.trim() : "Guest";
    const tripDates = trip.start_date
      ? `${formatShortDate(trip.start_date)}${trip.end_date ? " — " + formatShortDate(trip.end_date) : ""}`
      : "Dates TBD";

    // === Trip-level vendors for vendor list block ===
    async function fetchTripVendors(): Promise<any[]> {
      const ids = new Set<string>();
      for (const v of Object.values(eventVendorMap)) v.forEach((id) => ids.add(id));
      for (const e of allBlockEvents) if (e.vendor_id) ids.add(e.vendor_id);
      const { data: tvRows } = await serviceClient
        .from("trip_vendors").select("vendor_id").eq("trip_id", tripId);
      for (const r of (tvRows || []) as any[]) if (r.vendor_id) ids.add(r.vendor_id);
      if (filterByVendor) {
        for (const id of Array.from(ids)) if (id !== filterByVendor) ids.delete(id);
      }
      if (!ids.size) return [];
      const { data: vRows } = await serviceClient
        .from("vendors")
        .select("id, name, category, email, phone, website, instagram, facebook, x_handle, linkedin, tiktok")
        .in("id", Array.from(ids));
      return (vRows || []) as any[];
    }

    // === Planner / wedding party fetches ===
    async function fetchPartyContacts(): Promise<any[]> {
      const { data } = await serviceClient
        .from("trip_clients")
        .select("client_id, clients:client_id(id, first_name, last_name, email, phone)")
        .eq("trip_id", tripId);
      return ((data || []) as any[]).map((r) => r.clients).filter(Boolean);
    }

    async function fetchPlanner(): Promise<any> {
      if (!trip.org_id) return null;
      const { data: o } = await serviceClient
        .from("organizations")
        .select("name, owner_id, contact_email, contact_phone, logo_url")
        .eq("id", trip.org_id)
        .maybeSingle();
      return o;
    }

    // === Block renderers ===
    function renderItineraryList(props: any): string {
      const accent = safeColor(props.accentColor, brandColor);
      const layout = props.layoutStyle || "list";
      const showInternal = !hideInternalNotes && audience === "admin";
      const tColWidth = Number(props.timeColumnWidth) || 90;
      const headerColor = safeColor(props.headerColor, "#666666");
      const headerSize = Number(props.headerSize) || 10;
      const cardBg = safeColor(props.cardBg, "#f7f5f2");
      const cardRadius = Number(props.cardRadius) || 10;
      const rowGap = Number(props.rowGap) || 6;
      const dividerStyle = props.dividerStyle || "dashed";
      const tableHeaderBg = safeColor(props.tableHeaderBg, accent);
      const tableHeaderColor = safeColor(props.tableHeaderColor, "#ffffff");
      const tableStripe = props.tableStripe !== false;
      const tableStripeColor = safeColor(props.tableStripeColor, "#f7f5f2");
      const baseFs = Number(props.fontSize) || 11;

      const grouped: Record<string, any[]> = {};
      for (const b of enrichedBlocks) {
        const key = b.item_date || "Unscheduled";
        (grouped[key] ||= []).push(b);
      }
      const sortedDates = Object.keys(grouped).sort();
      if (!sortedDates.length) return `<p style="color:#888;font-size:12px;padding:20px 0;">No itinerary items yet.</p>`;

      // Build a flat list of rows: {time, title, sub?, vendors[], desc?, conf?, internal?}
      const rowsByDay: Array<{ date: string; rows: any[] }> = [];
      for (const dateKey of sortedDates) {
        const rows: any[] = [];
        for (const b of grouped[dateKey]) {
          const isDefault = b.title === "__default__";
          if (!isDefault) {
            rows.push({
              kind: "block",
              time: b.start_time ? formatTime(b.start_time, timeFmt) : "",
              endTime: b.end_time ? formatTime(b.end_time, timeFmt) : "",
              title: b.title,
              location: b.location_name,
            });
          }
          for (const e of b.block_events) {
            const vIds = eventVendorMap[e.id] || [];
            const vNames = vIds.map((vid) => vendorNameMap[vid]).filter(Boolean);
            if (vNames.length === 0 && e.vendors?.name) vNames.push(e.vendors.name);
            rows.push({
              kind: "event",
              time: e.start_time ? formatTime(e.start_time, timeFmt) : "",
              endTime: e.end_time ? formatTime(e.end_time, timeFmt) : "",
              title: e.title,
              status: e.status,
              vendorNames: vNames,
              description: e.description,
              conf: e.confirmation_number,
              cost: e.cost,
              internalNotes: e.internal_notes,
              notes: e.notes,
              file_name: e.file_name,
              file_url: e.file_url,
            });
          }
        }
        rowsByDay.push({ date: dateKey, rows });
      }

      const dateHeaderHtml = (d: string) => d === "Unscheduled" ? "" :
        `<div style="margin:18px 0 10px;padding:6px 14px;background:${accent};color:#fff;border-radius:6px;display:inline-block;font-size:${headerSize + 2}px;font-weight:600;letter-spacing:.3px;text-transform:uppercase;">${escapeHtml(formatShortDate(d))}</div>`;

      // TABLE layout
      if (layout === "table") {
        let html = "";
        for (const { date, rows } of rowsByDay) {
          html += dateHeaderHtml(date);
          html += `<table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:${baseFs}px;">
            <thead><tr>
              <th style="background:${tableHeaderBg};color:${tableHeaderColor};padding:6px 8px;text-align:left;width:${tColWidth}px;font-size:${headerSize}px;text-transform:uppercase;letter-spacing:.08em;">Time</th>
              <th style="background:${tableHeaderBg};color:${tableHeaderColor};padding:6px 8px;text-align:left;font-size:${headerSize}px;text-transform:uppercase;letter-spacing:.08em;">Item</th>
            </tr></thead><tbody>`;
          rows.forEach((r, i) => {
            const bg = tableStripe && i % 2 === 1 ? tableStripeColor : "transparent";
            const isBlock = r.kind === "block";
            html += `<tr style="background:${bg};">
              <td style="padding:8px;border-bottom:1px solid #eee;font-weight:${isBlock ? 700 : 500};vertical-align:top;">${escapeHtml(r.time)}${r.endTime ? `<div style="font-size:${baseFs - 2}px;color:#999;">${escapeHtml(r.endTime)}</div>` : ""}</td>
              <td style="padding:8px;border-bottom:1px solid #eee;">
                <div style="font-weight:${isBlock ? 700 : 600};font-size:${isBlock ? baseFs + 2 : baseFs}px;">${escapeHtml(r.title || "")}${audience === "admin" && r.status ? statusPill(r.status) : ""}</div>
                ${r.location ? `<div style="font-size:${baseFs - 1}px;color:#666;">📍 ${escapeHtml(r.location)}</div>` : ""}
                ${(r.vendorNames || []).length ? `<div style="margin-top:3px;">${r.vendorNames.map((vn: string) => `<span style="display:inline-block;font-size:${baseFs - 2}px;color:${accent};background:${accent}15;border:1px solid ${accent}40;padding:1px 8px;border-radius:10px;margin-right:4px;">${escapeHtml(vn)}</span>`).join("")}</div>` : ""}
                ${r.description ? `<div style="font-size:${baseFs - 1}px;color:#555;margin-top:4px;">${sanitizeRichHtml(r.description)}</div>` : ""}
                ${audience === "admin" && r.cost ? `<div style="font-size:${baseFs - 2}px;color:#555;margin-top:2px;">$${Number(r.cost).toFixed(2)}</div>` : ""}
                ${showInternal && r.internalNotes ? `<div style="font-size:${baseFs - 2}px;color:#92400e;background:#fef3c7;padding:3px 6px;border-radius:3px;margin-top:3px;">📝 ${escapeHtml(r.internalNotes)}</div>` : ""}
              </td>
            </tr>`;
          });
          html += `</tbody></table>`;
        }
        return html;
      }

      // CARDS layout
      if (layout === "cards") {
        let html = "";
        for (const { date, rows } of rowsByDay) {
          html += dateHeaderHtml(date);
          html += `<div style="display:flex;flex-direction:column;gap:${rowGap}px;margin-bottom:14px;">`;
          for (const r of rows) {
            const isBlock = r.kind === "block";
            html += `<div style="background:${cardBg};border-radius:${cardRadius}px;padding:12px 14px;${isBlock ? `border-left:3px solid ${accent};` : ""}">
              <div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;">
                <div style="font-weight:${isBlock ? 700 : 600};font-size:${isBlock ? baseFs + 2 : baseFs}px;">${escapeHtml(r.title || "")}${audience === "admin" && r.status ? statusPill(r.status) : ""}</div>
                <div style="font-size:${baseFs}px;color:${accent};font-weight:600;white-space:nowrap;">${escapeHtml(r.time)}${r.endTime ? ` – ${escapeHtml(r.endTime)}` : ""}</div>
              </div>
              ${r.location ? `<div style="font-size:${baseFs - 1}px;color:#666;margin-top:2px;">📍 ${escapeHtml(r.location)}</div>` : ""}
              ${(r.vendorNames || []).length ? `<div style="margin-top:4px;">${r.vendorNames.map((vn: string) => `<span style="display:inline-block;font-size:${baseFs - 2}px;color:${accent};background:${accent}15;padding:1px 8px;border-radius:10px;margin-right:4px;">${escapeHtml(vn)}</span>`).join("")}</div>` : ""}
              ${r.description ? `<div style="font-size:${baseFs - 1}px;color:#555;margin-top:5px;line-height:1.5;">${sanitizeRichHtml(r.description)}</div>` : ""}
              ${showInternal && r.internalNotes ? `<div style="font-size:${baseFs - 2}px;color:#92400e;background:#fef3c7;padding:4px 6px;border-radius:3px;margin-top:4px;">📝 ${escapeHtml(r.internalNotes)}</div>` : ""}
            </div>`;
          }
          html += `</div>`;
        }
        return html;
      }

      // TIMELINE (default "list")
      const dotColor = safeColor(props.timelineDotColor, accent);
      const lineColor = safeColor(props.timelineLineColor, "#e2dad4");
      let html = "";
      for (const { date, rows } of rowsByDay) {
        html += dateHeaderHtml(date);
        rows.forEach((r, idx) => {
          const isBlock = r.kind === "block";
          const isLast = idx === rows.length - 1;
          html += `<div style="display:flex;align-items:flex-start;min-height:36px;">
            <div style="width:${tColWidth}px;min-width:${tColWidth}px;padding:8px 14px 8px 0;text-align:right;border-right:2px solid ${lineColor};position:relative;">
              <span style="display:block;font-size:${baseFs + 1}px;font-weight:600;color:#1a1a2e;">${escapeHtml(r.time)}</span>
              ${r.endTime ? `<span style="display:block;font-size:${baseFs - 1}px;color:#999;">${escapeHtml(r.endTime)}</span>` : ""}
              <span style="position:absolute;right:-6px;top:14px;width:10px;height:10px;border-radius:50%;background:${isBlock ? "#fff" : dotColor};${isBlock ? `border:2px solid ${dotColor};` : ""}"></span>
            </div>
            <div style="flex:1;padding:6px 0 ${rowGap}px 18px;">
              <div style="font-size:${isBlock ? baseFs + 3 : baseFs + 1}px;font-weight:${isBlock ? 700 : 600};color:#1a1a2e;margin-bottom:3px;">${escapeHtml(r.title || "")}${audience === "admin" && r.status ? statusPill(r.status) : ""}</div>
              ${r.location ? `<span style="display:inline-block;font-size:${baseFs - 1}px;color:#666;background:#f0f0f5;padding:2px 8px;border-radius:10px;">📍 ${escapeHtml(r.location)}</span>` : ""}
              ${(r.vendorNames || []).length ? `<div style="margin-top:4px;">${r.vendorNames.map((vn: string) => `<span style="display:inline-block;font-size:${baseFs - 1}px;font-weight:500;color:${accent};background:${accent}15;border:1px solid ${accent}40;padding:2px 9px;border-radius:11px;margin-right:5px;margin-bottom:3px;">${escapeHtml(vn)}</span>`).join("")}</div>` : ""}
              ${r.conf ? `<span style="display:inline-block;font-size:${baseFs - 2}px;color:#888;background:#f5f5f8;border:1px solid #e0e0e8;padding:2px 7px;border-radius:9px;margin-top:3px;">Conf# ${escapeHtml(r.conf)}</span>` : ""}
              ${r.description ? `<div style="font-size:${baseFs - 1}px;color:#555;line-height:1.5;margin-top:5px;">${sanitizeRichHtml(r.description)}</div>` : ""}
              ${audience === "admin" && r.cost ? `<div style="font-size:${baseFs - 1}px;color:#555;margin-top:3px;font-weight:500;">$${Number(r.cost).toFixed(2)}</div>` : ""}
              ${showInternal && r.internalNotes ? `<div style="font-size:${baseFs - 1}px;color:#92400e;background:#fef3c7;padding:4px 8px;border-radius:4px;border-left:2px solid #d97706;margin-top:4px;">📝 ${escapeHtml(r.internalNotes)}</div>` : ""}
              ${r.file_name && r.file_url && /^https:\/\//.test(r.file_url) ? (
                attachmentMode === "image" && /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(r.file_name)
                  ? `<div style="margin-top:6px;"><img src="${escapeHtml(r.file_url)}" alt="${escapeHtml(r.file_name)}" style="max-width:100%;max-height:300px;border-radius:6px;border:1px solid #e8e8ee;" /></div>`
                  : `<div style="margin-top:5px;font-size:${baseFs - 1}px;"><a href="${escapeHtml(r.file_url)}" style="color:${accent};text-decoration:none;font-weight:500;">📎 ${escapeHtml(r.file_name)}</a></div>`
              ) : ""}
              ${!isLast ? `<div style="height:1px;background:#ececf0;margin:8px 0 0;${dividerStyle === "dashed" ? "border-top:1px dashed #ececf0;background:none;" : ""}"></div>` : ""}
            </div>
          </div>`;
        });
      }
      return html;
    }

    async function renderContactsVendorsBlock(props: any): Promise<string> {
      const list = await fetchTripVendors();
      if (!list.length) return `<p style="color:#888;font-size:11px;padding:10px 0;">No vendors assigned.</p>`;
      const cols = Number(props.columns) || 2;
      const fields = props.fields || { name: true, contact: true, email: true, phone: true, social: false, address: false };
      const accent = safeColor(props.accentColor, brandColor);
      const baseFs = Number(props.fontSize) || 10;
      const rowGap = Number(props.rowGap) || 6;

      list.sort((a: any, b: any) => (a.category || "").localeCompare(b.category || "") || (a.name || "").localeCompare(b.name || ""));
      return `<div style="margin-bottom:14px;">
        <div style="font-size:${baseFs + 1}px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:${accent};margin-bottom:8px;">Vendors</div>
        <div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:${rowGap}px;">
          ${list.map((v: any) => `<div style="font-size:${baseFs}px;padding:8px 10px;border:1px solid #ececf0;border-radius:6px;">
            ${fields.name !== false ? `<div style="font-weight:600;color:#1a1a2e;">${escapeHtml(v.name)}</div>` : ""}
            ${v.category ? `<div style="font-size:${baseFs - 1}px;color:#888;text-transform:uppercase;letter-spacing:.05em;">${escapeHtml(v.category)}</div>` : ""}
            ${fields.email !== false && v.email ? `<div style="margin-top:3px;">${escapeHtml(v.email)}</div>` : ""}
            ${fields.phone !== false && v.phone ? `<div>${escapeHtml(v.phone)}</div>` : ""}
            ${fields.social && v.instagram ? `<div style="font-size:${baseFs - 1}px;color:${accent};margin-top:2px;">@${escapeHtml(v.instagram.replace(/^@/, ""))}</div>` : ""}
          </div>`).join("")}
        </div>
      </div>`;
    }

    async function renderContactsPartyBlock(props: any): Promise<string> {
      const list = await fetchPartyContacts();
      if (!list.length) return "";
      const cols = Number(props.columns) || 2;
      const fields = props.fields || { name: true, role: true, email: false, phone: true };
      const accent = safeColor(props.accentColor, brandColor);
      const baseFs = Number(props.fontSize) || 10;
      const rowGap = Number(props.rowGap) || 6;

      return `<div style="margin-bottom:14px;">
        <div style="font-size:${baseFs + 1}px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:${accent};margin-bottom:8px;">Wedding Party / Contacts</div>
        <div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:${rowGap}px;">
          ${list.map((c: any) => `<div style="font-size:${baseFs}px;padding:8px 10px;border:1px solid #ececf0;border-radius:6px;">
            ${fields.name !== false ? `<div style="font-weight:600;color:#1a1a2e;">${escapeHtml(`${c.first_name || ""} ${c.last_name || ""}`.trim())}</div>` : ""}
            ${fields.email && c.email ? `<div style="margin-top:3px;">${escapeHtml(c.email)}</div>` : ""}
            ${fields.phone !== false && c.phone ? `<div>${escapeHtml(c.phone)}</div>` : ""}
          </div>`).join("")}
        </div>
      </div>`;
    }

    async function renderPlannerDetails(props: any): Promise<string> {
      const o = await fetchPlanner();
      if (!o) return "";
      const accent = safeColor(props.accentColor, brandColor);
      const baseFs = Number(props.fontSize) || 11;
      return `<div style="margin-bottom:14px;padding:12px 14px;background:#f7f5f2;border-radius:8px;display:flex;align-items:center;gap:12px;">
        ${props.showLogo !== false && o.logo_url && /^https:\/\//.test(o.logo_url) ? `<img src="${escapeHtml(o.logo_url)}" style="max-height:42px;" />` : ""}
        <div style="flex:1;font-size:${baseFs}px;">
          <div style="font-weight:600;color:${accent};">${escapeHtml(o.name || "")}</div>
          ${props.showContact !== false ? `<div style="font-size:${baseFs - 1}px;color:#666;margin-top:2px;">${[o.contact_email, o.contact_phone].filter(Boolean).map((s) => escapeHtml(s as string)).join(" · ")}</div>` : ""}
        </div>
      </div>`;
    }

    function renderInternalNotes(props: any): string {
      if (audience !== "admin" || hideInternalNotes) return "";
      const allNotes = allBlockEvents.filter((e: any) => e.internal_notes).map((e: any) => `<li style="font-size:10px;margin-bottom:4px;">${escapeHtml(e.title)}: ${escapeHtml(e.internal_notes)}</li>`);
      if (!allNotes.length) return "";
      return `<div style="margin-bottom:14px;padding:10px 12px;background:#fef3c7;border-left:3px solid #d97706;border-radius:4px;">
        <div style="font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:#92400e;margin-bottom:6px;">Internal Notes</div>
        <ul style="margin:0;padding-left:18px;color:#451a03;">${allNotes.join("")}</ul>
      </div>`;
    }

    // === Static element renderers ===
    function renderStatic(el: any): string {
      const p = el.props || {};
      switch (el.type) {
        case "header":
          return `<div style="${textStyle(p)};${boxStyle(p)};margin-bottom:12px;">
            ${escapeHtml(p.title || "Itinerary")}
            ${p.showLine ? `<div style="height:2px;background:${brandColor};margin-top:6px;"></div>` : ""}
          </div>`;
        case "logo":
          if (!org?.logo_url || !/^https:\/\//.test(org.logo_url)) return "";
          return `<div style="text-align:${p.align || "center"};margin-bottom:10px;"><img src="${escapeHtml(org.logo_url)}" style="max-height:${el.h || 60}px;max-width:100%;${boxStyle(p)}" /></div>`;
        case "event_title":
          return `<div style="${textStyle(p)};${boxStyle(p)};margin-bottom:6px;">${escapeHtml(trip.name || "")}</div>`;
        case "event_date":
          if (!trip.start_date) return "";
          const dateStr = p.format === "short" ? formatShortDate(trip.start_date) : formatLongDate(trip.start_date);
          const endStr = trip.end_date && trip.end_date !== trip.start_date ? ` — ${p.format === "short" ? formatShortDate(trip.end_date) : formatLongDate(trip.end_date)}` : "";
          return `<div style="${textStyle(p)};${boxStyle(p)};margin-bottom:6px;">${escapeHtml(dateStr + endStr)}</div>`;
        case "sunset_time":
          if (!(trip as any).sunset_time) return "";
          return `<div style="${textStyle(p)};${boxStyle(p)};margin-bottom:6px;">${p.showIcon ? "☀ " : ""}Sunset · ${escapeHtml((trip as any).sunset_time)}</div>`;
        case "rich_text":
          return `<div style="${textStyle(p)};${boxStyle(p)};margin-bottom:10px;">${sanitizeRichHtml(p.html || "")}</div>`;
        case "image":
          if (!p.src || !/^https:\/\//.test(p.src)) return "";
          return `<div style="text-align:center;margin-bottom:10px;"><img src="${escapeHtml(p.src)}" style="width:${el.w || 160}px;height:${el.h || 120}px;object-fit:${p.fit || "cover"};${boxStyle(p)}" /></div>`;
        case "rect":
          return `<div style="${boxStyle({ ...p, bgColor: p.fill, borderColor: p.stroke, borderWidth: p.strokeWidth })};height:${el.h || 80}px;margin-bottom:8px;"></div>`;
        case "line":
          return `<div style="height:${p.strokeWidth || 1}px;background:${safeColor(p.stroke, "#131919")};margin:8px 0;opacity:${p.opacity ?? 1};"></div>`;
        default:
          return "";
      }
    }

    async function renderFlow(el: any): Promise<string> {
      const p = el.props || {};
      switch (el.type) {
        case "itinerary_list": return renderItineraryList(p);
        case "contacts_vendors": return await renderContactsVendorsBlock(p);
        case "contacts_party": return await renderContactsPartyBlock(p);
        case "planner_details": return await renderPlannerDetails(p);
        case "internal_notes": return renderInternalNotes(p);
        default: return "";
      }
    }

    // === Assemble page ===
    let bodyHtml = "";

    if (hasDesign) {
      // Sort static elements by z then y so they appear in spatial order at the top.
      const staticEls = elements
        .filter((e) => !["itinerary_list", "contacts_vendors", "contacts_party", "planner_details", "internal_notes", "floor_planner", "budget_summary", "budget_line_items", "budget_categories", "budget_payments"].includes(e.type))
        .sort((a, b) => (a.y ?? 0) - (b.y ?? 0) || (a.z ?? 0) - (b.z ?? 0));
      for (const el of staticEls) bodyHtml += renderStatic(el);

      // Flow elements in saved order
      const order = flowOrder.length ? flowOrder : elements.filter((e) => ["itinerary_list", "contacts_vendors", "contacts_party", "planner_details", "internal_notes"].includes(e.type)).map((e) => e.id);
      for (const id of order) {
        const el = elements.find((e: any) => e.id === id);
        if (!el) continue;
        bodyHtml += await renderFlow(el);
      }
    } else {
      // Built-in fallback layout (only when org has no design at all)
      bodyHtml += `<div style="text-align:center;margin-bottom:24px;padding-bottom:14px;border-bottom:2px solid ${brandColor};">
        ${org?.logo_url && /^https:\/\//.test(org.logo_url) ? `<img src="${escapeHtml(org.logo_url)}" style="max-height:48px;margin-bottom:8px;" />` : ""}
        <div style="font-size:22px;font-weight:300;color:${brandColor};letter-spacing:.05em;">Itinerary</div>
        <div style="font-size:16px;font-weight:700;margin-top:6px;">${escapeHtml(trip.name)}${vendorFilterName ? ` — ${escapeHtml(vendorFilterName)}` : ""}</div>
        <div style="font-size:12px;color:#666;margin-top:2px;">${escapeHtml(vendorFilterName ? `Itinerary for ${vendorFilterName}` : `Prepared for ${clientName}`)}</div>
        ${trip.destination ? `<div style="font-size:11px;color:#888;margin-top:2px;">${escapeHtml(trip.destination)}</div>` : ""}
        <div style="font-size:11px;color:#888;margin-top:2px;">${escapeHtml(tripDates)}</div>
      </div>`;
      if (includeItinerary) bodyHtml += renderItineraryList({ layoutStyle: "list", accentColor: brandColor });
      if (includeVendorList) bodyHtml += await renderContactsVendorsBlock({ columns: 2 });
    }

    const footerHtml = `<div style="margin-top:24px;padding-top:14px;border-top:1px solid #e5e5e5;text-align:center;font-size:10px;color:#888;">
      ${escapeHtml(companyName)}${org?.contact_email ? ` · ${escapeHtml(org.contact_email)}` : ""}${org?.contact_phone ? ` · ${escapeHtml(org.contact_phone)}` : ""}
      <div style="margin-top:2px;">Generated ${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</div>
    </div>`;

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
<title>${escapeHtml(trip.name)} — Itinerary</title>
<link rel="icon" href="data:," />
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
  @page { size: letter; margin: 0.5in; }
  * { box-sizing: border-box; }
  body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; color: #1a1a2e; margin: 0; padding: 24px; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  img { max-width: 100%; }
</style></head><body>
${bodyHtml}
${footerHtml}
<script>setTimeout(()=>window.print(),500);</script>
</body></html>`;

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
