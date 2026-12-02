# 0009. Build interactive UI components on UI SDK

- Status: Accepted
- Date: 2026-12-02
- Requirements: NFR-MAINT-010, FR-008 AC1, FR-018 AC8, NFR-A11Y-006, NFR-SEC-007

## Context

The web app used shadcn-style components: Tailwind-styled wrappers in `web/src/components/ui/`,
plus widgets written by hand (modal dialog with a focus trap, command palette combobox,
window splitter, frame tabs, a switch). Each hand-written widget re-implemented keyboard
handling, focus management and ARIA, and each was a place for accessibility bugs to hide.

The owner asked (2026-12-02) that every frontend component use UI SDK (https://ui-sdk.dev,
`@ui-sdk/react` + `@ui-sdk/core`, by Vercel Labs, Apache-2.0). UI SDK is a headless
library of behaviours (keyboard navigation, focus, selection, dismissal, popups, drag and
the ARIA they need) with React parts that render no styles. It ships 55 components, its
docs inside the npm package, an agent skill, and test helpers. It is in beta
(0.1.0-beta.23 at the time of writing).

Alternatives considered: keep shadcn/ui with Radix primitives (comparable behaviour, but
not what the owner asked for, and two behaviour libraries would coexist); React Aria
(mature, larger API surface); Base UI (similar headless model).

## Decision

- Interactive components come from UI SDK. Each is wrapped once in
  `web/src/components/ui/` and styled there with the app's Tailwind tokens (`bg-popover`,
  `ring-ring`, …) using UI SDK's `data-slot` and state attributes (`data-open`,
  `data-highlighted`, `data-checked`, …). Feature code imports the wrapper.
- We do not import `@ui-sdk/core/web.css`: the app keeps its own design tokens. UI SDK's
  behaviour CSS (for example a resizable group's flex layout) is injected by the library
  into the `ui-sdk` cascade layer, declared first in `index.css`, so app styles win.
- Strict CSP stays (`style-src 'self'`). `index.html` carries
  `<meta property="csp-nonce">` without a nonce; UI SDK then adds its CSS as constructed
  style sheets, which CSP does not block, instead of `<style>` elements, which it would.
- Purely presentational pieces UI SDK does not ship (card, badge, alert, kbd, skeleton,
  scroll-edge shadows) stay as Tailwind components. A widget UI SDK does not ship is built
  from `@ui-sdk/core` behaviours, never from hand-written roles; ESLint enforces this
  outside `components/ui/`.
- Packages are pinned exactly. Contributors and coding agents read the docs shipped in
  `node_modules/@ui-sdk/react/docs/` (start at `llms.txt`), and the upstream agent skill is
  vendored in `.claude/skills/ui-sdk/`.

## Consequences

- Fewer hand-maintained focus traps and key handlers; behaviour is tested upstream, and we
  test the wiring (names, values, callbacks) plus the axe scans.
- Some behaviour follows UI SDK's model, recorded in the requirements: Escape in the
  palette clears a typed search before it closes (FR-008 AC1); the Explore splitter
  reports the editor's share in percent and moves in percent steps, and Enter collapses
  the editor instead of restoring a default width (FR-018 AC8).
- Beta risk: APIs may change between betas. Exact pins, the wrappers and the Vitest/BDD
  suites contain the blast radius of an upgrade; Dependabot proposes updates in the
  `web-prod` group and CI must pass before they merge.
- `@radix-ui/react-slot` is no longer needed: Button's `render` prop replaces `asChild`.
