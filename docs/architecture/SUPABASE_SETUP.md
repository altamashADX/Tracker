# Connecting Supabase Sync to Your Vercel Deployment

Tracker stays **local-first and usable offline with no account**. Adding Supabase enables cross-device sync (phone ↔ laptop) with IndexedDB offline caching, optimistic revision concurrency (no silent overwrites), and device revocation.

## 1. Create a Supabase Project & Run the Schema

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query**.
3. Paste and run [`supabase/migrations/001_tracker_sync.sql`](../../supabase/migrations/001_tracker_sync.sql).

This creates:
- `public.tracker_devices` (active & revoked devices, protected by RLS)
- `public.tracker_snapshots` (one revision-tracked workspace snapshot per user, protected by RLS)
- `public.push_tracker_snapshot(...)` (atomic RPC checking revision and device revocation)

## 2. Enable Auth Redirect URLs

In **Supabase → Authentication → URL Configuration**:
- Set **Site URL** to your production Vercel URL (e.g., `https://your-tracker.vercel.app`).
- Add `http://localhost:5173` (optional local dev) and `https://*.vercel.app` (preview deployments) to **Redirect URLs**.
- **Email** auth is enabled by default (both Email + Password and Magic Link work).

## 3. Add Environment Variables in Vercel

In **Vercel → Project → Settings → Environment Variables**, add:
- `VITE_SUPABASE_URL` — Project URL (`https://<ref>.supabase.co`)
- `VITE_SUPABASE_ANON_KEY` — Project `anon` / publishable key (**never** the `service_role` secret!)

Trigger a redeploy in Vercel.

## 4. Sign In Across Devices

Open Tracker → **Settings → Cross-Device Sync** on each device and sign in with the same email:
- Changes persist immediately to local IndexedDB first, even offline.
- When online, Tracker syncs via `push_tracker_snapshot`.
- If two devices modify data offline before syncing, Tracker pauses and opens a **Sync Conflict** dialog (`Keep Local` / `Use Cloud` / `Export Local Backup`) instead of silently overwriting.
- You can revoke any device from **Settings → Connected Devices** at any time without losing your local data.
