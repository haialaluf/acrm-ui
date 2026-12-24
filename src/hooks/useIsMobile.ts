import { useMediaQuery } from "./useMediaQuery";

/** Mirrors Tailwind's `md` breakpoint, so JS and `md:` classes switch together. */
export const useIsMobile = () => useMediaQuery("(max-width: 767px)");
