import type { ReactNode } from "react";
import ColumnTitle from "./ColumnTitle";
import type { TableColumn } from "./fitColumns";
import { columnWidth, useTableColumns } from "./useTableColumns";

export type DataColumn<Row> = TableColumn & {
  /** The values' own direction, for money and phone numbers. */
  dir?: "ltr";
  cell: (row: Row) => ReactNode;
};

/** A short table inside a page or a card, with columns the user can resize.
 *  A page's own list is a `ContactList`. */
export default function DataTable<Row>({
  tableId,
  columns,
  rows,
  rowKey,
  rowClassName,
  className = "",
}: {
  tableId?: string;
  columns: DataColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row, index: number) => string | number;
  rowClassName?: (row: Row) => string;
  className?: string;
}) {
  const { ref, visible, heads, style } = useTableColumns({ tableId, columns });

  return (
    <div
      ref={ref}
      style={style}
      className={`w-full overflow-auto ${className}`}
    >
      <table className="w-(--table-width) table-fixed border-separate border-spacing-0 text-[14px]">
        <thead className="sticky top-0 z-10">
          <tr>
            {heads.map((head) => (
              <th
                key={head.column.id}
                style={columnWidth(head.column.id)}
                className="relative px-[10px] py-[8px] text-start text-[13px] font-medium text-muted-foreground bg-background border-b border-border solid:bg-accent solid:border-tonal solid:font-semibold solid:text-tonal-foreground"
              >
                <ColumnTitle head={head} wraps />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={rowKey(row, i)}
              className={`group/row ${rowClassName?.(row) ?? ""}`}
            >
              {visible.map((column) => (
                <td
                  key={column.id}
                  className={`px-[10px] py-[9px] [overflow-wrap:anywhere] border-b border-border group-last/row:border-b-0 ${column.className ?? ""}`}
                >
                  {column.dir ? (
                    <span dir={column.dir}>{column.cell(row)}</span>
                  ) : (
                    column.cell(row)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
