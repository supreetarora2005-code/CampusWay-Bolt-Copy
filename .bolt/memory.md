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
- Vite `envDir` points two levels up — env config lives only at `/home/project/.env` (workspace root), which now exists with exactly two vars: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; key names correct, only values need changing. Fallback `NEXT_PUBLIC_…` names are unused.
- Intended Supabase project is `qfkgutbtqbpeghoicsjc`; current `.env` still points at old project `hheaktwfvzkcnfvybrzd` (URL + anon key both need updating).
- Bolt workspace's Supabase integration is also bound to the old `hheaktwf…` project — must be re-linked by the user (Bolt connection settings) before DB tools can inspect `qfkgutbt…`.
- `qfkgutbt…` confirmed reachable (standard unauthorized REST response, healthy); its schema (7 tables / 13 functions / 18 policies expected) not yet verifiable from workspace — user has verified on their side.
- Admin role only via DB (`profiles.is_admin`, security-definer helper); profiles auto-created at signup via trigger.
- Academic Hub RPCs: `join_academic_section`, `get_academic_section_roster`, `list_professor_access_requests`, `request_academic_professor_access`, `review_professor_access_request`, `create_academic_section`, `create_academic_invite`, `revoke_academic_invite`; RLS enforced server-side.
- Two conflicting migration sets: root `supabase/migrations/` (applied to old project: `campus_locations`, `faqs`, `profiles`, seed) vs project-folder set (verified locations, `campus_categories`, `campus_directory_entries`, full Academic Hub schema). `campus_locations` definitions differ between the two.
- Strict user constraints: no migration apply/modify, no code or schema changes, never expose secret keys; anon/publishable key (from Supabase dashboard → Project Settings → API) is browser-safe, `service_role` must never be used in frontend.
- Static inspection found no broken imports; typecheck/build not run (deps not installed, per user request).

## Open questions & assumptions

- Awaiting user approval before updating the two `.env` values; workspace Supabase re-link must be done by the user (outside assistant's reach).
- App restart needed after env change; live auth flow and email provider config on `qfkgutbt…` still unverified.
- Dependencies not installed; first install must run inside `CampusWay-Upload/project/`.
- Project-folder migrations vs applied root set still unreconciled; Directory/Home stats/Academic Hub depend on the unapplied schema (expected present on `qfkgutbt…`, pending verification after re-link).