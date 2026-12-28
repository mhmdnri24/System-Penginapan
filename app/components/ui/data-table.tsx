import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AgGridReact,
  type AgGridReactProps,
} from "ag-grid-react";
import type {
  ColDef,
  GetRowIdParams,
  ICellRendererParams,
  RowClickedEvent,
  Theme,
} from "ag-grid-community";
import { themeQuartz } from "ag-grid-community";
import { cn } from "../../lib/cn";
import {
  ensureAgGridCommunityRegistered,
  ensureAgGridEnterpriseRegistered,
} from "../../lib/ag-grid";
import { EmptyState } from "./empty-state";
import { Pagination } from "./pagination";
import { Skeleton } from "./progress";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell?: (row: T) => ReactNode;
  align?: "left" | "center" | "right";
  className?: string;
  width?: number;
  minWidth?: number;
  flex?: number;
  sortable?: boolean;
  filter?: boolean | string;
  pinned?: "left" | "right";
  valueGetter?: (row: T) => unknown;
};

export type GridEdition = "community" | "enterprise";

type Props<T> = {
  columns: Column<T>[];
  data: T[];
  getRowId: (row: T) => string | number;
  loading?: boolean;
  pageSize?: number;
  itemLabel?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
  minWidth?: number;
  height?: number | string;
  edition?: GridEdition;
  enterpriseLicenseKey?: string;
  theme?: Theme | "legacy";
  enableSideBar?: boolean;
  enableRangeSelection?: boolean;
  gridProps?: Omit<
    AgGridReactProps<T>,
    | "rowData"
    | "columnDefs"
    | "getRowId"
    | "loading"
    | "pagination"
    | "paginationPageSize"
    | "onRowClicked"
    | "theme"
  >;
};

const alignToFlex = {
  left: "justify-start text-left",
  center: "justify-center text-center",
  right: "justify-end text-right",
} as const;

 

export const defaultQuartzTheme = themeQuartz.withParams({
  // Surface & text (stone palette)
  backgroundColor: "#fafaf9",
  foregroundColor: "#292524",
  subtleTextColor: "#78716c",
  chromeBackgroundColor: "#f5f5f4",

  // Header & borders
  headerBackgroundColor: "#e7e5e4",
  headerTextColor: "#1c1917",
  headerFontWeight: 600,
  borderColor: "#e7e5e4",
  wrapperBorder: true,
  rowBorder: true,
  columnBorder: false,

  // Radii & spacing
  borderRadius: 12,
  wrapperBorderRadius: 16,
  cellHorizontalPadding: 16,
  rowHeight: 48,
  headerHeight: 44,
  fontSize: 13,

  // Interactive states (mint hover + soft selection/focus)
  rowHoverColor: "rgba(167, 243, 208, 0.22)",
  selectedRowBackgroundColor: "rgba(167, 243, 208, 0.34)",
  rangeSelectionBorderColor: "#0f766e",
  rangeSelectionBackgroundColor: "rgba(167, 243, 208, 0.18)",
  accentColor: "#0f766e",
  inputFocusBorder: { color: "#0f766e" },
});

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
  height = 520,
  edition = "community",
  enterpriseLicenseKey,
  theme = defaultQuartzTheme,
  enableSideBar = false,
  enableRangeSelection = false,
  gridProps,
}: Props<T>) {
  const [page, setPage] = useState(1);
  const [isClient, setIsClient] = useState(false);
  const [enterpriseReady, setEnterpriseReady] = useState(edition === "community");

  useEffect(() => {
    setIsClient(true);
    ensureAgGridCommunityRegistered();
    if (edition === "enterprise") {
      let active = true;
      void ensureAgGridEnterpriseRegistered(enterpriseLicenseKey).then((ok) => {
        if (active) setEnterpriseReady(ok);
      });
      return () => {
        active = false;
      };
    }
    setEnterpriseReady(true);
  }, [edition, enterpriseLicenseKey]);

  const total = data.length;
  const totalPages = pageSize ? Math.max(1, Math.ceil(total / pageSize)) : 1;
  const current = Math.min(page, totalPages);
  const start = pageSize ? (current - 1) * pageSize : 0;
  const rows = useMemo(
    () => (pageSize ? data.slice(start, start + pageSize) : data),
    [data, pageSize, start],
  );

  const columnDefs = useMemo<ColDef<T>[]>(
    () =>
      columns.map((col) => {
        const align = col.align ?? "left";
        const headerText = typeof col.header === "string" ? col.header : col.key;

        return {
          colId: col.key,
          field: col.key as ColDef<T>["field"],
          headerName: headerText,
          width: col.width,
          minWidth: col.minWidth ?? 120,
          flex: col.flex ?? (col.width ? undefined : 1),
          sortable: col.sortable ?? true,
          filter: col.filter ?? true,
          pinned: col.pinned,
          cellClass: cn("flex items-center", alignToFlex[align], col.className),
          headerClass: cn(alignToFlex[align]),
          valueGetter: col.valueGetter
            ? (params) => (params.data ? col.valueGetter!(params.data) : undefined)
            : undefined,
          cellRenderer: (params: ICellRendererParams<T>) => {
            if (!params.data) return null;
            if (col.cell) return col.cell(params.data);
            return (params.data as unknown as Record<string, ReactNode>)[col.key] ?? null;
          },
        };
      }),
    [columns],
  );

  const defaultColDef = useMemo<ColDef<T>>(
    () => ({
      resizable: true,
      sortable: true,
      filter: true,
      suppressHeaderMenuButton: false,
    }),
    [],
  );

  const handleRowId = (params: GetRowIdParams<T>) => String(getRowId(params.data));

  const handleRowClicked = (event: RowClickedEvent<T>) => {
    if (onRowClick && event.data) {
      onRowClick(event.data);
    }
  };

  const sideBarConfig =
    edition === "enterprise" && enterpriseReady && enableSideBar
      ? {
          toolPanels: ["columns", "filters"],
          defaultToolPanel: "",
        }
      : undefined;

  return (
    <div className="space-y-4">
      <div className="soft overflow-x-auto rounded-2xl">
        <div style={{ minWidth, height }}>
          {!isClient || loading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 5 }, (_, idx) => (
                <Skeleton key={`sk-${idx}`} className="h-10 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="flex h-full items-center justify-center p-6">
              <EmptyState title={emptyTitle} description={emptyDescription} />
            </div>
          ) : (
            <AgGridReact<T>
              theme={theme}
              rowData={rows}
              columnDefs={columnDefs}
              defaultColDef={defaultColDef}
              getRowId={handleRowId}
              loading={loading}
              onRowClicked={handleRowClicked}
              rowSelection={onRowClick ? { mode: "singleRow" } : undefined}
              cellSelection={edition === "enterprise" && enterpriseReady ? enableRangeSelection : false}
              sideBar={sideBarConfig}
              suppressPaginationPanel
              {...gridProps}
            />
          )}
        </div>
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