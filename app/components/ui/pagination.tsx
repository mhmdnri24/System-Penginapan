import { cn } from "../../lib/cn";
import { icons } from "../../lib/icons";
import { Icon } from "../icon";

type Props = {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  className?: string;
};

function buildRange(page: number, total: number): Array<number | "…"> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: Array<number | "…"> = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(total - 1, page + 1);
  if (start > 2) out.push("…");
  for (let i = start; i <= end; i++) out.push(i);
  if (end < total - 1) out.push("…");
  out.push(total);
  return out;
}

const arrow =
  "grid h-8 w-8 place-items-center rounded-lg raised text-stone-700 disabled:cursor-not-allowed disabled:opacity-40";

export function Pagination({ page, totalPages, onChange, className }: Props) {
  if (totalPages <= 1) return null;
  return (
    <nav
      aria-label="Pagination"
      className={cn("soft inline-flex items-center gap-1 rounded-2xl p-2 text-sm", className)}
    >
      <button
        type="button"
        aria-label="Sebelumnya"
        className={arrow}
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        <Icon className="w-4 h-4" d={icons.chevronLeft} />
      </button>

      {buildRange(page, totalPages).map((p, i) =>
        p === "…" ? (
          <span key={`gap-${i}`} className="w-8 text-center text-stone-400">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            aria-current={p === page ? "page" : undefined}
            onClick={() => onChange(p)}
            className={cn(
              "h-8 w-8 rounded-lg transition",
              p === page ? "bg-brand font-semibold text-white" : "hover:text-brand",
            )}
          >
            {p}
          </button>
        ),
      )}

      <button
        type="button"
        aria-label="Berikutnya"
        className={arrow}
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        <Icon className="w-4 h-4" d={icons.chevronRight} />
      </button>
    </nav>
  );
}
