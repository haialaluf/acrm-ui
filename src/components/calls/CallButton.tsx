import { Phone } from "lucide-react";
import { Btn } from "@/components/leads/LeadBits";
import { useTranslation } from "@/hooks/useTranslation";
import useBoundStore from "@/stores/useBoundStore";
import useCallStore from "@/stores/useCallStore";

export default function CallButton({
  contactId,
  address,
  name,
  className,
  labelled = false,
}: {
  contactId: string;
  address: string;
  name: string;
  className?: string;
  /** The main button of its row, with the word, instead of a round icon. */
  labelled?: boolean;
}) {
  const { translate: t } = useTranslation();
  const organizationId = useBoundStore((state) => state.ui.activeOrgId);
  const start = useCallStore((state) => state.start);
  const isBusy = useCallStore(
    (state) => state.phase !== "idle" && state.phase !== "ended",
  );

  const isDisabled = isBusy || !organizationId;
  const call = () =>
    void start({
      organizationId: organizationId!,
      contactId,
      address,
      name,
    });

  if (labelled) {
    return (
      <Btn
        kind="primary"
        className={className}
        disabled={isDisabled}
        onClick={call}
      >
        <Phone className="w-[16px] h-[16px]" />
        {t("Call")}
      </Btn>
    );
  }

  return (
    <button
      type="button"
      title={t("Call")}
      aria-label={t("Call")}
      disabled={isDisabled}
      onClick={call}
      className={`w-[40px] h-[40px] rounded-full inline-flex items-center justify-center shrink-0 disabled:opacity-40 ${className ?? ""}`}
    >
      <Phone className="w-[18px] h-[18px]" />
    </button>
  );
}
