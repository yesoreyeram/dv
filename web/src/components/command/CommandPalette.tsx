import { useQuery } from "@tanstack/react-query";
import { CornerDownLeft, Search } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import {
  Command as CommandRoot,
  CommandEmpty,
  CommandGroup as CommandGroupPart,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { t, type MessageKey } from "@/i18n/messages";
import { dataSourcesQuery } from "@/lib/api";
import {
  filterCommands,
  groupCommands,
  MAX_QUERY_LENGTH,
  normalizeQuery,
  type Command,
  type CommandGroup,
} from "@/lib/commands";
import { historySearch, restoreToken, useQueryHistory } from "@/lib/history";
import { isApplePlatform } from "@/lib/hotkeys";
import { useSidebar } from "@/lib/prefs";
import { ROUTES } from "@/lib/routes";
import { useTheme } from "@/lib/useTheme";

const GROUP_LABEL: Record<CommandGroup, MessageKey> = {
  goto: "palette.group.goto",
  explore: "palette.group.explore",
  recent: "palette.group.recent",
  preferences: "palette.group.preferences",
  help: "palette.group.help",
};

/** Recent queries listed before the user types anything; a search covers all of them. */
const RECENT_SHOWN = 5;

const groupLabel = (group: CommandGroup) => t(GROUP_LABEL[group]);

/** Command palette (FR-008): UI SDK Command in a Dialog over every page and frequent action. */
export function CommandPalette({
  open,
  onOpenChange,
  onShortcuts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onShortcuts: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-label={t("palette.title")} data-testid="command-palette">
        <PaletteBody
          onClose={() => {
            onOpenChange(false);
          }}
          onShortcuts={onShortcuts}
        />
      </DialogContent>
    </Dialog>
  );
}

function PaletteBody({ onClose, onShortcuts }: { onClose: () => void; onShortcuts: () => void }) {
  const navigate = useNavigate();
  const { theme, preference, setPreference } = useTheme();
  const sidebar = useSidebar();
  const sources = useQuery(dataSourcesQuery).data?.datasources ?? [];
  const history = useQueryHistory();
  const [query, setQuery] = useState("");
  const mod = isApplePlatform() ? "⌘" : "Ctrl";
  const searching = normalizeQuery(query) !== "";

  const openExplore = (search: string) => {
    void navigate({ pathname: "/explore", search }, { state: { restore: restoreToken() } });
  };

  const commands: Command[] = [
    ...ROUTES.map((r): Command => ({
      id: `goto:${r.to}`,
      group: "goto",
      title: t("palette.goto", { page: t(r.label) }),
      shortcut: ["G", r.gotoKey.toUpperCase()],
      run: () => void navigate(r.to),
    })),
    ...sources.map((s): Command => ({
      id: `explore:${s.uid}`,
      group: "explore",
      title: t("palette.explore", { name: s.name }),
      detail: s.type,
      keywords: `${s.uid} query`,
      run: () => {
        openExplore(new URLSearchParams({ ds: s.uid }).toString());
      },
    })),
    ...(searching ? history : history.slice(0, RECENT_SHOWN)).map((h, i): Command => ({
      id: `recent:${String(i)}`,
      group: "recent",
      title: h.path,
      detail: sources.find((s) => s.uid === h.ds)?.name ?? h.ds,
      keywords: `${h.ds} ${h.format ?? ""} history`,
      run: () => {
        openExplore(historySearch(h));
      },
    })),
    {
      id: "theme:toggle",
      group: "preferences",
      title: theme === "dark" ? t("theme.toLight") : t("theme.toDark"),
      keywords: "appearance color colour mode",
      run: () => {
        setPreference(theme === "dark" ? "light" : "dark");
      },
    },
    ...(preference === "system"
      ? []
      : [
          {
            id: "theme:system",
            group: "preferences",
            title: t("theme.system"),
            keywords: "appearance color colour mode os automatic",
            run: () => {
              setPreference("system");
            },
          } satisfies Command,
        ]),
    {
      id: "sidebar:toggle",
      group: "preferences",
      title: sidebar.collapsed ? t("shell.expandSidebar") : t("shell.collapseSidebar"),
      keywords: "navigation rail menu",
      shortcut: [mod, "B"],
      run: sidebar.toggle,
    },
    {
      id: "help:shortcuts",
      group: "help",
      title: t("shortcuts.title"),
      keywords: "keys hotkeys help",
      shortcut: ["?"],
      run: onShortcuts,
    },
  ];

  // Ranking and grouping stay ours (FR-008 AC4), so Command's own filter is off.
  const groups = groupCommands(filterCommands(commands, query, groupLabel));
  const byId = new Map(groups.flatMap(([, items]) => items).map((cmd) => [cmd.id, cmd]));

  return (
    <CommandRoot
      filter={false}
      query={query}
      onQueryChange={(next) => {
        setQuery(next.slice(0, MAX_QUERY_LENGTH));
      }}
      onAction={(id) => {
        const cmd = byId.get(id);
        if (!cmd) return;
        // Close first: focus goes back to the opener before the command moves on.
        onClose();
        cmd.run();
      }}
    >
      <div className="flex items-center gap-2 border-b px-3">
        <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <CommandInput
          aria-label={t("palette.title")}
          placeholder={t("palette.placeholder")}
          maxLength={MAX_QUERY_LENGTH}
          autoComplete="off"
          spellCheck={false}
        />
        <Kbd aria-hidden="true">Esc</Kbd>
      </div>

      <CommandEmpty>{t("palette.noResults", { query: query.trim() })}</CommandEmpty>
      <CommandList aria-label={t("palette.results")}>
        {groups.map(([group, items]) => (
          <CommandGroupPart key={group}>
            <CommandGroupLabel>{groupLabel(group)}</CommandGroupLabel>
            {items.map((cmd) => (
              <CommandItem key={cmd.id} value={cmd.id} label={cmd.title}>
                <span data-testid="command-title" className="truncate">
                  {cmd.title}
                </span>
                {cmd.detail ? (
                  <span className="truncate text-xs text-muted-foreground">{cmd.detail}</span>
                ) : null}
                {cmd.shortcut ? (
                  <span aria-hidden="true" className="ms-auto flex shrink-0 gap-1 ps-2">
                    {cmd.shortcut.map((k) => (
                      <Kbd key={k}>{k}</Kbd>
                    ))}
                  </span>
                ) : null}
              </CommandItem>
            ))}
          </CommandGroupPart>
        ))}
      </CommandList>

      <div
        aria-hidden="true"
        className="flex items-center gap-4 border-t bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground"
      >
        <span className="flex items-center gap-1">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
          {t("palette.hintNavigate")}
        </span>
        <span className="flex items-center gap-1">
          <Kbd>
            <CornerDownLeft className="size-3" />
          </Kbd>
          {t("palette.hintRun")}
        </span>
        <span className="flex items-center gap-1">
          <Kbd>Esc</Kbd>
          {t("palette.hintClose")}
        </span>
      </div>
    </CommandRoot>
  );
}
