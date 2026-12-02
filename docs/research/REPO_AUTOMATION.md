# Repository automation: merge bot check states and held-back majors (2026-12-02)

Research behind NFR-MAINT-006 AC7 and NFR-MAINT-008 AC3/AC4 (B-085, B-086).

## Check-run states and how merge automation reads them

- GitHub's Checks API: a run has `status` (`queued`, `in_progress`, `completed`, plus
  `waiting`/`requested`/`pending` for Actions) and, once finished, a `conclusion` and a
  `completed_at`. Providing a `conclusion` when updating a run sets its status to
  `completed` automatically, so a run carrying a conclusion *and* a completion time is
  finished even if a read still shows the old status (eventual consistency; seen on #30).
- GitHub marks incomplete runs older than 14 days with the `stale` conclusion. Our bot
  accepts only `success`/`neutral`/`skipped`, so `stale` blocks a merge, which is the safe
  outcome.
- GitHub's native auto-merge and merge queue wait on *required* checks from branch
  protection; tools such as Mergify and Kodiak evaluate rules over check states and
  re-evaluate on the next event. Neither retries on a timer; both rely on a later event.
  Our bot runs once per `CI` `workflow_run` event, so a stale read had no later event to
  correct it, hence the rule change instead of a retry loop (ADR-0007 amendment).

## TypeScript 7 and typescript-eslint

- TypeScript 7.0 (the native Go port) shipped on 2026-07-08. It does not expose the
  JavaScript compiler API that typescript-eslint uses; Microsoft's announcement recommends
  running TS 6.0 side by side for API-based tools.
- typescript-eslint 8.74.0 (current) declares `typescript >=4.8.4 <6.1.0` and throws
  "typescript-eslint does not support TS 7.0" at load; support for TS ≥ 7.1 is tracked
  upstream (typescript-eslint#10940). The ecosystem pattern is to stay on TS 6.0 until
  linters, ts-jest and ts-morph move.
- Choice: keep `typescript` 6.0.x in `web` and `e2e`, ignore the semver-major update in
  Dependabot, and enforce both in `scripts/check-toolchain.sh` (so the ignore cannot be
  dropped silently). Running a side-by-side TS 6 for lint only was rejected for now:
  two compilers in one workspace doubles the surface and `tsc --noEmit` would then
  check with a different compiler from the one ESLint's type-aware rules use. B-104 is
  the migration once upstream supports TS 7.

Sources: GitHub Docs "Using the REST API to interact with checks", "About status checks";
GitHub changelog "Automatically marking old incomplete check runs as stale" (2020-02-03);
Microsoft devblogs "Announcing TypeScript 7.0"; typescript-eslint issue #10940; npm
metadata for typescript-eslint 8.74.0.
