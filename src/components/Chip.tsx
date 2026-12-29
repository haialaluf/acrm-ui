import type { ReactNode } from "react";
import { TONE, type Tone } from "./tones";

export default function Chip({
  children,
  tone = "neutral",
  dot = false,
}: {
  children: ReactNode;
  tone?: Tone;
  dot?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-[6px] rounded-full whitespace-nowrap px-[10px] py-[3px] text-[12px] font-medium ${TONE[tone].chip}`}
    >
      {dot && (
        <span
          className={`rounded-full inline-block w-[6px] h-[6px] ${TONE[tone].dot}`}
        />
      )}
      {children}
    </span>
  );
}
