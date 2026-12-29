import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";

const MAX_LENGTH = 40;

/** Types an option that is not listed yet, the way a new tag is. */
export default function NewOptionInput({
  placeholder,
  onAdd,
  onLeave,
  className = "",
}: {
  placeholder: string;
  onAdd: (option: string) => void;
  /** Closes the input, keeping what was typed. Without it, only Enter or the
   *  button adds. */
  onLeave?: () => void;
  className?: string;
}) {
  const { translate: t } = useTranslation();
  const [text, setText] = useState("");
  const typed = text.trim();
  const add = () => {
    if (!typed) return;
    onAdd(typed);
    setText("");
  };

  return (
    <div className={`flex items-center gap-[6px] h-[32px] ${className}`}>
      <Plus className="w-[13px] h-[13px] shrink-0 text-muted-foreground" />
      <input
        autoFocus={!!onLeave}
        value={text}
        maxLength={MAX_LENGTH}
        enterKeyHint="done"
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add();
            onLeave?.();
          }
          if (e.key === "Escape" && onLeave) {
            e.stopPropagation();
            onLeave();
          }
        }}
        onBlur={
          onLeave &&
          (() => {
            add();
            onLeave();
          })
        }
        className="grow w-full min-w-0 bg-transparent outline-none text-[14px]"
      />
      {typed && (
        <button
          type="button"
          title={t("Add")}
          aria-label={`${t("Add")}: ${typed}`}
          onClick={add}
          className="shrink-0 rounded-full p-[4px] text-primary hover:bg-muted"
        >
          <Check className="w-[15px] h-[15px]" />
        </button>
      )}
    </div>
  );
}
