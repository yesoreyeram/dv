import {
  Tabs as TabsPrimitive,
  TabsList as TabsListPrimitive,
  TabsPanel as TabsPanelPrimitive,
  TabsTab as TabsTabPrimitive,
} from "@ui-sdk/react/tabs";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type WithClass<T> = Omit<T, "className"> & { className?: string };

/** UI SDK Tabs (NFR-MAINT-010): the WAI-ARIA tabs pattern with roving focus. */
export const Tabs = TabsPrimitive;

export function TabsList({
  className,
  ...props
}: WithClass<ComponentProps<typeof TabsListPrimitive>>) {
  return <TabsListPrimitive className={cn("flex flex-wrap gap-1", className)} {...props} />;
}

export function TabsTab({
  className,
  ...props
}: WithClass<ComponentProps<typeof TabsTabPrimitive>>) {
  return (
    <TabsTabPrimitive
      className={cn(
        "rounded-md px-3 py-1.5 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring data-selected:bg-accent data-selected:text-accent-foreground data-selected:hover:bg-accent forced-colors:data-selected:outline-2 forced-colors:data-selected:outline-[Highlight]",
        className,
      )}
      {...props}
    />
  );
}

export function TabsPanel({
  className,
  ...props
}: WithClass<ComponentProps<typeof TabsPanelPrimitive>>) {
  return <TabsPanelPrimitive className={cn("focus-visible:outline-none", className)} {...props} />;
}
