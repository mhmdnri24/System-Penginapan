import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { Spinner } from "./progress";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "btn-primary",
  secondary: "text-brand border-2 border-brand/70 bg-surf hover:bg-mint/40",
  ghost: "soft text-brand hover:text-emerald-800",
  danger:
    "bg-linear-to-b from-red-500 to-red-600 text-white shadow-[4px_4px_10px_#c9c2b4,-3px_-3px_8px_#fffdf8] active:shadow-[inset_3px_3px_8px_#991b1b]",
};

const sizes: Record<Size, string> = {
  sm: "px-4 py-1.5 text-xs",
  md: "px-6 py-2.5 text-sm",
  lg: "px-8 py-3 text-base",
};

type Props = ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: Props) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition",
        "disabled:cursor-not-allowed disabled:border-transparent disabled:bg-stone-200 disabled:bg-none disabled:text-stone-400 disabled:shadow-[inset_2px_2px_5px_#d2cabb,inset_-2px_-2px_5px_#fffdf8]",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {loading ? <Spinner className="w-4 h-4 text-current" /> : icon}
      {children}
    </button>
  );
}
