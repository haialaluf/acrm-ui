import dayjs from "dayjs";
import { Phone } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import Spinner from "@/components/Spinner";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgents } from "@/queries/useAgents";
import { useRecentCalls } from "@/queries/useCalls";
import useCallStore from "@/stores/useCallStore";
import { CALL_STATUS_LABELS, formatCallDuration } from "@/utils/calls";
import { formatPhoneNumber, ltrIsolate } from "@/utils/FormatUtils";

const MISSED = ["busy", "no_answer", "failed", "canceled"];

type RecentCall = NonNullable<
  ReturnType<typeof useRecentCalls>["data"]
>[number];

/** The contact's address behind the number called: some contacts hide their
 *  phone number behind an id. Missing once the number leaves the contact. */
function addressOf(call: RecentCall) {
  const digits = call.to_number.replace(/\D/g, "");
  return call.contact?.addresses.find(({ address, service, extra }) => {
    const phone = (extra as { phone_number?: unknown } | null)?.phone_number;
    return (
      service === "whatsapp" &&
      (address === digits ||
        (typeof phone === "string" && phone.replace(/\D/g, "") === digits))
    );
  })?.address;
}

export default function RecentCalls({ onClose }: { onClose: () => void }) {
  const { translate: t, currentLanguage } = useTranslation();
  const navigate = useNavigate();
  const { data: calls, isPending, isError } = useRecentCalls();
  const { data: agents } = useCurrentAgents();
  const start = useCallStore((state) => state.start);
  const isBusy = useCallStore(
    (state) => state.phase !== "idle" && state.phase !== "ended",
  );

  if (!calls?.length) {
    return (
      <div className="h-full flex items-center justify-center text-[14px] text-muted-foreground">
        {isPending ? (
          <Spinner size={24} />
        ) : isError ? (
          t("The calls could not be loaded. Please try again.")
        ) : (
          t("No calls yet")
        )}
      </div>
    );
  }

  const when = (createdAt: string) => {
    const time = dayjs(createdAt).locale(currentLanguage);
    const day = time.isSame(dayjs(), "day")
      ? t("Today")
      : time.isSame(dayjs().subtract(1, "day"), "day")
        ? t("Yesterday")
        : time.format("D MMM");
    return `${day} ${time.format("HH:mm")}`;
  };

  return (
    <ul className="m-0 p-0 list-none">
      {calls.map((call) => {
        const name =
          call.contact?.name || ltrIsolate(formatPhoneNumber(call.to_number));
        const address = addressOf(call);
        const isMissed = MISSED.includes(call.status);
        const result =
          !isMissed && call.duration_seconds != null
            ? formatCallDuration(call.duration_seconds)
            : t(CALL_STATUS_LABELS[call.status] ?? "Call");
        const caller = agents?.find((agent) => agent.id === call.agent_id);

        return (
          <li
            key={call.id}
            className="flex items-center gap-[12px] py-[9px] border-b border-border last:border-b-0"
          >
            <button
              type="button"
              className="grow min-w-0 text-start"
              onClick={() => {
                onClose();
                void navigate({
                  to: "/contacts/$contactId",
                  params: { contactId: call.contact_id },
                  search: { tab: "activity" },
                });
              }}
            >
              <div className="text-[16px] font-medium truncate">{name}</div>
              <div className="text-[13px] text-muted-foreground mt-[2px]">
                {when(call.created_at)}
                {" · "}
                <span className={isMissed ? "text-destructive" : undefined}>
                  {result}
                </span>
                {caller && ` · ${caller.name}`}
              </div>
            </button>
            {address && (
              <button
                type="button"
                title={t("Call again")}
                aria-label={`${t("Call again")}: ${name}`}
                disabled={isBusy}
                onClick={() => {
                  void start({
                    organizationId: call.organization_id,
                    contactId: call.contact_id,
                    address,
                    name,
                  });
                  onClose();
                }}
                className="w-[44px] h-[44px] rounded-full inline-flex items-center justify-center shrink-0 bg-accent text-tonal-foreground disabled:opacity-40"
              >
                <Phone className="w-[18px] h-[18px]" />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
