import { useCallback, useState } from "react";
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { Phone } from "lucide-react";
import RecipientsStep from "@/components/bulkSend/RecipientsStep";
import type { Recipient, Stage } from "@/components/bulkSend/types";
import WizardHeader, {
  type WizardPlace,
} from "@/components/bulkSend/WizardHeader";
import HeaderButton from "@/components/HeaderButton";
import PageLoader from "@/components/PageLoader";
import StatusBadge from "@/components/StatusBadge";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useAgentCallNotes,
  useAgentCallSettings,
  useStartAgentCalls,
  useVoiceAgent,
} from "@/queries/useAgentCalls";
import { useContacts } from "@/queries/useContacts";
import type { ListedContact } from "@/supabase/client";
import { agentCallBatchKey, callableAddresses } from "@/utils/agentCalls";
import { fill } from "@/utils/fill";
import { formatPhoneNumber, ltrIsolate } from "@/utils/FormatUtils";

/** Ringing, talking and the gap before the next call. */
const MINUTES_PER_CALL = 2;

const recipientsOf = (contact: ListedContact): Recipient[] =>
  callableAddresses(contact).map(({ address, status }) => ({
    contact,
    address,
    status,
  }));

/** Calls by the voice agent, in two steps: who, and a last look. */
export default function CallWizard() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const router = useRouter();
  const { state } = useLocation();
  const [chosenIds] = useState(state.contactIds ?? null);
  const [stage, setStage] = useState<Stage>("recipients");
  // Until something is ticked by hand: everyone the page was opened with.
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const { data: contacts } = useContacts();
  const { data: notes } = useAgentCallNotes();
  const agent = useVoiceAgent();
  const settings = useAgentCallSettings();
  const atOnce = settings?.simultaneous_calls;
  const start = useStartAgentCalls();

  const noteOf = useCallback(
    ({ contact }: Recipient) => {
      const note = notes?.get(contact.id);
      if (note === "do_not_call" || contact.status === "removed") {
        return (
          <StatusBadge label={t("Asked not to be called")} tone="destructive" />
        );
      }
      return note ? (
        <StatusBadge label={t("Already has a callback")} tone="warning" />
      ) : null;
    },
    [notes, t],
  );

  if (!contacts || !agent) return <PageLoader />;

  const chosen = new Set(chosenIds);
  const selected =
    picked ??
    new Set(
      contacts
        .filter((contact) => chosen.has(contact.id))
        .flatMap(
          (contact) => callableAddresses(contact).slice(0, 1)[0]?.address ?? [],
        ),
    );
  const recipients = contacts
    .flatMap(recipientsOf)
    .filter((recipient) => selected.has(recipient.address));
  const count = recipients.length;

  const place: WizardPlace = {
    title: fill(t, "Call with {name}", { name: agent.name }),
    stage,
    steps: [
      { id: "recipients", label: t("Recipients") },
      { id: "review", label: t("Summary") },
    ],
    onStep: setStage,
    onBack: () =>
      stage === "review"
        ? setStage("recipients")
        : chosenIds
          ? router.history.back()
          : void navigate({ to: "/contacts" }),
  };

  if (stage === "recipients") {
    return (
      <RecipientsStep
        place={place}
        channel="whatsapp"
        selectedIds={selected}
        setSelectedIds={setPicked}
        firstIds={chosenIds}
        onNext={() => setStage("review")}
        dailyLimit={null}
        recipientsOf={recipientsOf}
        noteOf={noteOf}
      />
    );
  }

  const begin = () =>
    start.mutate(
      recipients.map(({ contact, address }) => ({
        contact_id: contact.id,
        address,
      })),
      {
        onSuccess: (batchId) =>
          void navigate({
            to: "/broadcasts/$batchKey",
            params: { batchKey: agentCallBatchKey(batchId) },
            replace: true,
          }),
      },
    );

  const details: [string, string | null][] = [
    [
      t("Number they see"),
      ltrIsolate(formatPhoneNumber(agent.caller_id.slice(1))),
    ],
    [
      t("At the same time"),
      atOnce
        ? fill(t, "{n} calls. When one ends, the next starts.", { n: atOnce })
        : null,
    ],
    [
      t("Takes about"),
      atOnce
        ? fill(t, "{n} minutes", {
            n: Math.ceil(count / atOnce) * MINUTES_PER_CALL,
          })
        : null,
    ],
    [
      t("Calling hours"),
      settings
        ? fill(t, "Sunday to Thursday, {from} to {until}, Israel time", {
            from: settings.calling_from,
            until: settings.calling_until,
          })
        : null,
    ],
  ];

  return (
    <>
      <WizardHeader
        {...place}
        action={
          <HeaderButton
            icon={Phone}
            label={
              count === 1
                ? t("Start calling one person")
                : fill(t, "Start calling {n} people", { n: count })
            }
            onClick={begin}
            loading={start.isPending}
            invalid={!count || settings?.is_calling_time === false}
          />
        }
      />
      <div className="page-column grow min-h-0 overflow-y-auto px-[20px] py-[24px]">
        <h2 className="text-[18px] font-semibold">
          {count === 1
            ? fill(t, "{name} will call one person", { name: agent.name })
            : fill(t, "{name} will call {n} people", {
                name: agent.name,
                n: count,
              })}
        </h2>
        <p className="mt-[4px] mb-[16px] text-[14px] text-muted-foreground">
          {t("Nothing starts until you press Start calling.")}
        </p>
        {settings?.is_calling_time === false && (
          <p className="mb-[16px] text-[14px] text-destructive">
            {t("Calls can only start during the calling hours")}
          </p>
        )}
        {start.error && (
          <p role="alert" className="mb-[16px] text-[14px] text-destructive">
            {t(start.error.message)}
          </p>
        )}
        <dl>
          {details.map(
            ([label, value]) =>
              value && (
                <div
                  key={label}
                  className="flex gap-[12px] py-[11px] border-t border-border text-[14px]"
                >
                  <dt className="w-[150px] shrink-0 text-muted-foreground">
                    {label}
                  </dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ),
          )}
        </dl>
      </div>
    </>
  );
}
