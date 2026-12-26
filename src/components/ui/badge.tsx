import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-1 font-measurement text-xs leading-none whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-rule bg-paper-raised text-ink",
        forest: "border-forest bg-forest-soft text-forest",
        stamp: "border-stamp bg-stamp-soft text-stamp",
        ink: "border-ink bg-ink text-paper",
        outline: "border-ink bg-transparent text-ink",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
