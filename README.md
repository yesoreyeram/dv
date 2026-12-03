# dv — secure data visualization platform

`dv` is an enterprise-grade, security-first data visualization platform. It connects to
SQL databases, REST/GraphQL APIs and file/object storage, normalizes many formats
(JSON, CSV, TSV, NDJSON, Parquet, XML, YAML, Excel) into a common data-frame model, and
lets users build queries, panels and dashboards.

> **Status:** M0 foundation + M1 skeleton. The server, health probes, OpenAPI document and
> the UI shell work today; data sources, panels and dashboards are on the
> [roadmap](docs/ROADMAP.md).

## Architecture at a glance

- **Single Go binary** (`cmd/dv`, standard library only) serving the JSON API, probes and the
  compiled SPA from one origin, behind a hardened middleware chain (CSP & security headers,
  request IDs, W3C trace context, structured `slog` access logs, panic recovery, body limits,
  per-client rate limiting, server timeouts, graceful shutdown). See
  [ADR-0001](docs/adr/0001-architecture-and-repository-layout.md).
- **Web UI** (`web/`): React 19 + TypeScript (strict), Vite, Tailwind CSS v4,
  [UI SDK](https://ui-sdk.dev) components styled with Tailwind (ADR-0009), TanStack Query, React Router.
- **Plugin model** for sources and formats ([ADR-0002](docs/adr/0002-data-source-plugin-model.md))
  feeding a columnar data-frame model ([ADR-0003](docs/adr/0003-data-frame-model.md)).
- **Security model**: [ADR-0004](docs/adr/0004-security-model.md),
  [threat model](docs/security/THREAT_MODEL.md), [SECURITY.md](SECURITY.md).

## Quick start

Requirements: Go ≥ 1.27.4 (a supported release; Go 1.24 lost support on 2026-02-10, and releases before 1.24.7 let `os.Root` escape through symlinks to `..`), Node ≥ 22.12 (CI and the image use Node 26, the Active LTS line), pnpm 10 (`npm install -g pnpm@10.28.0`; Node ≥ 25 no longer ships corepack), GNU make. With [mise](https://mise.jdx.dev), `mise install` installs the pinned versions from `mise.toml`.

```bash
make deps          # go mod download + pnpm install
make run           # builds web + server, serves http://127.0.0.1:8080
make dev           # API via `go run` + Vite dev server with HMR on http://127.0.0.1:5173
```

Or with containers: `make compose-up` (http://127.0.0.1:8080).

```bash
curl -s localhost:8080/healthz         # {"status":"ok"}
curl -s localhost:8080/readyz          # {"status":"ready","checks":{"file-roots":"pass","plugins":"pass"}}
curl -s localhost:8080/api/v1/version  # build info
curl -s localhost:8080/api/v1/plugins  # compiled-in data-source and format plugins
curl -s localhost:8080/api/openapi.json
```

## Configuration

Defaults < JSON file (`DV_CONFIG_FILE`) < environment. Invalid configuration fails at start-up.

| Variable | Default | Description |
| --- | --- | --- |
| `DV_HTTP_ADDR` | `:8080` | Listen address |
| `DV_WEB_DIR` | _(empty)_ | Directory of the built SPA; empty = API only |
| `DV_LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` |
| `DV_LOG_FORMAT` | `json` | `json` or `text` |
| `DV_RATE_LIMIT_RPS` / `DV_RATE_LIMIT_BURST` | `20` / `40` | Per-client token bucket (IPv4 address / IPv6 /64); `0` RPS disables, otherwise 0.01–1e6 RPS and burst 1–1e6 |
| `DV_READ_HEADER_TIMEOUT`, `DV_READ_TIMEOUT`, `DV_WRITE_TIMEOUT`, `DV_IDLE_TIMEOUT` | `5s`, `30s`, `60s`, `120s` | HTTP server timeouts |
| `DV_SHUTDOWN_TIMEOUT` | `15s` | Graceful drain window |
| `DV_READINESS_CHECK_TIMEOUT` | `2s` | Per-check timeout for `/readyz` |
| `DV_READINESS_CACHE_TTL` | `1s` | How long a `/readyz` result is reused; concurrent probes always share one run. After it expires, the last result is still served for up to `DV_READINESS_CHECK_TIMEOUT` while one refresh runs in the background. `0` disables reuse, max `1m` |
| `DV_MAX_HEADER_BYTES` / `DV_MAX_BODY_BYTES` | `65536` / `1048576` | Request size limits |
| `DV_FILE_ROOTS` | _(empty)_ | Directories the `file` source may read, as `name=/abs/dir,other=/abs/dir2` (JSON: `fileRoots: {"name": "/abs/dir"}`). Opened with `os.Root`; nothing outside them is readable. `make run`/`make dev`/compose expose `deploy/samples` as `samples` |
| `DV_FILE_MAX_BYTES` | `67108864` | Largest file the `file` source reads (1 KiB – 1 GiB) |
| `DV_QUERY_API_ENABLED` | `false` | Turns on `POST /api/v1/query` and `GET /api/v1/datasources` (FR-016/017). **There is no authentication yet (M3)**, so start-up fails unless `DV_HTTP_ADDR` is a loopback address |
| `DV_QUERY_API_ALLOW_REMOTE` | `false` | Explicit opt-in to serve the query API on a non-loopback address without authentication; logs a warning. Anyone who can reach the port can read every exposed file root |
| `DV_QUERY_TIMEOUT` | `30s` | Deadline of each query (max `10m`) |
| `DV_QUERY_MAX_ROWS` / `DV_QUERY_MAX_BYTES` | `100000` / `33554432` | Host result limits per query; a query may lower `maxRows`, never raise it |
| _(file only)_ `datasources` | `[]` | Provisioned data-source instances `[{"uid","type","name","jsonData","secureJsonData"}]`, validated by their plugin at start-up. `secureJsonData` maps a secret name to a reference, `{"env": "VAR"}` or `{"file": "/abs/path"}`. A plain value fails start-up, and encrypted secrets come with FR-022 (FR-079). Example: [`deploy/query-demo.json`](deploy/query-demo.json) |
| `DV_OUTBOUND_ALLOWED_CIDRS` | _(empty)_ | Comma-separated networks the `http` connector may reach although the SSRF guard blocks them (private, loopback, link-local, …; NFR-SEC-005 AC3). Exempting loopback or link-local logs a warning |

JSON file keys use camelCase (`httpAddr`, `shutdownTimeout: "15s"`, …); unknown keys are rejected.

### Query API (preview, loopback only)

```bash
make run-query    # http://127.0.0.1:8080 with deploy/query-demo.json
curl -s 127.0.0.1:8080/api/v1/datasources
curl -s -H 'Content-Type: application/json' 127.0.0.1:8080/api/v1/query \
  -d '{"queries":[{"refId":"A","datasource":{"uid":"samples"},"query":{"path":"sales.csv"}}]}'
```

JSON and NDJSON files work the same way (FR-012). `query.options.rowsPath` names the array
of rows inside a JSON document and `flatten` expands nested objects into dotted fields:

```bash
curl -s -H 'Content-Type: application/json' 127.0.0.1:8080/api/v1/query \
  -d '{"queries":[{"refId":"A","datasource":{"uid":"samples"},"query":{"path":"services.json","options":{"rowsPath":"data.services","flatten":true}}}]}'
```

Results are keyed by `refId`: `200` when every query succeeds, `207 Multi-Status` when only
some do, each with its own `status` and a stable `error.code` (see `api/openapi.json`).

### HTTP API connector (preview)

The `http` source queries any JSON API (FR-040). The operator sets the base URL, the
authentication method (`none`, `basic`, `bearer` or `apiKey`) and secret references. A
query sets a path under the base URL, `params`, `headers`, `pagination` (`offset`, `page`,
`cursor`, `nextUrl` or `linkHeader`), a jq `rows` selector and optional typed `columns`.
Each request goes through the SSRF guard (NFR-SEC-005). `make run-query` also starts
`bin/dv-mockapi`, a fake GitHub/Datadog/metrics API on `127.0.0.1:9090`:

```bash
curl -s -H 'Content-Type: application/json' 127.0.0.1:8080/api/v1/query -d '{"queries":[{"refId":"A",
  "datasource":{"uid":"vendor-github"},"query":{"path":"/repos/acme/web/issues",
  "params":[{"name":"per_page","value":"2"}],"pagination":{"type":"linkHeader"},
  "rows":".[] | {number, title, author: .user.login}"}}]}'
```

The supported jq subset and its budgets are listed in FR-073; the connector catalogue,
further authentication methods and vendor presets are planned (FR-070…FR-075,
`docs/BACKLOG.md`).

## Development

```bash
make lint      # golangci-lint (incl. gosec), go vet, ESLint, tsc --noEmit, Prettier
make test      # go test -race + Vitest with coverage thresholds
make bdd       # godog (features/api) + playwright-bdd with axe (features/ui)
make scan      # govulncheck + pnpm audit
make perf      # probe p99 under 500 rps open-loop load on one core (NFR-PERF-001)
make bench     # probe benchmarks
make size      # initial JS/CSS gzip budget (NFR-PERF-004)
make help      # everything else
```

Specifications live in [`features/`](features) (Gherkin) and
[`docs/requirements/`](docs/requirements). Planning: [roadmap](docs/ROADMAP.md), [production readiness](docs/PRODUCTION_READINESS.md),
[backlog](docs/BACKLOG.md), [run log](docs/RUNLOG.md). See [CONTRIBUTING.md](CONTRIBUTING.md).
