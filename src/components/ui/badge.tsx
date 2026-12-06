import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium tracking-tight border",
  {
    variants: {
      variant: {
        neutral: "bg-zinc-900 text-zinc-300 border-white/10",
        public: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        private: "bg-violet-500/10 text-violet-300 border-violet-500/20",
        warning: "bg-amber-500/10 text-amber-300 border-amber-500/20",
        danger: "bg-red-500/10 text-red-400 border-red-500/20",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
