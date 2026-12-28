import { createContext, useContext, useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import { icons } from "../../lib/icons";
import { Icon } from "../icon";

type Status = "default" | "error" | "success";

const FieldId = createContext<string | undefined>(undefined);

const box: Record<Status, string> = {
  default:
    "border-stone-200 bg-bg hover:border-stone-300 focus-within:border-brand focus-within:bg-surf focus-within:ring-4 focus-within:ring-mint",
  error: "border-red-400 bg-red-50 focus-within:ring-4 focus-within:ring-red-100",
  success: "border-brand bg-surf focus-within:ring-4 focus-within:ring-mint",
};

const fieldBase = "group flex min-h-11 gap-2.5 border px-4 text-sm text-stone-800 transition";
const control =
  "w-full min-w-0 bg-transparent outline-hidden placeholder:text-stone-400 disabled:cursor-not-allowed";
const iconCls = "h-4 w-4 shrink-0 text-stone-400 group-focus-within:text-brand";
const off = "has-disabled:cursor-not-allowed has-disabled:opacity-55";

function StatusIcon({ status }: { status: Status }) {
  if (status === "error") return <Icon className="h-4 w-4 shrink-0 text-red-500" d={icons.error} />;
  if (status === "success") return <Icon className="h-4 w-4 shrink-0 text-brand" d={icons.check} />;
  return null;
}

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
  const autoId = useId();
  const id = htmlFor ?? autoId;

  return (
    <FieldId.Provider value={id}>
      <div className={cn("space-y-1.5", className)}>
        {label && (
          <label htmlFor={id} className="block pl-1 text-sm font-medium text-stone-600">
            {label}
            {required && <span className="ml-1 text-brand">*</span>}
          </label>
        )}
        {children}
        {error ? (
          <p className="pl-1 text-xs text-red-600">{error}</p>
        ) : hint ? (
          <p className="pl-1 text-xs text-stone-500">{hint}</p>
        ) : null}
      </div>
    </FieldId.Provider>
  );
}

type InputProps = Omit<ComponentProps<"input">, "size"> & {
  icon?: string;
  suffix?: ReactNode;
  status?: Status;
};

export function Input({ icon, suffix, status = "default", className, id, ...props }: InputProps) {
  const fieldId = useContext(FieldId);

  return (
    <label className={cn(fieldBase, "items-center rounded-full", box[status], off, className)}>
      {icon && <Icon className={iconCls} d={icon} />}
      <input
        id={id ?? fieldId}
        aria-invalid={status === "error" || undefined}
        className={cn(
          control,
          "py-2.5 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none",
        )}
        {...props}
      />
      {suffix && <span className="shrink-0 text-xs text-stone-500">{suffix}</span>}
      <StatusIcon status={status} />
    </label>
  );
}

type SelectProps = ComponentProps<"select"> & { icon?: string; status?: Status };

export function Select({ icon, status = "default", className, id, children, ...props }: SelectProps) {
  const fieldId = useContext(FieldId);

  return (
    <label className={cn(fieldBase, "relative items-center rounded-full", box[status], off, className)}>
      {icon && <Icon className={iconCls} d={icon} />}
      <select
        id={id ?? fieldId}
        className={cn(control, "cursor-pointer appearance-none py-2.5 pr-7")}
        {...props}
      >
        {children}
      </select>
      <Icon className={cn(iconCls, "pointer-events-none absolute right-4")} d={icons.chevronDown} />
    </label>
  );
}

type TextareaProps = ComponentProps<"textarea"> & { status?: Status };

export function Textarea({ status = "default", className, id, rows = 4, ...props }: TextareaProps) {
  const fieldId = useContext(FieldId);

  return (
    <label className={cn(fieldBase, "items-start rounded-3xl py-3", box[status], off, className)}>
      <textarea id={id ?? fieldId} rows={rows} className={cn(control, "resize-y")} {...props} />
    </label>
  );
}