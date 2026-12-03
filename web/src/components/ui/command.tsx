import {
  Command as CommandPrimitive,
  CommandEmpty as CommandEmptyPrimitive,
  CommandGroup as CommandGroupPrimitive,
  CommandGroupLabel as CommandGroupLabelPrimitive,
  CommandInput as CommandInputPrimitive,
  CommandItem as CommandItemPrimitive,
  CommandList as CommandListPrimitive,
} from "@ui-sdk/react/command";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type WithClass<T> = Omit<T, "className"> & { className?: string };

/**
 * UI SDK Command (NFR-MAINT-010, FR-008 AC2): a search field over an always-open list,
 * following the WAI-ARIA combobox pattern. Put it in a Dialog for a command palette.
 */
export const Command = CommandPrimitive;

export function CommandInput({
  className,
  ...props
}: WithClass<ComponentProps<typeof CommandInputPrimitive>>) {
  return (
    <CommandInputPrimitive
      className={cn(
        "h-11 min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted-foreground focus:outline-none",
        className,
      )}
      {...props}
    />
  );
}

export function CommandList({
  className,
  ...props
}: WithClass<ComponentProps<typeof CommandListPrimitive>>) {
  return (
    <CommandListPrimitive
      className={cn("max-h-[min(24rem,55vh)] overflow-y-auto p-1.5 empty:hidden", className)}
      {...props}
    />
  );
}

export const CommandGroup = CommandGroupPrimitive;

export function CommandGroupLabel({
  className,
  ...props
}: WithClass<ComponentProps<typeof CommandGroupLabelPrimitive>>) {
  return (
    <CommandGroupLabelPrimitive
      className={cn(
        "px-2 pt-2 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase",
        className,
      )}
      {...props}
    />
  );
}

export function CommandItem({
  className,
  ...props
}: WithClass<ComponentProps<typeof CommandItemPrimitive>>) {
  return (
    <CommandItemPrimitive
      className={cn(
        "flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-sm data-disabled:cursor-not-allowed data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground forced-colors:data-highlighted:outline-2 forced-colors:data-highlighted:outline-[Highlight]",
        className,
      )}
      {...props}
    />
  );
}

export function CommandEmpty({
  className,
  ...props
}: WithClass<ComponentProps<typeof CommandEmptyPrimitive>>) {
  return (
    <CommandEmptyPrimitive
      className={cn("px-4 py-8 text-center text-sm text-muted-foreground empty:hidden", className)}
      {...props}
    />
  );
}
