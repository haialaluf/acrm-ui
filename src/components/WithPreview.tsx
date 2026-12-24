import type { ReactNode } from "react";

/** A form with what comes out of it beside it, or in one line with it where
 *  there is no room. */
export default function WithPreview({
  preview,
  previewFirst = false,
  children,
}: {
  preview: ReactNode;
  /** Above the form rather than under it, where they share a line. */
  previewFirst?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="@container grow min-h-0">
      <div className="section-body h-full flex flex-col overflow-y-auto @min-[760px]:flex-row @min-[760px]:overflow-hidden">
        <div className="@min-[760px]:grow @min-[760px]:min-w-0 @min-[760px]:overflow-y-auto [scrollbar-gutter:stable] px-[10px] pt-[20px] pb-[24px]">
          <div className="page-column">{children}</div>
        </div>
        <div
          className={`shrink-0 @min-[760px]:order-none @min-[760px]:w-[min(450px,46%)] @min-[760px]:overflow-y-auto @min-[760px]:border-s border-border @min-[760px]:bg-muted ${
            previewFirst ? "order-first" : ""
          }`}
        >
          {preview}
        </div>
      </div>
    </div>
  );
}
