import { useCallback, useRef, useState } from "react";
import { Grip } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useVoiceLine } from "@/queries/useCalls";
import Keypad from "./Keypad";

/** Opens the keypad; absent when calling isn't turned on. */
export default function KeypadButton() {
  const { translate: t } = useTranslation();
  const line = useVoiceLine();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  if (!line) return null;

  return (
    <>
      <button
        ref={button}
        type="button"
        className={`w-[36px] h-[36px] rounded-[10px] flex items-center justify-center border border-border text-tonal-foreground hover:bg-accent${
          open ? " bg-accent" : ""
        }`}
        title={t("Keypad")}
        aria-label={t("Keypad")}
        aria-expanded={open}
        onClick={() => setOpen((on) => !on)}
      >
        <Grip className="w-[17px] h-[17px]" />
      </button>
      {open && (
        <Keypad callerId={line.caller_id} anchor={button} onClose={close} />
      )}
    </>
  );
}
