import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/cn";

const variants = {
  raised: "raised",
  soft: "soft",
  inset: "inset",
} as const;

type CardProps = ComponentProps<"div"> & {
  variant?: keyof typeof variants;
  padded?: boolean;
};

export function Card({ variant = "raised", padded = true, className, ...props }: CardProps) {
  return (
    <div
      className={cn(variants[variant], "rounded-3xl", padded && "p-6", className)}
      {...props}
    />
  );
}

type SectionTitleProps = {
  children: ReactNode;
  action?: ReactNode;
  className?: string;
};

export function SectionTitle({ children, action, className }: SectionTitleProps) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <h2 className="sec-title text-lg flex-1">{children}</h2>
      {action}
    </div>
  );
}
