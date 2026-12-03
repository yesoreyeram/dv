import { Button as ButtonPrimitive } from "@ui-sdk/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50 data-pending:cursor-progress [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Darken on hover: a translucent primary over the page drops white text below 4.5:1.
        default: "bg-primary text-primary-foreground hover:brightness-95",
        outline: "border bg-card hover:bg-muted",
        ghost: "hover:bg-muted",
      },
      size: {
        // Dense controls (FR-005 AC11); every size keeps a 24 px target (WCAG 2.5.8).
        default: "h-8 px-3",
        sm: "h-7 px-2.5 text-xs",
        icon: "size-8",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

type PrimitiveProps = ComponentProps<typeof ButtonPrimitive>;

export type ButtonProps = Omit<PrimitiveProps, "className"> &
  VariantProps<typeof buttonVariants> & { className?: string };

/**
 * UI SDK Button (NFR-MAINT-010) in the app's variants. Pass `render={<Link … />}` for a
 * link that looks like a button; an async `onClick` keeps it pending until it settles.
 */
export function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <ButtonPrimitive className={cn(buttonVariants({ variant, size }), className)} {...props} />
  );
}
