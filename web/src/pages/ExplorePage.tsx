import { useQuery } from "@tanstack/react-query";
import {
  ChartLine,
  History,
  Play,
  RefreshCw,
  SearchCode,
  Square,
  Table2,
  TerminalSquare,
  Trash2,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type SyntheticEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  NavigationType,
  useLocation,
  useNavigate,
  useNavigationType,
  useSearchParams,
} from "react-router";
import { PageHeader } from "@/components/layout/PageHeader";
import { TablePanel } from "@/components/panels/TablePanel";
import { TimeSeriesPanel } from "@/components/panels/TimeSeriesPanel";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import {
  createResizableController,
  Resizable,
  ResizableHandle,
  ResizablePanel,
} from "@/components/ui/resizable";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { t } from "@/i18n/messages";
import {
  dataSourcesQuery,
  pluginsQuery,
  runQuery,
  type DataSourceSummary,
  type QueryOutcome,
} from "@/lib/api";
import { formatRelativeTime, parseRowLimit } from "@/lib/format";
import {
  clearHistory,
  historySearch,
  recordQuery,
  restoreToken,
  useQueryHistory,
  type HistoryEntry,
  type HistoryQuery,
} from "@/lib/history";
import {
  effectiveFormat,
  isValidRowsPath,
  jsonControls,
  jsonQueryOptions,
} from "@/lib/jsonOptions";
import { buildHttpQuery } from "@/lib/httpQuery";
import { getSplit, setSplit, SPLIT } from "@/lib/prefs";

import { cn } from "@/lib/utils";

const REF_ID = "A";

type RunState =
  | { kind: "idle" }
  | { kind: "running" }
  | { kind: "cancelled" }
  | { kind: "done"; outcome: QueryOutcome; durationMs: number }
  | { kind: "failed"; message: string };

/** A labelled control with a hint, or the error that replaces it (UI SDK Field). */
function FormField({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <Field invalid={Boolean(error)} className="gap-1">
      <FieldLabel className="text-xs text-muted-foreground">{label}</FieldLabel>
      {children}
      {error ? (
        <FieldError match>{error}</FieldError>
      ) : hint ? (
        <FieldDescription>{hint}</FieldDescription>
      ) : null}
    </Field>
  );
}

function QueryForm({ sources }: { sources: DataSourceSummary[] }) {
  const [params, setParams] = useSearchParams();
  const formats = useQuery(pluginsQuery).data?.formats ?? [];
  const ids = useId();

  // URL state only fills the form; nothing runs until the user asks (FR-018 AC6).
  const initialDs = params.get("ds");
  const [ds, setDs] = useState(
    sources.some((s) => s.uid === initialDs) ? (initialDs ?? "") : (sources[0]?.uid ?? ""),
  );
  const [path, setPath] = useState(params.get("path") ?? "");
  const [format, setFormat] = useState(params.get("format") ?? "");
  const [maxRows, setMaxRows] = useState(params.get("maxRows") ?? "");
  const [rowsPath, setRowsPath] = useState(params.get("rowsPath") ?? "");
  const [flatten, setFlatten] = useState(params.get("flatten") === "1");
  // Generic HTTP connector fields (FR-040).
  const [method, setMethod] = useState(params.get("method") === "POST" ? "POST" : "GET");
  const [rowsSel, setRowsSel] = useState(params.get("rows") ?? "");
  const [httpOpts, setHttpOpts] = useState(params.get("opts") ?? "");
  const [errors, setErrors] = useState<{
    path?: string;
    maxRows?: string;
    rowsPath?: string;
    rows?: string;
    options?: string;
  }>({});
  const [run, setRun] = useState<RunState>({ kind: "idle" });
  const [frameIdx, setFrameIdx] = useState(0);
  const [view, setView] = useState<View>(parseView(params.get("view")));
  // Read once: the stored width seeds the panel; later resizes persist on commit.
  const [split] = useState(getSplit);
  const editorPanelRef = useRef<HTMLDivElement>(null);
  const splitRef = useRef<HTMLDivElement>(null);
  const [layout] = useState(createResizableController);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  // JSON options apply to the format the query will use (FR-012 AC9).
  const effFormat = effectiveFormat(format, path, formats);
  const controls = jsonControls(effFormat);
  const isHttp = sources.find((s) => s.uid === ds)?.type === "http";

  const execute = async () => {
    const rows = parseRowLimit(maxRows);
    const next: typeof errors = {};
    if (path.trim() === "") next.path = t("explore.pathRequired");
    if (rows === null) next.maxRows = t("explore.maxRowsInvalid");
    let httpQuery: Record<string, unknown> | null = null;
    if (isHttp) {
      const built = buildHttpQuery({ method, path, rows: rowsSel, options: httpOpts });
      if (built.ok) httpQuery = built.query;
      else if (built.error === "path" && !next.path) next.path = t("explore.httpPathInvalid");
      else if (built.error === "rows") next.rows = t("explore.rowsSelectorInvalid");
      else if (built.error === "options") next.options = t("explore.httpOptionsInvalid");
    } else if (controls.rowsPath && rowsPath.trim() !== "" && !isValidRowsPath(rowsPath.trim())) {
      next.rowsPath = t("explore.rowsPathInvalid");
    }
    setErrors(next);
    if (next.path || next.maxRows || next.rowsPath || next.rows || next.options) return;

    const options = isHttp ? undefined : jsonQueryOptions(effFormat, { rowsPath, flatten });
    const search: Record<string, string> = { ds, path: path.trim() };
    if (!isHttp && format) search.format = format;
    if (rows !== undefined) search.maxRows = String(rows);
    if (typeof options?.rowsPath === "string") search.rowsPath = options.rowsPath;
    if (options?.flatten === true) search.flatten = "1";
    if (isHttp && method === "POST") search.method = method;
    if (isHttp && rowsSel.trim() !== "") search.rows = rowsSel.trim();
    if (isHttp && httpOpts.trim() !== "") search.opts = httpOpts.trim();
    if (view === "timeseries") search.view = view;
    setParams(search, { replace: true });
    // Same fields as the URL, never the result (FR-018 AC9).
    // HTTP queries keep only the data source and path in history for now (B-101).
    const entry: HistoryQuery = { ds, path: path.trim() };
    if (!isHttp && format) entry.format = format;
    if (rows !== undefined && rows !== null) entry.maxRows = rows;
    if (typeof options?.rowsPath === "string") entry.rowsPath = options.rowsPath;
    if (options?.flatten === true) entry.flatten = true;
    recordQuery(entry);

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRun({ kind: "running" });
    setFrameIdx(0);
    const started = performance.now();
    try {
      const outcome = await runQuery(
        {
          refId: REF_ID,
          datasource: ds,
          query: httpQuery ?? {
            path: path.trim(),
            ...(format ? { format } : {}),
            ...(options ? { options } : {}),
          },
          ...(rows === undefined || rows === null ? {} : { maxRows: rows }),
        },
        ctrl.signal,
      );
      if (ctrl.signal.aborted || abortRef.current !== ctrl) return;
      setRun({ kind: "done", outcome, durationMs: Math.round(performance.now() - started) });
    } catch (e) {
      // A newer run replaced this one (FR-018 AC3): its state belongs to that run.
      if (abortRef.current !== ctrl) return;
      if (ctrl.signal.aborted || (e instanceof DOMException && e.name === "AbortError")) {
        setRun({ kind: "cancelled" });
        return;
      }
      setRun({ kind: "failed", message: t("status.error") });
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
    }
  };

  const onSubmit = (e: SyntheticEvent) => {
    e.preventDefault();
    void execute();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void execute();
    }
  };
  // The view only changes how the result is drawn; it never re-runs the query (FR-014 AC1).
  const changeView = (v: View) => {
    setView(v);
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === "timeseries") next.set("view", v);
        else next.delete("view");
        return next;
      },
      { replace: true },
    );
  };
  const cancel = () => {
    abortRef.current?.abort();
    setRun({ kind: "cancelled" });
  };

  const running = run.kind === "running";

  const editorId = `${ids}-editor`;

  // The stacked layout (below a 48rem page area) has no handle, so an editor collapsed on
  // a wide page would be stuck hidden: restore it when the area narrows (FR-018 AC8).
  useEffect(() => {
    const el = splitRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      // `rem` follows the root font size, not the 13 px the container inherits.
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const stacked = el.clientWidth < 48 * rem;
      if (stacked && layout.isCollapsed(editorId)) layout.expand(editorId);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [layout, editorId]);

  return (
    <div ref={splitRef} className="@container">
      {/* Below a 48rem page area the panes stack: UI SDK writes the row layout inline, so
          the stacked layout needs important utilities (ADR-0009). */}
      <Resizable
        controller={layout}
        className="items-stretch @max-3xl:flex-col! @max-3xl:gap-3"
        step={2}
        largeStep={10}
        onLayoutCommit={() => {
          // Persist the width in px; a collapsed editor keeps the last open width.
          const w = editorPanelRef.current?.getBoundingClientRect().width ?? 0;
          if (w >= SPLIT.min) setSplit(w);
        }}
      >
        <ResizablePanel
          ref={editorPanelRef}
          id={editorId}
          defaultSize={px(split)}
          minSize={px(SPLIT.min)}
          maxSize={px(SPLIT.max)}
          collapsible
          collapsedSize={0}
          className="data-collapsed:invisible data-collapsed:overflow-hidden @max-3xl:flex-none!"
        >
          <Card aria-labelledby={`${ids}-qt`} data-testid="explore-editor">
            <CardHeader className="relative flex-row items-center gap-2.5">
              <span
                aria-hidden="true"
                className="grid size-7 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground"
              >
                <TerminalSquare className="size-4" />
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <CardTitle id={`${ids}-qt`}>{t("explore.queryTitle")}</CardTitle>
                <CardDescription className="text-xs">
                  {t("explore.queryDescription")}
                </CardDescription>
              </div>
              <QueryHistory sources={sources} />
            </CardHeader>
            <CardContent>
              <form
                noValidate
                onSubmit={onSubmit}
                className="flex flex-col gap-3"
                aria-describedby={`${ids}-shortcut`}
              >
                <FormField label={t("explore.datasource")}>
                  <Select
                    items={sources.map((src) => ({ value: src.uid, label: src.name }))}
                    value={ds}
                    onValueChange={setDs}
                    onKeyDown={onKeyDown}
                  />
                </FormField>
                {isHttp ? (
                  <FormField label={t("explore.method")}>
                    <Select
                      items={[
                        { value: "GET", label: "GET" },
                        { value: "POST", label: "POST" },
                      ]}
                      value={method}
                      onValueChange={setMethod}
                      onKeyDown={onKeyDown}
                    />
                  </FormField>
                ) : null}
                <FormField
                  label={t("explore.path")}
                  hint={isHttp ? t("explore.httpPathHint") : t("explore.pathHint")}
                  error={errors.path ?? null}
                >
                  <Input
                    className="font-mono"
                    onKeyDown={onKeyDown}
                    value={path}
                    onValueChange={setPath}
                    aria-required="true"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={2048}
                  />
                </FormField>
                {isHttp ? (
                  <>
                    <FormField
                      label={t("explore.rowsSelector")}
                      hint={t("explore.rowsSelectorHint")}
                      error={errors.rows ?? null}
                    >
                      <Input
                        className="font-mono"
                        onKeyDown={onKeyDown}
                        value={rowsSel}
                        onValueChange={setRowsSel}
                        autoComplete="off"
                        spellCheck={false}
                        maxLength={4096}
                      />
                    </FormField>
                    <FormField
                      label={t("explore.httpOptions")}
                      hint={t("explore.httpOptionsHint")}
                      error={errors.options ?? null}
                    >
                      <Textarea
                        className="font-mono text-xs"
                        onKeyDown={onKeyDown}
                        value={httpOpts}
                        onValueChange={setHttpOpts}
                        autoComplete="off"
                        spellCheck={false}
                        rows={5}
                      />
                    </FormField>
                  </>
                ) : null}
                {isHttp ? null : (
                  <FormField label={t("explore.format")}>
                    <Select
                      items={[
                        { value: "", label: t("explore.formatAuto") },
                        ...formats.map((f) => ({ value: f.id, label: f.name })),
                      ]}
                      value={format}
                      onValueChange={setFormat}
                      onKeyDown={onKeyDown}
                    />
                  </FormField>
                )}
                {!isHttp && controls.rowsPath ? (
                  <FormField
                    label={t("explore.rowsPath")}
                    hint={t("explore.rowsPathHint")}
                    error={errors.rowsPath ?? null}
                  >
                    <Input
                      className="font-mono"
                      onKeyDown={onKeyDown}
                      value={rowsPath}
                      onValueChange={setRowsPath}
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={2063}
                    />
                  </FormField>
                ) : null}
                {!isHttp && controls.flatten ? (
                  <Field className="flex-row items-start gap-2">
                    <Checkbox
                      className="mt-0.5"
                      checked={flatten}
                      onCheckedChange={(checked) => {
                        setFlatten(checked === true);
                      }}
                    />
                    <div className="flex flex-col gap-0.5">
                      <FieldLabel>{t("explore.flatten")}</FieldLabel>
                      <FieldDescription>{t("explore.flattenHint")}</FieldDescription>
                    </div>
                  </Field>
                ) : null}
                <FormField
                  label={t("explore.maxRows")}
                  hint={t("explore.maxRowsHint")}
                  error={errors.maxRows ?? null}
                >
                  <Input
                    onKeyDown={onKeyDown}
                    inputMode="numeric"
                    value={maxRows}
                    onValueChange={setMaxRows}
                    autoComplete="off"
                    maxLength={6}
                  />
                </FormField>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={running}>
                    <Play aria-hidden="true" />
                    {running ? t("explore.running") : t("explore.run")}
                  </Button>
                  {running ? (
                    <Button type="button" variant="outline" onClick={cancel}>
                      <Square aria-hidden="true" />
                      {t("explore.cancel")}
                    </Button>
                  ) : null}
                </div>
                <p id={`${ids}-shortcut`} className="text-xs text-muted-foreground">
                  {t("explore.shortcut")}
                </p>
              </form>
            </CardContent>
          </Card>
        </ResizablePanel>

        <ResizableHandle className="@max-3xl:hidden" aria-label={t("explore.resize")} />

        <ResizablePanel minSize="320px" className="@max-3xl:flex-none!">
          <section aria-labelledby={`${ids}-rt`} aria-busy={running} className="min-w-0">
            <Card className="h-full">
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
                <CardTitle id={`${ids}-rt`}>{t("explore.resultTitle")}</CardTitle>
                <ViewPicker view={view} onChange={changeView} />
              </CardHeader>
              <CardContent>
                <Result
                  run={run}
                  frameIdx={frameIdx}
                  setFrameIdx={setFrameIdx}
                  view={view}
                  onShowTable={() => {
                    changeView("table");
                  }}
                />
              </CardContent>
            </Card>
          </section>
        </ResizablePanel>
      </Resizable>
    </div>
  );
}

/** One line under a history entry: data source, format and limits, then how long ago. */
function historyDetail(entry: HistoryEntry, sources: DataSourceSummary[], now: number): string {
  const source =
    sources.find((s) => s.uid === entry.ds)?.name ??
    t("explore.historyUnknownSource", { uid: entry.ds });
  const parts = [source];
  if (entry.format !== undefined) parts.push(entry.format);
  if (entry.rowsPath !== undefined) parts.push(entry.rowsPath);
  if (entry.maxRows !== undefined) parts.push(`≤ ${new Intl.NumberFormat().format(entry.maxRows)}`);
  parts.push(formatRelativeTime(entry.at, now));
  return parts.join(" · ");
}

/**
 * Query history (FR-018 AC9): a disclosure listing the last queries of this browser.
 * Choosing one navigates to its URL with a restore token, which refills the form without
 * running anything (AC6).
 */
function QueryHistory({ sources }: { sources: DataSourceSummary[] }) {
  const entries = useQueryHistory();
  const navigate = useNavigate();
  // The time the list was opened, so "5 minutes ago" is computed once per opening.
  const [openedAt, setOpenedAt] = useState(0);
  const [open, setOpen] = useState(false);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setOpenedAt(Date.now());
        setOpen(next);
      }}
    >
      <PopoverTrigger className={cn(buttonVariants({ variant: "outline", size: "sm" }), "ms-auto")}>
        <History aria-hidden="true" />
        {t("explore.history")}
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={4}
        data-testid="history-panel"
        className="w-[min(28rem,calc(100vw-2rem))]"
      >
        <PopoverTitle>{t("explore.historyTitle")}</PopoverTitle>
        {entries.length === 0 ? (
          <p
            className="px-3 py-6 text-center text-sm text-muted-foreground"
            data-testid="history-empty"
          >
            {t("explore.historyEmpty")}
          </p>
        ) : (
          <ul className="max-h-72 overflow-y-auto p-1">
            {entries.map((entry) => (
              <li key={`${String(entry.at)}:${historySearch(entry)}`}>
                <Button
                  variant="ghost"
                  data-testid="history-entry"
                  onClick={() => {
                    setOpen(false);
                    void navigate(
                      { pathname: "/explore", search: historySearch(entry) },
                      { state: { restore: restoreToken() } },
                    );
                  }}
                  className="flex h-auto w-full flex-col items-stretch gap-0.5 px-2 py-1.5 text-start font-normal whitespace-normal focus-visible:bg-muted"
                >
                  <span data-testid="history-path" className="truncate font-mono text-sm">
                    {entry.path}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {historyDetail(entry, sources, openedAt)}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between gap-3 border-t px-3 py-2">
          <p className="text-xs text-muted-foreground">{t("explore.historyNote")}</p>
          {entries.length > 0 ? (
            <Button type="button" variant="ghost" size="sm" onClick={clearHistory}>
              <Trash2 aria-hidden="true" />
              {t("explore.historyClear")}
            </Button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}

type View = "table" | "timeseries";

/** Only the known value selects the chart; anything else is the table (threat model F-13). */
function parseView(raw: string | null): View {
  return raw === "timeseries" ? "timeseries" : "table";
}

function ViewPicker({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  const labelId = useId();
  const options: { value: View; label: string; icon: ReactNode }[] = [
    { value: "table", label: t("explore.viewTable"), icon: <Table2 aria-hidden="true" /> },
    {
      value: "timeseries",
      label: t("explore.viewTimeSeries"),
      icon: <ChartLine aria-hidden="true" />,
    },
  ];
  return (
    <div className="flex items-center gap-2">
      <span id={labelId} className="text-sm text-muted-foreground max-sm:sr-only">
        {t("explore.visualization")}
      </span>
      <SegmentedControl
        aria-labelledby={labelId}
        value={view}
        onValueChange={(v) => {
          if (v === "table" || v === "timeseries") onChange(v);
        }}
      >
        {options.map((o) => (
          <SegmentedControlItem key={o.value} value={o.value}>
            {o.icon}
            {o.label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    </div>
  );
}

function Result({
  run,
  frameIdx,
  setFrameIdx,
  view,
  onShowTable,
}: {
  run: RunState;
  frameIdx: number;
  setFrameIdx: (i: number) => void;
  view: View;
  onShowTable: () => void;
}) {
  switch (run.kind) {
    case "idle":
      return (
        <div
          className="flex flex-col items-center gap-2 px-4 py-12 text-center"
          data-testid="explore-empty"
        >
          <span
            aria-hidden="true"
            className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground"
          >
            <SearchCode className="size-5" />
          </span>
          <p className="text-sm font-medium">{t("explore.empty")}</p>
          <p className="max-w-sm text-xs text-muted-foreground">{t("explore.emptyHint")}</p>
        </div>
      );
    case "running":
      return (
        <div className="flex flex-col gap-3" data-testid="explore-running">
          <p className="text-sm text-muted-foreground" role="status">
            {t("explore.running")}
          </p>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-5 w-11/12" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-10/12" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-9/12" />
          </div>
        </div>
      );
    case "cancelled":
      return (
        <p className="text-sm text-muted-foreground" role="status">
          {t("explore.cancelled")}
        </p>
      );
    case "failed":
      return <Alert>{run.message}</Alert>;
    case "done":
      break;
  }
  const { outcome, durationMs } = run;
  if (!outcome.ok) {
    return (
      <Alert data-testid="query-error">
        <p className="font-medium">{t("explore.errorTitle")}</p>
        <p>
          <code className="font-mono text-xs">{outcome.error.code}</code>
          {outcome.error.message ? ` — ${outcome.error.message}` : null}
        </p>
      </Alert>
    );
  }
  if (outcome.frames.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("explore.noFrames")}</p>;
  }
  const idx = Math.min(frameIdx, outcome.frames.length - 1);
  const frame = outcome.frames[idx];
  if (!frame) return null;
  const panel =
    view === "timeseries" ? (
      <TimeSeriesPanel key={idx} frame={frame} onShowTable={onShowTable} />
    ) : (
      <TablePanel key={idx} frame={frame} />
    );
  return (
    <div className="flex flex-col gap-4">
      <p
        className="rounded-md bg-muted/50 px-2.5 py-1.5 font-mono text-xs text-muted-foreground"
        data-testid="query-stats"
        role="status"
      >
        {t("explore.stats", {
          rows: new Intl.NumberFormat().format(frame.length),
          fields: new Intl.NumberFormat().format(frame.fields.length),
          queryTime:
            outcome.durationMs === null
              ? t("explore.unknownDuration")
              : t("explore.ms", { n: new Intl.NumberFormat().format(outcome.durationMs) }),
          total: t("explore.ms", { n: new Intl.NumberFormat().format(durationMs) }),
          query: frame.meta.executedQuery ?? frame.name,
        })}
        {frame.meta.pages !== undefined
          ? ` · ${t("explore.statsPages", { n: new Intl.NumberFormat().format(frame.meta.pages) })}`
          : null}
      </p>
      {outcome.frames.length > 1 ? (
        // WAI-ARIA tabs (FR-018 AC4) from UI SDK: the arrow keys, Home and End move between
        // frames and select them.
        <Tabs
          value={String(idx)}
          onValueChange={(v) => {
            if (v !== null) setFrameIdx(Number(v));
          }}
          className="flex flex-col gap-3"
        >
          <TabsList aria-label={t("explore.frames")}>
            {outcome.frames.map((f, i) => (
              <TabsTab key={i} value={String(i)}>
                {f.name || t("table.unnamed")}
              </TabsTab>
            ))}
          </TabsList>
          <TabsPanel value={String(idx)}>{panel}</TabsPanel>
        </Tabs>
      ) : (
        panel
      )}
    </div>
  );
}

const px = (n: number) => `${String(n)}px` as `${number}px`;

/** Explore: ad-hoc query against a provisioned data source (FR-018). */
export function ExplorePage() {
  const { data, isPending, isError, refetch } = useQuery(dataSourcesQuery);
  // The form is remounted, so it re-reads the URL, when a new restore token arrives (history
  // entry, command palette) or the browser moves to another history entry (Back/Forward).
  // Running a query replaces the URL (REPLACE, no token) and keeps the form as typed (AC6).
  const location = useLocation();
  const navigationType = useNavigationType();
  const restore = (location.state as { restore?: unknown } | null)?.restore;
  let wantedKey: string | null = null;
  // Keyed by the history entry, not the token alone: a token survives a reload in
  // `history.state`, so a token minted after the reload could repeat it.
  if (typeof restore === "string") wantedKey = `restore:${restore}:${location.key}`;
  else if (navigationType === NavigationType.Pop) wantedKey = `pop:${location.key}`;
  const [formKey, setFormKey] = useState(wantedKey ?? "initial");
  if (wantedKey !== null && wantedKey !== formKey) setFormKey(wantedKey);
  let body: ReactNode;
  if (isPending) {
    body = (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground" role="status">
          {t("explore.loading")}
        </p>
        <Skeleton className="h-40 w-full max-w-md" />
      </div>
    );
  } else if (isError) {
    body = (
      <Alert>
        <p>{t("explore.loadError")}</p>
        <div>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw aria-hidden="true" />
            {t("explore.retry")}
          </Button>
        </div>
      </Alert>
    );
  } else if (data.datasources === null) {
    body = (
      <Card data-testid="explore-disabled">
        <CardHeader>
          <CardTitle>{t("explore.disabledTitle")}</CardTitle>
          <CardDescription>{t("explore.disabledBody")}</CardDescription>
        </CardHeader>
      </Card>
    );
  } else if (data.datasources.length === 0) {
    body = <p className="text-sm text-muted-foreground">{t("explore.noSources")}</p>;
  } else {
    body = <QueryForm key={formKey} sources={data.datasources} />;
  }
  return (
    <>
      <PageHeader title={t("explore.title")} subtitle={t("explore.subtitle")} />
      {body}
    </>
  );
}
