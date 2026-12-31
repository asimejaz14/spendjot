"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/*
 * Hover styles use the custom `hover-on:` variant (= :not(:disabled):hover, see
 * tailwind.config.ts) so a disabled button keeps a "not-allowed" cursor without
 * also lighting up. The press is a Motion spring below, not a CSS transform, so
 * it can be interrupted mid-gesture without snapping.
 */
const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium ring-offset-background transition-[color,background-color,border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-brand text-white hover-on:bg-brand/90",
        secondary: "bg-secondary text-secondary-foreground hover-on:bg-secondary/80",
        outline:
          "border border-input bg-background hover-on:bg-accent hover-on:text-accent-foreground",
        ghost: "hover-on:bg-accent hover-on:text-accent-foreground",
        destructive: "bg-destructive text-destructive-foreground hover-on:bg-destructive/90",
        link: "text-primary underline-offset-4 hover-on:underline",
      },
      size: {
        default: "h-11 px-5 py-2",
        sm: "h-9 rounded-md px-3",
        lg: "h-12 rounded-xl px-7 text-base",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

const press = { type: "spring", stiffness: 520, damping: 28 } as const;

const MotionSlot = motion.create(Slot);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, disabled, ...props }, ref) => {
    // Motion's own handler types (onDrag, onAnimationStart…) differ from the DOM
    // ones; none are passed through here, so the cast is safe.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const Comp: any = asChild ? MotionSlot : motion.button;
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled}
        whileTap={disabled ? undefined : { scale: 0.97 }}
        transition={press}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
