import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export type TabItem = { value: string; label: ReactNode; count?: number };

type Props = {
  items: TabItem[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
};

export function Tabs({ items, value, onChange, className }: Props) {
  return (
    <div role="tablist" className={cn("soft inline-flex rounded-full p-1 text-sm", className)}>
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              "flex items-center gap-2 rounded-full px-4 py-1.5 transition",
              active
                ? "bg-brand font-medium text-white shadow-[2px_2px_6px_#c9c2b4]"
                : "text-stone-600 hover:text-brand",
            )}
          >
            {item.label}
            {item.count !== undefined && (
              <span
                className={cn(
                  "rounded-full px-1.5 text-[10px] font-semibold",
                  active ? "bg-white/25" : "bg-stone-200",
                )}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
