import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { icons } from "../../lib/icons";
import { Icon } from "../icon";

type Props = {
  title: string;
  description?: string;
  iconPath?: string;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({ title, description, iconPath = icons.search, action, className }: Props) {
  return (
    <div className={cn("px-4 py-8 text-center", className)}>
      <div className="inset mx-auto grid h-16 w-16 place-items-center rounded-2xl text-brand">
        <Icon className="w-8 h-8" strokeWidth={1.8} d={iconPath} />
      </div>
      <p className="mt-4 font-bold">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-xs text-xs text-stone-600">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
