## Blog Editor & Public Blog Polish

### 1. Full-page editor with white background and sticky toolbar
**File:** `src/pages/super-admin/SuperAdminBlogEditor.tsx`
- Change overall shell from `bg-slate-950` dark theme to **white background** for the editor canvas area.
- Remove the centered "paper card" wrap (`max-w-3xl` + `bg-white rounded-xl shadow-2xl`). The editor itself becomes the page — full width within the canvas column, no borders, no card.
- Keep the right-rail settings panel dark (it's the chrome) OR convert to a clean light-gray panel for cohesion (will pick light gray `bg-slate-50` with dark text so the writing area dominates).
- Top bar: keep dark slim header (looks like a bar above the page). Title input sits in header as today.
- **Sticky toolbar:** the RichTextEditor toolbar already has `sticky top-0`. Because the editor will now scroll inside the main `<main>` element, ensure the sticky context works — set the editor wrapper to `min-h-full` and remove the inner `border rounded-lg` from RichTextEditor when used in this context (add a `variant="page"` prop), so the toolbar sticks flush under the top bar.

**File:** `src/components/admin/RichTextEditor.tsx`
- Add optional `variant?: "card" | "page"` prop. When `page`: drop outer border/rounded, toolbar uses solid white `bg-white` with bottom border, sticks at `top-0`.

### 2. Fix social share image (OG image not picking up blog cover)
**Problem:** Facebook/LinkedIn crawlers fetch the **raw HTML** (`index.html`) — they do not execute React, so they only see the default site OG image baked into `index.html`, never the per-post `<meta>` tags injected by react-helmet.

**Solution:** Add a Supabase edge function `blog-og` (or extend existing) that server-renders minimal HTML for `/blog/:slug` requests coming from social crawlers, OR simpler and more reliable — add a **rewrite rule** so `/blog/:slug` is served by an edge function that returns the SPA shell with the correct OG meta tags pre-injected.

Recommended approach (minimal moving parts):
- New edge function `blog-meta` that, given a slug, returns the full `index.html` with `og:image`, `og:title`, `og:description`, `twitter:image`, `twitter:title`, `twitter:description`, and `<title>` swapped to the blog post values (cover image, post title, excerpt).
- Add a `public/_redirects`-style rule (or document a Cloudflare/host rule) so `/blog/*` paths route through this function for `User-Agent` matching `facebookexternalhit|Twitterbot|LinkedInBot|Slackbot|WhatsApp|Discordbot|TelegramBot`.
- Since Lovable's hosting may not support conditional rewrites, fallback approach: **change `/blog/:slug` route to always be served by the edge function** that emits the SPA shell with correct meta — works for everyone.

For now, implement the edge function and update Lovable hosting routing if possible; otherwise document the DNS/CDN step. The function itself is the deliverable.

### 3. SEO keyword scoring panel
**Files:** new `src/components/admin/BlogSeoScore.tsx`, integrated into the right rail of `SuperAdminBlogEditor.tsx`.

Add a "Focus Keyword" input to the settings panel. Below it, render a live-computed score (0–100) and a checklist:
- ✅ / ❌ Keyword in title
- ✅ / ❌ Keyword in slug
- ✅ / ❌ Keyword in meta description
- ✅ / ❌ Keyword in first 100 words of body
- ✅ / ❌ Keyword in at least one H2/H3
- ✅ / ❌ Keyword in image alt (any `<img>` alt contains it)
- Keyword density (target 0.5%–2.5%) — green / amber / red
- Content length (>=600 words = good, >=300 = ok)
- Meta title length 30–60
- Meta description length 70–160
- At least one internal link, at least one external link

Each check awards points; total displayed as a colored ring (red <50, amber <75, green >=75) with a collapsible breakdown.

**Storage:** add `seo_focus_keyword text` column to `blog_posts` (migration), persisted with auto-save.

### 4. Lighten/darken link colors for readability
**File:** `src/index.css`
- The `.blog-prose a` color currently uses `--accent` which on the **light theme** is `220 14% 94%` — that's near-white, invisible on white background. (The dark theme accent `338 68% 68%` was being used by mistake on the dark editor preview.)
- Change `.blog-prose a` to use a dedicated, accessible link color: `color: hsl(220 90% 45%)` (deep blue) with hover `hsl(220 90% 35%)` and underline thickness slightly heavier.
- Apply the same for the public site article body and ensure `:visited` is also defined.
- Audit other "white background" surfaces (footer CTAs, sidebar) — replace any `text-accent` used over white with a new `text-link` token (`220 90% 45%` light / `200 90% 65%` dark).

### Summary of files
- **Edit:** `src/pages/super-admin/SuperAdminBlogEditor.tsx`, `src/components/admin/RichTextEditor.tsx`, `src/index.css`
- **Create:** `src/components/admin/BlogSeoScore.tsx`, `supabase/functions/blog-meta/index.ts`
- **Migration:** add `seo_focus_keyword` to `blog_posts`

### Open question
For the social-share fix to actually work, `/blog/:slug` requests from social crawlers need to hit the edge function instead of `index.html`. Lovable's default hosting serves `index.html` for all SPA routes. Two options:
- **(A)** I add the edge function and you (or I) configure a Cloudflare Worker / host rewrite to route social-bot UAs to it.
- **(B)** I change the in-app `<SEO>` component to also inject a `<link rel="alternate">` and ship a small prerender script — but FB/LinkedIn still won't run JS, so this won't actually fix the bug.

Only **(A)** truly fixes Facebook OG previews. Want me to proceed with the edge function and a setup note, or do you want to skip the social fix until hosting routing is sorted?