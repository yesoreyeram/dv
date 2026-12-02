import {
  Select as SelectPrimitive,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Check, ChevronDown } from "lucide-react";
import type { KeyboardEventHandler } from "react";
import { controlClass } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

/**
 * UI SDK Select (NFR-MAINT-010): a select-only combobox over a listbox. Inside a Field it
 * takes the Field's label; outside one, pass `aria-label`.
 */
export function Select({
  items,
  value,
  onValueChange,
  onKeyDown,
  className,
  "aria-label": ariaLabel,
}: {
  items: SelectOption[];
  value: string;
  onValueChange: (value: string) => void;
  onKeyDown?: KeyboardEventHandler<HTMLElement>;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <SelectPrimitive
      items={items}
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange(next);
      }}
    >
      <SelectTrigger
        aria-label={ariaLabel}
        onKeyDown={onKeyDown}
        className={cn(
          controlClass,
          "flex items-center justify-between gap-2 text-start",
          className,
        )}
      >
        <SelectValue className="truncate" />
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </SelectTrigger>
      <SelectContent className="z-50 max-h-[min(20rem,var(--available-height))] min-w-(--anchor-width) overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-overlay transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none">
        {items.map((item) => (
          <SelectItem
            key={item.value}
            value={item.value}
            className="flex min-h-8 cursor-pointer items-center justify-between gap-2 rounded-sm px-2 text-sm outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground forced-colors:data-highlighted:outline-2 forced-colors:data-highlighted:outline-[Highlight]"
          >
            {item.label}
            <SelectItemIndicator>
              <Check aria-hidden="true" className="size-4" />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </SelectPrimitive>
  );
}
