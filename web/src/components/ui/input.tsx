import { Input as InputPrimitive } from "@ui-sdk/react/input";
import { Textarea as TextareaPrimitive } from "@ui-sdk/react/textarea";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type WithClass<T> = Omit<T, "className"> & { className?: string };

export const controlClass =
  "h-8 w-full rounded-md border bg-background px-2.5 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring data-invalid:border-danger aria-[invalid=true]:border-danger data-disabled:opacity-50";

/** UI SDK Input (NFR-MAINT-010): a text field that a Field labels, describes and validates. */
export function Input({ className, ...props }: WithClass<ComponentProps<typeof InputPrimitive>>) {
  return <InputPrimitive className={cn(controlClass, className)} {...props} />;
}

export function Textarea({
  className,
  ...props
}: WithClass<ComponentProps<typeof TextareaPrimitive>>) {
  return (
    <TextareaPrimitive
      className={cn(controlClass, "h-auto min-h-24 py-1.5", className)}
      {...props}
    />
  );
}
