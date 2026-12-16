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

## Merge skew: green PRs that break `main` together (2026-12-09)

What happened: Dependabot opened #40 (web-dev group), #41 (web-prod group) and #42
(`@ui-sdk/react`, a pre-release, so outside the minor/patch groups) against the same
`main`. Each was green and the bot merged all three within a minute. Each PR added the
same `'@babel/code-frame@7.29.17'` snapshot to `pnpm-lock.yaml`; git's merge found no
conflict because the surrounding lines differed, so `main` ended up with the entry three
times. `pnpm install --frozen-lockfile` now fails with `ERR_PNPM_BROKEN_LOCKFILE …
duplicated mapping key`, Dependabot reports "can't parse your pnpm-lock.yaml" on #43, and
every new PR would go red. #42 also bumped `@ui-sdk/react` to beta.24 while
`@ui-sdk/core` stayed on beta.23, below react's peer range `^0.1.0-beta.24`.

Nobody noticed because merges made with the workflow `GITHUB_TOKEN` do not start new
workflow runs (GitHub's guard against recursion; `workflow_dispatch` and
`repository_dispatch` are the exceptions), so the `push` CI on `main` never ran after
any bot merge since 2026-11-25.

How other tools handle it:

| Tool | Rule | Cost |
| --- | --- | --- |
| GitHub branch protection "Require branches to be up to date before merging" | Head must contain the base head | PRs wait for an update; native auto-merge then merges |
| GitHub merge queue | Tests the PR on top of `main` plus the PRs ahead of it | Organisation-owned repositories only; not available for this user-owned repo |
| bors-ng / Homu ("not rocket science rule") | Test the merge result, then fast-forward | Needs a hosted bot with its own token |
| Mergify / Kodiak | Update the branch, wait for CI, merge | Their app token triggers CI; `GITHUB_TOKEN` updates would not |
| Renovate | `rebaseWhen: behind-base-branch` | Renovate-managed PRs only |

Choice (NFR-MAINT-006 AC8/AC9): the bot merges only a head that is not behind the
default branch, using the compare API, and after a merge dispatches `CI` on `main` with
`workflow_dispatch`. Updating behind branches from the bot is not done, because a push
with `GITHUB_TOKEN` would not start CI on the PR; Dependabot rebases its own PRs when
the base changes (it tried to on #43), and the scheduled agent rebases its own. The
`@ui-sdk/*` packages get their own Dependabot group so they cannot drift (NFR-MAINT-008
AC5).

Sources: GitHub Docs, [Triggering a workflow from a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow),
[GITHUB_TOKEN](https://docs.github.com/en/actions/concepts/security/github_token);
pnpm issue on duplicate lockfile entries ([pnpm#8015](https://github.com/pnpm/pnpm/issues/8015)).

## Dependabot group matching and the Go patch cadence (2026-12-16)

- **Which group wins.** GitHub's docs describe groups as first-match in file order ("Due to the ordering, production dependencies matching `rubocop*` will be included in the `production-dependencies` group", [optimizing PR creation](https://docs.github.com/en/code-security/tutorials/secure-your-dependencies/optimizing-pr-creation-version-updates)). The updater in use on 2026-12-14 does something else: it scores groups by specificity, and a group that sets `dependency-type` outranks a pattern-only group. The job log for npm update #1787587398 says "Skipping @ui-sdk/core for group 'ui-sdk' - belongs to more specific group 'web-prod'" and ends with "there are groups where no dependencies match: ui-sdk". The pre-release bumps then fell outside `web-prod`'s `update-types: [minor, patch]` and arrived as two single PRs (#48, #49), the failure mode NFR-MAINT-008 AC5 was written to prevent.
- **Robust fix.** `exclude-patterns` ("Dependencies that match … are excluded from the group", same page) on every other group that could claim the package, so only one group matches and neither ordering nor specificity decides. Renovate (`packageRules` with `groupName`, last matching rule wins) and Mergify/Kodiak do not change this; the other option, dropping `dependency-type` from the typed groups, would also merge dev and prod bumps. `scripts/check-toolchain.sh` now checks the exclusions.
- **Go patch releases.** Go ships security patch releases roughly monthly; each new `net/http` advisory (GO-2026-6859 in November, GO-2026-7052 in `net/http/internal/http2` in December) turns the govulncheck gate red on every open PR until `go.mod` moves. Grafana, Prometheus and Kubernetes take the same approach (bump the toolchain directive the week a security point release ships). Renovate's `mise`/`golang-version` managers (`renovate.json`) can propose these bumps automatically once the Renovate App is installed; until then the scheduled run does it.
