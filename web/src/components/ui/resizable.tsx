import {
  createResizableController,
  Resizable as ResizablePrimitive,
  ResizableHandle as ResizableHandlePrimitive,
  ResizablePanel as ResizablePanelPrimitive,
} from "@ui-sdk/react/resizable";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export { createResizableController };

type WithClass<T> = Omit<T, "className"> & { className?: string };

/**
 * UI SDK Resizable (NFR-MAINT-010, FR-018 AC8): panels with a WAI-ARIA window-splitter
 * handle that drags, moves with the arrow keys, Home and End, and collapses with Enter.
 */
export function Resizable({
  className,
  ...props
}: WithClass<ComponentProps<typeof ResizablePrimitive>>) {
  return <ResizablePrimitive className={cn("min-w-0", className)} {...props} />;
}

export function ResizablePanel({
  className,
  ...props
}: WithClass<ComponentProps<typeof ResizablePanelPrimitive>>) {
  return <ResizablePanelPrimitive className={cn("min-w-0", className)} {...props} />;
}

/** A thin line with a grip in a 24 px wide target (WCAG 2.5.8, NFR-A11Y-006 AC3); it widens and takes the primary colour on hover, drag or focus. */
export function ResizableHandle({
  className,
  ...props
}: WithClass<ComponentProps<typeof ResizableHandlePrimitive>>) {
  return (
    <ResizableHandlePrimitive
      className={cn(
        "group relative flex w-6 cursor-col-resize justify-center focus-visible:outline-none",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="h-full w-px rounded-full bg-border transition-[width,background-color] group-hover:w-0.5 group-hover:bg-primary group-focus-visible:w-0.5 group-focus-visible:bg-primary group-data-dragging:w-0.5 group-data-dragging:bg-primary forced-colors:bg-[CanvasText]"
      />
      <span
        aria-hidden="true"
        className="absolute top-1/2 h-8 w-1 -translate-y-1/2 rounded-full bg-border group-hover:bg-primary group-focus-visible:bg-primary group-data-dragging:bg-primary forced-colors:bg-[CanvasText]"
      />
    </ResizableHandlePrimitive>
  );
}
