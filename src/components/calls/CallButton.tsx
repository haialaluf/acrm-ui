import { Phone } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import useBoundStore from "@/stores/useBoundStore";
import useCallStore from "@/stores/useCallStore";

export default function CallButton({
  contactId,
  address,
  name,
  className,
}: {
  contactId: string;
  address: string;
  name: string;
  className: string;
}) {
  const { translate: t } = useTranslation();
  const organizationId = useBoundStore((state) => state.ui.activeOrgId);
  const start = useCallStore((state) => state.start);
  const isBusy = useCallStore(
    (state) => state.phase !== "idle" && state.phase !== "ended",
  );

  return (
    <button
      type="button"
      title={t("Call")}
      aria-label={t("Call")}
      disabled={isBusy || !organizationId}
      onClick={() =>
        void start({
          organizationId: organizationId!,
          contactId,
          address,
          name,
        })
      }
      className={`w-[40px] h-[40px] rounded-full inline-flex items-center justify-center shrink-0 disabled:opacity-40 ${className}`}
    >
      <Phone className="w-[18px] h-[18px]" />
    </button>
  );
}
