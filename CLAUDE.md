# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

`SPEC.md`'s three phases (per its own "Vorgehen" section) are all done:

1. ✅ Projekt-Setup, Datenmodell, Speicherung
2. ✅ Algorithmus mit Tests und Simulationsskript
3. ✅ Oberfläche für den kompletten Ablauf, Export und Import

The app is a **pure client-side SPA**: no backend, no database, no login, one user (the coach).
All data lives in the browser's `localStorage`; it is deployed as a static site to GitHub Pages.

History worth knowing: an intermediate version added an Express/PostgreSQL backend with login and
multiple clubs (pnpm monorepo `apps/frontend` + `apps/backend` + `packages/shared-types`). The user
later decided against it and had it removed (2026-12-17) in favour of GitHub-Pages hosting without
any backend. That version is preserved on the branch **`archive/backend`** — don't reintroduce
login, multi-club/multi-user, or server sync unless the user explicitly asks again (`SPEC.md`'s
"Nicht im Umfang" lists them as out of scope).

Read `SPEC.md` in full before making any change — it is the source of truth for the scheduling
rules, data model, and UI flow (steps 1–11).

## Commands

Package manager is **pnpm** (pinned via `packageManager` in `package.json`). Single project, not a
workspace — `pnpm-workspace.yaml` exists only to hold the `esbuild` build-script approval pnpm
needs on a clean `pnpm install`.

- `pnpm install` — install dependencies.
- `pnpm dev` — start the Vite dev server.
- `pnpm build` — `vue-tsc -b && vite build` (type-check + production build into `dist/`).
- `pnpm test` — run the Vitest suite once (`pnpm test:watch` for watch mode).
- Single test file: `pnpm exec vitest run src/stores/__tests__/members.spec.ts`.
- `pnpm simulate [-- --tolerance=<Punkte>]` — runs the four SPEC.md scenarios, 10 rounds each, and
  prints a fairness table (see "Current architecture (Phase 2)" below). Tolerance defaults to
  `defaultSchedulerConfig.balanceTolerance` (0) if omitted.

Deployment: `.github/workflows/deploy-pages.yml` runs `pnpm test` + `pnpm build` on every push to
`main` and publishes `dist/` to GitHub Pages. `vite.config.ts` uses `base: './'` (relative asset
paths) so the build works under the `/<repo>/` sub-path without hard-coding the repo name.

## What this app is

A badminton club coach uses this on a laptop/phone during training to assign players to
doubles/singles courts each round, tracking fairness (balanced team strength, varied
partners/opponents) within a single training day.

## Tech stack

Mandated by `SPEC.md`:
- Vue 3, Composition API, `<script setup>`, TypeScript, Vite
- Tailwind CSS
- Pinia for state, persisted to `localStorage` via `pinia-plugin-persistedstate`
  (`persist: true` on `members`/`trainingDay`; `roundDraft` deliberately not persisted)
- Vitest for tests
- Code/identifiers in English; all UI text in German
- Any additional dependency must be justified in one sentence — don't add libraries that don't
  save real work. Current extras: `vuedraggable` (touch-friendly drag & drop, pre-approved by
  SPEC.md) and `zod` (shape-validates user-supplied JSON on import instead of a hand-written
  validator for the nested `AppData` structure).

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
- **"Doofes Feld" (2026-12-19):** the coach can mark fields as "Doofes Feld" (UI term; code:
  `annoyingFields`, e.g. a court without floor lines) at day start and later in the day header.
  Nobody should play there repeatedly. This is criterion **1**, *above* balance, and may shape the
  grouping (SPEC.md renumbered: 1 Doofes Feld, 2 Balance, 3 Partner/Gegner). Penalty for the k-th
  repeat is k² per player (first visit free), no weight/tolerance — it's never traded off. Singles
  count; on a cost tie the singles pair gets the doofe field (2 affected instead of 4). Doofe
  fields are only used when the normal fields don't suffice (unused fields = the doofe ones). With
  no doofe field in use, the search must behave *exactly* as before (same RNG sequence, same
  results — covered by a test and by `pnpm simulate` producing identical output).
- **Removing members (2026-12-19):** no archive UI and no restore — the user explicitly doesn't
  want archiving. "Spieler entfernen" (edit mode in `AttendanceList.vue`, dialog
  `MemberEditDialog.vue`) hard-deletes a member unless any round (today's or a finished day's
  order/rounds, `trainingDay.referencesPlayer`) refers to them; then it silently sets
  `archived: true` so history and backup import (which requires every referenced id to exist)
  stay valid. Present (green) players can be renamed/removed too; removal also drops them from
  the strength order and the pause/singles selection (`roundDraft.dropPlayer`), and is blocked
  while a proposal is open.
- **No backend (2026-12-17):** single user, no login, no multi-club, data only in this browser's
  `localStorage`; JSON export/import is the only backup/transfer mechanism. See "Project status".

## Current architecture (Phase 1)

- `src/types/index.ts` — the data model: `Member`, `TrainingDay` (holds the full-attendee
  `strengthOrder`, see rank/strength basis above), `Round`, `DoubleCourt`, `SinglesMatch`,
  `AppData` (shape of the export/import file).
- `src/stores/members.ts` — Pinia store for the permanent member list (add/rename/archive),
  `persist: true`. All actions are synchronous.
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
  for tests. Every spec touching persisted stores must `localStorage.clear()` in `beforeEach`
  (before `freshPinia()`), otherwise state leaks between tests through the rehydration.
- Persistence writes via the plugin are batched through Vue's reactivity scheduler, not
  synchronous — tests that mutate a store and then simulate a reload (a second `freshPinia()`)
  must `await nextTick()` first (see the existing store tests for the pattern).
- Tailwind CSS v4 is wired through `@tailwindcss/postcss` in `vite.config.ts`'s `css.postcss`
  block (no separate `tailwind.config.*`); `src/style.css` is `@import 'tailwindcss';` plus one
  base-layer rule giving enabled buttons `cursor: pointer` (Tailwind v4's preflight resets buttons
  to the default cursor) — don't add `cursor-pointer` to individual buttons. It also bumps all
  font sizes one step on mobile (below `sm`/40rem) by overriding Tailwind's `--text-*` theme
  variables plus `body` font-size in a media query (user request: readability in the gym) — so
  on mobile `text-sm` renders at 1rem etc.; keep using the normal `text-*` classes.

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
  - **Stage 0** (only if a doofe field must be used) runs before stage 1 and minimizes the
    doofe-field cost; stages 1 and 2 then keep it fixed via a penalty large enough to beat any
    balance/repetition difference (`ANNOYING_OVER_BALANCE`, `ANNOYING_OVER_ALL`). Which group lands
    on which field is decided by `assignFields` in `src/scheduler/annoyingFields.ts`; the result
    now also carries `courtFieldNumbers`/`singlesFieldNumber` (field numbers are no longer simply
    `index + 1` — the singles match can sit on a lower field than a doubles court).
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
- `src/scheduler/annoyingFields.ts` — the "Doofes Feld" rule: `buildAnnoyingFieldCounts(history)`
  counts per player from each round's own `round.annoyingFields` snapshot (so changing the doofe
  fields mid-day doesn't rewrite past counts; old rounds without the field count as none),
  `assignFields` maps groups to field numbers, `normalizeAnnoyingFields` clamps to `1..fieldCount`.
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
- `scripts/simulate.ts` (run via `pnpm simulate`, uses `tsx` to execute TypeScript directly
  without a build step) — **uses relative imports, not the `@/*` alias**: `tsx` doesn't pick up
  `paths` from `tsconfig.app.json` through the root `tsconfig.json`'s project references, so
  `@/scheduler` fails to resolve there even though it works everywhere else (Vite, Vitest,
  `vue-tsc`). Simulates each SPEC.md scenario for 10 rounds with a fixed rank order, feeding each
  round's result back into `history` for the next; players needing a pause/Einzel are picked by
  lowest running counter, mirroring the rule the simulate script itself is required to follow
  (SPEC.md). Raising `--tolerance` trades balance for partner variety exactly as intended.

## Current architecture (Phase 3)

- **No vue-router.** SPEC.md describes one continuous flow, not navigable URLs. `App.vue` holds
  three always-mounted views (`v-show`, not `v-if`, so local component state survives tab
  switches) behind a plain `ref<Tab>` tab strip: `TrainingView` (the SPEC.md step 1-10 flow),
  `OverviewView` (step 11), `DataView` (export/import).
- **`src/stores/roundDraft.ts`** is the non-persisted store holding the round currently being
  built (pause/singles selection, the live `DoubleCourtProposal[]`, accumulated discarded
  proposals for Retry). It is the only caller of `scheduleDoubles`/`computeAttendanceSplit` from
  Phase 2 — components never call the scheduler directly. Deliberately NOT persisted: a reload
  mid-round just drops back to the pause/singles-selection step; the `trainingDay` store (and
  thus all confirmed history) is untouched.
  - `togglePaused`/`toggleSingles` are locked out once `doublesCourts` is set (throws) — after
    "Einteilung starten", moving someone between roles is **only** possible through `swap`
    (SPEC.md step 8 is explicit that swapping covers Doppel/Einzel/Pause alike).
  - `fitSelectionToSplit()` (2026-12-21, user request): when attendance or field count changes
    so that fewer pauses/singles are needed than are selected, that selection is cleared
    entirely (not trimmed — which picks to keep would be arbitrary); if it still fits, it stays.
    Called by a `watch` on `attendanceSplit` in `TrainingView`, so every change path is covered.
  - `swap(a, b)` works by `locate()`-ing each id's current slot (court+team+position, singles
    slot, or paused index) and writing the other id into that same slot — one generic mechanism
    for all three roles, rather than three special-cased swap functions.
  - The draft also holds the scheduler's `courtFieldNumbers`/`singlesFieldNumber` and a snapshot
    `proposalAnnoyingFields`; `confirm()` writes exactly those into the round. Swapping changes
    players, never fields. `RoundProposal.vue` and the overview's game list render matches sorted
    by field number and colour doofe field labels `text-red-800`.
  - `retry()` passes `[...discardedProposals, doublesCourts]` as the new discarded set — each
    further retry remembers *all* previous attempts this round, not just the last one (this is
    what Phase 2's anti-oscillation guarantee in `scheduleDoubles` relies on).
- **One combined attendance list (`AttendanceList.vue`)** — by user decision (2026-12-17) there is
  no separate member-button grid above a strength-order list anymore (on a phone that showed every
  player twice). One vertical list: on top the present players in strength order (green, numbered,
  draggable via **vuedraggable**, removable only via ✕ so a tap while sorting on a phone can't
  remove anyone), below it the remaining active members as white rows; tapping one appends it as
  weakest present player. Locked (disabled) once "Einteilung starten" ran, like before.
  vuedraggable itself: SPEC.md names drag-and-drop as a pre-approved reason to add a library;
  hand-rolling touch-friendly reordering correctly is the part not worth re-doing.
- **"Weiter" + order check (2026-12-21)**: until the day has a confirmed round, `TrainingView`
  shows only a "Weiter" button below `AttendanceList` (user request: coaches didn't realise they
  must sort first). It opens `StrengthOrderCheckDialog.vue` (order shown for comparison):
  "Bearbeiten" scrolls to top, "Ja" reveals `PauseSinglesPicker` and scrolls to the bottom. The
  "checked" flag is local component state keyed to the day id — not persisted, so a reload
  before the first round asks again; `rounds.length > 0` counts as checked.
- **After "Runde bestätigen" (2026-12-21)** the app switches to the "Spiele" tab and scrolls to
  the top (newest round is listed first there): `RoundProposal` emits `confirmed` →
  `TrainingView` re-emits `roundConfirmed` → `App.vue` (which owns the tab ref) handles it. App
  also passes the new round's id as `flashRoundId` to `OverviewView`, whose card for it flies in
  from the left window edge in 0.5 s (`animate-fly-in-left`, keyframes in `src/style.css`'s
  `@theme`; off with `prefers-reduced-motion`) and is `bg-emerald-600` (like the strength-order
  tiles; texts white/`emerald-100`/`emerald-200`, doofe field label `red-200`, separators green =
  invisible, outer border white) for 2 s, then fades back over 1 s. The transition classes
  (`**:transition-colors` for texts and separators) are only set during that fade, otherwise e.g.
  the names' hover background would fade slowly forever after.
- **Export/import (`DataView.vue`)**: export serializes `AppData` from both stores. Import goes
  through `parseAppData()` in `src/types/validation.ts`, which returns `{ ok, data } | { ok:
  false, message }` (same no-throw pattern as `computeAttendanceSplit`): zod shape check, then
  referential checks zod can't express (every player id in `strengthOrder`/rounds must exist in
  `members`; `currentTrainingDay.status === 'running'`, all `finishedTrainingDays` are
  `'finished'`). Invalid files show the message without a confirm dialog; valid ones ask
  `window.confirm` and then call `members.replaceAll`/`trainingDay.replaceAll` (these actions
  exist solely for import, so the component doesn't reach into `$patch`) and `roundDraft.reset()`
  (a half-built draft belongs to the replaced data). A persistent hint in `DataView` tells the
  coach the data is browser-local and to export backups regularly.
- **Swap-by-click UX**: `RoundProposal.vue` keeps a local `selected` ref; first click on a player
  selects them (highlighted), second click on a *different* player calls `roundDraft.swap`,
  clicking the same player again deselects. Purely local component state, not store state — it's
  UI-only and never needs to survive anything.
- Components wrap store actions that can throw (e.g. `startDay` while a day is running, empty
  member name) in try/catch and show the message in a local `error`-style ref.
- **No browser-based UI verification was possible in this sandbox.** `chromium-cli` isn't
  installed, and a from-scratch Playwright/Chromium install fails at launch
  (`libasound.so.2` missing) with no path to fix it — `apt-get` itself is permission-denied here.
  Substituted with a `@vue/test-utils` integration test
  (`src/views/__tests__/TrainingView.spec.ts`) that mounts the real `TrainingView` tree
  with real Pinia stores and drives it by DOM clicks through the entire SPEC.md flow once (start
  day → build roster → pause/singles → start proposal → retry → swap → confirm), plus
  `DataView.spec.ts` for the import paths. Two jsdom-specific gotchas worth knowing for future UI
  tests: (1) `.trigger('click')` on a `type="submit"` button does **not** fire the form's `submit`
  event in jsdom the way a real/trusted click does — trigger `'submit'` on the `<form>` element
  itself instead; (2) querying `wrapper.findAll('button')` across the whole mounted tree is
  unreliable once multiple sections repeat the same player name (e.g. the attendance list and
  the Vorschlag's swap button both say "Spieler 3") — scope the query to the specific `<section>`
  (or the `data-testid` containers in `AttendanceList.vue`) first.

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
Phases 2 and 3 were implemented directly in conversation without separate formal plan files.
