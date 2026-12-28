import { Link } from "react-router";
import { icons } from "../../lib/icons";
import { Icon } from "../icon";

type Props = {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  itemLabel?: string;
  pageSizeOptions?: number[];
  hrefFor: (patch: { page?: number; pageSize?: number }) => string;
};

function range(page: number, total: number): Array<number | "start" | "end"> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const from = Math.max(2, Math.min(page - 1, total - 4));
  const to = Math.min(total - 1, Math.max(page + 1, 5));
  const out: Array<number | "start" | "end"> = [1];
  if (from > 2) out.push("start");
  for (let i = from; i <= to; i++) out.push(i);
  if (to < total - 1) out.push("end");
  out.push(total);
  return out;
}

const item = "grid h-9 min-w-9 place-items-center rounded-full px-2 text-sm transition";

export function ServerPagination({
  page, totalPages, total, pageSize, hrefFor,
  itemLabel = "data", pageSizeOptions = [8, 16, 32],
}: Props) {
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  const arrow = (target: number, label: string, d: string, disabled: boolean) =>
    disabled ? (
      <span aria-hidden className={`${item} text-stone-300`}><Icon d={d} /></span>
    ) : (
      <Link to={hrefFor({ page: target })} aria-label={label} preventScrollReset className={`${item} hover:bg-white`}>
        <Icon d={d} />
      </Link>
    );

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-stone-500">
        Menampilkan {first}–{last} dari {total} {itemLabel}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 text-xs text-stone-500">
          <span className="mr-1">Per halaman</span>
          {pageSizeOptions.map((size) => (
            <Link key={size} to={hrefFor({ page: 1, pageSize: size })} preventScrollReset
              className={`${item} text-xs ${size === pageSize ? "bg-mint font-semibold text-brand" : "hover:bg-bg"}`}>
              {size}
            </Link>
          ))}
        </div>

        {totalPages > 1 && (
          <nav aria-label="Halaman" className="inset flex items-center gap-0.5 rounded-full p-1">
            {arrow(page - 1, "Sebelumnya", icons.chevronLeft, page <= 1)}
            {range(page, totalPages).map((p) =>
              typeof p === "number" ? (
                <Link key={p} to={hrefFor({ page: p })} preventScrollReset
                  aria-current={p === page ? "page" : undefined}
                  className={`${item} ${p === page ? "bg-brand font-semibold text-white" : "hover:bg-white"}`}>
                  {p}
                </Link>
              ) : (
                <span key={p} className={`${item} text-stone-400`}>…</span>
              ),
            )}
            {arrow(page + 1, "Berikutnya", icons.chevronRight, page >= totalPages)}
          </nav>
        )}
      </div>
    </div>
  );
}