# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

`SPEC.md`'s original three phases (per its own "Vorgehen" section) are all done:

1. ✅ Projekt-Setup, Datenmodell, Speicherung — **done**
2. ✅ Algorithmus mit Tests und Simulationsskript — **done**
3. ✅ Oberfläche für den kompletten Ablauf, Export und Import — **done**

`SPEC.md` still says "kein Login"/"kein Hosting" and lists Login under "Nicht im Umfang" — this is
now **stale**. The user has explicitly asked for a multi-tenant backend + login (multiple clubs,
each with exactly one Trainer login and one shared Member login), superseding those exclusions.
This is being built as a
new set of phases on top of the original three, approved in
`~/.claude/plans/imperative-napping-rose.md` (read it in full for the binding architecture
decisions — backend stack, DB schema, API surface, auth/role model):

- A. ✅ Monorepo scaffold (`apps/frontend`, `apps/backend`, `packages/shared-types`) + DB schema +
  first migration — **done**, see "Current architecture (Phase A)" below.
- B. ✅ Auth/session + roles (Trainer/Member) + CLI provisioning scripts + `LoginView.vue` +
  role-gated `App.vue` — **done**, see "Current architecture (Phase B)" below.
- C. ✅ `/api/members` + `/api/training-days` backend routes; `members`/`trainingDay` Pinia stores
  ported from `localStorage` to the new API; confirmed-state polling in `DayOverviewView.vue` for
  Member accounts — **done**, see "Current architecture (Phase C)" below. Logging in and using the
  app now actually persists to the database.
- D. ⬜ Wire `DataView.vue` import to a new `/api/import` endpoint. Import is currently disabled in
  the UI with a "noch nicht verfügbar" note (export still works, reading from the now API-backed
  stores).
- E. ⬜ Rewrite `SPEC.md`'s "Nicht im Umfang" and this file's phase list once D ships.

Read `SPEC.md` in full before making any change — it is still the source of truth for the
scheduling rules, data model, and the original UI flow (steps 1–11), none of which this backend
work changes. Only its login/backend/hosting exclusions are superseded, per above.

## Commands

Package manager is **pnpm** (pinned via `packageManager` in the root `package.json`; see root
`pnpm-workspace.yaml` for the `esbuild`/`bcrypt` build-script approvals needed on a clean
`pnpm install`). This is a **pnpm workspace monorepo** since Phase A (see "Current architecture
(Phase A)" below) — run these from the repo root:

- `pnpm install` — install dependencies for every package.
- `pnpm dev:frontend` — start the Vite dev server only. Since Phase C, this alone is not enough to
  actually use the app: `members`/`trainingDay` are API-backed now, so without a reachable backend
  you're stuck on the login screen (`auth.fetchMe()` fails) — use `pnpm dev` instead unless you
  only need to run the frontend test suite (which mocks the API layer, see "Current architecture
  (Phase C)").
- `pnpm dev:backend` — start the Express backend (`apps/backend`) with `tsx watch`. Needs
  `apps/backend/.env` (copy from root `.env.example`) and a reachable Postgres (`pnpm db:up` via
  `docker-compose.yml`, then `pnpm db:migrate`).
- `pnpm dev` — both of the above concurrently (via `concurrently`).
- `pnpm build` — builds every package (`pnpm -r run build`): `vue-tsc -b && vite build` for
  `apps/frontend`, `tsc` for `apps/backend`.
- `pnpm test` — runs every package's Vitest suite once (`pnpm -r run test`).
- Frontend-only test run: `pnpm --filter @santulan/frontend test`. Single test file:
  `pnpm --filter @santulan/frontend exec vitest run src/stores/__tests__/members.spec.ts`
  (paths are now relative to `apps/frontend/`, not the repo root).
- Backend-only test run: `pnpm --filter @santulan/backend test` — needs a real, migrated
  Postgres reachable at `apps/backend/.env`'s `DATABASE_URL` (or `TEST_DATABASE_URL`); see the
  sandbox-limitation note under "Current architecture (Phase A)".
- `pnpm --filter @santulan/frontend run simulate [-- --tolerance=<Punkte>]` — runs the four
  SPEC.md scenarios, 10 rounds each, and prints a fairness table (see "Current architecture
  (Phase 2)" below). Tolerance defaults to `defaultSchedulerConfig.balanceTolerance` (0) if
  omitted.

## What this app is

A badminton club coach uses this on a laptop during training to assign players to doubles/singles
courts each round, tracking fairness (balanced team strength, varied partners/opponents) within a
single training day. It was originally built as a local-only single-page app with no backend/login
(per `SPEC.md`) and is now (Phase A onward, see "Project status") being extended into a
multi-tenant app with a real backend, so multiple clubs can each log in to their own separate
data.

## Tech stack

Frontend (mandated by `SPEC.md`):
- Vue 3, Composition API, `<script setup>`, TypeScript, Vite
- Tailwind CSS
- Pinia for state — `members`/`trainingDay` are API-backed since Phase C (no more
  `persist: true`/`localStorage`); `roundDraft`/`auth` remain deliberately non-persisted (see
  "Current architecture (Phase 3)"/"(Phase B)")
- Vitest for tests
- Code/identifiers in English; all UI text in German
- Any additional dependency (e.g. for drag & drop) must be justified in one sentence — don't add
  libraries that don't save real work

Backend (new since Phase A, not in `SPEC.md` — see `~/.claude/plans/imperative-napping-rose.md`):
- Node.js + TypeScript, Express 5
- PostgreSQL via Drizzle ORM + drizzle-kit (migrations committed under
  `apps/backend/drizzle/migrations/`)
- Session-cookie auth (`express-session` + `connect-pg-simple`, no Redis/JWT)
- Vitest + supertest for backend tests, run against a real migrated Postgres (no mocking)

## Architecture decisions already resolved (not obvious from SPEC.md alone)

These ambiguities in `SPEC.md`'s scheduling rules were raised and resolved with the user before
implementation began — treat them as binding, not as open questions:

- **Rank/strength basis:** A player's strength is `n − position` in the *full* strength order of
  all attendees that day (`n` = total attendees), not a renumbering within just the doubles
  subset. Players on pause/singles leave gaps in the numbering; doubles players keep their
  original absolute strength value.
- **Multi-court balance objective:** When multiple fields play simultaneously, "best possible
  balance" means minimizing the *maximum* (worst-case) per-court team-strength difference across
  all courts (minimax), not the sum and not a lexicographic comparison.
- **Day lifecycle:** Only one Trainingstag can be "running" at a time. Starting a new one while
  another is running must be blocked/warned until the current one is explicitly ended via a
  "Trainingstag beenden" action — there is no automatic close.
- **Repetition penalty shape:** Partner/opponent repetition penalties escalate quadratically:
  `partnerPenalty(k) = k² · partnerWeight`, `opponentPenalty(k) = k² · opponentWeight`, with
  `opponentWeight` defaulting to half of `partnerWeight`. Both weights and the balance tolerance
  live in a commented config file in `src/scheduler/`.

## Current architecture (Phase 1)

Note: every `src/...` path below is relative to `apps/frontend/` since Phase A's monorepo move
(e.g. `src/stores/members.ts` now lives at `apps/frontend/src/stores/members.ts`), **except**
`src/types/index.ts` itself, which moved to `packages/shared-types/src/index.ts` (same content,
new location — both `apps/frontend` and `apps/backend` import it as
`@santulan/shared-types`). Paths are left unprefixed here to avoid rewriting every
reference; see "Current architecture (Phase A)" below for the full new layout.

- `src/types/index.ts` — the data model: `Member`, `TrainingDay` (holds the full-attendee
  `strengthOrder`, see rank/strength basis above), `Round`, `DoubleCourt`, `SinglesMatch`,
  `AppData` (shape for future export/import).
- `src/stores/members.ts` — Pinia store for the permanent member list (add/rename/archive),
  `persist: true`.
- `src/stores/trainingDay.ts` — Pinia store for the current running Trainingstag plus an array
  of finished ones, also `persist: true`. Enforces the day-lifecycle rule above
  (`startDay()` throws if one is already running; `finishDay()` must be called explicitly).
  `confirmRound()`/`undoLastRound()` are the only way rounds enter/leave history.
- `src/scheduler/` — the pure-TypeScript scheduling algorithm (no Vue dependency), built in
  Phase 2. See "Current architecture (Phase 2)" below.
- `src/test/setupPinia.ts` — shared `freshPinia()` test helper. **Required reading before writing
  any store test:** this Pinia version only moves plugins from `pinia.use()`'s internal
  `toBeInstalled` queue into the active plugin list when `app.use(pinia)` runs — calling
  `setActivePinia()` alone, without installing into a (even dummy) Vue app, silently makes
  `pinia-plugin-persistedstate` a no-op. `freshPinia()` creates a throwaway `createApp({})` and
  calls `app.use(pinia)` to trigger this correctly; reuse it instead of hand-rolling Pinia setup
  in new tests. `main.ts` already does the real `createApp(App).use(pinia)`, so this only matters
  for tests.
- Persistence writes via the plugin are batched through Vue's reactivity scheduler, not
  synchronous — tests that mutate a store and then simulate a reload must `await nextTick()`
  first (see the existing store tests for the pattern).
- Tailwind CSS v4 is wired through `@tailwindcss/postcss` in `vite.config.ts`'s `css.postcss`
  block (no separate `tailwind.config.*`); `src/style.css` is just `@import 'tailwindcss';`.

## Current architecture (Phase 2)

- `src/scheduler/scheduleDoubles.ts` — the core algorithm. Implemented as a **two-stage local
  search** (multiple random restarts + player-swap improvement, exactly as SPEC.md's "Suche"
  section describes — not a closed-form/greedy solver):
  1. Stage 1 minimizes the minimax team-strength difference across all courts. Whatever this
     search finds *is* "die bestmögliche Balance" per SPEC.md's own wording ("Ist keine exakt
     ausgeglichene Einteilung möglich, gilt die bestmögliche als Maßstab") — there is no separate
     exact/combinatorial ground truth to match against.
  2. Stage 2 re-searches (seeded with stage 1's own best solution, so it can never do worse)
     minimizing repetition penalties, but only among solutions within `balanceTolerance` of
     stage 1's result — a hard penalty term makes anything outside that window lose every
     comparison. Ties fall back to the smaller diff (SPEC.md: "bei Gleichstand die geringere
     Differenz").
  - `RESTARTS`/`SWAPS_PER_RESTART` constants control search effort (performance tuning, not
    fairness policy — unlike `balanceTolerance`/weights they intentionally don't live in
    `config.ts`).
- `src/scheduler/history.ts` — `buildPairCounts(history, discardedProposals)` derives how often
  two players were partners/opponents **purely from `Round[]`** (today's confirmed rounds) plus
  this round's discarded retry proposals — there is no separate stored counter. Opponent counts
  include singles matches (SPEC.md: "Gegner aus Einzeln zählen mit"). Discarded proposals are
  folded into the same counts as real history, which is what stops repeated `Retry` calls from
  oscillating between two solutions (SPEC.md: "Mehrfaches Retry darf nicht zwischen zwei Lösungen
  hin und her springen") — a previously-discarded pairing keeps getting more expensive, it's
  never forgotten within the round.
- `src/scheduler/penalties.ts` — `partnerPenalty`/`opponentPenalty` implement the quadratic
  escalation from `config.ts`. The *absolute* weight values are functionally irrelevant (only
  their ratio and the quadratic shape affect which proposal wins) — they matter only if penalty
  values are ever surfaced in the UI.
- `src/scheduler/attendance.ts` — `computeAttendanceSplit(n, f)` implements the separate
  pause/singles-count rules from SPEC.md ("Regeln für Pause und Einzel"). Returns a discriminated
  union (`{ ok: true, ... } | { ok: false, message }`) instead of throwing, per SPEC.md's
  "verständlicher Hinweis statt eines Fehlers" for fewer than 2 attendees.
- `src/scheduler/balance.ts` — pure `teamStrength`/`courtDiff`/`maxDiffAcrossCourts` helpers.
- `src/scheduler/rng.ts` — `createRng(seed)` (mulberry32) for reproducible searches; no
  dependency needed, it's a few lines.
- `scripts/simulate.ts` (run via `pnpm simulate`, needs the new `tsx` dev dependency to
  execute TypeScript directly without a build step) — **uses relative imports, not the `@/*`
  alias**: `tsx` doesn't pick up `paths` from `tsconfig.app.json` through the root
  `tsconfig.json`'s project references, so `@/scheduler` fails to resolve there even though it
  works everywhere else (Vite, Vitest, `vue-tsc`). Simulates each SPEC.md scenario for 10 rounds
  with a fixed rank order, feeding each round's result back into `history` for the next; players
  needing a pause/Einzel are picked by lowest running counter, mirroring the rule the simulate
  script itself is required to follow (SPEC.md). Raising `--tolerance` trades balance for partner
  variety exactly as intended — verified by running the script at tolerance 0 vs. a higher value.

## Current architecture (Phase 3)

- **No vue-router.** SPEC.md describes one continuous flow, not navigable URLs. `App.vue` holds
  three always-mounted views (`v-show`, not `v-if`, so local component state survives tab
  switches) behind a plain `ref<Tab>` tab strip: `TrainingDayView` (the SPEC.md step 1-10 flow),
  `DayOverviewView` (step 11), `DataView` (export/import).
- **`src/stores/roundDraft.ts`** is the new non-persisted store holding the round currently being
  built (pause/singles selection, the live `DoubleCourtProposal[]`, accumulated discarded
  proposals for Retry). It is the only caller of `scheduleDoubles`/`computeAttendanceSplit` from
  Phase 2 — components never call the scheduler directly. Deliberately NOT persisted: a reload
  mid-round just drops back to the pause/singles-selection step; the `trainingDay` store (and
  thus all confirmed history) is untouched.
  - `togglePaused`/`toggleSingles` are locked out once `doublesCourts` is set (throws) — after
    "Einteilung starten", moving someone between roles is **only** possible through `swap`
    (SPEC.md step 8 is explicit that swapping covers Doppel/Einzel/Pause alike).
  - `swap(a, b)` works by `locate()`-ing each id's current slot (court+team+position, singles
    slot, or paused index) and writing the other id into that same slot — one generic mechanism
    for all three roles, rather than three special-cased swap functions.
  - `retry()` passes `[...discardedProposals, doublesCourts]` as the new discarded set — each
    further retry remembers *all* previous attempts this round, not just the last one (this is
    what Phase 2's anti-oscillation guarantee in `scheduleDoubles` relies on).
- **vuedraggable** (`StrengthOrderList.vue`) is the one new runtime dependency — SPEC.md itself
  names drag-and-drop as a pre-approved reason to add a library; hand-rolling touch-friendly
  reordering correctly is the part not worth re-doing.
- **`members.replaceAll`/`trainingDay.replaceAll`** actions exist solely for `DataView`'s JSON
  import — added so the import flow doesn't reach into `$patch` from a component.
- **Swap-by-click UX**: `RoundProposal.vue` keeps a local `selected` ref; first click on a player
  selects them (highlighted), second click on a *different* player calls `roundDraft.swap`,
  clicking the same player again deselects. Purely local component state, not store state — it's
  UI-only and never needs to survive anything.
- **No browser-based UI verification was possible in this sandbox.** `chromium-cli` isn't
  installed, and a from-scratch Playwright/Chromium install fails at launch
  (`libasound.so.2` missing) with no path to fix it — `apt-get` itself is permission-denied here,
  not just privilege-escalation-denied. Substituted with a `@vue/test-utils` integration test
  (`src/views/__tests__/TrainingDayView.spec.ts`) that mounts the real `TrainingDayView` tree
  with real (non-mocked) Pinia stores and drives it by DOM clicks through the entire SPEC.md flow
  once (start day → build roster → pause/singles → start proposal → retry → swap → confirm).
  Two jsdom-specific gotchas surfaced while writing it, both worth knowing for future UI tests in
  this repo: (1) `.trigger('click')` on a `type="submit"` button does **not** fire the form's
  `submit` event in jsdom the way a real/trusted click does — trigger `'submit'` on the `<form>`
  element itself instead; (2) querying `wrapper.findAll('button')` across the whole mounted tree
  is unreliable once multiple sections repeat the same player name (e.g. the Mitglieder-roster
  button and the Vorschlag's swap button both say "Spieler 3") — scope the query to the specific
  `<section>` first. If real browser testing is ever needed, running outside this sandbox (or
  getting `libasound2` installed) would unblock `chromium-cli`/Playwright.

## Current architecture (Phase A)

- Monorepo move: `apps/frontend` (everything that used to be the repo root — `src/`, `public/`,
  `scripts/`, `vite.config.ts`, etc.), `apps/backend` (new Express/Drizzle/Postgres project),
  `packages/shared-types` (the `Member`/`TrainingDay`/`Round`/... domain types, moved verbatim
  from `src/types/index.ts`, plus new `dto.ts` API request/response shapes and a `validation.ts`
  zod schema for the future import endpoint). Root `pnpm-workspace.yaml` now has a real
  `packages:` glob; root `tsconfig.json` is project-references-only, pointing at all four
  sub-projects' own tsconfigs. `tsconfig.base.json` (new, root) holds the strict compiler options
  shared by all of them.
- `apps/backend/src/db/schema.ts` — Drizzle table defs for `clubs` (`name` is `unique` — needed so
  the CLI provisioning scripts can look a club up by its display name alone, see below; tenant
  only, no auth columns), `users` (`club_id` FK, `username` unique — a free-chosen login name, not
  an email;
  there is no email field anywhere on `users`, by explicit user decision: no self-service signup
  means no need for an email-confirmation flow — `password_hash`, `role` CHECK'd to
  `'trainer'|'member'`, plus a **unique index** `users_club_role_unique` on `(club_id, role)` —
  per the user's explicit requirement, exactly one Trainer login and one shared Member login per
  club, never open-ended multi-user; a second insert for the same club+role fails at the DB layer
  rather than silently succeeding), `members`, `training_days` (`strength_order` as an
  ordered `jsonb` array, not a join table — matches the frontend's `string[]` 1:1; a **partial
  unique index** `training_days_one_running_per_club` enforces "only one running day per
  club" at the DB layer, race-safely, not just in application code), `rounds`, `double_courts`
  (team slots are 4 scalar FK columns, not a jsonb array — fixed arity of 2 per team earns real
  referential integrity here, unlike the variable-length `strength_order`), and `session` (owned
  by `connect-pg-simple`, committed as a normal migration rather than relying on
  `createTableIfMissing`). Current migration: `apps/backend/drizzle/migrations/0000_panoramic_sentry.sql`
  (regenerated several times during Phase A/B — Verein→club rename, email→username rename, and
  adding the unique constraint on `clubs.name` — each time by wiping and recreating the local
  dev/test Postgres rather than adding incremental migrations, since only our own throwaway test
  accounts existed; applied for real, see sandbox note below). No schema change was needed for
  Phase C — the tables already matched what the new routes needed.
- `apps/backend/src/app.ts` exports `createApp(db, pool)` with no `.listen()` call, specifically
  so `supertest(createApp(testDb, testPool))` can drive it against a real migrated test database
  without binding a port — only `src/index.ts` calls `.listen()`. Session/CORS middleware is
  already wired (cookie `sameSite: 'lax'`, `credentials: true`, `connect-pg-simple` store) even
  though no actual `/api/auth/*` routes existed at the time — those, plus `requireRole`-gated
  `/api/members`/`/api/training-days` routes, were added in Phase B/C respectively, see "Current
  architecture (Phase C)" below.
- `apps/backend/src/middleware/requireAuth.ts`/`requireRole.ts` — thin guards reading
  `req.session.{userId,clubId,role}` (never a client-supplied tenant id); `requireRole` just
  checks `req.role === 'trainer'`, used to 403 Member accounts on every mutating route once
  those routes exist.
- `apps/backend/src/scripts/createClub.ts`/`createTrainer.ts`/`createMember.ts` — three separate
  admin CLI provisioning commands (no self-service signup, per the user's decision), per the
  user's explicit request for a 3-step registration process rather than one combined command:
  `admin:create-club --name <Vereinsname>` creates only the club row (no login at all yet);
  `admin:create-trainer --club-name <Vereinsname> --username <Trainer-Loginname> --password
  <Trainer-Passwort>` and `admin:create-member` (same flags, `Mitglieder-Loginname`/
  `Mitglieder-Passwort`) each look the club up by its (now-unique) `clubs.name` and insert one
  `users` row with their fixed role. `createTrainer.ts`/`createMember.ts` are thin wrappers around
  a shared `apps/backend/src/scripts/lib/provisionLogin.ts` (`provisionLogin(role, roleLabel)`) —
  identical parsing/lookup/error-handling logic, only the role differs, so this was worth
  extracting rather than duplicating ~50 lines twice. The `users_club_role_unique` DB constraint —
  not application code — is what actually enforces "exactly one of each role per club"; the
  shared helper just catches Postgres error code `23505` and prints a German one-liner instead of
  a raw stack trace (same pattern for `clubs.name`'s own unique constraint, surfaced as a plain
  Postgres error if violated — no CLI script wraps club creation's uniqueness check specially,
  since `createClub.ts` only ever inserts, with nothing else to catch yet). No `--` before the
  argument instead of stripping it, which trips `node:util`'s `parseArgs`. Note: "club" and
  "member" are the English identifiers for what `SPEC.md`/the UI call "Verein"/"Spieler" — German
  prose/UI text keeps saying "Verein"/"Spieler", only code identifiers, DB columns/values, and
  English prose here say "club"/"member", to avoid mixing both in one sentence.
- **Sandbox update:** a real Postgres (16.16) became reachable at `localhost:5432` partway
  through this work (the user started it, likely via `docker compose up -d postgres` run outside
  this sandbox's restricted shell — `docker`/`apt-get` themselves are still permission-denied
  *inside* this sandbox, but the server they start is reachable over plain TCP once running). Once
  that happened, Phase A's migration and Phase B's entire auth flow were verified for real against
  it, not just type-checked — see "Current architecture (Phase B)" below for what that covered.
  If a future session finds Postgres unreachable again, that's this same sandbox limitation
  recurring, not a regression — fall back to the type-check/build-only verification Phase A used.

## Current architecture (Phase B)

- `apps/backend/src/routes/auth.ts` — `createAuthRouter(db)`, mounted at `/api/auth` in `app.ts`.
  `POST /login` joins `users`+`clubs`, `bcrypt.compare`s the password, calls
  `req.session.regenerate()` **before** writing `userId`/`clubId`/`role` into the session (session
  fixation prevention — a pre-login session id must never become a logged-in one), then returns
  `{ id, username, role, clubName }`. Login is `{ username, password }`, **not** email — the user
  explicitly didn't want an email-confirmation flow, and since there's no self-service signup
  anyway, a free-chosen login name needs no verification step a real email address would. `POST
  /logout` destroys the session + clears the `santulan.sid` cookie. `GET /me` is `requireAuth`-gated
  and re-reads the user/club from the DB (not just the session payload) so a renamed club is
  reflected without re-login.
- `apps/frontend/src/api/client.ts` — `apiFetch<T>(path, init)`, the one place that calls `fetch`:
  always `credentials: 'include'` (cookies on a cross-origin dev setup, `:5173` → `:3000`) and an
  `X-Santulan-Client: 1` header (forces a CORS preflight the backend's origin allowlist would reject
  for any other origin — the CSRF defense from the plan, no separate token library). The backend
  **enforces** it: `apps/backend/src/middleware/requireClientHeader.ts` 403s every non-GET/HEAD/
  OPTIONS request without it (`{ error: 'missing_client_header' }`). This is load-bearing since the
  session cookie is `sameSite: 'none'` in production (frontend on GitHub Pages, backend on a
  different site), so the browser would otherwise attach it to cross-site form POSTs. Backend tests
  therefore create agents as `request.agent(app).set('X-Santulan-Client', '1')`. Throws
  `ApiError` (carries `status` + the parsed `{ error, message? }` body) on any non-2xx response.
- `apps/frontend/src/stores/auth.ts` — `useAuthStore`, deliberately **not** `persist: true` (same
  reasoning as `roundDraft`: the source of truth is the server-side session cookie, not anything
  worth duplicating into `localStorage`). `fetchMe()` swallows errors into `user = null` and
  always sets `initialized = true` in `finally` — `App.vue` uses `initialized` to show a loading
  state before deciding whether to render `LoginView`, the Trainer UI, or the Member live view.
- `App.vue` now branches three ways: not yet `initialized` → loading text; no `auth.user` →
  `LoginView.vue`; `role === 'member'` → **only** `DayOverviewView.vue` under a "Live-Ansicht"
  header (no tab strip — Member accounts have nothing to configure, see SPEC.md step 11, which
  `DayOverviewView` already covers read-only); anything else (`role === 'trainer'`) → the existing
  full 3-tab UI, unchanged. A logout button lives in two places reachable on every screen size:
  the desktop-only nav bar for Trainer, and a new "Konto" section in `DataView.vue` (visible on
  mobile too, where the nav bar hides the inline one).
- At the time Phase B shipped, `members`/`trainingDay` were still `persist: true`/`localStorage`-only,
  so logging in didn't yet change where data lived — Phase C (below) is what wired them to the API.
- Verified for real against a live Postgres (see sandbox note above): `apps/backend/test/auth.spec.ts`
  (10 tests total incl. `health.spec.ts` — wrong password, unknown username, trainer login, member
  login, the `users_club_role_unique` constraint rejecting a second same-role login, the
  `clubs.name` unique constraint rejecting a duplicate club name, `/me` without session,
  session-survives-across-requests via `request.agent(app)`, logout) all pass; all three admin CLI
  commands (`admin:create-club`, `admin:create-trainer`, `admin:create-member`) were run for real
  end-to-end, including both failure paths (unknown club name, duplicate role for an existing
  club); and the full login→`/me`→logout flow (both roles) was curl-tested directly against
  `pnpm dev:backend`, confirming cookies, CORS, and the session store round-trip correctly. One
  test-infra fix was needed along the way: `apps/backend/vitest.config.ts` sets
  `fileParallelism: false` because multiple spec files each `migrate()` the same shared test
  database in `beforeAll`, and running them in separate parallel workers raced Postgres's internal
  schema bookkeeping (`duplicate key value violates unique constraint
  "pg_namespace_nspname_index"`) — serializing file execution fixed it.

## Current architecture (Phase C)

- `apps/backend/src/routes/members.ts` — `createMembersRouter(db)`, mounted at `/api/members`.
  `GET /` (both roles) lists the club's members; `POST /` and `PATCH /:id` are
  `requireRole('trainer')`-gated. Every query filters by `req.clubId` (never a client-supplied
  id) — tenant isolation lives in the route, not just the DB FK.
- `apps/backend/src/routes/trainingDays.ts` — `createTrainingDaysRouter(db)`, mounted at
  `/api/training-days`. `GET /current` and `GET /` (finished days) are read-only for both roles;
  everything else (`POST /` start, `PATCH /:id/field-count`, `PUT /:id/strength-order`,
  `POST /:id/rounds` confirm, `DELETE /:id/rounds/last` undo, `POST /:id/finish`) is
  `requireRole('trainer')`-gated. `loadTrainingDay(db, id)` reassembles the full `TrainingDay`
  shape (nested `rounds[].courts[]`/`singles`) from the three normalized tables in one helper, so
  every mutating endpoint can just return the same full object the frontend store expects — no
  endpoint returns a partial/diffed shape. `POST /:id/rounds` inserts the `rounds` row and its
  `double_courts` rows inside one `db.transaction()`. Starting a second day while one is already
  running relies on the `training_days_one_running_per_club` DB constraint (Phase A) — caught via
  Postgres error code `23505` and turned into a 409, the same pattern as the CLI scripts' own
  uniqueness handling.
- `apps/frontend/src/api/members.ts`/`api/trainingDays.ts` — thin typed wrappers around
  `apiFetch`, one function per backend route; stores never call `apiFetch` directly.
- `apps/frontend/src/stores/members.ts`/`stores/trainingDay.ts` — rewritten from
  `persist: true`/`localStorage` to API-backed: a `load()` action fetches the initial state (called
  from `App.vue` once `auth.user` becomes truthy — both roles load both stores, since Member
  accounts need member names for `DayOverviewView` too), and every other mutating action now calls
  the matching API function and replaces local state with the server's response, rather than
  mutating local state directly — the server is the only source of truth, the store is just a
  cache of its last response. `members.replaceAll`/`trainingDay.replaceAll` (Phase 3, JSON import)
  were removed along with this — import is disabled in the UI until Phase D gives it a real
  endpoint to call.
- `apps/frontend/src/stores/serial.ts` — `createSerialRunner()`, used by `trainingDay.ts` to chain
  every mutating action through one module-level promise queue. Needed because actions like
  `addToStrengthOrder` read-modify-write the *entire* `strengthOrder` array: without
  serialization, two clicks fired before the first request's response comes back would both read
  the same stale array and the second write would silently clobber the first (this is exactly what
  happens clicking through an 11-player roster quickly, which the integration test does). Each
  action wraps its body in `serial(async () => {...})`; `members.ts` does **not** need this since
  its mutations target one row by id and the server response for each is authoritative regardless
  of arrival order.
- `roundDraft.confirm()` is now `async` (awaits `trainingDay.confirmRound()` before resetting the
  draft) — everything else in `roundDraft.ts` (swap/retry/startProposal/togglePaused/toggleSingles)
  stays synchronous and local, since those only ever mutate the in-memory proposal, never the
  server, until "Runde bestätigen".
- `DayOverviewView.vue` polls `trainingDay.load()` every 4s, but **only** when
  `auth.user?.role === 'member'` — a Trainer's own actions already update local state from each
  mutation's response, so the Trainer's view doesn't need polling; only a read-only Member account
  watching a live session needs to pick up a Trainer's changes on its own.
- Components calling now-async store actions (`MemberRoster.vue`, `StrengthOrderList.vue`,
  `RoundProposal.vue`'s `onConfirm`, `TrainingDayView.vue`'s `startDay`/`finishDay`/
  `onFieldCountChange`/`undoLastRound`) each got a local `error`/`actionError` ref and a
  try/catch around the `await`, following the same pattern `startError` already used in Phase 3 —
  no new error-handling convention introduced.
- **Testing an API-backed store without a running server:** `src/test/fakeMembersApi.ts`/
  `fakeTrainingDaysApi.ts` are in-memory stand-ins for `src/api/members.ts`/`api/trainingDays.ts`
  (same exported function names/signatures, module-level mutable state, a `resetFake*Api()` export
  per module), activated per spec file via
  `vi.mock('@/api/members', () => import('@/test/fakeMembersApi'))`. Returning a dynamic `import()`
  from the factory (rather than referencing an outer `const fake = ...`) sidesteps `vi.mock`
  hoisting entirely — a factory that closes over a module-scoped variable declared later in the
  same file would see it as `undefined`/TDZ, since `vi.mock()` calls are hoisted above all other
  top-level statements but dynamic `import()` is evaluated lazily, exactly when the mocked module
  is first resolved. The two fake modules mirror the real backend's error contract (404 for an
  unknown/foreign id, 409 for starting a second running day) closely enough that store-level tests
  exercise realistic failure paths, not just the happy path.
- **Async assertions in the `TrainingDayView.spec.ts` integration test:** a single
  `await button.trigger('click')` only flushes one Vue `nextTick`, which is not enough to observe
  the *end* of an action that goes through `serial()` + a (fake, but still async) API call — that
  takes a few more microtask hops. Fixed by polling the actual end-state with `vi.waitFor(() =>
  expect(...))` after any click that triggers an API-backed action (day start, roster clicks,
  round confirmation), before falling back to a plain `nextTick()` for the DOM to catch up. One
  concrete gotcha hit while writing this: wait for the *specific* condition you're about to assert
  next (e.g. `roundDraft.doublesCourts` being reset to `null`), not a related-but-earlier condition
  (e.g. `rounds.length === 1`) — the two conditions can become true across different microtask
  hops of the same action, so asserting the wrong one as a proxy is a real, observed race, not a
  theoretical one.
- Verified for real against a live Postgres: `apps/backend/test/members.spec.ts` (6 tests) and
  `test/trainingDays.spec.ts` (8 tests) — tenant isolation (a trainer can't read/patch another
  club's members or training day), role gating (403 for Member on every mutating route), the
  409-on-second-running-day path, and the full confirm/undo/finish round-trip, all against the
  real schema/constraints, not mocked. 24 backend tests total, 36 frontend tests total (both
  suites green via `pnpm test`). Also curl-tested the full live flow end-to-end against
  `pnpm dev:backend` (login → create member → start day → set strength order → finish day → list
  finished days), confirming the JSON shapes the frontend stores expect match what the routes
  actually return.

## Key structural rules from SPEC.md

- The scheduling algorithm (`src/scheduler/`) is a pure TypeScript module with no Vue
  dependency — it takes doubles players with rank, the day's history, this round's discarded
  proposals, and a seed, and returns team assignments. Uses a seedable RNG for reproducible
  tests; runs well under 1 second for up to 40 players / 10 fields (covered by a perf test in
  `src/scheduler/__tests__/scheduleDoubles.spec.ts`).
- Only confirmed rounds count toward a day's history; discarded retry proposals never do.
- A running Trainingstag survives a page reload; each Trainingstag starts with empty round
  history.

## Plan file

The approved Phase 1 plan is saved at `~/.claude/plans/optimized-orbiting-fern.md`, including
the clarifying questions asked and answered before implementation — consult it for that history.
Phases 2 and 3 were both implemented directly in conversation without separate formal plan files;
all three phases of SPEC.md are now implemented.

The multi-tenant backend/login work (Phases A–E, see "Project status" above) was originally planned
at `~/.claude/plans/imperative-napping-rose.md` (backend stack, DB schema, API surface, auth/role
model, admin-provisioning-via-CLI, confirmed-state-only "live" scope for read-only accounts), with
two decisions later refined in conversation, superseding what that file described: the read-only
role is called `'member'` in code (not `'spieler'`), and each club gets exactly **one** Trainer
login and **one** shared Member login (DB-enforced via `users_club_role_unique`), not the
open-ended "multi-user-per-club" that plan originally described.

**That plan file's content no longer reflects the above** — a later, unrelated, small plan-mode
request (a since-retracted rename of `admin:create-club`) overwrote it with that smaller plan's
content, and it was never restored. Do not read it expecting the Phase A–E architecture decisions;
this file's own "Current architecture (Phase A/B/C)" sections are now the authoritative record of
what was actually built and why.
