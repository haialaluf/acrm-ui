import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { renderBlocks } from "./renderWhatsAppText";

// Must match the `.wa-body` line-height.
const LINE_PX = 20;

interface Clamp {
  /** Height of the visible lines. */
  height: number;
  /** Where "… Read more" starts, from the edge the last visible line's text
      starts at, and which direction that line runs. */
  offset: number;
  rtl: boolean;
}

/** Find where the text is cut: the bottom of visual line `maxLines`, and the
    last word on it that still leaves room for the "… Read more" label. */
function measure(
  body: HTMLElement,
  label: HTMLElement,
  maxLines: number,
): Clamp | null {
  const box = body.getBoundingClientRect();
  const rows = body.querySelectorAll<HTMLElement>(
    ".wa-line, li, .wa-quote > div",
  );

  let remaining = maxLines;
  let last: { row: HTMLElement; top: number } | null = null;
  let overflows = false;
  for (const row of rows) {
    if (remaining === 0) {
      overflows = true;
      break;
    }
    const rect = row.getBoundingClientRect();
    const count = Math.max(1, Math.round(rect.height / LINE_PX));
    const used = Math.min(count, remaining);
    last = { row, top: rect.top + (used - 1) * LINE_PX };
    remaining -= used;
    if (count > used) {
      overflows = true;
      break;
    }
  }
  if (!overflows || !last) return null;

  const { row, top } = last;
  const rtl = row.matches(":dir(rtl)");
  const room = box.width - label.offsetWidth;

  let offset = 0;
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    for (const word of (node.textContent ?? "").matchAll(/\S+/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      for (const rect of range.getClientRects()) {
        const middle = rect.top + rect.height / 2;
        if (middle < top || middle > top + LINE_PX) continue;
        const end = rtl ? box.right - rect.left : rect.right - box.left;
        // A word too long to fit is cut mid-way rather than dropped when it is
        // all there is on the line (e.g. a URL).
        if (end <= room) offset = Math.max(offset, end);
        else if (offset === 0) offset = room;
      }
    }
  }

  return { height: top + LINE_PX - box.top, offset, rtl };
}

/** Message body, cut after `maxLines` with an inline "… Read more" the way the
    WhatsApp client does it. */
export default function ReadMoreText({
  text,
  vars,
  maxLines,
  onCollapsible,
}: {
  text: string;
  vars: string[];
  maxLines: number;
  /** Reports whether the text is long enough to be cut (stable callback). */
  onCollapsible?: (collapsible: boolean) => void;
}) {
  const { translate: t } = useTranslation();
  const bodyRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clamp, setClamp] = useState<Clamp | null>(null);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    const label = labelRef.current;
    if (!body || !label) return;

    const update = () => {
      // Hidden by CSS (the other breakpoint's preview): nothing to measure.
      if (body.offsetWidth === 0) return;
      const next = measure(body, label, maxLines);
      onCollapsible?.(next !== null);
      setClamp((prev) =>
        prev?.height === next?.height &&
        prev?.offset === next?.offset &&
        prev?.rtl === next?.rtl
          ? prev
          : next,
      );
    };
    update();
    // The bubble narrows once its image/video reports a size, re-wrapping the
    // text after the first measurement.
    const observer = new ResizeObserver(update);
    observer.observe(body);
    return () => observer.disconnect();
  }, [text, vars, maxLines, onCollapsible, t]);

  const collapsed = clamp && !expanded;

  return (
    <div className="wa-textwrap">
      <div
        ref={bodyRef}
        className="wa-body"
        style={collapsed ? { maxHeight: clamp.height } : undefined}
      >
        {renderBlocks(text, vars)}
      </div>
      {/* Always mounted so its width can be measured. */}
      <button
        type="button"
        className="wa-readmore"
        dir={clamp?.rtl ? "rtl" : "ltr"}
        style={
          collapsed
            ? {
                top: clamp.height - LINE_PX,
                [clamp.rtl ? "right" : "left"]: clamp.offset,
                // Covers the rest of the line it cuts.
                width: `calc(100% - ${clamp.offset}px)`,
              }
            : { visibility: "hidden" }
        }
        onClick={() => setExpanded(true)}
      >
        <span ref={labelRef}>
          <span className="wa-ellipsis">… </span>
          {t("Read more")}
        </span>
      </button>
    </div>
  );
}
