import { Switch as SwitchPrimitive, SwitchThumb } from "@ui-sdk/react/switch";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type SwitchProps = Omit<ComponentProps<typeof SwitchPrimitive>, "className" | "children"> & {
  className?: string;
};

/** UI SDK Switch (NFR-MAINT-010): a setting that applies as soon as it changes. */
export function Switch({ className, ...props }: SwitchProps) {
  return (
    <SwitchPrimitive
      className={cn(
        "inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent bg-muted-foreground p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-checked:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-50 forced-colors:border-[CanvasText]",
        className,
      )}
      {...props}
    >
      <SwitchThumb className="size-4 rounded-full bg-background shadow-sm transition-transform data-checked:translate-x-4 motion-reduce:transition-none rtl:data-checked:-translate-x-4 forced-colors:bg-[CanvasText]" />
    </SwitchPrimitive>
  );
}
