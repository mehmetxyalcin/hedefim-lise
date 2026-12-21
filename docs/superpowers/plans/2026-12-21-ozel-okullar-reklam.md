# Özel okullar (ücretli tanıtım) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Paid private-school listings in their own section (`/ozel-okullar`), two labeled strips (home, `/okullar`), an admin section with date-bounded ads and privacy-free counters.

**Architecture:** New tables (`private_schools`, `private_school_photos`, `private_school_contracts`, `private_school_daily_stats`) with RLS that shows visitors only live rows; one SECURITY DEFINER RPC records counter events behind `FORM_RPC_SECRET`. Pure rules in `src/lib/private-schools.ts`; reads in `src/lib/private-schools-data.ts`; strips fetch client-side from a short-cached route so paid start dates are never late.

**Tech Stack:** Next.js 16 App Router, Supabase (supabase-js, RLS), Tailwind 4, node:test + PGlite, Leaflet (existing `SchoolMap`).

**Spec:** `docs/superpowers/specs/2026-12-21-ozel-okullar-reklam-design.md`

## Global Constraints

- Visitor-facing copy Turkish; code, commits, identifiers English.
- Every paid surface shows "Reklam"; no "en iyi/önerilen", no ratings, no score/OBP/Tercihlerime on private pages.
- Private schools never touch `schools` or any state-school query path.
- No visitor personal data; client hash = `visitorClientHash()` (daily salted, IP not stored).
- Live = `is_published AND ad_starts_on <= today(Europe/Istanbul) <= ad_ends_on`; same meaning in SQL and TS.
- No live DB migration and no push in this work; both need the user's approval.
- `requireAdmin()` result's `profile` must be checked in every admin action.

## Review Focus

1. Timezone edge: at 00:30 Istanbul time (21:30 UTC previous day) an ad ending "today" must still be live → test in Task 2 (`isLive` at UTC 21:30) and Task 1 (SQL uses `(now() at time zone 'Europe/Istanbul')::date`).
2. `internal_note` leak: visitor select of `private_school_contracts` must return zero rows/permission error → Task 1 test.
3. Counter spam: same client hash, same school/kind/day counted once; secret missing → refused; non-live school → refused → Task 1 tests.
4. Hostile URLs in admin input (`javascript:` website, non-YouTube video, malformed WhatsApp) must be rejected server-side → Task 2 tests + Task 4 action test.
5. No live schools: nav link hidden, `/ozel-okullar` 404, strip renders nothing (no empty frame) → Task 5 (`navItemsForLiveState` test).

---

### Task 1: Migration and database tests

**Files:**
- Create: `supabase/migrations/026_private_schools.sql`
- Test: `tests/private-schools.database.test.mjs`

**Interfaces:**
- Produces tables: `private_schools` (columns per spec; `slug` unique & `^[a-z0-9]+(-[a-z0-9]+)*$`; `ad_ends_on >= ad_starts_on`; coordinates pair + TR box like 024; `summary` ≤ 220; `programs`, `languages` text[]), `private_school_photos(id, private_school_id, image_url, alt_text, sort_order)`, `private_school_contracts(private_school_id pk/fk, internal_note)` admin-only, `private_school_daily_stats(private_school_id, day, kind, count)` admin-read-only.
- Produces SQL function `public.private_school_is_live(p_published boolean, p_start date, p_end date) returns boolean` (immutable-ish, used in policies).
- Produces RPC `public.record_private_school_event(p_secret text, p_school_id uuid, p_kind text, p_client_hash text) returns boolean` — true when counted, false when deduped; raises `form:forbidden` (42501) without secret, `ps:invalid` (22023) for bad kind/hash/non-live school. Dedupe table `private.private_school_event_seen(client_hash, day, school_id, kind)` PK; rows older than today deleted inside the call.
- Produces nav row `('Özel Okullar','/ozel-okullar', order 7, is_visible true)` inserted only if absent.

- [ ] Write tests (PGlite, setup copied from `tests/form-security.database.test.mjs` + `navigation_items`): visitor sees only live school and its photos (draft, future, expired hidden; ends-today visible); visitor/member get nothing from contracts and stats; member/visitor cannot write; admin can; RPC: no secret → rejects `/form:forbidden/`; bad kind → rejects; non-live school → rejects; first call true, repeat same hash/day false, count = 1; other hash → count 2; constraint violations (bad slug, end < start, half coordinates); nav row once after re-running migration.
- [ ] Run `node --test tests/private-schools.database.test.mjs` → FAIL (file missing).
- [ ] Write migration (BEGIN/COMMIT, idempotent `IF NOT EXISTS`/`DROP POLICY IF EXISTS`, grants like Supabase defaults).
- [ ] Run → PASS. Commit `feat: add private school listing tables`.

### Task 2: Pure rules and types

**Files:**
- Create: `src/lib/private-schools.ts`, `src/types/privateSchool.ts`
- Test: `tests/private-schools.test.mjs`

**Interfaces (produced):**
- `istanbulToday(now?: Date): string` (YYYY-MM-DD)
- `isLive(s: {isPublished: boolean; adStartsOn: string; adEndsOn: string}, today: string): boolean`
- `adStatus(s, today): "live" | "scheduled" | "expired" | "draft"`; `daysLeft(s, today): number`
- `normalizePhone(raw): string | null` (TR → `+90XXXXXXXXXX`), `whatsappLink(e164): string` (`https://wa.me/90…`)
- `youtubeId(raw): string | null` (watch, youtu.be, shorts, embed; 11-char id)
- `safeWebsite(raw): string | null` (http/https only, adds https:// when scheme missing)
- `instagramHandle(raw): string | null` (`@x`, URL or bare; `[A-Za-z0-9._]{1,30}`)
- `shuffle<T>(items: T[], random?: () => number): T[]` (Fisher–Yates, copy)
- `EVENT_KINDS` readonly tuple of the 9 kinds; `isEventKind(x): x is EventKind`
- `STRIP_LIMIT = 4`, `MAX_PHOTOS = 8`, `SUMMARY_MAX = 220`
- Types: `PrivateSchool`, `PrivateSchoolPhoto`, `PrivateSchoolCard` (slug, name, district, summary, programs, coverImageUrl, logoUrl, adEndsOn), `PrivateSchoolRow`, `mapPrivateSchool(row)`, `toCard(school)`, `PRIVATE_SCHOOL_PUBLIC_SELECT` (no contract join).

- [ ] Tests: `isLive` at `2026-12-21T21:30:00Z` with end `2026-12-22` → true and `istanbulToday` → `2026-12-22`; start/end boundaries; phone `0 (324) 123 45 67` → `+903241234567`, `5551234567` → `+905551234567`, `123` → null; youtube variants + `https://vimeo.com/1` → null; `javascript:alert(1)` → null, `ornek.k12.tr` → `https://ornek.k12.tr`; instagram `@okul.mersin`/URL; shuffle keeps members.
- [ ] FAIL → implement → PASS. Commit `feat: add private school rules`.

### Task 3: Reads, strip route, event route

**Files:**
- Create: `src/lib/private-schools-data.ts`, `src/app/api/ozel-okullar/serit/route.ts`, `src/app/api/ozel-okullar/olay/route.ts`
- Test: `tests/private-schools-routes.test.mjs`

**Interfaces:**
- `PRIVATE_SCHOOLS_TAG = "private-schools"`
- `getLivePrivateSchools(): Promise<PrivateSchool[]>` (unstable_cache 60 s, tag; RLS already filters, TS re-filters with `isLive`)
- `getLivePrivateSchool(slug): Promise<PrivateSchool | null>`; `hasLivePrivateSchools(): Promise<boolean>`
- GET `/api/ozel-okullar/serit` → `{ schools: PrivateSchoolCard[] }` of `showInStrips`, `Cache-Control: public, s-maxage=60`.
- POST `/api/ozel-okullar/olay` body `{ school: uuid, kind }` → 204 always to client (never leaks reason); skips bots (UA regex) and missing secret/hash; calls RPC with `formRpcSecret()` and `visitorClientHash("ps")`.
- [ ] Test the event route handler with mocked supabase/headers: valid → RPC called with secret & kind; bad kind/uuid/bot UA → RPC not called; always 204.
- [ ] FAIL → implement → PASS. Commit `feat: serve private school strips and count events`.

### Task 4: Admin section

**Files:**
- Create: `src/app/admin/ozel-okullar/{page.tsx,actions.ts,yeni/page.tsx,[id]/duzenle/page.tsx,[id]/onizleme/page.tsx,[id]/rapor/page.tsx,[id]/rapor/csv/route.ts}`, `src/components/admin/private-schools/PrivateSchoolForm.tsx`, `src/lib/admin-private-schools.ts`
- Modify: `src/components/admin/shell/nav.ts` (item "Özel okullar", icon `Megaphone`, after Meslek alanları)
- Test: `tests/private-school-actions.test.mjs`

**Interfaces:**
- `savePrivateSchool(prev, formData): Promise<PrivateSchoolFormState>` (same state shape as `BlogFormState`), `deletePrivateSchool(formData)`, `deletePrivateSchoolPhoto(formData)`, `movePrivateSchoolPhoto(formData)`; all check `profile`; refresh `PRIVATE_SCHOOLS_TAG`, `/ozel-okullar`, `/ozel-okullar/{slug}`, `/`, `/okullar`, `/sitemap.xml`.
- Photos and cover/logo upload to `school-images` bucket under `private/` via `shrinkImage` client-side (existing `ImageUploadField` pattern), server type check JPG/PNG/WebP/AVIF.
- `loadAdminPrivateSchools(supabase)` with status + last-30-day totals; `loadStats(supabase, id, from, to)`.
- [ ] Tests: non-admin (`profile: null`) → refused, no write; invalid website/video/phone/dates (end < start) → message, no write; valid → slug from Turkish name, normalized phone/whatsapp, contract upsert with internal note, revalidated paths include `/` and `/okullar`.
- [ ] FAIL → implement → PASS. Commit `feat: manage private school listings in admin`.

### Task 5: Visitor pages, strips, nav, sitemap

**Files:**
- Create: `src/app/(site)/ozel-okullar/page.tsx`, `src/app/(site)/ozel-okullar/[slug]/page.tsx`, `src/components/private-schools/{PrivateSchoolDirectory.tsx,PrivateSchoolPage.tsx,PrivateSchoolStrip.tsx,ContactActions.tsx,AdTag.tsx,useAdEvent.ts}`
- Modify: `src/components/layout/Navbar.tsx` (drop `/ozel-okullar` when `!hasLivePrivateSchools()`; logic in `navItemsForLiveState(items, live)` in `src/lib/private-schools.ts`), `src/app/(site)/page.tsx`, `src/app/(site)/okullar/page.tsx` (strip below pagination), `src/app/sitemap.ts`, `src/lib/agent-docs.ts` / `llms.txt` (one labeled line), `src/app/globals.css` (`.ilan` scope), `DESIGN.md`.
- Test: add `navItemsForLiveState` cases to `tests/private-schools.test.mjs`.
- Design: own scoped world `.ilan` that reads as "sponsored notice board": paper ground distinct from Exam Blue results, framed cards with a persistent "Reklam" tab, no score styling. Detail page: gallery, sticky contact actions on mobile, sections only when filled, `SchoolMap` reused, `rel="sponsored noopener"` on outbound, `School` JSON-LD without ratings. Events: `page_view` on mount, `list_impression`/`strip_impression` via IntersectionObserver ≥0.5, clicks via `sendBeacon`; once per session (`sessionStorage`).
- [ ] Tests for nav gating → FAIL → implement → PASS.
- [ ] Visual check with temporary uncommitted sample-data route at desktop and 375 px; delete it after. Commit `feat: show paid private school listings`.

### Task 6: Copy and docs

**Files:** `src/app/(site)/gizlilik/page.tsx`, `src/app/(site)/kullanim/page.tsx`, `src/components/about/AboutProject.tsx`, `PRODUCT.md`, `PROJECT_HANDOFF.md` (§31), README migration list if present.
- [ ] Add the texts in the spec ("Mevcut sayfalarda değişecek metinler"). Commit `docs: disclose paid private school listings`.

### Task 7: Verification

- [ ] `npm test`, `npx tsc --noEmit --incremental false`, `npx eslint .`, `npm run build` all clean; fix anything found.
