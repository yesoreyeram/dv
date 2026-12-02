import {
  Dialog as DialogRoot,
  DialogBackdrop,
  DialogClose,
  DialogContent as DialogContentPrimitive,
  DialogTitle as DialogTitlePrimitive,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * UI SDK Dialog (NFR-MAINT-010, NFR-A11Y-006 AC2): focus moves in on open and stays
 * inside, the page behind is inert, Escape and a press outside close it, and focus returns
 * to the trigger or to what had it before.
 */
export const Dialog = DialogRoot;
export { DialogClose, DialogTrigger };

type ContentProps = Omit<ComponentProps<typeof DialogContentPrimitive>, "className"> & {
  className?: string;
};

/** The panel and its backdrop, placed near the top like a command palette. */
export function DialogContent({ className, ...props }: ContentProps) {
  return (
    <>
      <DialogBackdrop className="fixed inset-0 z-50 bg-overlay/60 backdrop-blur-[2px] transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
      <DialogContentPrimitive
        className={cn(
          "fixed inset-x-0 top-[12vh] z-50 mx-auto w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-lg border bg-popover p-0 text-popover-foreground shadow-overlay transition-[opacity,scale] duration-150 focus:outline-none data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0 motion-reduce:transition-none",
          className,
        )}
        {...props}
      />
    </>
  );
}

type TitleProps = Omit<ComponentProps<typeof DialogTitlePrimitive>, "className"> & {
  className?: string;
};

export function DialogTitle({ className, ...props }: TitleProps) {
  return <DialogTitlePrimitive className={cn("text-sm font-semibold", className)} {...props} />;
}
