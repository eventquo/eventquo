/* EventQuo Migrator content script
 * Walks an old-CRM CRM, scrapes contacts, events, guests, floor plans, and
 * task templates, and ships batches to background.js for upload.
 */
(() => {
  const BATCH_SIZE = 10;
  const SCRAPE_DELAY_MS = 1000;

  let scraping = false;
  let mode = "contact"; // contact | event | guest | floor_plan | task_template
  let buffer = [];
  let currentEventContext = null; // { event_name, event_date } when scraping nested guests/floor plans

  // ---------- Generic helpers ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const text = (el) => (el?.textContent || "").trim();

  function detectSource() {
    const host = location.hostname;
    if (host.includes("honeybook")) return "honeybook";
    if (host.includes("dubsado")) return "dubsado";
    if (host.includes("aisleplanner")) return "aisle_planner";
    if (host.includes("17hats")) return "17hats";
    if (host.includes("planningpod")) return "planning_pod";
    return "other";
  }

  function detectModeFromUrl() {
    const p = location.pathname.toLowerCase();
    if (/(guest|rsvp)/.test(p)) return "guest";
    if (/(seating|floor.?plan|table)/.test(p)) return "floor_plan";
    if (/(template|workflow|checklist)/.test(p)) return "task_template";
    if (/(project|event|wedding|booking)/.test(p)) return "event";
    return "contact";
  }

  // ---------- Field collectors ----------
  function collectLabelledFields(record) {
    document.querySelectorAll("dt, [class*='label'], label").forEach((label) => {
      const k = text(label).toLowerCase().replace(/[^a-z0-9]+/g, "_");
      const sib = label.nextElementSibling;
      if (k && sib) {
        const v = text(sib);
        if (v && !record[k]) record[k] = v;
      }
    });
  }

  function extractGenericContact() {
    const record = {};
    const nameEl =
      document.querySelector("h1, h2, [data-testid*='name'], [class*='ContactName']") ||
      document.querySelector("[class*='profile-name']");
    if (nameEl) record.name = text(nameEl);

    document.querySelectorAll("a[href^='mailto:']").forEach((a) => {
      record.email = record.email || a.getAttribute("href").replace("mailto:", "");
    });
    document.querySelectorAll("a[href^='tel:']").forEach((a) => {
      record.phone = record.phone || a.getAttribute("href").replace("tel:", "");
    });
    collectLabelledFields(record);
    record.__source_url = location.href;
    return record;
  }

  function extractEvent() {
    const record = {};
    const titleEl = document.querySelector("h1, h2, [class*='event-title'], [class*='project-title']");
    if (titleEl) record.name = text(titleEl);

    // Look for date-like text
    const dateEl = document.querySelector("[class*='date'], time, [data-testid*='date']");
    if (dateEl) record.event_date = dateEl.getAttribute("datetime") || text(dateEl);

    const venueEl = document.querySelector("[class*='venue'], [class*='location']");
    if (venueEl) record.venue = text(venueEl);

    // Possible client email link on event page
    document.querySelectorAll("a[href^='mailto:']").forEach((a) => {
      record.client_email = record.client_email || a.getAttribute("href").replace("mailto:", "");
    });
    collectLabelledFields(record);
    record.__source_url = location.href;
    return record;
  }

  function extractGuestRows() {
    // Heuristic: each row in the guest table becomes one record
    const rows = Array.from(
      document.querySelectorAll("tr, [role='row'], [class*='guest-row'], [class*='GuestRow']"),
    );
    const out = [];
    for (const row of rows) {
      const cells = Array.from(row.querySelectorAll("td, [role='cell'], [class*='cell']"));
      if (cells.length < 2) continue;
      const nameEl = row.querySelector("[class*='name'], strong, a");
      const emailEl = row.querySelector("a[href^='mailto:']");
      const statusEl = row.querySelector("[class*='status'], [class*='rsvp']");
      const rec = {
        name: text(nameEl) || text(cells[0]),
        email: emailEl ? emailEl.getAttribute("href").replace("mailto:", "") : undefined,
        status: text(statusEl) || undefined,
      };
      // Extra cells become category/table/notes context
      cells.slice(1).forEach((c, i) => {
        const v = text(c);
        if (v && !Object.values(rec).includes(v)) rec[`col_${i + 1}`] = v;
      });
      if (rec.name && rec.name.length > 1) {
        if (currentEventContext) {
          rec.event_name = currentEventContext.event_name;
          rec.event_date = currentEventContext.event_date;
        }
        out.push(rec);
      }
    }
    return out;
  }

  function extractFloorPlan() {
    // Try common seating/floor-plan canvases
    const planNameEl = document.querySelector("h1, h2, [class*='plan-name'], [class*='FloorPlanName']");
    const tables = [];
    const tableEls = document.querySelectorAll(
      "[class*='Table'], [class*='table-shape'], [data-table-id], svg circle, svg rect",
    );
    const containerRect = document.body.getBoundingClientRect();
    tableEls.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const label = el.getAttribute("data-label") || text(el) || `Table ${i + 1}`;
      const shape =
        el.tagName === "circle" ? "round" : el.tagName === "rect" ? "rectangle" : "round";
      const seats = parseInt(el.getAttribute("data-seats") || "0", 10) || undefined;
      tables.push({
        label,
        shape,
        seats,
        x: containerRect.width > 0 ? (r.left + r.width / 2) / containerRect.width : undefined,
        y: containerRect.height > 0 ? (r.top + r.height / 2) / containerRect.height : undefined,
      });
    });
    return [
      {
        name: text(planNameEl) || "Imported Floor Plan",
        tables,
        event_name: currentEventContext?.event_name,
        event_date: currentEventContext?.event_date,
        __source_url: location.href,
      },
    ];
  }

  function extractTaskTemplate() {
    const record = {};
    const titleEl = document.querySelector("h1, h2, [class*='workflow-name'], [class*='template-name']");
    record.name = text(titleEl) || "Imported Template";
    const items = [];
    document
      .querySelectorAll("[class*='task'], [class*='Task'], li[class*='step'], [data-task-id]")
      .forEach((el, i) => {
        const t = text(el.querySelector("[class*='title'], strong")) || text(el);
        if (!t || t.length > 200) return;
        items.push({
          title: t.split("\n")[0].slice(0, 200),
          days_before_event: 7 + i * 7,
          priority: "medium",
          category: "General",
          assignee_label: "Planner",
        });
      });
    record.items = items;
    record.__source_url = location.href;
    return record;
  }

  function findProfileLinks() {
    const candidates = Array.from(
      document.querySelectorAll(
        "a[href*='/contact'], a[href*='/client'], a[href*='/lead'], a[href*='/project'], a[href*='/event'], a[href*='/booking']",
      ),
    );
    const seen = new Set();
    const out = [];
    for (const a of candidates) {
      const href = a.href;
      if (!href || seen.has(href)) continue;
      seen.add(href);
      out.push(href);
    }
    return out;
  }

  function findNextButton() {
    const candidates = [
      document.querySelector("[aria-label='Next']"),
      document.querySelector("[aria-label='Next page']"),
      document.querySelector(".pagination-next:not([disabled])"),
      document.querySelector("button[rel='next']"),
    ];
    for (const c of candidates) if (c && !c.disabled) return c;
    const all = Array.from(document.querySelectorAll("button, a"));
    return all.find(
      (el) => /^(next|next page|›|→)$/i.test(text(el)) && !el.hasAttribute("disabled"),
    );
  }

  async function flushBuffer(force = false) {
    if (buffer.length === 0) return;
    if (!force && buffer.length < BATCH_SIZE) return;
    const records = buffer.splice(0, buffer.length);
    await new Promise((resolve) => {
      chrome.runtime.sendMessage(
        { type: "BATCH", entity_type: mode, records },
        (resp) => resolve(resp),
      );
    });
  }

  async function waitForRender(timeout = 8000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (document.readyState === "complete" && document.body.children.length > 0) {
        await sleep(400);
        return true;
      }
      await sleep(200);
    }
    return false;
  }

  async function scrapeCurrentPage() {
    if (mode === "contact") {
      buffer.push(extractGenericContact());
    } else if (mode === "event") {
      const ev = extractEvent();
      buffer.push(ev);
      // Save context for nested guest/floor plan scrapes the user may run next
      currentEventContext = { event_name: ev.name, event_date: ev.event_date };
    } else if (mode === "guest") {
      buffer.push(...extractGuestRows());
    } else if (mode === "floor_plan") {
      buffer.push(...extractFloorPlan());
    } else if (mode === "task_template") {
      buffer.push(extractTaskTemplate());
    }
    await flushBuffer();
  }

  async function scrapeListPage() {
    // For modes that have a per-record detail page (contact, event), walk links.
    // For guest/floor_plan/task_template, scrape what's currently visible.
    if (mode === "guest" || mode === "floor_plan" || mode === "task_template") {
      await scrapeCurrentPage();
      return;
    }
    const links = findProfileLinks();
    for (const href of links) {
      if (!scraping) return;
      try {
        const before = location.href;
        location.href = href;
        await waitForRender();
        if (!scraping) return;
        await scrapeCurrentPage();
        await sleep(SCRAPE_DELAY_MS);
        history.back();
        await waitForRender();
        if (location.href === href && href !== before) break;
      } catch (e) {
        console.warn("[EventQuo] scrape error", e);
      }
    }
  }

  async function runAutoPager() {
    let page = 1;
    while (scraping) {
      console.log(`[EventQuo] scraping page ${page} (${mode})`);
      await scrapeListPage();
      await flushBuffer(true);
      const next = findNextButton();
      if (!next) {
        chrome.runtime
          .sendMessage({ type: "TOAST", text: `Migration complete (${mode}).` })
          .catch(() => {});
        scraping = false;
        break;
      }
      next.click();
      await sleep(1500);
      await waitForRender();
      page += 1;
    }
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === "PING") {
      sendResponse({ ok: true, source: detectSource(), href: location.href });
    } else if (msg?.type === "START_SCRAPE") {
      if (scraping) {
        sendResponse({ ok: false, error: "already running" });
        return;
      }
      mode = msg.mode || detectModeFromUrl();
      scraping = true;
      const source = detectSource();
      console.log(`[EventQuo] start scrape on ${source} (mode=${mode})`);
      runAutoPager().finally(() => {
        scraping = false;
        flushBuffer(true);
      });
      sendResponse({ ok: true, mode });
    } else if (msg?.type === "STOP_SCRAPE") {
      scraping = false;
      flushBuffer(true);
      sendResponse({ ok: true });
    } else if (msg?.type === "SET_EVENT_CONTEXT") {
      currentEventContext = msg.context || null;
      sendResponse({ ok: true });
    }
    return true;
  });
})();
