import { useRef } from "react";
import type { ColumnHead } from "./useTableColumns";

const DOUBLE_TAP_MS = 300;

/** A column's title, with the edge that resizes it. Goes in a positioned
 *  element as wide as the column. */
export default function ColumnTitle({
  head: { column, isResizing, onResizeStart, onReset },
  wraps,
}: {
  head: ColumnHead;
  /** Goes to another line instead of being cut. */
  wraps?: boolean;
}) {
  const { label } = column;
  const lastTouch = useRef(-DOUBLE_TAP_MS);

  return (
    <>
      <div
        className={wraps ? "[overflow-wrap:anywhere]" : "truncate"}
        title={typeof label === "string" ? label : undefined}
      >
        {label}
      </div>
      {onResizeStart && (
        <div
          role="separator"
          aria-orientation="vertical"
          onMouseDown={(e) => {
            if (e.button !== 0) return;
            // Otherwise the drag selects the text it passes over.
            e.preventDefault();
            // Not `onDoubleClick`: the cover below takes the first release.
            if (e.detail === 2) onReset();
            else onResizeStart(e);
          }}
          onTouchStart={(e) => {
            // A touch that resizes sends no clicks to count.
            const isDoubleTap = e.timeStamp - lastTouch.current < DOUBLE_TAP_MS;
            lastTouch.current = e.timeStamp;
            if (isDoubleTap) onReset();
            else onResizeStart(e);
          }}
          className="group absolute inset-y-0 end-0 z-10 w-[11px] flex justify-center cursor-col-resize touch-none pointer-coarse:before:absolute pointer-coarse:before:inset-y-0 pointer-coarse:before:-start-[16px] pointer-coarse:before:end-0"
        >
          <span
            className={`my-auto h-[16px] rounded-full ${isResizing ? "w-[3px] bg-primary" : "w-px bg-border group-hover:w-[3px] group-hover:bg-primary"}`}
          />
          {/* Keeps the cursor, and the rows from lighting up, during a drag. */}
          {isResizing && (
            <span className="fixed inset-0 z-50 cursor-col-resize" />
          )}
        </div>
      )}
    </>
  );
}
