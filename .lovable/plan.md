
## Goal

- **eventquo.com** → public marketing site (a new, separate Lovable project)
- **app.eventquo.com** → the CRM, including sign in / sign up / all portals (this project)
- Old `eventquo.com/auth`, `/admin`, `/portal`, etc. → 301-redirect to the same path on `app.eventquo.com`

## Why keep this project as the App

All your backend lives here — database, RLS, edge functions, super admin, billing, Stripe, Twilio, push, OAuth callbacks. Moving that out would risk data and history. The marketing pages are small and self-contained, so they're the easier half to extract into a fresh project via Remix.

## What you do manually

1. **Remix this project** (project menu → Remix) → name it something like **"EventQuo Marketing"**. That gives us an identical copy to strip down for the website.
2. After I finish the work below in both projects:
   - In **Project Settings → Domains**, disconnect `eventquo.com` from this project.
   - In the new marketing project, connect `eventquo.com` + `www.eventquo.com`.
   - In this project, connect `app.eventquo.com` as the primary domain.
   - DNS: `A app → 185.158.133.1` (root `eventquo.com` stays pointing to Lovable, just on the other project).

## What I'll do in THIS project (App → app.eventquo.com)

**Remove marketing-only surface**
- Delete pages: `Index`, `About`, `Pricing`, `Features`, all `Feature*`, `QuoModes`, `ModePhotoQuo`, `ModePlannerQuo`, `Contact`, `Blog`, `BlogPost`, `BetaSignup`, `BetaFull`, `KnownIssues`, `HelpCenter`, `BookDemo`, `WebinarRegistration`. Drop their routes from `App.tsx` and lazy imports.
- Delete marketing-only components: `HeroSection`, `ValueProposition`, `FeaturedService`, `PartnersStrip`, `WebinarBanner`, `StickyBanner`, `LeadCapturePopup`, `HomepageLeadCapture`, marketing `Navbar`/`Footer`.
- Trim `src/lib/routes.ts` and `REDIRECTS` to app routes only.
- `public/sitemap.xml` → small app-only sitemap (or remove). `robots.txt` → `Disallow: /` for app subdomain (don't index the app).
- `index.html` → app-only title/description ("EventQuo — Sign in" etc.), remove marketing JSON-LD, og:url → `https://app.eventquo.com/`.

**Make `/` the sign-in landing**
- New `/` route renders the existing `Auth` page (or a thin shell that redirects to `/auth` if signed out, `/dashboard` if signed in).
- Update all internal links currently pointing at marketing routes to point at `https://eventquo.com/...` (Footer "About / Pricing / Privacy / Terms" links, etc.).

**Catch-all redirect for legacy marketing paths**
- Add a `<MarketingRedirect />` route as the NotFound fallback: if `location.pathname` matches a known marketing slug (about, pricing, blog, features, contact, etc.), `window.location.replace("https://eventquo.com" + pathname + search)`. Everything else falls through to the existing `NotFound`.

**Hostname guard (belt-and-braces)**
- On boot, if `window.location.hostname === "eventquo.com"` or `www.eventquo.com` AND we somehow still load on root, redirect to `https://app.eventquo.com${pathname}`. Prevents accidents during DNS swap.

**Backend URL config**
- Update `APP_URL` secret to `https://app.eventquo.com`. Every edge function already reads `Deno.env.get("APP_URL") || "https://eventquo.com"` (contact-form, booking-checkout, addon-checkout, send-proposal, send-email, send-daily-digest, send-alert-email, send-auth-email, scheduled-system-emails, social-oauth-callback, system-email, guest-chat). They pick up the new value automatically once the secret is set; no code changes.
- Edge functions with hardcoded `eventquo.com` to update: `auth-email-hook` (`ROOT_DOMAIN`, `FROM_DOMAIN`), `send-system-email` (action_link), `blog-sitemap`, `blog-meta` (these two move to marketing — see below).
- Supabase Auth settings (`configure_auth`): update **Site URL** and **Additional Redirect URLs** to `https://app.eventquo.com/**` so magic links / password reset / OAuth all return to the app subdomain.
- Google OAuth: managed Lovable OAuth — `app.eventquo.com` gets auto-added to the allowlist once it's a connected custom domain. No console work needed.

**Public end-user links (per your answer) stay here**
- `/portal`, `/book/:token`, `/rental-order/:token`, `/rsvp/:eventId`, `/forms/:formId`, `/schedule/:slug`, `/appointment/manage/:token`, `/w/:slug`, `/p/:token`, `/unsubscribe`, `/reset-password`, `/email-callback`, `/complete-profile`, `/select-org`, `/setup`, `/tv`. Any outbound emails/SMS that embed these links already use `APP_URL` → will become `app.eventquo.com` automatically.

## What you'll do in the NEW marketing project (after Remix)

I can't edit the remixed project from this one — you'll start a chat there and I'll do the inverse: strip out everything except marketing. As a one-line instruction to me in the new project:

> "Strip everything except the marketing site (Index, About, Pricing, Features, Blog, Contact, Privacy, Terms, KnownIssues, HelpCenter, BookDemo, BetaSignup, ModePhoto/Planner, QuoModes). Remove portals, admin, super-admin, staff, vendor, edge functions, Lovable Cloud. All Sign in / Sign up / Get started / Try free buttons link to https://app.eventquo.com/auth. Add a catch-all that 301-redirects /auth, /admin, /portal, /dashboard, /staff, /vendor, /super-admin, /client, /book, /forms, /schedule, /rsvp, /w, /p, /appointment, /unsubscribe, /reset-password, /email-callback, /complete-profile, /select-org, /setup, /tv to https://app.eventquo.com\$&. Keep sitemap.xml + robots.txt on eventquo.com only."

Blog data: the marketing project will read blog posts from this project's Supabase using the public anon key (read-only). I'll wire that up in the marketing project when you start that chat — no data duplication.

## Order of operations (no downtime)

1. (Here) I do the App-side cleanup, update `APP_URL` secret, update Supabase auth Site URL.
2. You Remix → in the new project you tell me to strip it for marketing.
3. Publish both projects to their `.lovable.app` staging URLs and smoke-test.
4. Domain cutover in one sitting:
   - Disconnect `eventquo.com` from this project.
   - Connect `eventquo.com` + `www` to the marketing project.
   - Connect `app.eventquo.com` to this project.
5. DNS propagates → both live. The catch-all redirects in step 1 catch anyone who bookmarked an old `eventquo.com/admin` URL during transition.

## Technical detail (skip if not interested)

- `BrowserRouter` stays. The hostname guard is a tiny effect in `App.tsx` that runs once on mount; SPA fallback already serves `index.html` on every path so deep links keep working.
- Sitemap is regenerated by `scripts/generate-sitemap.ts` — I'll trim its `entries` array to app routes (or skip the sitemap entirely on the app subdomain since `robots.txt` will disallow indexing).
- `robots.txt` for `app.eventquo.com` becomes `User-agent: *` `Disallow: /` to stop the app from being indexed (good — Google currently sees `/admin` etc. as 404s).
- Google Search Console verification token (already in `index.html`) stays on whichever project owns `eventquo.com` — I'll move it to the marketing project's `index.html`.
- The Lovable AI Quos, Stripe, Twilio, push, and all secrets stay on this project. The marketing project doesn't need Cloud at all.

## Risks

- **OAuth redirect URI mismatch** right after cutover if the Supabase Site URL update lags. We'll update it in step 1 so it's already in place when DNS flips.
- **Auth email links sent before APP_URL is updated** will point at `eventquo.com/...`. Once the catch-all redirect is live (step 1, deployed to the staging URL and then to `app.` after cutover), those links still work because `eventquo.com/reset-password` → 301 → `app.eventquo.com/reset-password`.
- **SEO**: the marketing site keeps `eventquo.com`, so backlinks and rankings are preserved.
