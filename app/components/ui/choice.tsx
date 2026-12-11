import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { icons } from "../../lib/icons";
import { Icon } from "../icon";

type Props = Omit<ComponentProps<"input">, "type"> & {
  label?: ReactNode;
};

const wrapper = "inline-flex items-center gap-2 text-sm cursor-pointer select-none";
const disabledCls = "has-disabled:cursor-not-allowed has-disabled:opacity-50";

/* ---------- Checkbox ---------- */
export function Checkbox({ label, className, ...props }: Props) {
  return (
    <label className={cn(wrapper, disabledCls, className)}>
      <input type="checkbox" className="peer sr-only" {...props} />
      <span
        className={cn(
          "grid h-6 w-6 shrink-0 place-items-center rounded-md border border-stone-300 inset text-transparent transition",
          "peer-checked:border-brand peer-checked:bg-brand peer-checked:text-white peer-checked:[box-shadow:none]",
          "peer-focus-visible:ring-2 peer-focus-visible:ring-sage",
        )}
      >
        <Icon className="w-4 h-4" strokeWidth={3} d={icons.check} />
      </span>
      {label}
    </label>
  );
}

/* ---------- Radio ---------- */
export function Radio({ label, className, ...props }: Props) {
  return (
    <label className={cn(wrapper, disabledCls, className)}>
      <input type="radio" className="peer sr-only" {...props} />
      <span
        className={cn(
          "grid h-6 w-6 shrink-0 place-items-center rounded-full border border-stone-300 inset transition",
          "peer-checked:border-2 peer-checked:border-brand peer-checked:bg-brand/15 peer-checked:[box-shadow:none]",
          "peer-checked:*:scale-100 peer-focus-visible:ring-2 peer-focus-visible:ring-sage",
        )}
      >
        <span className="h-3 w-3 scale-0 rounded-full bg-brand transition" />
      </span>
      {label}
    </label>
  );
}

/* ---------- Switch ---------- */
export function Switch({ label, className, ...props }: Props) {
  return (
    <label className={cn(wrapper, disabledCls, className)}>
      <input type="checkbox" role="switch" className="peer sr-only" {...props} />
      <span
        className={cn(
          "relative h-6 w-12 shrink-0 rounded-full inset transition",
          "peer-checked:bg-brand peer-checked:[box-shadow:none] peer-checked:*:translate-x-6",
          "peer-focus-visible:ring-2 peer-focus-visible:ring-sage",
        )}
      >
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition" />
      </span>
      {label}
    </label>
  );
}
