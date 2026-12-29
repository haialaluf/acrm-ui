import { Search, X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
  size?: "default" | "small";
}

export default function SearchBar({
  value,
  onChange,
  placeholder,
  autoFocus,
  className,
  size = "default",
}: SearchBarProps) {
  const { translate: t } = useTranslation();
  const isSmall = size === "small";

  return (
    <div className={className ?? "px-[20px] flex"}>
      <div
        className={`flex items-center w-full bg-incoming-chat-bubble rounded-full ring-border hover:ring-1 solid:bg-background solid:ring-1 solid:ring-input focus-within:ring-2 focus-within:ring-primary/60 transition-shadow px-[12px] text-foreground ${isSmall ? "h-[32px]" : "h-[40px] md:h-[36px]"}`}
      >
        <Search className="text-muted-foreground w-[16px] h-[16px] stroke-[3px] shrink-0" />
        <input
          placeholder={placeholder ?? t("Search")}
          aria-label={placeholder ?? t("Search")}
          className={`bg-transparent border-none outline-none w-full h-full mx-[12px] text-ellipsis placeholder:text-muted-foreground ${isSmall ? "text-[14px]" : "text-[15px]"}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoFocus={autoFocus}
        />
        {value && (
          <button
            type="button"
            title={t("Clear search")}
            aria-label={t("Clear search")}
            className="shrink-0 -me-[6px] p-[6px] rounded-full text-muted-foreground hover:text-foreground hover:bg-accent"
            onClick={() => onChange("")}
          >
            <X className="w-[16px] h-[16px] stroke-[2.5px]" />
          </button>
        )}
      </div>
    </div>
  );
}
