# Project memory

## Product intent & audience

- CampusWay: campus location directory/exploration app — Home, Explore Campus, Directory, Location Details, About, Academic Hub, auth pages.
- Multi-language UI (EN/HI/KN) via language context for page copy, names, and descriptions.
- Academic Hub supports student/professor roles with invite-token section joining and admin-approved professor access.
- Repo imported from GitHub as `CampusWay-Upload/project/` (one level below workspace root).

## Brand personality & voice

- Professional, clear, instructional tone; concise action-oriented contributor communication.
- "Verified data only" philosophy: walking directions and mapping gated to locations with precise, verified coordinates; UI explains why unofficial listings lack map pins.

## Visual design & UX direction

- Tailwind 3 with custom navy/teal palette; fonts Plus Jakarta Sans / Sora; lucide-react icons.
- Map (Leaflet + react-leaflet, lazy-loaded): OpenStreetMap tiles, dot markers, distinct selected/user markers, route polyline, auto-flying camera helper, popups with category/description/precision warnings.
- Explore: URL-param destination selection, browser geolocation, walking routes with distance/time and error handling.
- Directory/Home: URL-param search + category filters, live stats, category grid, quick-link chips.
- Auth: email validation, password-strength feedback, show/hide toggle, confirm-password matching.

## Decisions, constraints & rationale

- Stack: React 18 + TS + Vite 7, react-router v7, SWR, react-hook-form, supabase-js.
- Vite `envDir` points two levels up (workspace root) — env vars must live at `/home/project`, not project folder; missing vars throw a clear startup error.
- Env var names: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (fallbacks: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`); `.env.example` documents them, no `.env` exists.
- Admin role only via DB (`profiles.is_admin`, security-definer helper); profiles auto-created at signup via trigger.
- Academic Hub RPCs: `join_academic_section`, `get_academic_section_roster`, `list_professor_access_requests`, `request_academic_professor_access`, `review_professor_access_request`, `create_academic_section`, `create_academic_invite`, `revoke_academic_invite`; RLS policies enforce access server-side.
- Two conflicting migration sets: root `supabase/migrations/` (applied: `campus_locations`, `faqs`, `profiles`, seed) vs project-folder set (NOT applied: verified locations, `campus_categories`, `campus_directory_entries`, full Academic Hub schema). Frontend depends on the unapplied set; `campus_locations` definitions differ between the two.
- Static inspection found no broken imports; typecheck/build not run (deps not installed, per user request).

## Open questions & assumptions

- Dependencies not installed; first install must run inside `CampusWay-Upload/project/`.
- Env vars need to be provided at workspace root or via hosting injection before app will start.
- Project-folder migrations must be applied and the duplicate `campus_locations` definitions reconciled before Directory/Home stats/Academic Hub work against the live DB.
- Live auth flow and email provider configuration still unverified.