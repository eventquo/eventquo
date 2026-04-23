/* EventQuo Migrator content script
 * Walks an old-CRM contact list, scrapes detail pages, and ships batches
 * to background.js for upload.
 */
(() => {
  const BATCH_SIZE = 10;
  const SCRAPE_DELAY_MS = 1000; // 1 record / sec

  let scraping = false;
  let buffer = [];

  // ---------- Generic helpers ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const text = (el) => (el?.textContent || "").trim();

  function detectSource() {
    const host = location.hostname;
    if (host.includes("honeybook")) return "honeybook";
    if (host.includes("dubsado")) return "dubsado";
    if (host.includes("aisleplanner")) return "aisle_planner";
    if (host.includes("17hats")) return "17hats";
    return "other";
  }

  // Generic field extraction: collect labelled fields visible on the page.
  function extractGenericContact() {
    const record = {};
    // Try common selectors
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

    // Walk dt/dd or label/value pairs
    document.querySelectorAll("dt, [class*='label'], label").forEach((label) => {
      const k = text(label).toLowerCase().replace(/[^a-z0-9]+/g, "_");
      const sib = label.nextElementSibling;
      if (k && sib) {
        const v = text(sib);
        if (v && !record[k]) record[k] = v;
      }
    });

    // Visible URL for traceability
    record.__source_url = location.href;
    return record;
  }

  function findProfileLinks() {
    // Heuristic: any link inside a list/table that contains an email or "contact" path
    const candidates = Array.from(
      document.querySelectorAll("a[href*='/contact'], a[href*='/client'], a[href*='/lead']"),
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
    // Text-match fallback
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
        { type: "BATCH", entity_type: "contact", records },
        (resp) => resolve(resp),
      );
    });
  }

  async function waitForRender(timeout = 8000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (document.readyState === "complete" && document.body.children.length > 0) {
        await sleep(400); // settle
        return true;
      }
      await sleep(200);
    }
    return false;
  }

  async function scrapeListPage() {
    const links = findProfileLinks();
    for (const href of links) {
      if (!scraping) return;
      try {
        // Open in same tab and wait
        const before = location.href;
        location.href = href;
        await waitForRender();
        if (!scraping) return;
        const record = extractGenericContact();
        buffer.push(record);
        await flushBuffer();
        await sleep(SCRAPE_DELAY_MS);
        history.back();
        await waitForRender();
        // Safety: if URL didn't change back, break
        if (location.href === href && href !== before) break;
      } catch (e) {
        console.warn("[EventQuo] scrape error", e);
      }
    }
  }

  async function runAutoPager() {
    let page = 1;
    while (scraping) {
      console.log("[EventQuo] scraping list page", page);
      await scrapeListPage();
      await flushBuffer(true);
      const next = findNextButton();
      if (!next) {
        chrome.runtime
          .sendMessage({ type: "TOAST", text: "Migration complete — no more pages." })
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
    if (msg?.type === "START_SCRAPE") {
      if (scraping) {
        sendResponse({ ok: false, error: "already running" });
        return;
      }
      scraping = true;
      const source = detectSource();
      console.log("[EventQuo] start scrape on", source);
      runAutoPager().finally(() => {
        scraping = false;
        flushBuffer(true);
      });
      sendResponse({ ok: true });
    } else if (msg?.type === "STOP_SCRAPE") {
      scraping = false;
      flushBuffer(true);
      sendResponse({ ok: true });
    }
    return true;
  });
})();
