import { Checkbox as CheckboxPrimitive, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Check } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type CheckboxProps = Omit<ComponentProps<typeof CheckboxPrimitive>, "className" | "children"> & {
  className?: string;
};

/** UI SDK Checkbox (NFR-MAINT-010). */
export function Checkbox({ className, ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive
      className={cn(
        "grid size-4 shrink-0 place-items-center rounded-sm border border-muted-foreground bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground data-disabled:opacity-50 forced-colors:border-[CanvasText]",
        className,
      )}
      {...props}
    >
      <CheckboxIndicator className="grid place-items-center">
        <Check aria-hidden="true" className="size-3" strokeWidth={3} />
      </CheckboxIndicator>
    </CheckboxPrimitive>
  );
}
