import type { ReactNode } from "react";

const LAYOUTS = {
  even: {
    row: "@min-[760px]:flex-row @min-[760px]:overflow-hidden",
    form: "@min-[760px]:grow @min-[760px]:min-w-0 @min-[760px]:overflow-y-auto px-[10px]",
    column: "page-column",
    preview:
      "@min-[760px]:order-none @min-[760px]:w-[min(450px,46%)] @min-[760px]:overflow-y-auto @min-[760px]:border-s @min-[760px]:bg-muted",
  },
  wideForm: {
    row: "@min-[1000px]:flex-row @min-[1000px]:overflow-hidden",
    form: "@min-[1000px]:grow @min-[1000px]:min-w-0 @min-[1000px]:overflow-y-auto px-[20px]",
    column: "w-full max-w-[910px] mx-auto",
    preview:
      "@min-[1000px]:order-none @min-[1000px]:w-[372px] @min-[1000px]:overflow-y-auto @min-[1000px]:border-s @min-[1000px]:bg-muted",
  },
};

/** A form with what comes out of it beside it, or in one line with it where
 *  there is no room. */
export default function WithPreview({
  preview,
  previewFirst = false,
  layout = "even",
  children,
}: {
  preview: ReactNode;
  /** Above the form rather than under it, where they share a line. */
  previewFirst?: boolean;
  /** `wideForm` is for a form with columns of its own. */
  layout?: keyof typeof LAYOUTS;
  children: ReactNode;
}) {
  const classes = LAYOUTS[layout];

  return (
    <div className="@container grow min-h-0">
      <div
        className={`section-body h-full flex flex-col overflow-y-auto ${classes.row}`}
      >
        <div
          className={`${classes.form} [scrollbar-gutter:stable] pt-[20px] pb-[24px]`}
        >
          <div className={classes.column}>{children}</div>
        </div>
        <div
          className={`shrink-0 border-border ${classes.preview} ${
            previewFirst ? "order-first" : ""
          }`}
        >
          {preview}
        </div>
      </div>
    </div>
  );
}
