# Blog Writer Overhaul + Public Blog Polish

Three connected improvements: (1) make the post editor a full-canvas experience like the floor planner / email builder, (2) add real link tools including "link to another post," and (3) polish the public blog with Poppins headings and a sidebar.

## 1. Canvas-style blog editor

Convert `SuperAdminBlogEditor` from a stacked form inside the admin layout into a dedicated full-screen workspace, matching the pattern used by `AdminFloorPlan` → `SeatingPlanBuilder` and the email builder.

Layout (full viewport, no admin chrome):

```text
┌────────────────────────────────────────────────────────────────┐
│  ← Back   [Title here ……………………]   Draft ▾   Save   Publish    │
├──────────────────────┬─────────────────────────────────────────┤
│                      │                                         │
│   CONTENT CANVAS     │   POST SETTINGS (right rail, ~340px)    │
│   (centered ~760px,  │   • Slug                                │
│    paper-style card  │   • Cover image                         │
│    on dark bg,       │   • Excerpt (counter)                   │
│    sticky toolbar)   │   • Category / Author                   │
│                      │   • Tags                                │
│                      │   • Status + scheduled date             │
│                      │   • SEO (collapsible)                   │
│                      │   • View count / read time              │
└──────────────────────┴─────────────────────────────────────────┘
```

- New route `/super-admin/blog/:id/edit` rendered **outside** `SuperAdminLayout` (sibling to `AdminFloorPlan` pattern) so it uses the entire screen. Old route stays for the listing.
- The current "fullscreen overlay" code in the editor is removed — the whole page is now that experience.
- Toolbar sticks to the top of the canvas as you scroll. Right rail scrolls independently.
- Auto-save draft on idle (debounced ~1.5s) plus explicit Save/Publish buttons, mirroring email builder behavior.
- Mobile: right rail collapses into a "Settings" drawer triggered from the top bar.

## 2. Real link editing (incl. linking to other posts)

The Tiptap toolbar already exposes a link button, but it opens `LinkTagDialog` which is built for marketing tag tracking. Replace the dialog used in the **blog editor** with a new `BlogLinkDialog` (the email builder keeps `LinkTagDialog`).

`BlogLinkDialog` features:
- Tabs: **External URL**, **Blog post**, **Page** (About, Pricing, Features, etc.).
- "Blog post" tab: searchable list of published `blog_posts` (title + category + slug). Selecting one inserts an internal link to `/blog/{slug}`, with the post title prefilled as link text if no text is selected.
- "Page" tab: a curated list pulled from `ROUTES` (Home, Pricing, Features, Contact, Book Demo, etc.).
- Standard URL field with `https://` prefill, plus an "Open in new tab" toggle (writes `target="_blank" rel="noopener"`).
- Edit existing link: detects current selection, prefills URL, allows Remove.

Wire it into `RichTextEditor` via a new optional prop `linkVariant: "blog" | "email"` (default keeps current behavior) so we don't disturb the email builder.

## 3. Public blog: Poppins headings + sidebar

**Typography**
- `tailwind.config.ts`: replace the misleading `serif: ['Poppins',…]` mapping with explicit semantic families:
  - `sans: ['Raleway', …]` (unchanged body)
  - `display: ['Poppins', …]` (headings)
  - keep a `serif` alias only where existing pages still need it
- `index.css`: replace `@apply font-serif` on `h1–h6` with `@apply font-display`, and rewrite `.blog-prose h1/h2/h3` to use Poppins instead of Playfair Display.
- `BlogCard`, `BlogPost`, `RelatedPosts` already use `font-display` — they will pick up Poppins automatically once the alias is defined.
- Visual check on `Blog.tsx`, `BlogPost.tsx`, `RelatedPosts.tsx` to confirm no hard-coded Playfair remains.

**Sidebar on the public blog post page** (`BlogPost.tsx`)

Switch the article container from `max-w-3xl` to a 2-column grid on `lg+`:

```text
┌──────────────────────────┬──────────────────────┐
│  Article body            │  Sticky sidebar      │
│  (max-w-2xl)             │  • Author mini-card  │
│                          │  • Free trial CTA    │
│                          │  • "More in {cat}"   │
│                          │    (3 related posts) │
│                          │  • Newsletter signup │
│                          │  • Share buttons     │
└──────────────────────────┴──────────────────────┘
```

- New component `src/components/blog/BlogSidebar.tsx` containing CTA card + similar-posts list (reuses the `RelatedPosts` query, limit 4, compact list layout) + ShareBar moved up from the footer.
- Sidebar `sticky top-24`, scrolls with article.
- On `<lg`, sidebar stacks below the article body (existing `RelatedPosts` section stays at the bottom for `<lg` only, hidden on `lg+` to avoid duplication).

## Technical notes

- Files to add:
  - `src/components/admin/BlogLinkDialog.tsx`
  - `src/components/blog/BlogSidebar.tsx`
  - `src/pages/super-admin/SuperAdminBlogEditorCanvas.tsx` (new full-screen route component; old file can be replaced rather than kept dual)
- Files to edit:
  - `src/App.tsx` – register new editor route outside `SuperAdminLayout`
  - `src/components/admin/RichTextEditor.tsx` – `linkVariant` prop, swap dialog when `blog`
  - `src/pages/super-admin/SuperAdminBlog.tsx` – update edit links to new route
  - `src/pages/BlogPost.tsx` – sidebar grid + responsive hiding of bottom related posts
  - `src/index.css`, `tailwind.config.ts` – Poppins headings tokens
- No DB migrations required; uses existing `blog_posts` columns.
- Auto-save reuses the existing `save(false)` path with a debounced wrapper; no new endpoints.
