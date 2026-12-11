import { cn } from "../../lib/cn";

/* ---------- Progress ---------- */
type ProgressProps = {
  value: number; // 0-100
  label?: string;
  showValue?: boolean;
  className?: string;
};

export function Progress({ value, label, showValue = true, className }: ProgressProps) {
  const v = Math.min(100, Math.max(0, value));
  return (
    <div className={cn("space-y-2", className)}>
      {(label || showValue) && (
        <div className="flex justify-between text-xs">
          <span className="sub">{label}</span>
          {showValue && <span className="text-stone-600">{v}%</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={v}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2.5 rounded-full inset"
      >
        <div
          className="h-full rounded-full bg-linear-to-r from-brand to-sage transition-all"
          style={{ width: `${v}%` }}
        />
      </div>
    </div>
  );
}

/* ---------- Spinner ---------- */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      role="status"
      aria-label="Memuat"
      className={cn("animate-spin text-brand w-10 h-10", className)}
      viewBox="0 0 24 24"
      fill="none"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" strokeDasharray="4 4" />
    </svg>
  );
}

/* ---------- Skeleton ---------- */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("shimmer h-3 rounded-full", className)} />;
}
