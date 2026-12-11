import type { ComponentProps } from "react";
import { cn } from "../../lib/cn";

const tones = {
  brand: "bg-brand text-white",
  mint: "bg-mint text-brand",
  cream: "bg-cream text-amber-700",
  peach: "bg-peach/70 text-orange-800",
  blush: "bg-blush text-red-700",
  neutral: "bg-stone-200 text-stone-600",
} as const;

export type BadgeTone = keyof typeof tones;

type Props = ComponentProps<"span"> & {
  tone?: BadgeTone;
  dot?: boolean;
};

export function Badge({ tone = "mint", dot = false, className, children, ...props }: Props) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap",
        tones[tone],
        className,
      )}
      {...props}
    >
      {dot && <span aria-hidden>●</span>}
      {children}
    </span>
  );
}
