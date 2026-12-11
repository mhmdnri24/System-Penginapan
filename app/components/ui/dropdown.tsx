import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "../../lib/cn";
import { Icon } from "../icon";

export type DropdownItem =
  | { divider: true }
  | {
      divider?: false;
      label: ReactNode;
      icon?: string;
      to?: string;
      onClick?: () => void;
      tone?: "default" | "danger";
    };

type Props = {
  trigger: ReactNode;
  items: DropdownItem[];
  align?: "left" | "right";
  triggerClassName?: string;
  ariaLabel?: string;
};

export function Dropdown({ trigger, items, align = "right", triggerClassName, ariaLabel }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={triggerClassName}
      >
        {trigger}
      </button>

      {open && (
        <div
          role="menu"
          className={cn(
            "raised absolute z-30 mt-3 w-48 rounded-2xl p-2 text-left text-sm",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          {items.map((item, i) => {
            if (item.divider) return <hr key={i} className="my-1 border-stone-200" />;

            const cls = cn(
              "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left",
              item.tone === "danger"
                ? "text-red-600 hover:bg-red-50"
                : "hover:bg-stone-200/50",
            );
            const content = (
              <>
                {item.icon && <Icon className="w-4 h-4" d={item.icon} />}
                {item.label}
              </>
            );
            const close = () => {
              setOpen(false);
              item.onClick?.();
            };

            return item.to ? (
              <Link key={i} to={item.to} role="menuitem" className={cls} onClick={close}>
                {content}
              </Link>
            ) : (
              <button key={i} type="button" role="menuitem" className={cls} onClick={close}>
                {content}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
