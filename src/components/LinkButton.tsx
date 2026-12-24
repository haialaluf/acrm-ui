import { Link } from "@tanstack/react-router";
import { type ReactNode } from "react";

interface LinkButtonProps {
  to: string;
  title: string;
  children: ReactNode;
  isActive?: boolean;
  className?: string; // For margin tops etc
  /** Work waiting in the section. */
  count?: number;
  /** Leaves the open chat behind, where it would cover the section. */
  closesChat?: boolean;
}

export function LinkButton({
  to,
  title,
  children,
  isActive,
  className = "",
  count = 0,
  closesChat = false,
}: LinkButtonProps) {
  // Match the design's nav rail: inactive icons read muted, the active one is
  // tinted with the primary (green) colour and a soft primary background pill.
  const stateClasses = isActive
    ? "bg-primary/10 text-primary hover:bg-primary/20"
    : "text-muted-foreground hover:bg-muted";

  return (
    <Link
      to={to}
      hash={closesChat ? "" : (prevHash: string | undefined) => prevHash!}
      title={title}
    >
      <div
        className={`relative p-[8px] rounded-full ${stateClasses} ${className}`}
      >
        {children}
        {count > 0 && (
          <span
            dir="ltr"
            className="absolute -top-[5px] -end-[7px] min-w-[19px] px-[5px] rounded-full bg-primary text-primary-foreground text-[12px] leading-[19px] font-semibold text-center"
          >
            {count > 99 ? "99+" : count}
          </span>
        )}
      </div>
    </Link>
  );
}
