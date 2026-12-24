import useBoundStore from "@/stores/useBoundStore";
import SearchBar from "@/components/SearchBar";

export default function ChatSearch() {
  const searchPattern = useBoundStore((state) => state.ui.searchPattern);
  const setSearchPattern = useBoundStore((state) => state.ui.setSearchPattern);

  return (
    <SearchBar
      className="px-[20px] pt-[12px] flex"
      value={searchPattern}
      onChange={setSearchPattern}
    />
  );
}
