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
function fmt(n: number) { return `$${(Number(n) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
function fmtDate(d?: string | null) {
  if (!d) return "—";
  const dt = new Date(d.length <= 10 ? d + "T00:00:00" : d);
  if (isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function safeColor(c?: string, fb = "#131919") { return typeof c === "string" && /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : fb; }

interface VendorRow {
  vendor_name: string;
  vendor_category: string | null;
  contract_price: number;
  extras: number;
  deposit_amount: number;
  balance_due_date: string | null;
  total_paid: number;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { tripId, designId = null } = await req.json();
    if (!tripId) throw new Error("tripId is required");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) throw new Error("Not authenticated");

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userErr } = await userClient.auth.getUser(token);
    if (userErr || !user) throw new Error("Not authenticated");
    const serviceClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

    const { data: roleRows } = await serviceClient.from("user_roles").select("role,org_id").eq("user_id", user.id);
    const roles = (roleRows || []).map((r: any) => r.role);
    const isAdmin = roles.includes("admin") || roles.includes("super_admin");
    if (!isAdmin) throw new Error("Access denied");

    const { data: trip } = await serviceClient
      .from("trips")
      .select("*, clients(first_name, last_name)")
      .eq("id", tripId)
      .maybeSingle();
    if (!trip) throw new Error("Trip not found");

    // Resolve design: explicit > published target > org default > none
    let design: any = null;
    if (designId) {
      const { data } = await serviceClient.from("budget_report_designs").select("*").eq("id", designId).maybeSingle();
      design = data;
    } else if (trip.org_id) {
      const { data: pub } = await serviceClient
        .from("pdf_target_publications")
        .select("design_id")
        .eq("org_id", trip.org_id)
        .eq("target", "budget_report")
        .maybeSingle();
      if (pub?.design_id) {
        const { data } = await serviceClient.from("budget_report_designs").select("*").eq("id", pub.design_id).maybeSingle();
        design = data;
      }
      if (!design) {
        const { data } = await serviceClient.from("budget_report_designs").select("*").eq("org_id", trip.org_id).eq("is_default", true).maybeSingle();
        design = data;
      }
    }
    const canvas: any = design?.canvas || null;
    const elements: any[] = canvas?.template?.elements || [];
    const flowOrder: string[] = canvas?.flowOrder || [];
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

    // ==== Fetch budget data ====
    const { data: tvs } = await serviceClient
      .from("trip_vendors")
      .select("id, vendor_id, item_name, category, cost, extras, deposit_amount, balance_due_date, charge_mgmt_fee")
      .eq("trip_id", tripId);

    let rows: VendorRow[] = [];
    if (tvs && tvs.length) {
      const vendorIds = (tvs as any[]).map((t) => t.vendor_id).filter(Boolean);
      const tvIds = (tvs as any[]).map((t) => t.id);
      const [{ data: vendors }, { data: payments }] = await Promise.all([
        vendorIds.length
          ? serviceClient.from("vendors").select("id, name, category").in("id", vendorIds)
          : Promise.resolve({ data: [] as any[] }),
        serviceClient.from("trip_vendor_payments").select("trip_vendor_id, amount").in("trip_vendor_id", tvIds),
      ]);
      const vMap = new Map((vendors || []).map((v: any) => [v.id, v]));
      const pMap = new Map<string, number>();
      ((payments as any[]) || []).forEach((p: any) => {
        pMap.set(p.trip_vendor_id, (pMap.get(p.trip_vendor_id) || 0) + (Number(p.amount) || 0));
      });
      rows = (tvs as any[]).map((tv) => {
        const v = tv.vendor_id ? (vMap.get(tv.vendor_id) as any) : null;
        return {
          vendor_name: tv.item_name || v?.name || "Untitled item",
          vendor_category: tv.category || v?.category || null,
          contract_price: Number(tv.cost) || 0,
          extras: Number(tv.extras) || 0,
          deposit_amount: Number(tv.deposit_amount) || 0,
          balance_due_date: tv.balance_due_date || null,
          total_paid: pMap.get(tv.id) || 0,
        };
      });
    }

    const totalContract = rows.reduce((s, r) => s + r.contract_price + r.extras, 0);
    const totalPaid = rows.reduce((s, r) => s + r.total_paid, 0);
    const totalRemaining = totalContract - totalPaid;
    const totalBudget = Number(trip.budget) || 0;
    const percentUsed = totalBudget > 0 ? Math.round((totalContract / totalBudget) * 100) : 0;
    const today = new Date().toISOString().slice(0, 10);

    // ==== Render helpers for budget blocks ====
    function renderSummary(props: any): string {
      const accent = safeColor(props.accentColor, brandColor);
      const tileBg = safeColor(props.tileBg, "#f7f5f2");
      const tileRadius = Number(props.tileRadius) || 10;
      const tiles: { label: string; value: string; sub?: string; show: boolean }[] = [
        { label: "Total Budget", value: fmt(totalBudget), show: props.showBudget !== false && totalBudget > 0 },
        { label: "Contracted", value: fmt(totalContract), sub: totalBudget > 0 ? `${percentUsed}% of budget` : "", show: true },
        { label: "Paid", value: fmt(totalPaid), show: props.showSpent !== false },
        { label: "Remaining", value: fmt(totalRemaining), show: props.showRemaining !== false },
      ].filter(t => t.show);
      const style = props.layoutStyle || "tiles";

      if (style === "banner") {
        return `<div style="background:${accent};color:#fff;border-radius:${tileRadius}px;padding:18px 22px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:16px;margin-bottom:14px;">
          ${tiles.map(t => `<div><div style="font-size:9px;letter-spacing:.1em;text-transform:uppercase;opacity:.75;">${escapeHtml(t.label)}</div><div style="font-size:20px;font-weight:700;margin-top:2px;">${escapeHtml(t.value)}</div>${t.sub ? `<div style="font-size:10px;opacity:.7;margin-top:2px;">${escapeHtml(t.sub)}</div>` : ""}</div>`).join("")}
        </div>`;
      }
      if (style === "compact") {
        return `<div style="display:flex;gap:18px;flex-wrap:wrap;border-bottom:1px solid #e5e5e5;padding-bottom:10px;margin-bottom:14px;">
          ${tiles.map(t => `<div><span style="font-size:10px;color:#888;text-transform:uppercase;letter-spacing:.08em;">${escapeHtml(t.label)}: </span><span style="font-size:13px;font-weight:600;color:${accent};">${escapeHtml(t.value)}</span></div>`).join("")}
        </div>`;
      }
      if (style === "bordered") {
        return `<div style="display:grid;grid-template-columns:repeat(${tiles.length},1fr);gap:0;border:1px solid ${accent};border-radius:${tileRadius}px;overflow:hidden;margin-bottom:14px;">
          ${tiles.map((t, i) => `<div style="padding:14px;${i < tiles.length - 1 ? `border-right:1px solid ${accent};` : ""}"><div style="font-size:9px;letter-spacing:.1em;text-transform:uppercase;color:#888;">${escapeHtml(t.label)}</div><div style="font-size:18px;font-weight:700;color:${accent};margin-top:4px;">${escapeHtml(t.value)}</div>${t.sub ? `<div style="font-size:10px;color:#888;margin-top:2px;">${escapeHtml(t.sub)}</div>` : ""}</div>`).join("")}
        </div>`;
      }
      // tiles (default)
      return `<div style="display:grid;grid-template-columns:repeat(${Math.min(tiles.length, 4)},1fr);gap:10px;margin-bottom:14px;">
        ${tiles.map(t => `<div style="background:${tileBg};border-radius:${tileRadius}px;padding:14px;"><div style="font-size:9px;letter-spacing:.1em;text-transform:uppercase;color:#888;">${escapeHtml(t.label)}</div><div style="font-size:18px;font-weight:700;color:${accent};margin-top:4px;">${escapeHtml(t.value)}</div>${t.sub ? `<div style="font-size:10px;color:#888;margin-top:2px;">${escapeHtml(t.sub)}</div>` : ""}</div>`).join("")}
      </div>`;
    }

    function renderLineItems(props: any): string {
      if (!rows.length) return `<p style="color:#888;font-size:11px;margin:8px 0 14px;">No vendor line items yet.</p>`;
      const style = props.layoutStyle || "table";
      const showCategory = props.showCategory !== false;
      const showContract = props.showContract !== false;
      const showPaid = props.showPaid !== false;
      const showBalance = props.showBalance !== false;
      const showDueDate = props.showDueDate !== false;
      const accent = safeColor(props.accentColor, brandColor);
      const headerBg = safeColor(props.tableHeaderBg, accent);
      const headerColor = safeColor(props.tableHeaderColor, "#ffffff");
      const stripe = props.tableStripe !== false;
      const stripeColor = safeColor(props.tableStripeColor, "#f7f5f2");
      const cardBg = safeColor(props.cardBg, "#f7f5f2");
      const cardRadius = Number(props.cardRadius) || 8;

      if (style === "cards") {
        return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px;">
          ${rows.map(r => {
            const total = r.contract_price + r.extras;
            const balance = total - r.total_paid;
            const overdue = r.balance_due_date && r.balance_due_date < today && balance > 0;
            return `<div style="background:${cardBg};border-radius:${cardRadius}px;padding:12px;${overdue ? "border:1px solid #dc2626;" : ""}">
              <div style="font-size:12px;font-weight:600;">${escapeHtml(r.vendor_name)}</div>
              ${showCategory && r.vendor_category ? `<div style="font-size:9px;color:#888;text-transform:uppercase;letter-spacing:.06em;">${escapeHtml(r.vendor_category)}</div>` : ""}
              <div style="display:flex;justify-content:space-between;font-size:10px;font-family:monospace;margin-top:6px;">
                ${showContract ? `<span style="color:#888;">Contract</span><span>${fmt(total)}</span>` : ""}
              </div>
              ${showPaid ? `<div style="display:flex;justify-content:space-between;font-size:10px;font-family:monospace;"><span style="color:#888;">Paid</span><span>${fmt(r.total_paid)}</span></div>` : ""}
              ${showBalance ? `<div style="display:flex;justify-content:space-between;font-size:11px;font-family:monospace;font-weight:600;border-top:1px solid #e5e5e5;margin-top:4px;padding-top:4px;"><span>Balance</span><span style="color:${balance > 0 ? accent : "#16a34a"};">${fmt(balance)}</span></div>` : ""}
              ${showDueDate ? `<div style="font-size:10px;margin-top:4px;color:${overdue ? "#dc2626" : "#888"};">Due ${escapeHtml(fmtDate(r.balance_due_date))}</div>` : ""}
            </div>`;
          }).join("")}
        </div>`;
      }
      if (style === "list" || style === "compact") {
        return `<div style="margin-bottom:14px;">
          ${rows.map((r, i) => {
            const total = r.contract_price + r.extras;
            const balance = total - r.total_paid;
            return `<div style="display:flex;justify-content:space-between;align-items:baseline;padding:8px 4px;${i < rows.length - 1 ? "border-bottom:1px dashed #e5e5e5;" : ""}">
              <div><div style="font-size:11px;font-weight:600;">${escapeHtml(r.vendor_name)}</div>${showCategory && r.vendor_category ? `<div style="font-size:9px;color:#888;">${escapeHtml(r.vendor_category)}</div>` : ""}</div>
              <div style="text-align:right;font-family:monospace;font-size:10px;">
                ${showContract ? `<div>${fmt(total)}</div>` : ""}
                ${showBalance ? `<div style="color:${balance > 0 ? accent : "#16a34a"};font-weight:600;">${fmt(balance)} bal</div>` : ""}
                ${showDueDate && r.balance_due_date ? `<div style="font-size:9px;color:#888;">${escapeHtml(fmtDate(r.balance_due_date))}</div>` : ""}
              </div>
            </div>`;
          }).join("")}
        </div>`;
      }
      // table (default)
      const cols: { label: string; show: boolean }[] = [
        { label: "Vendor", show: true },
        { label: "Category", show: showCategory },
        { label: "Contract", show: showContract },
        { label: "Paid", show: showPaid },
        { label: "Balance", show: showBalance },
        { label: "Due", show: showDueDate },
      ].filter(c => c.show);
      return `<table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:10px;">
        <thead><tr>${cols.map(c => `<th style="background:${headerBg};color:${headerColor};text-align:left;padding:8px;font-weight:600;font-size:9px;letter-spacing:.06em;text-transform:uppercase;">${escapeHtml(c.label)}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((r, i) => {
          const total = r.contract_price + r.extras;
          const balance = total - r.total_paid;
          const overdue = r.balance_due_date && r.balance_due_date < today && balance > 0;
          const bg = stripe && i % 2 === 1 ? stripeColor : "transparent";
          return `<tr style="background:${bg};">
            <td style="padding:8px;border-bottom:1px solid #eee;font-weight:600;">${escapeHtml(r.vendor_name)}</td>
            ${showCategory ? `<td style="padding:8px;border-bottom:1px solid #eee;color:#666;">${escapeHtml(r.vendor_category || "—")}</td>` : ""}
            ${showContract ? `<td style="padding:8px;border-bottom:1px solid #eee;font-family:monospace;">${fmt(total)}</td>` : ""}
            ${showPaid ? `<td style="padding:8px;border-bottom:1px solid #eee;font-family:monospace;">${fmt(r.total_paid)}</td>` : ""}
            ${showBalance ? `<td style="padding:8px;border-bottom:1px solid #eee;font-family:monospace;font-weight:600;color:${balance > 0 ? accent : "#16a34a"};">${fmt(balance)}</td>` : ""}
            ${showDueDate ? `<td style="padding:8px;border-bottom:1px solid #eee;color:${overdue ? "#dc2626" : "#666"};font-weight:${overdue ? 600 : 400};">${escapeHtml(fmtDate(r.balance_due_date))}</td>` : ""}
          </tr>`;
        }).join("")}</tbody>
      </table>`;
    }

    function renderCategories(props: any): string {
      const byCat = new Map<string, number>();
      rows.forEach(r => {
        const k = r.vendor_category || "Uncategorized";
        byCat.set(k, (byCat.get(k) || 0) + r.contract_price + r.extras);
      });
      const cats = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1]);
      if (!cats.length) return "";
      const total = cats.reduce((s, [, v]) => s + v, 0);
      const style = props.layoutStyle || "bars";
      const accent = safeColor(props.accentColor, brandColor);
      const barColor = safeColor(props.barColor, accent);
      const barTrack = safeColor(props.barTrack, "#e2dad4");
      const showAmounts = props.showAmounts !== false;
      const showPercent = props.showPercent !== false;

      if (style === "tiles") {
        return `<div style="margin-bottom:14px;"><div style="font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:#888;margin-bottom:8px;">By Category</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
            ${cats.map(([k, v]) => `<div style="background:#f7f5f2;border-radius:8px;padding:10px;"><div style="font-size:10px;color:#666;">${escapeHtml(k)}</div><div style="font-size:14px;font-weight:700;color:${accent};margin-top:2px;">${fmt(v)}</div>${showPercent ? `<div style="font-size:9px;color:#888;">${Math.round((v / total) * 100)}%</div>` : ""}</div>`).join("")}
          </div></div>`;
      }
      if (style === "donut") {
        // Simple SVG donut
        let acc = 0;
        const r = 70, c = 80, stroke = 22;
        const palette = [accent, "#888", "#bbb", "#444", "#999", "#ccc"];
        const segs = cats.map(([k, v], i) => {
          const frac = total > 0 ? v / total : 0;
          const dash = 2 * Math.PI * r;
          const off = -acc * dash;
          acc += frac;
          return `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${palette[i % palette.length]}" stroke-width="${stroke}" stroke-dasharray="${frac * dash} ${dash}" stroke-dashoffset="${off}" transform="rotate(-90 ${c} ${c})" />`;
        }).join("");
        return `<div style="margin-bottom:14px;display:flex;gap:18px;align-items:center;">
          <svg width="${c * 2}" height="${c * 2}" viewBox="0 0 ${c * 2} ${c * 2}">${segs}</svg>
          <div style="flex:1;">${cats.map(([k, v], i) => `<div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;padding:3px 0;border-bottom:1px solid #f0f0f0;"><span style="display:flex;align-items:center;gap:6px;"><span style="display:inline-block;width:10px;height:10px;background:${palette[i % palette.length]};border-radius:2px;"></span>${escapeHtml(k)}</span><span style="font-family:monospace;">${showAmounts ? fmt(v) : ""}${showPercent ? ` · ${Math.round((v / total) * 100)}%` : ""}</span></div>`).join("")}</div>
        </div>`;
      }
      // bars (default)
      return `<div style="margin-bottom:14px;"><div style="font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:#888;margin-bottom:8px;">By Category</div>
        ${cats.map(([k, v]) => {
          const pct = total > 0 ? (v / total) * 100 : 0;
          return `<div style="margin-bottom:8px;">
            <div style="display:flex;justify-content:space-between;font-size:10px;margin-bottom:3px;"><span>${escapeHtml(k)}</span><span style="font-family:monospace;color:#666;">${showAmounts ? fmt(v) : ""}${showPercent ? ` · ${Math.round(pct)}%` : ""}</span></div>
            <div style="height:8px;background:${barTrack};border-radius:4px;overflow:hidden;"><div style="height:100%;width:${pct}%;background:${barColor};"></div></div>
          </div>`;
        }).join("")}
      </div>`;
    }

    function renderPayments(props: any): string {
      const items = rows
        .filter(r => r.balance_due_date && (r.contract_price + r.extras - r.total_paid) > 0)
        .sort((a, b) => (a.balance_due_date || "").localeCompare(b.balance_due_date || ""));
      if (!items.length) return `<p style="color:#888;font-size:11px;margin:8px 0 14px;">No upcoming payments.</p>`;
      const style = props.layoutStyle || "list";
      const accent = safeColor(props.accentColor, brandColor);
      const overdueColor = safeColor(props.overdueColor, "#dc2626");

      if (style === "table") {
        return `<table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:10px;">
          <thead><tr><th style="background:${accent};color:#fff;padding:8px;text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:.06em;">Due</th><th style="background:${accent};color:#fff;padding:8px;text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:.06em;">Vendor</th><th style="background:${accent};color:#fff;padding:8px;text-align:right;font-size:9px;text-transform:uppercase;letter-spacing:.06em;">Balance</th></tr></thead>
          <tbody>${items.map(r => {
            const balance = r.contract_price + r.extras - r.total_paid;
            const overdue = (r.balance_due_date || "") < today;
            return `<tr><td style="padding:8px;border-bottom:1px solid #eee;color:${overdue ? overdueColor : "#333"};font-weight:${overdue ? 600 : 400};">${escapeHtml(fmtDate(r.balance_due_date))}</td><td style="padding:8px;border-bottom:1px solid #eee;">${escapeHtml(r.vendor_name)}</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right;font-family:monospace;font-weight:600;">${fmt(balance)}</td></tr>`;
          }).join("")}</tbody>
        </table>`;
      }
      if (style === "timeline") {
        return `<div style="margin-bottom:14px;position:relative;padding-left:18px;">
          <div style="position:absolute;left:5px;top:6px;bottom:6px;width:2px;background:#e2dad4;"></div>
          ${items.map(r => {
            const balance = r.contract_price + r.extras - r.total_paid;
            const overdue = (r.balance_due_date || "") < today;
            const dot = overdue ? overdueColor : accent;
            return `<div style="position:relative;padding:6px 0 10px;">
              <span style="position:absolute;left:-18px;top:9px;width:12px;height:12px;background:${dot};border-radius:50%;border:2px solid #fff;"></span>
              <div style="display:flex;justify-content:space-between;font-size:11px;"><span style="font-weight:600;">${escapeHtml(r.vendor_name)}</span><span style="font-family:monospace;font-weight:600;">${fmt(balance)}</span></div>
              <div style="font-size:10px;color:${overdue ? overdueColor : "#888"};">${escapeHtml(fmtDate(r.balance_due_date))}${overdue ? " · OVERDUE" : ""}</div>
            </div>`;
          }).join("")}
        </div>`;
      }
      // list / cards
      return `<div style="margin-bottom:14px;">${items.map(r => {
        const balance = r.contract_price + r.extras - r.total_paid;
        const overdue = (r.balance_due_date || "") < today;
        return `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px;background:#f7f5f2;border-radius:8px;margin-bottom:6px;${overdue ? `border-left:3px solid ${overdueColor};` : ""}">
          <div><div style="font-size:11px;font-weight:600;">${escapeHtml(r.vendor_name)}</div><div style="font-size:10px;color:${overdue ? overdueColor : "#888"};">${escapeHtml(fmtDate(r.balance_due_date))}${overdue ? " · Overdue" : ""}</div></div>
          <div style="font-family:monospace;font-weight:700;font-size:13px;color:${overdue ? overdueColor : accent};">${fmt(balance)}</div>
        </div>`;
      }).join("")}</div>`;
    }

    function renderBlock(el: any): string {
      const t = el.type;
      const p = el.props || {};
      switch (t) {
        case "budget_summary": return renderSummary(p);
        case "budget_line_items": return renderLineItems(p);
        case "budget_categories": return renderCategories(p);
        case "budget_payments": return renderPayments(p);
        default: return "";
      }
    }

    // ==== Build sections ====
    const tripDates = trip.start_date
      ? `${fmtDate(trip.start_date)}${trip.end_date ? " — " + fmtDate(trip.end_date) : ""}`
      : "";
    const clientName = trip.clients ? `${trip.clients.first_name || ""} ${trip.clients.last_name || ""}`.trim() : "";

    function escapeHtmlSafe(s: string | null | undefined) { return escapeHtml(s); }

    function renderStatic(el: any): string {
      const p = el.props || {};
      const align = p.align ? `text-align:${p.align};` : "";
      const fs = p.fontSize ? `font-size:${p.fontSize}px;` : "";
      const fw = p.fontWeight ? `font-weight:${p.fontWeight};` : "";
      const col = p.color ? `color:${p.color};` : "";
      const ls = p.letterSpacing ? `letter-spacing:${p.letterSpacing}px;` : "";
      switch (el.type) {
        case "header":
          return `<div style="${align}${fs}${fw}${col}${ls}margin-bottom:10px;">${escapeHtml(p.title || "Budget Report")}${p.showLine ? `<div style="height:2px;background:${brandColor};margin-top:6px;"></div>` : ""}</div>`;
        case "logo":
          if (!org?.logo_url || !/^https:\/\//.test(org.logo_url)) return "";
          return `<div style="text-align:${p.align || "center"};margin-bottom:10px;"><img src="${escapeHtml(org.logo_url)}" style="max-height:${el.h || 60}px;" /></div>`;
        case "event_title":
          return `<div style="${align}${fs}${fw}${col}${ls}margin-bottom:6px;">${escapeHtml(trip.name || "")}</div>`;
        case "event_date":
          if (!trip.start_date) return "";
          return `<div style="${align}${fs}${fw}${col}${ls}margin-bottom:6px;">${escapeHtml(tripDates)}</div>`;
        case "rich_text":
          return `<div style="${align}${fs}${fw}${col}${ls}margin-bottom:8px;">${(p.html || "").replace(/<script[\s\S]*?<\/script>/gi, "")}</div>`;
        case "rect":
          return `<div style="background:${p.fill || "#f7f5f2"};height:${el.h || 60}px;border-radius:${p.borderRadius || 0}px;margin-bottom:8px;"></div>`;
        case "line":
          return `<div style="height:${p.strokeWidth || 1}px;background:${p.stroke || "#131919"};margin:8px 0;"></div>`;
        default:
          return "";
      }
    }

    let bodyHtml = "";
    if (hasDesign) {
      // Static elements first (sorted by y then z)
      const staticEls = elements
        .filter((e: any) => !["budget_summary", "budget_line_items", "budget_categories", "budget_payments"].includes(e.type))
        .sort((a: any, b: any) => (a.y ?? 0) - (b.y ?? 0) || (a.z ?? 0) - (b.z ?? 0));
      for (const el of staticEls) bodyHtml += renderStatic(el);

      // Flow blocks in saved order
      const order = flowOrder.length ? flowOrder : elements.filter((e: any) => e.type?.startsWith("budget_")).map((e: any) => e.id);
      for (const id of order) {
        const el = elements.find((e: any) => e.id === id);
        if (!el) continue;
        bodyHtml += renderBlock(el);
      }
    } else {
      // Built-in fallback (only when org has nothing)
      bodyHtml += `<div style="text-align:center;margin-bottom:18px;padding-bottom:14px;border-bottom:2px solid ${brandColor};">
        ${org?.logo_url && /^https:\/\//.test(org.logo_url) ? `<img src="${escapeHtml(org.logo_url)}" style="max-height:60px;margin-bottom:8px;" />` : ""}
        <div style="font-size:22px;font-weight:300;letter-spacing:.05em;color:${brandColor};">Budget Report</div>
        <div style="font-size:14px;font-weight:600;margin-top:4px;">${escapeHtml(trip.name || "Event")}</div>
        ${clientName ? `<div style="font-size:11px;color:#666;">${escapeHtml(clientName)}</div>` : ""}
        ${tripDates ? `<div style="font-size:11px;color:#888;margin-top:2px;">${escapeHtml(tripDates)}</div>` : ""}
      </div>`;
      bodyHtml += renderSummary({ layoutStyle: "tiles" });
      bodyHtml += renderLineItems({ layoutStyle: "table" });
      bodyHtml += renderCategories({ layoutStyle: "bars" });
      bodyHtml += renderPayments({ layoutStyle: "list" });
    }

    // Footer
    const footerHtml = `<div style="margin-top:24px;padding-top:14px;border-top:1px solid #e5e5e5;text-align:center;font-size:10px;color:#888;">
      ${escapeHtml(companyName)}${org?.contact_email ? ` · ${escapeHtml(org.contact_email)}` : ""}${org?.contact_phone ? ` · ${escapeHtml(org.contact_phone)}` : ""}
      <div style="margin-top:2px;">Generated ${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</div>
    </div>`;

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(trip.name || "Budget")} — Budget Report</title>
<link rel="icon" href="data:," />
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
  @page { size: letter; margin: 0.5in; }
  * { box-sizing: border-box; }
  body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; color: #1a1a1a; margin: 0; padding: 32px; background: #fff; }
  table { page-break-inside: auto; } tr { page-break-inside: avoid; page-break-after: auto; }
</style></head><body>
${headerHtml}
${bodyHtml}
${footerHtml}
<script>setTimeout(()=>window.print(),500);</script>
</body></html>`;

    return new Response(JSON.stringify({ html }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (err: any) {
    console.error("generate-budget-report-pdf error:", err);
    return new Response(JSON.stringify({ error: err.message || String(err) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
