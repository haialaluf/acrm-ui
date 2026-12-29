import { AlertCircle } from "lucide-react";

export type Missing = {
  text: string;
  /** Leads to where it can be filled in. */
  onGo?: () => void;
};

/** What still has to be filled in before saving or sending. */
export default function MissingList({
  items,
  className = "",
}: {
  items: Missing[];
  className?: string;
}) {
  if (!items.length) return null;

  return (
    <ul
      className={`flex flex-col gap-[6px] text-[13px] text-destructive-strong ${className}`}
    >
      {items.map(({ text, onGo }) => (
        <li key={text} className="flex items-start gap-[7px]">
          <AlertCircle className="w-[14px] h-[14px] mt-[3px] shrink-0" />
          {onGo ? (
            <button
              type="button"
              onClick={onGo}
              className="text-start underline underline-offset-2"
            >
              {text}
            </button>
          ) : (
            <span>{text}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
