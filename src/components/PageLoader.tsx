import Spinner from "@/components/Spinner";

/** Fills whatever is still loading. Shows only once the wait is long enough to
 *  notice: a spinner that flashes by reads as a jump. */
export default function PageLoader() {
  return (
    <div className="flex-1 h-full min-h-0 flex items-center justify-center appear-late">
      <Spinner size={32} className="text-primary" />
    </div>
  );
}
