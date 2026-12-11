import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { icons } from "../../lib/icons";
import { Icon } from "../icon";

const tones = {
  success: { wrap: "bg-mint/60", icon: "bg-brand text-white", path: icons.check },
  info: { wrap: "bg-cream", icon: "bg-amber-500 text-white", path: icons.info },
  warning: { wrap: "bg-peach/50", icon: "bg-orange-500 text-white", path: icons.alert },
  danger: { wrap: "bg-blush", icon: "bg-red-500 text-white", path: icons.error },
} as const;

export type AlertTone = keyof typeof tones;

type Props = {
  tone?: AlertTone;
  title: ReactNode;
  children?: ReactNode;
  onClose?: () => void;
  className?: string;
};

export function Alert({ tone = "info", title, children, onClose, className }: Props) {
  const t = tones[tone];
  return (
    <div
      role="alert"
      className={cn("flex items-center gap-3 rounded-2xl p-3 neu-soft", t.wrap, className)}
    >
      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", t.icon)}>
        <Icon className="w-5 h-5" d={t.path} />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">{title}</p>
        {children && <p className="text-xs text-stone-600">{children}</p>}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="shrink-0 text-stone-500 hover:text-stone-800"
        >
          <Icon className="w-4 h-4" d={icons.close} />
        </button>
      )}
    </div>
  );
}
