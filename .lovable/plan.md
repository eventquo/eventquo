

## Blog & SEO Content Engine

A full blog system managed from the Super Admin panel and rendered on the public marketing site to drive SEO traffic.

### Author experience (Super Admin → Blog)

A new "Blog" group in the Super Admin sidebar with two pages:

**Posts list** (`/super-admin/blog`)
- Table of all posts: title, status (Draft / Scheduled / Published), publish date, author, views.
- Filter by status, search by title.
- Buttons: "New Post", row actions (Edit, Duplicate, Preview, Unpublish, Delete).

**Post editor** (`/super-admin/blog/:id`)
- **Hero**: Title, slug (auto-generated from title, editable), cover image upload, excerpt (160 char counter), category dropdown, tags (chip input).
- **Content**: Reuses the existing Tiptap `RichTextEditor` — headings, bold/italic, lists, quotes, links, **inline images** (drag-drop or upload button → stored in the existing `email-assets` Supabase bucket and inserted as `<img>`), horizontal rules, alignment.
- **SEO block** (collapsible card):
  - Meta title (60 char counter, falls back to post title)
  - Meta description (160 char counter, falls back to excerpt)
  - Canonical URL override (optional)
  - OG image (defaults to cover image)
  - "noindex" toggle
  - Live Google search-result preview
- **Publish controls**: Status dropdown (Draft / Scheduled / Published), publish-date picker, "Save draft" + "Publish now" buttons, "View live" link once published.

### Public marketing site

**Blog index** (`/blog`) — listed in the main Navbar
- Hero header with title and search bar.
- Optional category pills above the grid.
- Responsive 3-column card grid (1 col mobile, 2 tablet) sorted by publish date desc.
- Each card: cover image, category badge, title, excerpt, author + date, read-time.
- Pagination (12 per page) with `?page=N`.

**Single post** (`/blog/:slug`)
- Full-width cover image + title + meta (author, date, read-time, category).
- Article body rendered from stored HTML (sanitized) with prose typography matching the existing marketing site.
- Per-post `<SEO>` block injects title, description, canonical, OG image, and Article JSON-LD (`@type: BlogPosting`) for rich Google results.
- Sticky social share bar: Copy link, X/Twitter, LinkedIn, Facebook, Email.
- "Related posts" (3 cards from same category) at the bottom.
- Final CTA card: "Try EventQuo free for 14 days".

**SEO infrastructure**
- Add all published posts to `public/sitemap.xml` (regenerated on publish via edge function or static include).
- Add `/blog` link to footer + main navigation.
- Each post gets canonical URL `https://eventquo.com/blog/{slug}`.
- View counter increments via lightweight RPC on page load.

### Database

New `blog_posts` table:
```text
id              uuid PK
slug            text UNIQUE NOT NULL
title           text NOT NULL
excerpt         text
cover_image_url text
content_html    text NOT NULL          -- Tiptap output
content_json    jsonb                  -- Tiptap doc (for re-edit fidelity)
category        text
tags            text[]
author_id       uuid → profiles.id
author_name     text                   -- denormalized snapshot
status          text                   -- 'draft' | 'scheduled' | 'published'
published_at    timestamptz
seo_title       text
seo_description text
seo_canonical   text
seo_og_image    text
seo_noindex     boolean default false
read_minutes    int                    -- auto-computed on save
view_count      int default 0
created_at, updated_at timestamptz
```

RLS:
- `SELECT` allowed publicly for `status = 'published' AND published_at <= now()`.
- All write operations restricted to `super_admin` via `is_super_admin()`.
- View-count increment via SECURITY DEFINER RPC (`increment_post_views(slug)`).

Sitemap fetched via a public RPC `get_published_blog_posts()` returning slug + updated_at.

### Files

| File | Change |
|---|---|
| Migration | Create `blog_posts` + RLS + `increment_post_views` RPC |
| `src/components/super-admin/SuperAdminLayout.tsx` | Add "Marketing → Blog" nav item |
| `src/pages/super-admin/SuperAdminBlog.tsx` | **New** — posts list |
| `src/pages/super-admin/SuperAdminBlogEditor.tsx` | **New** — editor + SEO block |
| `src/pages/Blog.tsx` | **New** — public blog index |
| `src/pages/BlogPost.tsx` | **New** — single post + share + JSON-LD |
| `src/components/blog/BlogCard.tsx`, `ShareBar.tsx`, `RelatedPosts.tsx` | **New** — shared UI |
| `src/components/Navbar.tsx` + `Footer.tsx` | Add "Blog" link |
| `src/lib/routes.ts` | Add `blog: "/blog"` |
| `src/App.tsx` | Wire up new routes |
| `public/sitemap.xml` or new `supabase/functions/blog-sitemap` | Serve dynamic sitemap |

### Out of scope (can come later)

- Comments / reactions
- Multi-author permissions beyond super admin
- Email-newsletter on publish
- Multi-language posts
- AI draft writer (could plug into Lovable AI later)

