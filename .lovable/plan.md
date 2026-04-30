## TV Goals Dashboard

A full-screen, kiosk-style dashboard that you display on a TV. It shows goals (e.g. "5 trials today", "25 bookings this week") with big numbers, progress bars, and celebration animations when you hit them. Goals are tied to your existing **Saved Filters** so you can target any segment (trials, new contacts, vendors signed, etc.). Each TV is paired once with a 6-digit code — no awkward TV logins.

---

### 1. Goal management (admin side)

New page: **Admin → Settings → TV Dashboard** (or top-level "TVs" — confirm placement).

For each goal you configure:
- **Name** (e.g. "Trials This Week")
- **Saved filter** (dropdown of your existing saved filters across contacts/events/vendors)
- **Target number** (e.g. 25)
- **Period**: Daily / Weekly (Mon–Sun) / Monthly / Custom range
- **Color theme** (matches existing widget themes)
- **Display order**

The "current count" is computed exactly like the existing `CustomWidgetCard` does — runs the saved filter, scoped to `org_id`, with a date filter applied for the period (e.g. `created_at >= start_of_week`).

You can also create multiple **boards** (e.g. "Sales TV", "Ops TV") so different TVs can show different goal sets.

### 2. TV pairing (no TV login needed)

```text
TV browser                 Phone/laptop (logged in admin)
-----------                ------------------------------
Open /tv         →
Shows code:                 Go to Settings → TV Dashboard
"  482-913  "              → Click "Pair a TV"
                           → Enter 482-913
                           → Pick which board to show
                           ← TV unlocks, starts showing goals
```

- TV gets a long-lived signed device token saved in `localStorage`. Re-pairs automatically on next load.
- You can rename, see "last seen", switch board, or revoke any TV from the admin page.
- No password ever touches the TV.

### 3. The TV display

Full-screen dark layout, optimized for viewing across a room. One goal at a time, auto-rotating every ~12 seconds. Shows:

- Huge count (e.g. **17**) with the target ("of 25")
- Big horizontal progress bar with smooth fill animation
- Goal name + period label ("This Week" / "Today")
- Sparkline of progress through the period
- Org name + logo in corner

When a goal is **hit (≥100%)**:
- Confetti burst
- "GOAL HIT 🎉" overlay
- Progress bar pulses gold
- Plays sound (optional, off by default — TVs are usually muted)

Counts auto-refresh every 60s. Realtime tick on the clock. Survives reloads & network blips.

---

### Technical details

**New tables**
- `tv_goal_boards` — `id, org_id, name, created_by, created_at` (a board = a set of goals shown on one TV)
- `tv_goals` — `id, board_id, org_id, name, saved_filter_id, target, period (daily|weekly|monthly|custom), custom_from, custom_to, color_theme, sort_order`
- `tv_devices` — `id, org_id, board_id, name, device_token (hashed), pairing_code, pairing_expires_at, last_seen_at, paired_at, revoked_at`

All tables have RLS scoped to `org_id` via `get_user_org_id()` (existing pattern).

**Edge functions**
- `tv-pair-start` — TV calls anonymously, gets a 6-digit code + pending device row (10 min expiry). Returns code + temp poll token.
- `tv-pair-complete` — Admin (auth required) submits code + board_id, marks device paired, returns nothing to admin.
- `tv-poll-pairing` — TV polls with temp poll token until paired; on success returns long-lived `device_token`.
- `tv-board-data` — TV calls with `device_token`; verifies device, looks up board, runs each goal's saved filter (reusing `CustomWidgetCard`'s query logic moved into a shared util), returns `{ goals: [{ name, count, target, period, color, progressPct }] }`. No JWT, custom auth via device token.

**New routes**
- `/tv` — public, full-screen. Shows pairing code if unpaired, otherwise the rotating goal display.
- `/admin/settings/tv-dashboard` — manage boards, goals, paired TVs.

**Reused logic**
- Filter→count query logic is currently inline in `CustomWidgetCard.tsx`. Extract to `src/lib/savedFilterCount.ts` so the edge function and the existing dashboard widget share one implementation. Add a `dateRange` parameter to scope by period.

**Period date math**
- Daily: today 00:00 → now (org timezone — pull from `organizations` if present, else UTC)
- Weekly: Monday 00:00 → now
- Monthly: 1st of month 00:00 → now
- Custom: explicit from/to

**Display**
- New page `src/pages/TVDashboard.tsx` + components in `src/components/tv/` (`GoalSlide.tsx`, `ProgressBar.tsx`, `ConfettiBurst.tsx`, `PairingScreen.tsx`).
- Use `canvas-confetti` (small dep) for celebrations.
- Auto-rotate via `setInterval`; refresh data every 60s; reconnect with backoff on errors.
- Memoize "already celebrated this period" per goal in `localStorage` so confetti doesn't replay every refresh.

**Security notes**
- Device token is opaque random (32 bytes), stored hashed in DB, only the TV holds the plaintext.
- `tv-board-data` is the only function the TV hits regularly — it returns aggregate counts only, never raw rows. So a stolen TV token only leaks the same numbers shown on screen.
- Admin can revoke any device instantly.

---

### Out of scope (ask if you want these)
- Multiple goals visible on screen at once (grid layout) — current plan is one-at-a-time rotating.
- Historical goal performance charts / "you hit goal 4 weeks in a row".
- Per-user (instead of org-wide) goal attribution / leaderboards.
- Slack/email alert when a goal is hit.