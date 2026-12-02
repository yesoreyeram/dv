import { X } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Kbd } from "@/components/ui/kbd";
import { Switch } from "@/components/ui/switch";
import { t } from "@/i18n/messages";
import { isApplePlatform } from "@/lib/hotkeys";
import { setSingleKeyShortcuts, useSingleKeyShortcuts } from "@/lib/prefs";
import { ROUTES } from "@/lib/routes";

interface Row {
  label: string;
  /** Alternatives; each is a sequence of key caps. */
  keys: string[][];
  /** Word between the caps of one alternative ("then" for sequences). */
  joiner?: string;
}

function Keys({ row }: { row: Row }) {
  return (
    <span className="flex flex-wrap items-center justify-end gap-1">
      {row.keys.map((combo, i) => (
        <Fragment key={combo.join("+")}>
          {i > 0 ? (
            <span className="text-xs text-muted-foreground">{t("shortcuts.or")}</span>
          ) : null}
          {combo.map((k, j) => (
            <Fragment key={k}>
              {j > 0 && row.joiner ? (
                <span className="text-xs text-muted-foreground">{row.joiner}</span>
              ) : null}
              <Kbd>{k}</Kbd>
            </Fragment>
          ))}
        </Fragment>
      ))}
    </span>
  );
}

function Section({ title, rows, children }: { title: string; rows: Row[]; children?: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h3>
      <dl className="flex flex-col">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex min-h-8 items-center justify-between gap-4 border-b py-1 last:border-b-0"
          >
            <dt className="text-sm">{row.label}</dt>
            <dd>
              <Keys row={row} />
            </dd>
          </div>
        ))}
      </dl>
      {children}
    </section>
  );
}

/** Keyboard shortcuts help, with the switch for single-key shortcuts (FR-008 AC6, AC8). */
export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="shortcuts-dialog">
        <ShortcutsBody />
      </DialogContent>
    </Dialog>
  );
}

function ShortcutsBody() {
  const singleKeys = useSingleKeyShortcuts();
  const mod = isApplePlatform() ? "⌘" : "Ctrl";

  const general: Row[] = [
    { label: t("shortcuts.palette"), keys: [[mod, "K"], ["/"]] },
    { label: t("shortcuts.sidebar"), keys: [[mod, "B"]] },
    { label: t("shortcuts.help"), keys: [["?"]] },
  ];
  const navigation: Row[] = ROUTES.map((r) => ({
    label: t("palette.goto", { page: t(r.label) }),
    keys: [["G", r.gotoKey.toUpperCase()]],
    joiner: t("shortcuts.then"),
  }));
  const explore: Row[] = [
    { label: t("shortcuts.run"), keys: [[mod, "Enter"]] },
    { label: t("shortcuts.resize"), keys: [["←"], ["→"], ["Home"], ["End"], ["Enter"]] },
  ];

  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b px-4 py-2.5">
        <DialogTitle>{t("shortcuts.title")}</DialogTitle>
        <DialogClose
          aria-label={t("shortcuts.close")}
          className={buttonVariants({ variant: "ghost", size: "icon" })}
        >
          <X aria-hidden="true" />
        </DialogClose>
      </div>
      <div className="flex max-h-[min(32rem,65vh)] flex-col gap-5 overflow-y-auto px-4 py-4">
        <Section title={t("shortcuts.general")} rows={general} />
        <Section title={t("shortcuts.navigation")} rows={navigation} />
        <Section title={t("shortcuts.explore")} rows={explore} />
        <Field className="flex-row items-start gap-2.5 rounded-md border bg-muted/40 p-3">
          <Switch
            className="mt-0.5"
            checked={singleKeys}
            onCheckedChange={(checked) => {
              setSingleKeyShortcuts(checked);
            }}
          />
          <div className="flex flex-col gap-0.5">
            <FieldLabel>{t("shortcuts.singleKeys")}</FieldLabel>
            <FieldDescription>{t("shortcuts.singleKeysHint")}</FieldDescription>
          </div>
        </Field>
      </div>
    </>
  );
}
