import type { ReactNode } from "react";

/** Meta ids, phone numbers and template names must not be bidi-reordered. */
export default function Ltr({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span dir="ltr" className={`inline-block text-start ${className}`}>
      {children}
    </span>
  );
}
