# Functional requirements

Every requirement has a stable ID (`FR-xxx`), a MoSCoW priority, a target milestone and
acceptance criteria. IDs are never reused. Gherkin scenarios in `features/` reference the
IDs they cover with tags (e.g. `@FR-001`). A PR must list the IDs it implements.

Status values: `Planned`, `In progress`, `Done` (implemented, tested, merged).

| Priority | Meaning |
| --- | --- |
| **M**ust | Required for the milestone to ship |
| **S**hould | High value; ship unless blocked |
| **C**ould | Nice to have |
| **W**on't (now) | Explicitly out of scope for the stated milestone |

## Summary

| ID | Title | Priority | Milestone | Status |
| --- | --- | --- | --- | --- |
| FR-001 | Liveness endpoint | M | M0/M1 | In progress |
| FR-002 | Readiness endpoint | M | M0/M1 | In progress |
| FR-003 | Build/version information endpoint | M | M0/M1 | In progress |
| FR-004 | Machine-readable API description (OpenAPI 3.1) | M | M0/M1 | In progress |
| FR-005 | Application shell (navigation, layout, theming) | M | M0/M1 | In progress |
| FR-006 | System status view in the UI | S | M0/M1 | In progress |
| FR-007 | API reference view in the UI | C | M0/M1 | In progress |
| FR-008 | Command palette and keyboard shortcuts | S | M1 | In progress |
| FR-010 | Common data-frame model | M | M2 | In progress |
| FR-015 | Plugin registry and plugin catalogue | M | M2 | In progress |
| FR-011 | CSV / TSV file source | M | M2 | In progress |
| FR-016 | Query API (`POST /api/v1/query`) | M | M2 | In progress |
| FR-017 | Provisioned data-source instances | M | M2 | In progress |
| FR-012 | JSON and NDJSON file formats | M | M2 | In progress |
| FR-013 | Table panel | M | M2 | In progress |
| FR-018 | Explore page (ad-hoc query against a provisioned source) | M | M2 | In progress |
| FR-014 | Time-series line chart panel | M | M2 | In progress |
| FR-020 | Local user accounts & sessions | M | M3 | Planned |
| FR-021 | Role-based access control (Viewer / Editor / Admin) | M | M3 | Planned |
| FR-022 | Encrypted data-source secrets | M | M3 | Planned |
| FR-030 | PostgreSQL source | M | M4 | Planned |
| FR-031 | MySQL source | M | M4 | Planned |
| FR-032 | SQLite source | S | M4 | Planned |
| FR-033 | Safe SQL query editor | M | M4 | Planned |
| FR-040 | Generic HTTP/REST connector (`http` source) | M | M5 | In progress |
| FR-041 | GraphQL connector (POST + variables + cursor) | S | M5 | Planned |
| FR-070 | Connector catalogue (categories, status, presets) | M | M5 | Planned |
| FR-071 | Connection authentication methods | M | M5 | In progress |
| FR-072 | Pagination strategies | M | M5 | In progress |
| FR-073 | jq-compatible response selector | M | M5 | In progress |
| FR-074 | JSONata response selector | S | M5 | Planned |
| FR-075 | Vendor connector presets (Azure Monitor, Google Cloud Monitoring, CloudWatch, Datadog, Splunk, Dynatrace, AppDynamics, Sentry, GitHub, Vercel, New Relic, ThousandEyes, Cloudflare, …) | M | M5 | Planned |
| FR-076 | Transformation pipeline (filter, select, rename, compute, convert, sort, limit, aggregate) | M | M8 | Planned |
| FR-077 | Asynchronous job APIs (start → poll → read) | S | M5 | Planned |
| FR-078 | Joins and unions across queries | M | M8 | Planned |
| FR-079 | Connection secrets by reference (env / file) until FR-022 | M | M5 | In progress |
| FR-050 | Dashboards: create, save, load | M | M6 | Planned |
| FR-051 | Dashboard variables | S | M6 | Planned |
| FR-052 | Dashboard time range | M | M6 | Planned |
| FR-060 | XML, YAML formats (NDJSON moved to FR-012) | S | M7 | Planned |
| FR-061 | Parquet and Excel formats | S | M7 | Planned |
| FR-062 | Object-storage source (S3-compatible) | S | M7 | Planned |
| FR-063 | Query result caching | S | M7 | Planned |
| FR-064 | Audit log viewer | S | M7 | Planned |

## Details

### FR-001 — Liveness endpoint (M)
The server exposes `GET /healthz` that reports whether the process is alive, without
touching dependencies.
- AC1: returns `200` with JSON `{"status":"ok"}` while the process is serving.
- AC2: requires no authentication and leaks no version, host or dependency details.
- AC3: response carries the standard security headers (NFR-SEC-007).

### FR-002 — Readiness endpoint (M)
`GET /readyz` reports whether the server can accept traffic, aggregating registered
readiness checks (database, plugin registry, … as they are added).
- AC1: returns `200` `{"status":"ready","checks":{…}}` when all checks pass.
- AC2: returns `503` `{"status":"not_ready",…}` when any check fails or during shutdown.
- AC3: each check is time-boxed (default 2 s) and honours request cancellation.
- AC4: check failure details are reduced to `pass`/`fail`; error text is logged server-side, never returned.
- AC5: concurrent probes share one evaluation, and a completed result is reused for a short TTL
  (`DV_READINESS_CACHE_TTL`, default 1 s, `0` disables). A probe flood therefore runs each check at
  most once per TTL. Passing and failing results are both reused, so a dependency recovering or
  failing shows up within one TTL. Draining is never cached: once shutdown starts, the next probe
  returns `503`.
- AC6: a check that ignores its context and is still running from an earlier probe is not started
  again; it reports `fail` until it returns. This keeps at most one stuck goroutine per check (e.g.
  `os.Stat` on a hung network mount).
- AC7: once a result exists, a probe that arrives after the TTL has expired gets the last result
  immediately and starts one shared background refresh (stale-while-revalidate); it does not wait
  for the checks. A result is served stale for at most the check timeout beyond the TTL
  (`DV_READINESS_CACHE_TTL` + `DV_READINESS_CHECK_TIMEOUT`, 3 s by default), which is the longest a
  refresh can take. Probes wait for the evaluation, as in AC5, when there is no result yet, when the
  last one is older than that bound, after a check is registered or the TTL changes, and when the TTL
  is `0`. Draining still applies on the very next probe.

### FR-003 — Build/version information (M)
`GET /api/v1/version` returns `{"version","commit","buildDate","goVersion"}` injected at build time.
- AC1: defaults to `version: "dev"` when not injected.
- AC2: JSON content type, `Cache-Control: no-store`.

### FR-004 — OpenAPI description (M)
`GET /api/openapi.json` serves an OpenAPI 3.1 document describing every public endpoint.
- AC1: the document is valid JSON, `openapi` starts with `3.1`.
- AC2: a unit test fails if a registered route is missing from the document.

### FR-005 — Application shell (M)
A React single-page application provides the product frame.
- AC1: persistent navigation with Home, Explore, Dashboards, Data sources, API reference.
- AC2: active route is indicated visually and via `aria-current="page"`.
- AC3: "Skip to main content" link is the first focusable element.
- AC4: light/dark theme toggle; initial theme follows `prefers-color-scheme`; choice persists per browser.
- AC5: unknown routes render a "Page not found" view with a link home.
- AC6: features not yet built show an explicit "planned for milestone Mx" empty state — never fake data.
- AC7: below the `md` breakpoint the navigation is one horizontally scrolling row. On load
  and on every route change the current page link is scrolled fully into view inside that
  row (the page itself never scrolls sideways), and a fade at the start or end edge shows
  when more links are hidden in that direction (logical edges, so RTL is mirrored). The
  fades are decorative (`aria-hidden`) and give way to a solid edge line in forced-colors
  mode. Market baseline: the mobile tab bars of Grafana, Datadog and New Relic keep the
  selected tab visible and fade the clipped edge (B-050).
- AC8 (workspace frame): a top bar spans the window and stays in view while the page
  scrolls. It holds the product mark (a link to Home), a breadcrumb naming the current
  page (`nav` labelled "Breadcrumb", current item `aria-current="page"`), the command
  palette trigger (FR-008), the shortcuts help button and the theme toggle. From the `md`
  breakpoint the navigation is a sidebar under the top bar that fills the window height
  and keeps its background for the whole page height on pages taller than the window
  (B-068).
- AC9 (collapsible sidebar): from `md` up a top-bar button collapses the sidebar to an
  icon rail and expands it again (`aria-expanded`, `aria-controls`; Ctrl/⌘+B does the
  same). Collapsed links keep their accessible names and show the name as a tooltip. The
  choice persists per browser (`dv.sidebar`); anything but `collapsed` reads as expanded.
  Below `md` the setting has no effect (AC7 row).
- AC10 (server indicator): the sidebar foot shows whether the server is ready, not ready
  or unreachable (from `/readyz`, the same cached query as FR-006) and the server version.
  State is carried by text and an icon shape, not by colour alone.
- AC11 (density): the frame is a dense workspace in the manner of Grafana, Datadog and
  Linear: 13 px UI text, 32 px controls, 6 px radii, full-width pages. Dense controls
  still meet the 24 × 24 CSS px target size (WCAG 2.2 SC 2.5.8) and the text contrast of
  NFR-A11Y-001 in both themes.
- AC12 (theme preference): the theme follows the operating system until the user picks
  one; "Use system theme" (FR-008) removes the stored choice, and while no choice is
  stored the theme tracks OS changes without a reload.
- AC13 (failure containment): an error thrown while a page renders is caught at the page
  boundary. The frame (top bar, navigation) stays usable and the page area shows an alert
  with "Try again" and "Reload" actions; no stack trace or error text from the exception
  is shown to the user. Navigating to another page clears the error (NFR-AVAIL-004).

### FR-006 — System status view (S)
The Home page shows server liveness/readiness and build version, fetched via TanStack Query.
- AC1: shows "Operational" when `/readyz` returns 200, "Degraded" otherwise.
- AC2: shows the server version and commit.
- AC3: while loading shows an accessible busy state; on network error shows an alert with retry.

### FR-007 — API reference view (C)
The UI lists endpoints from `/api/openapi.json` (method, path, summary).
- AC1: every path/method in the spec is rendered.
- AC2: rendering uses text only (no HTML injection from the spec).

### FR-008 — Command palette and keyboard shortcuts (S)
One keyboard-first surface reaches every page and frequent action. Market baseline: the
command palettes of Grafana (Ctrl/⌘+K), Linear, GitHub and VS Code, and Grafana's `g h` /
`g e` navigation sequences.
- AC1: Ctrl/⌘+K anywhere (also inside form fields), `/` outside editable fields, or the
  top-bar "Search or jump to…" button opens the palette; the same chord closes it, and
  Escape clears a typed search first, then closes it (UI SDK Command in a Dialog,
  NFR-MAINT-010). Focus returns to the element that had it before the palette opened.
- AC2: the palette is a modal dialog (`role="dialog"`, `aria-modal`, labelled) with a
  search field following the WAI-ARIA combobox pattern (`role="combobox"`,
  `aria-controls`, `aria-activedescendant`) over a grouped, always-shown `listbox` (UI SDK
  Command, NFR-MAINT-010). ↑/↓ move the active option and wrap, Enter runs it, Tab stays
  inside the dialog (Home/End move the caret in the search field). The page behind it is
  inert, apart from live regions.
- AC3: commands, in groups: **Go to** (the five pages of FR-005 AC1); **Explore** (one
  entry per provisioned data source, FR-017, when the query API is on); **Recent queries**
  (FR-018 AC9); **Preferences** (switch theme, use system theme, collapse/expand sidebar);
  **Help** (keyboard shortcuts). Each shows its shortcut when it has one.
- AC4: typing filters by every whitespace-separated term (case-insensitive) against the
  command title, group and keywords; a title prefix ranks above a word start, which ranks
  above any other match. No match shows "No results for …" as text. The query is capped at
  100 characters and is never sent to the server.
- AC5: running a command closes the palette. Navigation commands only target in-app
  routes; a recent query or data-source entry opens Explore with the form filled and does
  not run the query (FR-018 AC6).
- AC6: `?` outside editable fields, the top-bar help button or the palette opens a
  "Keyboard shortcuts" dialog that lists every shortcut.
- AC7: `g` followed within 1.5 s by `h`, `e`, `d`, `s` or `a` goes to Home, Explore,
  Dashboards, Data sources or API reference. Single-key shortcuts (`/`, `?`, `g …`) never
  fire while focus is in an input, select, textarea or contenteditable element, while a
  modifier key is held, or while a dialog is open.
- AC8 (WCAG 2.1.4 Character Key Shortcuts): a "Single-key shortcuts" switch in the
  shortcuts dialog turns `/`, `?` and the `g` sequences off; the choice persists per
  browser (`dv.hotkeys`). Shortcuts with a modifier stay active.

### FR-010 — Common data-frame model (M)
Every source normalises its result into `internal/frame` (ADR-0003) so panels render data
from any source identically.
- AC1: a frame is columnar: a name, ordered fields and metadata; each field has a name, a
  type (`time`, `number`, `string`, `bool`, `json`), nullable values and display config
  (unit, decimals, display name).
- AC2: all fields of a frame have the same length; constructing or appending a row that
  would break this is rejected with an error, never a panic.
- AC3: a value of the wrong type for its field is rejected with an error naming the field.
  `NaN` and `±Inf` numbers are stored as null (JSON cannot represent them).
- AC4: frames encode to the column-major JSON wire format
  `{"schema":{"name","meta","fields":[{"name","type","config"}]},"data":{"values":[[…]]}}`;
  times are UTC epoch milliseconds, nulls are JSON `null`. Decoding the wire format
  validates types and lengths and round-trips losslessly (at millisecond precision).
- AC5: a frame builder enforces configurable row and byte limits *while* rows are added
  (NFR-PERF-003); hitting a limit stops the build, sets `meta.truncated` and adds a notice.
- AC6: field names must be non-empty, at most 256 bytes and unique within a frame.
- AC7: the TypeScript client decodes the wire format into typed columns (times as epoch
  ms numbers) and rejects malformed payloads.

### FR-015 — Plugin registry and catalogue (M)
Data-source and format plugins (ADR-0002) are compiled in and registered at start-up.
- AC1: `Source` and `Format` interfaces exist as specified in ADR-0002; every method takes
  a `context.Context`.
- AC2: plugin IDs match `^[a-z][a-z0-9-]{1,62}$`; duplicate or invalid IDs are rejected at
  registration.
- AC3: the registry is frozen once start-up completes; later registration fails. The
  `plugins` readiness check fails until the registry is frozen.
- AC4: `GET /api/v1/plugins` returns `{"sources":[…],"formats":[…]}` sorted by ID with only
  public metadata (id, name, description, capabilities / media types, extensions).
- AC5: secret source settings (`SecureJSONData`) are write-only: JSON encoding exposes only
  which keys are set, and `slog` output shows `[REDACTED]` (NFR-SEC-002).
- AC6: the Data sources page lists the registered plugin types from the API, and shows an
  explicit empty state when none are registered (no fake data, FR-005 AC6).
- AC7: the Data sources page describes only what this build does. It lists connector types
  as compiled in, names SQL and HTTP connectors as roadmap items, and states that stored
  credentials are not supported yet and encrypted secret storage (FR-022) is planned for
  milestone M3. It must not claim encryption at rest before FR-022 ships (NFR-AUD-004).

### FR-011 — CSV / TSV file source (M)
Operators expose directories of files to dv; editors query CSV/TSV files in them as frames.
- AC1: operators configure named file roots (`fileRoots` in the config file or
  `DV_FILE_ROOTS=name=/abs/dir,…`). Root names match `^[a-z][a-z0-9-]{0,62}$`; paths must be
  absolute, existing directories. Invalid roots fail start-up (NFR-SEC-009). Each root is
  opened once with `os.Root` (NFR-SEC-006).
- AC2: a `file` source instance references one root by name in `jsonData.root`; unknown
  roots or unknown `jsonData` keys fail `Validate`. `Health` fails when the root is no
  longer accessible, and the `file-roots` readiness check covers every configured root.
- AC3: query paths are relative, `/`-separated and at most 1024 bytes. Empty paths, absolute
  paths, `..` segments, backslashes, NUL and control characters are rejected before any file
  system access. Symlinks that resolve outside the root are rejected by `os.Root`.
  Hidden entries are never read: a path with any segment that starts with `.` after
  cleaning (`.env`, `.git/config`, `data/.secret.csv`) is rejected as an invalid path, so
  exposing a project directory does not expose its dotfiles (`./a.csv` still names `a.csv`).
  Unicode bidirectional controls (U+061C, U+200E, U+200F, U+202A–U+202E, U+2066–U+2069) are
  rejected so a path cannot display differently from the file it names in errors,
  `meta.executedQuery` or audit logs (CVE-2021-42574 "Trojan Source" class).
- AC4: only regular files are read. The size is checked on the opened handle (no
  check-then-open race) against `fileMaxBytes` (default 64 MiB, `DV_FILE_MAX_BYTES`) and
  enforced again while reading, so a file that grows is still capped.
- AC5: the format is given explicitly (`format`) or chosen by file extension (`.csv` → csv,
  `.tsv`/`.tab` → tsv, case-insensitive). Unknown formats or extensions are rejected.
- AC6: decoding: header row on by default (blank names become `Column N`, duplicates get a
  ` (2)`, ` (3)` … suffix); configurable delimiter and comment character (one printable ASCII character or tab);
  a UTF-8 BOM is stripped; rows with a different number of columns fail with the line
  number; at most 1024 columns, enforced while bytes stream in (before a record is
  allocated). CSV follows RFC 4180 quoting; TSV has no quoting (quotes
  are literal data, per IANA `text/tab-separated-values`). Input after the row-limit
  overflow record is never parsed, so it cannot fail a truncated result.
- AC7: types are inferred per column from non-empty cells: `bool` (`true`/`false`, any
  case), `number` (`int64` when integral, else `float64`; NaN/Inf stay strings), `time`
  (RFC 3339, `YYYY-MM-DD`, `YYYY-MM-DD HH:MM:SS`, interpreted as UTC), else `string`. Empty
  cells are null. `fieldTypes` overrides inference by field name; values that do not parse
  under an override become null and the frame gets one warning notice per field with the
  count. Inference uses only the rows the frame returns: neither the row-limit overflow
  record nor rows dropped by the byte limit can change a column's type or the number of
  rows returned (the longest prefix whose types are inferred from that prefix alone and
  which fits the limits is returned). The work stays linear in the retained data: a type
  change re-converts only that column, so each cell is converted at most five times.
- AC8: host row/byte limits (NFR-PERF-003) apply; truncation sets `meta.truncated` with a
  notice. A limit the query leaves at zero is replaced by the source default (host-set,
  else 1,000,000 rows / 64 MiB estimated frame memory), so no query decodes unbounded.
  The byte limit is the *result* budget and is counted on converted values only: a row that
  fits once converted is kept even if its text is longer (a 19-digit integer costs 24 bytes,
  not its 35-byte text). Raw records held for inference have their own guard of twice the
  byte limit (cell length + 16 bytes each); it only trips for unusually verbose text (e.g.
  numbers with dozens of digits, or long text an override turns into nulls), sets
  `meta.truncated` and adds its own notice. Peak decode memory is therefore bounded by about
  three times the byte limit. Decoding honours context cancellation.
- AC9: errors never reveal the operator's absolute root path; they use the relative path
  and a stable error kind (invalid path, not found, not a regular file, too large,
  unsupported format) so the query API (B-014) can map them to HTTP statuses.
- AC10: frames are named after the file's base name; `meta.source` is `file` and
  `meta.executedQuery` is `<root>:<path>`.

### FR-012 — JSON and NDJSON file formats (M)
Editors query JSON documents and newline-delimited JSON (NDJSON / JSON Lines) files through
the same `file` source, with the FR-011 path, size and limit controls. Market baseline: the
Grafana Infinity and JSON API data sources select a row array with a root selector and map
nested properties to columns; Power BI and Looker expand nested records into dotted
columns. dv offers the same with a streaming decoder that never builds the whole document.
NDJSON is pulled forward from FR-060 because it shares the decoder.
Market re-check (2026-11-09): the Infinity backend parser also offers JSONata and jq
expressions as root selectors. dv deliberately starts with a dot-path subset (AC2): an
expression engine is an untrusted-input interpreter (CPU/memory DoS, sandbox escape surface),
so it needs its own threat-model entry and evaluation budget before it lands (B-065).
- AC1: formats `json` (`.json`, `application/json`) and `ndjson` (`.ndjson`, `.jsonl`,
  `application/x-ndjson`) are registered and chosen by extension (case-insensitive) or by an
  explicit `format`, like FR-011 AC5. Both appear in `GET /api/v1/plugins`.
- AC2: row shapes. For `json` the rows are the elements of the top-level array, or of the
  array found at `options.rowsPath` (dot-separated object keys, each `[A-Za-z0-9_-]{1,128}`,
  at most 16 segments). A top-level object with no `rowsPath` is one row. For `ndjson` each
  top-level JSON value (one per line; blank lines skipped) is a row. An element that is an
  object gives one field per key; any other element (number, string, bool, null, array) is a
  row with a single field `value`. A missing `rowsPath` key, or one that leads to a
  non-array, fails as a decode error naming the path (not the file content).
- AC3: fields are the union of keys in first-seen order; a key missing from a row is null.
  Empty keys become `Column N`, names are cut to the field-name limit and de-duplicated
  with ` (2)` suffixes as in FR-011 AC6; a literal dotted key such as `"a.b"` and the
  flattened path `a` → `b` are distinct fields (`a.b`, `a.b (2)`), never merged. At most 1024 fields; more fails as a decode error.
  A UTF-8 BOM is stripped.
- AC4: types. JSON numbers are `number` (`int64` when integral and in range, else finite
  `float64`; a number that is neither becomes null with a warning notice), booleans `bool`,
  strings `string` unless every non-null string in the field parses as a time under the
  FR-011 AC7 layouts, then `time` (UTC). Objects and arrays are `json` fields holding the raw
  value. A field whose values mix kinds (for example numbers and strings) is `string`, with
  non-string values rendered as compact JSON text. `fieldTypes` overrides work as in FR-011
  AC7 (unparsable values become null with one warning per field); an unsupported override
  type fails as invalid options (HTTP 400 `invalid_query`, FR-016 AC4). Inference uses only the
  rows the frame returns.
- AC5: `options.flatten: true` expands nested objects into `parent.child` fields up to 8
  levels (deeper objects stay `json`); arrays are never expanded. Unknown option keys, a malformed
  `rowsPath`, or `rowsPath` on `ndjson` fail as invalid options.
- AC6: limits. Decoding streams tokens: at most `MaxRows`+1 rows are decoded and input after
  that is never parsed, so a truncated result cannot fail on later syntax errors; values
  that are skipped on the way to `rowsPath` are consumed token by token, never allocated as
  a whole. The byte limit is planned on converted values while rows are read: a row is
  kept only if every kept row, under the types inferred from the kept rows, still fits, so
  later rows can neither change types nor push the result over the limit. Held cells are
  the decoded JSON values (number text, strings, compact nested JSON), so they stay close
  to the converted size; the frame builder enforces the limit again. Nesting deeper
  than 64 levels fails as a decode error. Truncation sets `meta.truncated` with a notice, including
  when the byte limit refuses the only row of a single-value document.
  Decoding honours context cancellation.
- AC7: syntax errors fail as a decode error with the byte offset (JSON) or row number
  (NDJSON) and never echo file content; trailing data after the top-level `json` value is a
  decode error. Duplicate keys in one object keep the last value.
- AC8: frames are named and given `meta` as in FR-011 AC10.
- AC9: Explore (FR-018) shows the JSON options when the chosen format is `json`, or when
  the format is automatic and the path ends in `.json`: a "Rows path" text field and a
  "Flatten nested objects" checkbox; for `ndjson` (or `.ndjson`/`.jsonl` paths) only the
  checkbox. Both are kept in the URL (`rowsPath`, `flatten=1`) and sent as
  `query.options` only when set. A rows path that breaks the AC2 rules is reported inline
  (`aria-invalid`, linked error text) and nothing is sent. Sample files `services.json`
  and `events.ndjson` ship in `deploy/samples`.

### FR-016 — Query API `POST /api/v1/query` (M)
Clients run one or more queries against configured data-source instances and get frames
back, keyed by `refId`. The request/response shape follows the established dashboard-tool
convention (a batch of `refId`-tagged queries, per-query status, `207 Multi-Status` when
only some fail) so panels can render partial results.
- AC1: request body `{"queries":[{"refId","datasource":{"uid"},"query":{…},"maxRows"?}],"from"?,"to"?}`.
  `Content-Type` must be `application/json` (else `415 unsupported_media_type`). JSON is
  decoded strictly: unknown fields, trailing data, or a body over `maxBodyBytes` are `400
  invalid_request` (`413` for the size). `from`/`to` are RFC 3339; if one is given both
  are required and `from` must not be after `to`. `query` is the plugin's own query model.
- AC2: 1 to 20 queries per request; each `refId` matches `^[A-Za-z0-9_-]{1,64}$` and is
  unique in the request; `datasource.uid` is required. Violations are `400 invalid_request`
  naming the offending index, and no query runs.
- AC3: response `{"results":{"<refId>":{"status":<int>,"frames":[…]}}}` with frames in the
  FR-010 wire format, or `{"status":<int>,"error":{"code","message"}}` for a failed query.
  HTTP status: `200` when every query succeeded; when every query failed with the same
  status, that status; otherwise `207`.
- AC4: query errors map to stable codes and statuses (B-040): unknown datasource uid →
  `404 datasource_not_found`; invalid path / query / source settings → `400 invalid_query`;
  file not found → `404 not_found`; not a regular file → `400 invalid_query`; file too
  large → `413 too_large`; request byte budget used up by earlier queries → `413
  budget_exhausted` (AC9); unsupported format → `415 unsupported_format`; invalid format
  options (e.g. a two-character delimiter) or an unsupported `fieldTypes` override (e.g.
  `"integer"`) → `400 invalid_query`; file content the format
  cannot decode (wrong column count, empty input) → `422 decode_failed`; per-query
  deadline → `504 timeout`; client gone → `499 cancelled`; anything else → `500
  query_failed` with a generic message (details only in the server log with the request ID).
- AC5: each query runs with its own deadline (`queryTimeout`, default 30 s,
  `DV_QUERY_TIMEOUT`); queries of one request run concurrently, at most 4 at a time.
- AC6: host result limits `queryMaxRows` (default 100 000, `DV_QUERY_MAX_ROWS`) and
  `queryMaxBytes` (default 32 MiB, `DV_QUERY_MAX_BYTES`) apply to every query (NFR-PERF-003).
  A query may lower the row limit with `maxRows` but can never raise it above the host limit.
- AC9 (per-request byte budget, B-062): `queryMaxBytes` bounds the frames retained for a
  whole request, not each query, so one request can never hold more than `queryMaxBytes`
  of results however many queries it carries. When a query starts it reserves a share of
  what is left: `remaining / queries not yet started` (counting itself), so queries get
  equal shares, and it hands back what its frames did not use when it finishes; later
  queries share what was handed back. A query whose frames hit its
  share is truncated (FR-010 notice) and gets an extra warning notice naming the
  request budget. A query that starts when nothing is left does not run and answers `413
  budget_exhausted`. A single-query request still gets the whole `queryMaxBytes`.
- AC7: until authentication ships (M3, NFR-SEC-003) the endpoint is off by default
  (`queryApiEnabled=false`, `DV_QUERY_API_ENABLED`): when off it answers `404` like any
  unknown route. When on, start-up fails unless `httpAddr` binds a loopback address, or the
  operator also sets `queryApiAllowRemote=true` (`DV_QUERY_API_ALLOW_REMOTE`), in which case
  a warning is logged at start-up (NFR-SEC-016). Both endpoints also refuse non-loopback
  `Host` values and cross-site browser requests (NFR-SEC-017), so DNS rebinding cannot turn
  the loopback gate into a same-origin read for an arbitrary web page.
- AC8: error messages never contain the operator's absolute paths (FR-011 AC9), and every
  executed query is logged with request ID, refId, datasource uid, type, status and duration,
  never the query result.
- AC10 (query timing, B-069): every result carries `durationMs`, the whole milliseconds
  the query spent from start to result inside the service (`0` for a query that never
  started because the client went away). The same value is logged as `duration_ms`
  (AC8). It lets panels and an inspector show which query was slow, like the query
  statistics other dashboard tools show per query. It is a server-side measure only and
  carries no data.

### FR-017 — Provisioned data-source instances (M)
Until M3 adds stored, editable instances, operators declare data-source instances in the
config file so the query API is usable.
- AC1: config file `datasources: [{"uid","type","name","jsonData"}]`. `uid` matches
  `^[A-Za-z0-9_-]{1,40}$` and is unique; `name` is 1–100 characters; `type` must be a
  registered source plugin. Unknown keys fail start-up. `secureJsonData` accepts only
  `{env}`/`{file}` references (FR-079) until FR-022 ships encrypted secrets.
- AC2: every instance is checked with its plugin's `Validate` at start-up; a failure aborts
  start-up with the uid and the plugin's (path-free) message.
- AC3: `GET /api/v1/datasources` lists `{"uid","type","name"}` sorted by uid. Settings
  (`jsonData`) are not returned (least disclosure until RBAC). It follows the same
  `queryApiEnabled` gate as FR-016.

### FR-013 — Table panel (M)
Renders one data frame (FR-010 wire format, decoded and validated by `decodeFrame`) as an
accessible table. Market baseline: the table visualizations of Grafana, Datadog, Power BI,
New Relic and Looker all offer typed, locale-aware cells, sortable headers, paging or
virtualization for large results, and a visible "results truncated" signal.
- AC1: a semantic `<table>` with a `<caption>` naming the frame and its row count, and one
  `<th scope="col">` per field showing `config.displayName` (else the field name) and the
  field type; cells are rendered as text, never as HTML.
- AC2: cells are formatted with `Intl` in the browser locale and time zone (NFR-I18N-002):
  `time` with date and time (the ISO 8601 UTC value is kept in `<time dateTime>`), `number`
  with `Intl.NumberFormat` honouring `config.decimals` and appending `config.unit`, `bool`
  as `true`/`false`, `json` as compact JSON cut at 200 characters. `null` shows `—` with an
  accessible "empty" label. Numbers and times are right-aligned.
- AC3: every header is a button that cycles ascending → descending → unsorted, with
  `aria-sort` on the header. Sorting is stable, puts nulls last in both directions,
  compares numbers and times numerically, bools false-before-true and strings with
  `Intl.Collator` (numeric). The frame itself is never mutated.
- AC4: 50 rows per page with Previous/Next buttons and a "Rows x–y of n" status; only the
  current page is in the DOM, so a 100 000-row frame stays responsive (NFR-PERF-005).
- AC5: a frame with no rows shows "No rows"; a frame with no fields shows "No fields".
- AC6: frame notices (FR-010) and `meta.truncated` are shown above the table as alerts.
- AC7: the table sits in a horizontally scrollable region that is keyboard focusable and
  labelled (WCAG 2.1.1).
- AC8: when the table is wider than its region, a fade on the edge(s) with hidden columns
  shows that the region scrolls (start, end or both; logical edges for RTL), updated on
  scroll, resize and new frames; it disappears once that edge is reached. The fades are
  decorative (`aria-hidden`), never cover the focus outline, and become a solid edge line
  in forced-colors mode. Arrow keys scroll the focused region (AC7). Market baseline:
  Grafana, Datadog and Power BI tables all show clipped-column affordances (B-066).

### FR-014 — Time-series panel (M)
Renders one data frame as a line chart over time, next to the table panel in Explore.
Market baseline (2026-11): Grafana's time-series panel (one line per numeric field, shared
tooltip, legend that hides series on click, nulls drawn as gaps by default), Datadog and
New Relic timeseries widgets (crosshair with all series at the hovered time), Power BI's
"Show as a table" and Highcharts' keyboard navigation for accessibility, and Looker's
"too many series" limit. dv draws the chart itself as SVG (no chart library), so it stays
inside the CSP (no inline script, no `style-src 'unsafe-inline'` needed for data) and the
bundle budget (NFR-PERF-004).
- AC1: Explore shows a "Visualization" radio group with Table (default) and Time series.
  The choice is kept in the URL (`view=timeseries`; absent means table) and restored on
  load, like the query (FR-018 AC6); it changes how the result is drawn, never re-runs it.
- AC2: a frame can be drawn when it has at least one `time` field and at least one
  `number` field. The first `time` field is the x axis; every `number` field is a series,
  named by `config.displayName` or the field name. Otherwise the panel says why ("needs a
  time field and at least one number field", naming the fields it found) and offers the
  table view; it never draws an empty or misleading chart.
- AC3: points are drawn in time order without mutating the frame; rows whose time is null
  are skipped; a null value breaks its line (a gap, never zero), as in Grafana's default
  "connect null values: never". A series with a single point between gaps is drawn as a
  dot so it is not invisible.
- AC4: at most 8 series are drawn, in field order, each with a fixed colour slot from a
  colour-vision-deficiency-checked categorical palette with separate light and dark steps
  (colour follows the field, never its rank), and each with its own dash pattern from the
  fifth slot on, so identity is never colour alone (WCAG 1.4.1). Further number fields are
  listed in a notice ("3 more number fields are not drawn; see the table").
- AC5: one y axis (never two scales) with "nice" round ticks that include zero when all
  values are ≥ 0 and span the data otherwise; tick labels use `Intl.NumberFormat` with as many fraction
  digits as the tick step needs, so adjacent labels never read the same (0.0001 steps show
  four decimals), and the series' `config.unit` only when every visible series shares it. The x axis has round time
  ticks (seconds to years) formatted with `Intl.DateTimeFormat` in the browser time zone
  (NFR-I18N-002). Gridlines are recessive; a flat series (min = max) still gets a range.
- AC6: a legend lists every drawn series with its colour/dash swatch; each entry is a
  toggle button (`aria-pressed`) that hides or shows its series (at least one stays
  visible) without changing other series' colours; the y range follows visible series.
- AC7: hovering the plot, or focusing it and pressing ←/→ (Home/End for the ends), moves a
  crosshair to the nearest time; a tooltip lists that time and each visible series' value
  (`—` for null). The plot is one Tab stop (no `role="application"`); the SVG has
  `role="img"` and an accessible name summarising the chart (series names, time range,
  point count); the current crosshair reading is announced through a polite live region.
- AC8: very large frames stay responsive: when a series has more non-null points than
  twice the plot width in pixels, it is decimated per pixel column across the whole series,
  nulls included: a column keeps the first, min, max and last point of its leading and
  trailing null-free runs, collapses any runs in between to one min–max stroke, and breaks
  the line where the column has a gap, so a column holds at most 10 points in 3 segments
  whatever the null pattern (min/max keeps spikes visible; Codex review on #22 found that
  per-segment decimation let alternating value/null rows bypass the budget). The tooltip
  still reads exact values from the frame. A 100 000-row frame, dense or null-heavy,
  builds its geometry in under 500 ms on CI hardware (NFR-PERF-005 AC3).
- AC9: the same frame notices and truncation alerts as the table (FR-013 AC6) are shown
  above the chart, and the table view stays one click away as the data-table alternative
  (NFR-A11Y-004).

### FR-018 — Explore page (M)
`/explore` runs one ad-hoc query against a provisioned data source (FR-017) through the
query API (FR-016) and shows the frames in the table panel. Market baseline: Grafana
Explore, the Datadog and New Relic query builders and Looker Explore all put a data-source
picker, the query, a Run action with a keyboard shortcut and result statistics on one
screen, and keep the query in the URL so a view can be bookmarked and shared.
- AC1: data sources come from `GET /api/v1/datasources` into a labelled select; the first
  is preselected. When the endpoint answers `404` the page explains that the query API is
  off and how an operator enables it (`DV_QUERY_API_ENABLED`, loopback only until M3) and
  shows no form; an empty list says no data sources are provisioned.
- AC2: the file-source query form has a required path, a format (`Automatic` or one of the
  formats in the plugin catalogue) and an optional row limit (whole number 1–100 000).
  Invalid input is reported inline (`aria-invalid`, `aria-describedby`) and nothing is sent.
- AC3: Run (button, or Ctrl/⌘+Enter in the form) sends one same-origin `POST
  /api/v1/query` with `refId` `A`; while it runs the button is disabled and a Cancel button
  aborts the request. Running again while a query runs (the keyboard shortcut) aborts the
  older request and replaces it; only the latest run may change the page, so the older
  request's abort never shows "cancelled" or hides Cancel for the newer one.
- AC4: on success the page shows each frame in the table panel (a tab per frame when there
  are several, following the WAI-ARIA tabs pattern: only the selected tab is in the Tab
  order, and ←/→/↑/↓ (wrapping), Home and End move focus and select the frame) and a statistics line: rows, fields, the server-side query time (the
  result's `durationMs`, FR-016 AC10), the total request time measured in the browser, and
  the executed query. The two durations are labelled separately (as in the Grafana Explore
  inspector's "query time" vs "total request time"), so network and rendering cost can be
  told apart from data-source cost. A missing or invalid `durationMs` (not a whole number
  ≥ 0) is shown as "—", never as 0.
- AC7: "Download CSV" saves the frame on screen as `<frame name>.csv` (`.csv` is not added twice when the
  name already ends in it) (RFC 4180, UTF-8 with
  BOM so spreadsheet apps detect the encoding, CRLF line ends, a header row of display
  names). Values are written raw, not locale-formatted: numbers as JavaScript numbers,
  times as ISO 8601 UTC, bools as `true`/`false`, `json` as compact JSON, `null` as an
  empty cell; the export covers every row of the frame in its current sort order, not just
  the visible page. Cells and headers are neutralised against CSV formula injection
  (NFR-SEC-018). The file name is reduced to `[A-Za-z0-9._-]` (others become `_`, at most
  100 characters, `frame` when empty). The file is built in the browser from the frame
  already received; nothing extra is sent to the server.
- AC5: a failed query (per-query error or request-level error envelope) shows its error
  code and message in an alert (`role="alert"`), as text; a response that is not valid JSON
  or not a valid frame shows a generic decode error.
- AC6: the data source, path, format and row limit are kept in the URL query string
  (`?ds=&path=&format=&maxRows=`) and restored on load; an unknown `ds` falls back to the
  first data source. The query only runs when the user presses Run. Browser Back/Forward to
  another Explore entry refills the form from that entry's URL (the form never shows a query
  other than the one in the address bar), while the URL updates made by running a query keep
  the form as typed.
- AC8 (resizable workspace): when the page area is at least 768 px wide the query editor and the result sit
  side by side in a UI SDK `Resizable` group (NFR-MAINT-010) whose handle follows the
  WAI-ARIA window-splitter pattern (`role="separator"`, focusable, named "Resize query
  editor", `aria-controls` the editor, `aria-valuenow` the editor's share of the row in
  percent). Dragging it, or ←/→ (2 % steps, Shift for 10 %) while it has focus, resizes
  the editor between 280 and 640 px; End widens it to 640 px; the result always keeps at
  least 320 px. Enter, a double click, Home or a drag past half the minimum collapses the
  editor (hidden, out of the tab order); Enter or a double click restores it. The editor starts at
  360 px. The width in px persists per browser (`dv.explore.split`) when a resize ends; a
  stored value that is not a finite number is ignored and one outside the range is clamped.
  In a narrower page area the panes stack and the handle is not shown; an editor collapsed
  on a wide page is restored when the page area narrows, since the stacked layout has no
  handle to restore it with.
- AC9 (query history, B-064): each run records its data source, path, format, row limit
  and JSON options (the same fields as the URL, AC6; never results) at the head of a
  per-browser list (`dv.explore.history`), newest first, without duplicates, capped at 20
  entries. A "History" button (`aria-expanded`) opens the list; choosing an entry fills
  the form and does not run the query, every time, also after the page was reloaded
  on an entry opened from history; "Clear history" empties it. Entries read from
  storage are validated field by field (types, lengths, known keys only) and invalid ones
  are dropped.
- AC10 (result states): before the first run the result pane shows an empty state that
  names the Run action and its shortcut; while a query runs it shows a skeleton and a
  `role="status"` text; cancelled and failed runs keep their text or alert (AC3, AC5).

## Connections and data integration (M5, M8)

The research behind these requirements is in `docs/research/CONNECTORS.md`, and the
architecture is in ADR-0008. In short, every vendor connector is a configuration of one
hardened HTTP engine (FR-040). The engine is built from four parts:

- authentication (FR-071);
- pagination (FR-072);
- a selector that turns responses into rows (FR-073/FR-074);
- data-only presets (FR-075).

Frames from any connector then flow through one transformation pipeline (FR-076, FR-078).
The result is a unified, typed table, whatever the source.

### FR-040 — Generic HTTP/REST connector (M)
Source type `http`. The operator provisions an instance with a base URL, authentication
and default headers. A query names a method, a relative path, parameters, pagination and
selectors. The answer is one data frame.
- AC1 (instance settings, `jsonData`): `baseURL` must be an absolute `https` URL. Plain
  `http` is refused unless `allowInsecureHTTP: true` is set, and Validate then logs a
  warning. `baseURL` carries no user info, query or fragment. `auth` is one FR-071 method.
  `headers` lists at most 32 `{name, value}` entries that are not secret. `timeout` is
  1 s–5 min, defaults to 30 s, and is capped by the query timeout. `maxResponseBytes`
  (per page) is 1 KiB–256 MiB and defaults to 16 MiB. Unknown keys fail start-up.
- AC2 (query model): `method` is `GET` (the default) or `POST`. `path` starts with `/`
  and is appended to the base URL's path. After `.`/`..` are resolved and
  percent-decoded the result must stay under the base path. An absolute URL, a scheme-relative `//host` path, a backslash,
  NUL or a control character is refused. `params` lists at most 64 `{name, value}`
  entries, repeats allowed, in order. `headers` lists at most 32 `{name, value}` entries.
  `body` is any JSON value of at most 64 KiB, allowed only with `POST`, and is sent as
  `application/json`. Unknown keys are refused.
- AC3 (time macros): in parameter values, header values and body strings, `${__from}`
  and `${__to}` become the query time range in epoch milliseconds.
  - `${__from:s}` and `${__to:s}` give epoch seconds.
  - `${__from:iso}` and `${__to:iso}` give RFC 3339 UTC.
  - Without a time range a macro is an `invalid_query` error.
  - Any other `${…}` text is left as is.
- AC4 (header safety): header names must be RFC 9110 tokens, and values must contain no
  CR, LF or NUL. A query may not set `Authorization`, `Proxy-Authorization`, `Cookie`,
  `Host`, `Content-Length`, `Transfer-Encoding`, `Connection`, `Upgrade`, `TE`,
  `Forwarded` or `X-Forwarded-*`. It also may not set a header or parameter that the
  instance's authentication method sets (NFR-SEC-020).
- AC5 (responses): any 2xx response whose media type is `application/json` or `+json`
  is decoded as JSON. Any other 2xx media type is `415 unsupported_format` until FR-060
  formats can be chosen. A non-2xx answer maps as follows:
  - upstream 401/403 → `502 upstream_auth_failed`;
  - upstream 404 → `404 not_found`;
  - upstream 429 → `429 upstream_rate_limited`, carrying the upstream `Retry-After` in
    the message when present;
  - any other status → `502 upstream_error` naming the upstream status code.
  - a destination refused by the SSRF guard (NFR-SEC-005) → `403
    destination_not_allowed`, naming only the blocked range category;
  - a connection, TLS or protocol failure → `502 upstream_unreachable`.
  Upstream bodies, headers and URLs with parameters are never returned to the client.
- AC6 (frame): the rows from every page, selected by FR-073, become one frame. Without
  `columns`, rows decode like the JSON format (FR-012): object keys in order of first
  appearance, optional `flatten`, type inference and `fieldTypes` overrides. With
  `columns`, the frame has exactly those fields in that order (FR-073 AC6).
  `meta.executedQuery` is `METHOD path` without parameter values, so secrets in
  parameters cannot leak.
- AC7: `Validate` and `Health` check the settings statically. `Health` does not call the
  upstream until a health-check path can be configured (FR-075).

### FR-041 — GraphQL connector (S)
- AC1: `POST` with `{query, variables}`. Variables may use the FR-040 AC3 time macros.
- AC2: cursor pagination from `pageInfo { endCursor hasNextPage }`. The cursor is
  injected as a named variable.
- AC3: a response with `errors[]` and no `data` is `502 upstream_error` with the first
  message, truncated to 200 characters.

### FR-070 — Connector catalogue (M)
- AC1: `GET /api/v1/connectors` lists every connector: id, name, category
  (`cloud-monitoring`, `apm`, `logs`, `metrics`, `traces`, `devops`, `incident`,
  `database`, `edge`, `open-data`), supported auth methods, pagination style, docs link
  and a status (`available`, `preview`, `planned`).
- AC2: the Data sources page shows the catalogue grouped by category, with a search box
  and category filter (Grafana/Datadog style tiles). Planned connectors are labelled
  "Planned", never presented as working (NFR-AUD-004).
- AC3: the catalogue covers at least Azure Monitor, Google Cloud Monitoring, AWS
  CloudWatch, Datadog, Splunk, Dynatrace, AppDynamics, Sentry, GitHub, Vercel, New Relic,
  ThousandEyes, Cloudflare, Prometheus, Loki, Tempo, Jaeger, Elasticsearch/OpenSearch,
  ClickHouse, PostgreSQL, MySQL, Microsoft SQL Server, Oracle, MongoDB and generic
  HTTP/JSON. It also lists open-data/IoT APIs (OpenAQ, Open-Meteo, USGS).

### FR-071 — Connection authentication methods (M)
The instance chooses exactly one `auth.type`. Secret material is only ever read from
`secureJsonData` (FR-079 now, FR-022 later). It is never read from `jsonData` or from a
query.
- AC1 `none`.
- AC2 `basic`: `username` in `jsonData.auth.username` or secret `username`, and secret
  `password`. They are sent as `Authorization: Basic` (RFC 7617).
- AC3 `bearer`: secret `token`, sent as `Authorization: Bearer <token>`.
- AC4 `apiKey`: 1–4 `keys` of `{in: "header"|"query", name, prefix?, secret}`.
  - Each key sends secret `secret` in header or parameter `name`, optionally prefixed by
    `prefix`. Examples: `Api-Token ` for Dynatrace, `ApiKey ` for Elasticsearch, and two
    headers for Datadog.
  - Names follow AC4 of FR-040. A header key may not be a hop-by-hop header or `Host`.
- AC5 `oauth2ClientCredentials` (Planned):
  - Token URL (passes the SSRF guard), client id, and a client secret or a private-key JWT
    assertion (RFC 7523).
  - Scopes or audience/resource.
  - Tokens are cached per instance until 60 s before expiry. A refresh failure is
    `502 upstream_auth_failed`.
- AC6 `jwtBearer` (Planned): a Google service-account key signs an RS256 JWT, which is
  exchanged for an access token. A GitHub App JWT is exchanged for an installation token.
- AC7 `awsSigV4` (Planned): access key, secret key and optional session token, or
  AssumeRole (role ARN, external id), or web identity (OIDC token file). Region and
  service are set per instance. Requests are signed after every other header is final.
- AC8 `azureAd` (Planned): Microsoft Entra ID with a client secret, a client certificate,
  managed identity, or workload identity federation (a federated token file sent as
  `client_assertion`).
- AC9 `workloadIdentityFederation` (Planned): for GCP STS token exchange
  (external-account config) and for AWS web identity. The subject token comes from a
  file or the platform metadata endpoint, which is allow-listed explicitly (NFR-SEC-005
  AC5).
- AC10 `mtls` (Planned): a client certificate and key from secret references. It
  combines with any other method.
- AC11: a credential is never sent over plain HTTP unless the instance set
  `allowInsecureHTTP`. Credentials are never forwarded to a host other than the base
  URL's host. This holds for pagination URLs (FR-072 AC5) and for redirects.

### FR-072 — Pagination strategies (M)
`pagination.type` is one of `none` (the default), `offset`, `page`, `cursor`, `nextUrl`
and `linkHeader`. Each page goes through the same request pipeline: auth, SSRF guard,
size cap and selector.
- AC1 `offset`:
  - `offsetParam` (default `offset`), `limitParam` (default `limit`), `limit` (1–10 000,
    default 100) and `start` (default 0).
  - The offset advances by the number of rows the page selected.
  - Paging stops when a page selects fewer rows than `limit`.
- AC2 `page`:
  - `pageParam` (default `page`), `sizeParam` (optional), `size` and `start` (default 1).
  - Paging stops when a page selects fewer rows than `size`, or no rows when `size` is
    unset.
- AC3 `cursor`:
  - `cursorSelector` is a jq expression evaluated on the page body; its first output is
    the next cursor. `cursorParam` names the parameter that carries it.
  - Paging stops when the cursor is null, empty, `false`, or equal to one already sent
    (loop detection).
  - `cursorOnly: true` sends only the cursor parameter on follow-up requests, as
    Dynatrace's `nextPageKey` requires.
  - With `method: POST`, `cursorBodyPath` (a dot path) puts the cursor into the JSON
    body instead.
- AC4 `nextUrl`: `nextUrlSelector` (jq) yields the next URL, absolute or relative to the
  current page. Examples are Azure `nextLink` and ThousandEyes `_links.next.href`.
- AC5 `linkHeader`: RFC 8288 `Link` with `rel="next"` (the relation is matched without
  regard to case, among several relations). A `results="false"` attribute stops paging
  (Sentry). The rule for next URLs (AC4 and AC5) is that the URL must have the same
  scheme, host and port as `baseURL` and a path under the base path; otherwise the query
  fails with `502 upstream_error` ("next page URL leaves the connection's base URL").
  Credentials are therefore never sent elsewhere.
- AC6 (budgets):
  - `maxPages` is 1–100 and defaults to 10.
  - Paging also stops at the query row limit (one row past the limit is fetched to mark
    truncation), at the query byte limit, and at the query deadline.
  - When paging stopped because of `maxPages` while more pages existed, the frame is
    marked truncated with the notice "Stopped after N pages (maxPages); more data is
    available."
- AC7: `meta.pages` reports how many pages were fetched.

### FR-073 — jq-compatible response selector (M)
dv includes a sandboxed, dependency-free evaluator for a documented subset of the jq 1.7
language (ADR-0008).
- AC1 (selection): `rows` is a jq expression applied to each page's body, and each output
  is one row. The default is `if type == "array" then .[] else . end`.
- AC2 (supported language):
  - Paths: `.`, `.a`, `."a"`, `.["a"]`, `.[n]` with negative `n`, `.[m:n]`, `.[]`, `..`,
    and the optional `?` suffix.
  - Operators: `|`, `,`, `//`, `and`, `or`, `not`, `==`, `!=`, `<`, `<=`, `>`, `>=`, `+`,
    `-`, `*`, `/` and `%`, with jq semantics for null, string, array and object
    operands.
  - Literals, plus array and object construction: `{a}`, `{"a": f}`, `{(f): g}`,
    `{$x}`.
  - Control: `if … then … elif … else … end`, `try f`, `f as $x | g`, and
    `reduce f as $x (init; update)`.
  - Functions: `empty`, `select`, `map`, `map_values`, `length`, `keys`, `has`, `type`,
    `add`, `any`, `all`, `range/1`, `range/2`, `first`, `last`, `first(f)`, `limit`,
    `sort`, `sort_by`, `group_by`, `unique`, `unique_by`, `min`, `max`, `min_by`,
    `max_by`, `reverse`, `flatten`, `to_entries`, `from_entries`, `with_entries`,
    `transpose`, `tostring`, `tonumber`, `ascii_downcase`, `ascii_upcase`, `ltrimstr`,
    `rtrimstr`, `startswith`, `endswith`, `split/1`, `join`, `test` (RE2), `tojson`,
    `fromjson`, `todate`, `fromdate`, `floor`, `ceil`, `round`, `abs`, `values`,
    `nulls`, `strings`, `numbers`, `objects`, `arrays`, `not`, `isempty`.
- AC3 (excluded): the language does not offer `env`, `$ENV`, `input`, `inputs`,
  `debug`, `stderr`, `input_filename`, `$__loc__`, `def`, `foreach`, `label`/`break`,
  `getpath`/`setpath`/`paths`, string interpolation, `@format` strings, `?//`,
  destructuring, assignment operators (`=`, `|=`, `+=` and so on), `now` or `halt`.
  Any of these is a parse error that names the construct and its position.
- AC4 (semantics): results match jq 1.7 for the supported subset. Object key order is
  kept from input and construction. Numbers keep their JSON text until arithmetic, so
  64-bit IDs are not rounded. Sorting follows jq's order: null < false < true < numbers <
  strings < arrays < objects.
- AC5 (budgets, NFR-SEC-021):
  - Expressions are at most 4 096 bytes with nesting of 64 or less.
  - Evaluation is limited to 1 000 000 steps per page, 100 000 outputs and a value depth
    of 64.
  - Every value a program builds or outputs has at most 1 048 576 nodes when expanded.
    Shared subtrees count each time they appear, so `reduce range(40) as $i (0; [.,.])`
    stops instead of growing exponentially. Encoding, deep comparison, sorting, `min`,
    `max` and `contains` are charged steps in proportion to the expanded size of their
    operands. Built-ins and slices that make one pass over their input are charged steps
    per element (per 16 bytes for strings). Bookkeeping for these limits keeps at most
    1 048 576 container elements alive, so discarded intermediate values can be freed.
  - Non-finite numbers (NaN, ±infinity) used as indices or slice bounds act like null or
    are clamped; they never reach an integer conversion.
  - `range` and `limit` are counted against the steps.
  - The context is checked every 1 024 steps.
  - Exceeding a budget is `400 invalid_query` ("selector exceeded its evaluation
    budget").
- AC6 (columns): `columns` lists 1–1 024 `{name, selector, type?}` entries. Each
  `selector` is a jq expression applied to a row. The first output becomes the cell, and
  `empty` or an error becomes null. `type` is any frame type and is coerced like
  `fieldTypes`. Names must be unique.
- AC7: a selector error on a row, outside `try` or `?`, fails the query with `400
  invalid_query` and the jq-style message, for example "cannot index number with
  \"a\"". The message never contains response data longer than 40 characters.

### FR-074 — JSONata response selector (S)
- AC1: `selectorLanguage: "jsonata"` evaluates `rows` and column selectors as JSONata
  2.x expressions. The budgets and sandbox are the same as for jq (NFR-SEC-021), and
  there is no `$eval`.
- AC2: the selectors behave the same whichever language the query uses.

### FR-075 — Vendor connector presets (M)
- AC1: a preset is data compiled into the binary. It names the connector id, base URL
  template (for example `https://api.{site}`), allowed auth methods, default headers,
  pagination, an optional health-check path, and named query templates with defaults for
  `rows`/`columns`.
- AC2: a preset instance is provisioned as `{"type": "http", "jsonData": {"preset":
  "github", …}}`. Values the user sets override preset defaults, except the base host,
  which may only come from the preset's allowed list (for example Datadog sites, the
  GitHub Enterprise host the operator sets).
- AC3: the first presets ship with tests against recorded fixtures:
  - GitHub (link pagination, bearer);
  - Sentry (link with `results`);
  - Vercel (cursor `pagination.next` → `until`);
  - Datadog (two API keys, cursor);
  - Dynatrace (`Api-Token`, `cursorOnly`);
  - Azure Monitor (Entra ID, `nextLink`);
  - Google Cloud Monitoring (JWT/WIF, `nextPageToken`);
  - AWS CloudWatch (SigV4, `NextToken`);
  - Splunk (bearer, async + offset);
  - AppDynamics (OAuth2);
  - New Relic (NerdGraph cursor);
  - ThousandEyes (`_links.next.href`);
  - Cloudflare (page).
- AC4: each preset records the vendor reference URL and the date it was checked.

### FR-076 — Transformation pipeline (M)
- AC1: a query request may carry `transforms`: an ordered list of steps applied
  server-side to the frames of one or more `refId`s. The output is a new `refId`.
- AC2: the steps are:
  - `filter`, with a condition expression over fields (comparison, `and`/`or`,
    `contains`, `regex` on RE2);
  - `select`/`rename`/`reorder`;
  - `compute`, which adds a field from an arithmetic or string expression;
  - `convert`, which changes field types;
  - `sort` on several keys;
  - `limit`;
  - `groupBy` with `count`, `sum`, `avg`, `min`, `max`, `first`, `last`;
  - `pivot`/`unpivot`.
- AC3: steps run under the query's row and byte budget. A step that would exceed it
  truncates with a notice.
- AC4: Explore shows the step list with add, reorder and remove, and shows the result of
  each step (Power Query style).
- AC5: transforms never fetch data. They only see frames already returned in the
  request.
- AC6 (Could): a `filter` on a field mapped to an upstream parameter is pushed down into
  the request.

### FR-077 — Asynchronous job APIs (S)
- AC1: a query may declare a `job`: a start request, a status selector with a done
  condition, a poll interval (≥ 500 ms), a maximum wait (≤ the query timeout) and a
  results request with its own pagination. This covers Splunk search jobs and CloudWatch
  Logs Insights.
- AC2: a job is cancelled upstream (where the API allows it) when the query is cancelled
  or times out.

### FR-078 — Joins and unions across queries (M)
- AC1: `join` with `inner`, `left` or `outer`, on one or more key fields of two input
  frames. Key types must match, or the step coerces them with `convert` first.
- AC2: `joinByTime` is a time-aligned outer join with an optional tolerance, as in
  Grafana's "join by field".
- AC3: `union` concatenates frames, matching fields by name. Missing fields become null.
- AC4: a join that would produce more than the row limit stops and marks the result
  truncated. It never builds the full cross product in memory first.

### FR-079 — Connection secrets by reference (M)
Until FR-022 adds encrypted, API-managed secrets, provisioned instances name where each
secret lives. The secret value is never written into the config file.
- AC1: `datasources[].secureJsonData` maps a secret name to `{"env": "VAR"}` or `{"file":
  "/abs/path"}`. A plain string value fails start-up with "secureJsonData values must be
  {env} or {file} references".
- AC2: references are resolved once at start-up.
  - A missing variable, an unreadable file, an empty value or a value over 16 KiB fails
    start-up.
  - The error names the datasource uid and the secret name, never the value.
  - A trailing newline in a file is trimmed.
- AC3: resolved values live only in `plugin.SecureValues` (NFR-SEC-002). They are never
  logged and are absent from `GET /api/v1/datasources`. Only the `secureJsonFields` key
  names are visible where settings are shown.
- AC4: a secret name that the instance's auth method needs but that is not provisioned
  fails start-up (via the plugin's `Validate`).

### FR-020 … FR-064
Defined at milestone planning time; acceptance criteria are written before implementation
(see `docs/BACKLOG.md`). Draft intent:
- **FR-020/021** Argon2id-hashed passwords, server-side sessions, CSRF protection; RBAC enforced server-side on every endpoint.
- **FR-022** Secrets encrypted with AES-256-GCM envelope encryption; write-only through the API.
- **FR-030–033** Parameterized queries only; per-source read-only credentials recommended; statement timeouts and row limits.
- **FR-050–052** Dashboards stored as versioned JSON documents with schema validation.
