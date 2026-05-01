## Goal

Stop auto-redirecting logged-in users away from the public marketing site. Instead, show their account state in the navbar so they can navigate to their dashboard on demand — but they can also browse the marketing site freely.

## Changes

### 1. `src/pages/Index.tsx` — remove the forced redirect

Delete this block at the top of the `Index` component:

```tsx
const { user, role, loading } = useAuth();
if (!loading && user && role) {
  if (role === "super_admin" || role === "admin") return <Navigate to="/admin" replace />;
  if (role === "vendor") return <Navigate to="/vendor-portal" replace />;
  if (role === "staff") return <Navigate to="/staff" replace />;
  if (role === "client") return <Navigate to="/portal" replace />;
}
```

Also remove the now-unused `Navigate` and `useAuth` imports. Logged-in users will land on the homepage like everyone else.

### 2. `src/components/Navbar.tsx` — replace inline Dashboard/Sign Out with a "My Account" dropdown

**Desktop (when logged in):**
- Replace the current `Dashboard` button + `Sign Out` text link with a single trigger that shows:
  - User's avatar (small circle, ~32px) — fall back to initials in a circle when no avatar
  - Label "My Account" + chevron
- Click opens a dropdown menu styled like the existing Features/Modes dropdowns (white bg, border, shadow), containing:
  - User name (or email) + role label (small, muted) — header row, not clickable
  - "Go to Dashboard" → `getDashboardLink()`
  - "Profile Settings" → `/admin/profile` for admins, `/portal/profile` for clients, `/vendor-portal` otherwise (skip if no obvious profile route for that role)
  - Divider
  - "Sign Out" (with `LogOut` icon, destructive-tinted text)

**Desktop (logged out):** unchanged — existing Sign In + Start Free Trial buttons stay.

**Mobile menu (when logged in):** replace the Dashboard + Sign Out stacked buttons with:
- A small "My Account" header row showing avatar + name
- "Go to Dashboard" link (accent button)
- "Profile Settings" link (ghost)
- "Sign Out" button (muted)

**Mobile (logged out):** unchanged.

**Logo link:** keep the existing behavior where `client`/`vendor` logos point to their portal — it doesn't force a redirect, just changes where the logo links to. The user can still click "Home" in the nav to reach `/`.

### 3. Avatar source

Fetch `avatar_url` and `full_name` from the `profiles` table once on mount when `user` is set, in a small `useEffect` inside Navbar. Cache locally with `useState`. Fall back to `user.user_metadata?.avatar_url` and `user.email` initial.

## Files

- `src/pages/Index.tsx` — remove redirect block + unused imports.
- `src/components/Navbar.tsx` — add `MyAccountMenu` (desktop dropdown + mobile section), fetch profile avatar, keep all existing public links and dropdowns intact.

No DB, no edge function, no route changes. Existing protected routes (`/admin`, `/portal`, etc.) stay unchanged — guarded users hitting those still get the right behavior.