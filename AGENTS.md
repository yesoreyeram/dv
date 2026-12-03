# Agent instructions

Guidance for coding agents (and humans) working in this repository. The full workflow,
toolchain and standards are in [CONTRIBUTING.md](CONTRIBUTING.md); requirements live in
`docs/requirements/`, decisions in `docs/adr/`.

## Frontend components: always UI SDK (NFR-MAINT-010, ADR-0009)

Every interactive frontend component is built on **UI SDK** (https://ui-sdk.dev,
`@ui-sdk/react` + `@ui-sdk/core`).

- Before using UI SDK, follow the `ui-sdk` skill in `.claude/skills/ui-sdk/` and read
  `web/node_modules/@ui-sdk/react/docs/llms.txt`, then only the component pages you need
  (`docs/components/<name>.md`). To build a component UI SDK does not ship, also search
  `web/node_modules/@ui-sdk/react/docs/core.md` by heading and read `rendering.md` next to it.
- Feature code imports the styled wrappers in `web/src/components/ui/` (`button`, `dialog`,
  `command`, `field`, `input`, `select`, `checkbox`, `switch`, `segmented-control`, `tabs`,
  `popover`, `resizable`). If a wrapper is missing, add one there: style it with the app's
  Tailwind tokens through `data-slot` and state attributes (`data-open`,
  `data-highlighted`, `data-checked`, …). Do not import `@ui-sdk/core/web.css`.
- Never hand-write ARIA widget roles (`dialog`, `listbox`, `tablist`, `separator`,
  `switch`, …) or import `@ui-sdk/react` outside `components/ui/`; ESLint fails on both.
- Strict CSP stays: UI SDK adds its CSS as constructed style sheets because `index.html`
  has `<meta property="csp-nonce">` without a nonce. Never add `'unsafe-inline'`.
- Tests: Vitest runs with UI SDK's jsdom stubs and `__UI_SDK_STRICT__`; test the wiring
  (names, values, callbacks). Layout, sizes and placement go in the playwright-bdd
  scenarios (`features/ui/`), which also run axe.
- Component catalogue and conventions: [docs/frontend/COMPONENTS.md](docs/frontend/COMPONENTS.md).
