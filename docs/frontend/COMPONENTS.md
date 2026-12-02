# Frontend components

All interactive components come from [UI SDK](https://ui-sdk.dev) (`@ui-sdk/react` and
`@ui-sdk/core`, pinned exactly in `web/package.json`), wrapped once in
`web/src/components/ui/` and styled with the app's Tailwind tokens (NFR-MAINT-010,
ADR-0009). Feature code imports the wrappers, never `@ui-sdk/react` directly.

## Catalogue

| Wrapper (`@/components/ui/…`) | UI SDK entry | Used for |
| --- | --- | --- |
| `button` (`Button`, `buttonVariants`) | `button` | Actions; `render={<Link …/>}` for a link styled as a button; an async `onClick` keeps it pending |
| `dialog` (`Dialog`, `DialogContent`, `DialogTitle`, `DialogClose`, `DialogTrigger`) | `dialog` | Command palette, keyboard-shortcuts help |
| `command` (`Command`, `CommandInput`, `CommandList`, `CommandGroup`, `CommandGroupLabel`, `CommandItem`, `CommandEmpty`) | `command` | Command palette (our own ranking: `filter={false}`) |
| `field` (`Field`, `FieldLabel`, `FieldDescription`, `FieldError`) | `field` | Labels, hints and errors for every form control |
| `input` (`Input`, `Textarea`, `controlClass`) | `input`, `textarea` | Text fields in Explore |
| `select` (`Select`) | `select` | Data source, method and format pickers |
| `checkbox` (`Checkbox`) | `checkbox` | "Flatten nested objects" |
| `switch` (`Switch`) | `switch` | "Single-key shortcuts" |
| `segmented-control` (`SegmentedControl`, `SegmentedControlItem`) | `segmented-control` | Table / time-series view picker |
| `tabs` (`Tabs`, `TabsList`, `TabsTab`, `TabsPanel`) | `tabs` | Frames of a multi-frame result |
| `popover` (`Popover`, `PopoverTrigger`, `PopoverContent`, `PopoverTitle`) | `popover` | Explore query history |
| `resizable` (`Resizable`, `ResizablePanel`, `ResizableHandle`) | `resizable` | Explore editor / result splitter |

Presentational pieces with no behaviour stay plain Tailwind components: `card`, `badge`,
`alert`, `kbd`, `skeleton`, `scroll-edges`.

## Adding a component

1. Read `web/node_modules/@ui-sdk/react/docs/llms.txt`, then the component's page
   (`docs/components/<name>.md`): its Composition, API and Data Attributes.
2. Add a wrapper in `web/src/components/ui/<name>.tsx` that re-exports the parts and
   styles them from `data-slot` and state attributes. Keep colour pairs at 4.5:1 for text
   and 3:1 for edges, focus rings and state fills (WCAG 1.4.3, 1.4.11), and add a
   `forced-colors:` style for selected or checked states.
3. Use it from feature code; give every control a name (label part or `aria-label`).
4. Test the wiring in Vitest and the behaviour in a browser scenario with axe.

UI SDK has no Card, Table, Badge or chart components; build those as presentational
components, or, for new behaviour, from `@ui-sdk/core` behaviours (see the skill's
`create-component.md`).

## Upgrading UI SDK

The packages are beta. Bump `@ui-sdk/react` and `@ui-sdk/core` together, run the Vitest
and UI BDD suites, read the release notes in the package docs, and refresh the vendored
skill (`.claude/skills/ui-sdk/VENDORED.md`).
