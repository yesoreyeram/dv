import {
  SegmentedControl as SegmentedControlPrimitive,
  SegmentedControlItem as SegmentedControlItemPrimitive,
} from "@ui-sdk/react/segmented-control";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type WithClass<T> = Omit<T, "className"> & { className?: string };

/** UI SDK Segmented Control (NFR-MAINT-010): a compact radio group with one tab stop. */
export function SegmentedControl({
  className,
  ...props
}: WithClass<ComponentProps<typeof SegmentedControlPrimitive>>) {
  return (
    <SegmentedControlPrimitive
      // UI SDK's hidden native radios (for forms) sit at the control's corner and overlap the
      // first item, which axe counts as an obscured target (WCAG 2.5.8); they need no box.
      className={cn(
        "inline-flex rounded-md border bg-muted p-0.5 [&>[data-slot=segmented-control-input]]:hidden",
        className,
      )}
      {...props}
    />
  );
}

export function SegmentedControlItem({
  className,
  ...props
}: WithClass<ComponentProps<typeof SegmentedControlItemPrimitive>>) {
  return (
    <SegmentedControlItemPrimitive
      className={cn(
        "flex min-h-8 cursor-pointer items-center gap-1.5 rounded-sm px-2.5 text-sm text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring data-checked:bg-card data-checked:font-medium data-checked:text-foreground data-checked:shadow-xs forced-colors:data-checked:outline-2 forced-colors:data-checked:outline-[Highlight] [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  );
}
