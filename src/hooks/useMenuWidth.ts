import { useMediaQuery } from "@/hooks/useMediaQuery";
import useBoundStore from "@/stores/useBoundStore";

const WIDE = 216;
const COMPACT = 80;

export function useMenuWidth() {
  const collapsed = useBoundStore((state) => state.ui.menuCollapsed);
  const isNarrow = useMediaQuery("(max-width: 1279px)");
  const isCompact = collapsed ?? isNarrow;

  return { isCompact, width: isCompact ? COMPACT : WIDE };
}
