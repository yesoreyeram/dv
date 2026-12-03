import {
  Popover as PopoverRoot,
  PopoverContent as PopoverContentPrimitive,
  PopoverTitle as PopoverTitlePrimitive,
  PopoverTrigger,
} from "@ui-sdk/react/popover";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type WithClass<T> = Omit<T, "className"> & { className?: string };

/**
 * UI SDK Popover (NFR-MAINT-010): a non-modal panel beside its trigger that closes on
 * Escape, an outside press or focus leaving, and returns focus to the trigger.
 */
export const Popover = PopoverRoot;
export { PopoverTrigger };

export function PopoverContent({
  className,
  ...props
}: WithClass<ComponentProps<typeof PopoverContentPrimitive>>) {
  return (
    <PopoverContentPrimitive
      className={cn(
        "z-30 flex max-w-[calc(100vw-2rem)] flex-col rounded-lg border bg-popover p-0 text-popover-foreground shadow-overlay transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

export function PopoverTitle({
  className,
  ...props
}: WithClass<ComponentProps<typeof PopoverTitlePrimitive>>) {
  return (
    <PopoverTitlePrimitive
      className={cn(
        "border-b px-3 py-2 text-xs font-medium tracking-wide text-muted-foreground uppercase",
        className,
      )}
      {...props}
    />
  );
}
