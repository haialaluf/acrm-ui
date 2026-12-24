import { useEffect, useState } from "react";

const WRITE_DELAY_MS = 300;

/**
 * A search box whose text is also kept in the address. The box answers every
 * keystroke; the address follows once typing pauses, because it updates too
 * slowly to drive the box itself. `write` must keep its identity between
 * renders for the pause to be measured.
 */
export function useSearchText(value: string, write: (text: string) => void) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  const [written, setWritten] = useState(value);

  if (value !== seen) {
    setSeen(value);
    if (value !== written) {
      setText(value);
      setWritten(value);
    }
  }

  useEffect(() => {
    if (text === written) return;
    const timer = setTimeout(() => {
      setWritten(text);
      write(text);
    }, WRITE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, written, write]);

  return [text, setText] as const;
}
