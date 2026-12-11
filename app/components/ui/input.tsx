import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { icons } from "../../lib/icons";
import { Icon } from "../icon";

type Status = "default" | "error" | "success";

const box: Record<Status, string> = {
  default:
    "bg-surf border border-stone-300 text-stone-700 focus-within:border-brand focus-within:ring-2 focus-within:ring-sage/40",
  error: "bg-red-50/60 border-2 border-red-500 text-red-600",
  success: "bg-surf border-2 border-brand text-brand",
};

const fieldBase = "flex gap-2 px-3 py-2.5 rounded-lg text-sm transition";
const control =
  "bg-transparent outline-hidden w-full placeholder:text-stone-400 disabled:cursor-not-allowed";

function StatusIcon({ status }: { status: Status }) {
  if (status === "error") return <Icon className="w-5 h-5 shrink-0" d={icons.error} />;
  if (status === "success") return <Icon className="w-5 h-5 shrink-0" d={icons.check} />;
  return null;
}

/* ---------- Field (label + hint/error) ---------- */
type FieldProps = {
  label?: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  className?: string;
  children: ReactNode;
};

export function Field({ label, htmlFor, hint, error, required, className, children }: FieldProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <label htmlFor={htmlFor} className="sub block text-stone-700">
          {label}
          {required && <span className="ml-1 text-red-500">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="text-xs text-red-600">{error}</p>
      ) : hint ? (
        <p className="text-xs text-stone-500">{hint}</p>
      ) : null}
    </div>
  );
}

/* ---------- Input ---------- */
type InputProps = Omit<ComponentProps<"input">, "size"> & {
  icon?: string; // path SVG dari lib/icons
  status?: Status;
};

export function Input({ icon, status = "default", className, disabled, ...props }: InputProps) {
  return (
    <label
      className={cn(
        fieldBase,
        "items-center",
        box[status],
        disabled && "cursor-not-allowed opacity-60",
        className,
      )}
    >
      {icon && <Icon className="w-5 h-5 shrink-0 text-stone-500" d={icon} />}
      <input disabled={disabled} className={control} {...props} />
      <StatusIcon status={status} />
    </label>
  );
}

/* ---------- Select ---------- */
type SelectProps = ComponentProps<"select"> & {
  icon?: string;
  status?: Status;
};

export function Select({ icon, status = "default", className, disabled, children, ...props }: SelectProps) {
  return (
    <label
      className={cn(
        fieldBase,
        "items-center",
        box[status],
        disabled && "cursor-not-allowed opacity-60",
        className,
      )}
    >
      {icon && <Icon className="w-5 h-5 shrink-0 text-stone-500" d={icon} />}
      <select disabled={disabled} className={cn(control, "appearance-none cursor-pointer")} {...props}>
        {children}
      </select>
      <Icon className="w-4 h-4 shrink-0 text-stone-500" d={icons.chevronDown} />
    </label>
  );
}

/* ---------- Textarea ---------- */
type TextareaProps = ComponentProps<"textarea"> & { status?: Status };

export function Textarea({ status = "default", className, disabled, rows = 4, ...props }: TextareaProps) {
  return (
    <label
      className={cn(
        fieldBase,
        "items-start",
        box[status],
        disabled && "cursor-not-allowed opacity-60",
        className,
      )}
    >
      <textarea disabled={disabled} rows={rows} className={cn(control, "resize-y")} {...props} />
    </label>
  );
}
