import { useState, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import { EmptyState } from "./empty-state";
import { Pagination } from "./pagination";
import { Skeleton } from "./progress";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell?: (row: T) => ReactNode;
  align?: "left" | "center" | "right";
  className?: string;
};

type Props<T> = {
  columns: Column<T>[];
  data: T[];
  getRowId: (row: T) => string | number;
  loading?: boolean;
  pageSize?: number; // jika diisi → pagination client-side otomatis
  itemLabel?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
  minWidth?: number;
};

const alignCls = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
} as const;

export function DataTable<T>({
  columns,
  data,
  getRowId,
  loading = false,
  pageSize,
  itemLabel = "data",
  emptyTitle = "Tidak ada data",
  emptyDescription = "Coba ubah kata kunci atau filter.",
  onRowClick,
  minWidth = 620,
}: Props<T>) {
  const [page, setPage] = useState(1);

  const total = data.length;
  const totalPages = pageSize ? Math.max(1, Math.ceil(total / pageSize)) : 1;
  const current = Math.min(page, totalPages);
  const start = pageSize ? (current - 1) * pageSize : 0;
  const rows = pageSize ? data.slice(start, start + pageSize) : data;

  return (
    <div className="space-y-4">
      <div className="soft overflow-x-auto rounded-2xl">
        <table className="w-full border-collapse text-sm" style={{ minWidth }}>
          <thead>
            <tr className="bg-stone-200/50">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    "px-4 py-3 font-semibold",
                    alignCls[col.align ?? "left"],
                    col.className,
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-stone-200">
            {loading &&
              Array.from({ length: 5 }, (_, i) => (
                <tr key={`sk-${i}`}>
                  {columns.map((col) => (
                    <td key={col.key} className="px-4 py-4">
                      <Skeleton className="w-3/4" />
                    </td>
                  ))}
                </tr>
              ))}

            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={columns.length}>
                  <EmptyState title={emptyTitle} description={emptyDescription} />
                </td>
              </tr>
            )}

            {!loading &&
              rows.map((row) => (
                <tr
                  key={getRowId(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(onRowClick && "cursor-pointer hover:bg-mint/20")}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn("px-4 py-3", alignCls[col.align ?? "left"], col.className)}
                    >
                      {col.cell
                        ? col.cell(row)
                        : (row as unknown as Record<string, ReactNode>)[col.key]}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {pageSize && !loading && total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-stone-500">
            Menampilkan {start + 1}–{Math.min(start + pageSize, total)} dari {total} {itemLabel}
          </p>
          <Pagination page={current} totalPages={totalPages} onChange={setPage} />
        </div>
      )}
    </div>
  );
}
