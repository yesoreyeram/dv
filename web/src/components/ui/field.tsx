import {
  Field as FieldPrimitive,
  FieldDescription as FieldDescriptionPrimitive,
  FieldError as FieldErrorPrimitive,
  FieldLabel as FieldLabelPrimitive,
} from "@ui-sdk/react/field";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type WithClass<T> = Omit<T, "className"> & { className?: string };

/** UI SDK Field (NFR-MAINT-010): connects a control to its label, description and error. */
export function Field({ className, ...props }: WithClass<ComponentProps<typeof FieldPrimitive>>) {
  return <FieldPrimitive className={cn("flex flex-col gap-1.5", className)} {...props} />;
}

export function FieldLabel({
  className,
  ...props
}: WithClass<ComponentProps<typeof FieldLabelPrimitive>>) {
  return <FieldLabelPrimitive className={cn("text-sm font-medium", className)} {...props} />;
}

export function FieldDescription({
  className,
  ...props
}: WithClass<ComponentProps<typeof FieldDescriptionPrimitive>>) {
  return (
    <FieldDescriptionPrimitive
      className={cn("text-xs text-muted-foreground", className)}
      {...props}
    />
  );
}

export function FieldError({
  className,
  ...props
}: WithClass<ComponentProps<typeof FieldErrorPrimitive>>) {
  return <FieldErrorPrimitive className={cn("text-xs text-danger", className)} {...props} />;
}
