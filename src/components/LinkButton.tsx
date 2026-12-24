import { Link } from "@tanstack/react-router";
import { type ReactNode } from "react";

interface LinkButtonProps {
  to: string;
  title: string;
  children: ReactNode;
  className?: string;
}

export function LinkButton({
  to,
  title,
  children,
  className = "",
}: LinkButtonProps) {
  return (
    <Link to={to} title={title}>
      <div
        className={`p-[8px] rounded-full text-muted-foreground hover:bg-muted ${className}`}
      >
        {children}
      </div>
    </Link>
  );
}
