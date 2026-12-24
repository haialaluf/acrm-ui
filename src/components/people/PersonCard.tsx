import { useEffect, useId, useState, type ReactNode } from "react";
import { useBlocker } from "@tanstack/react-router";
import {
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Phone,
  X,
} from "lucide-react";
import Avatar, { avatarHue } from "@/components/Avatar";
import CallButton from "@/components/calls/CallButton";
import ConfirmModal from "@/components/ConfirmModal";
import ContactFilesTab from "@/components/contacts/ContactFilesTab";
import { useContactForm } from "@/components/contacts/ContactForm";
import { ArchivedPatientBanner } from "@/components/contacts/PatientArchive";
import RemovedBadge from "@/components/contacts/RemovedBadge";
import { Btn, IconBtn, Label } from "@/components/leads/LeadBits";
import { OutcomeGrid } from "@/components/leads/LeadPanel";
import NextCard from "@/components/leads/NextCard";
import OutcomeForm, {
  type OutcomeIntent,
  type OutcomeSubmit,
} from "@/components/leads/OutcomeForm";
import Spinner from "@/components/Spinner";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useCanCall } from "@/queries/useCalls";
import { useContactConversations } from "@/queries/useContactConversations";
import { useContact } from "@/queries/useContacts";
import { useUpdateLeadFields, type PipelineLead } from "@/queries/useLeads";
import type { LeadFlow, LeadNext } from "@/supabase/client";
import { contactPicture } from "@/utils/ContactAddressUtils";
import { fill } from "@/utils/fill";
import {
  formatPhoneNumber,
  ltrIsolate,
  nameInitials,
} from "@/utils/FormatUtils";
import { isOpenPhase, stageOf } from "@/utils/leads";
import { columnField, fieldValue, type Person } from "@/utils/people";
import CaseSummaryTab from "@/components/therapy/CaseSummaryTab";
import BookSession from "./BookSession";
import { useOpenPatientScreen, type PatientScreen } from "./patientScreen";
import PersonDetails from "./PersonDetails";
import PersonHistory from "./PersonHistory";
import { usePersonThread } from "./personThread";
import SessionBox from "./SessionBox";
import StagePicker from "./StagePicker";
import type { PersonWork } from "./usePersonWork";

export type CardTab = "history" | "summary" | "files" | "details";

const TAB_LABELS: Record<CardTab, string> = {
  history: "History",
  summary: "Patient summary",
  files: "Files",
  details: "Details",
};

/** Escape closes the card, unless something in front of it is open. */
const OPEN_LAYERS =
  "dialog[open], .ant-dropdown:not(.ant-dropdown-hidden), .ant-popover:not(.ant-popover-hidden), .ant-select-dropdown:not(.ant-select-dropdown-hidden), .ant-picker-dropdown:not(.ant-picker-dropdown-hidden)";

/** The address says whose card is open: in the path, or beside a chat in
 *  Messages as `?contact=`. */
const personIn = ({ params, search }: { params: unknown; search: unknown }) =>
  (params as { personId?: string }).personId ??
  (search as { contact?: string }).contact;

export type CardPlace = {
  /** Counted from one. Null once the person has left the list. */
  position: number | null;
  total: number;
  previous: string | null;
  next: string | null;
};

/** The side panel around a card: closing it and moving along the list. Without
 *  `onClose` it belongs to what is open beside it, which has its own way back. */
export function CardFrame({
  place,
  onGo,
  onClose,
  isFlush = false,
  children,
}: {
  place: CardPlace | null;
  onGo?: (personId: string) => void;
  onClose?: () => void;
  /** For content that brings its own bar. */
  isFlush?: boolean;
  children: ReactNode;
}) {
  const { translate: t } = useTranslation();

  useEffect(() => {
    if (!onClose) return;
    function onKeyDown(e: KeyboardEvent) {
      const isTyping =
        e.target instanceof Element &&
        !!e.target.closest("input, textarea, [contenteditable=true]");
      if (e.key !== "Escape" || e.defaultPrevented || isTyping) return;
      if (!document.querySelector(OPEN_LAYERS)) onClose!();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <aside
      aria-label={t("Contact card")}
      className="shrink-0 flex flex-col bg-background text-foreground border-border max-lg:absolute max-lg:inset-0 max-lg:z-30 lg:w-[min(450px,46%)] lg:border-s"
    >
      <div
        className={
          onClose
            ? "flex items-center gap-[2px] h-[52px] px-[10px] shrink-0"
            : // The first thing in the card keeps its distance from the edge.
              isFlush
              ? "hidden"
              : "h-[20px] shrink-0"
        }
      >
        {onClose && (
          <IconBtn onClick={onClose} title={t("Close")} aria-label={t("Close")}>
            <X className="w-[19px] h-[19px]" />
          </IconBtn>
        )}
        <span className="grow" />
        {onClose && place && onGo && (
          <>
            {place.position && (
              <span className="text-[13px] text-muted-foreground me-[6px]">
                {fill(t, "{n} of {total}", {
                  n: place.position,
                  total: place.total,
                })}
              </span>
            )}
            <IconBtn
              title={t("Previous")}
              aria-label={t("Previous")}
              disabled={!place.previous}
              onClick={() => onGo(place.previous!)}
            >
              <ChevronLeft className="w-[19px] h-[19px] rtl:rotate-180" />
            </IconBtn>
            <IconBtn
              title={t("Next")}
              aria-label={t("Next")}
              disabled={!place.next}
              onClick={() => onGo(place.next!)}
            >
              <ChevronRight className="w-[19px] h-[19px] rtl:rotate-180" />
            </IconBtn>
          </>
        )}
      </div>
      {children}
    </aside>
  );
}

/**
 * One person: who they are, what happens next with them, and everything known.
 * Give it `key={person.id}`, so nothing typed for one is kept for another.
 */
export default function PersonCard({
  person,
  lead,
  flow,
  isTherapy,
  intent,
  onIntent,
  onPickStage,
  onStart,
  startError,
  canFollow,
  onSave,
  onSnooze,
  isSaving,
  error,
  tab,
  onTab,
  isTalking,
  screen,
  notify,
  onOpenThread,
  onMerged,
  onDeleted,
}: {
  person: Person;
  /** What the form works on: the person's lead, or a draft of their first. */
  lead: PipelineLead;
  flow: LeadFlow | null;
  isTherapy: boolean;
  /** What is being reported, while its form is open. */
  intent: OutcomeIntent | null;
  onIntent: (intent: OutcomeIntent | null) => void;
  onPickStage: (stageId: string) => void;
  /** Puts someone who has no stage in the process. */
  onStart: () => void;
  startError: string | null;
  canFollow: boolean;
  onSave: (
    submit: OutcomeSubmit,
    /** `ask` when something else typed here would be lost by moving on. */
    follow: false | "go" | "ask",
  ) => Promise<boolean>;
  onSnooze: (next: LeadNext) => void;
  isSaving: boolean;
  error: string | null;
  tab: CardTab;
  onTab: (tab: CardTab) => void;
  /** Their chat is open beside the card. */
  isTalking: boolean;
  /** What is open about a patient beside their card. */
  screen: PatientScreen | null;
  notify: PersonWork["notify"];
  onOpenThread: (threadKey: string) => void;
  onMerged: (survivorId: string) => void;
  onDeleted: () => void;
}) {
  const { translate: t } = useTranslation();
  const openScreen = useOpenPatientScreen();
  const formId = useId();
  const { hasFileStorage, terms } = useWorkspace();
  const canCall = useCanCall();
  const { contact, stage, inCare } = person;
  const name = contact.name || t("No name");

  // The form saves against the record as read on its own, not the list's copy.
  const { data: record } = useContact(person.id);
  const form = useContactForm(record, onMerged);
  const updateFields = useUpdateLeadFields();
  const [fieldEdits, setFieldEdits] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [hasReport, setHasReport] = useState(false);

  const savedFields = Object.fromEntries(
    (flow?.fields ?? []).map((f) => [f.id, fieldValue(person, f.id)]),
  );
  const changedFields = Object.entries(fieldEdits).filter(
    ([id, value]) => value.trim() !== savedFields[id],
  );
  const isDetailsDirty = form.isDirty || changedFields.length > 0;
  const hasUnsaved = isDetailsDirty || !!note.trim();
  const isDirty = hasUnsaved || (!!intent && hasReport);

  const leaving = useBlocker({
    shouldBlockFn: ({ current, next }) =>
      isDirty && personIn(current) !== personIn(next),
    enableBeforeUnload: isDirty,
    withResolver: true,
  });

  const conversations = useContactConversations(
    person.id,
    contact.addresses.map((a) => a.address),
  );
  const phone = contact.addresses.find(
    (a) => a.service === "whatsapp",
  )?.address;
  const thread = usePersonThread(isTherapy).pickThread(
    person,
    conversations.data,
  );

  async function saveDetails(event: React.FormEvent) {
    event.preventDefault();
    if (person.lead && changedFields.length) {
      try {
        await updateFields.mutateAsync({
          leadId: person.lead.leadgen_id,
          fields: Object.fromEntries(
            changedFields.map(([id, value]) => [id, value.trim() || null]),
          ),
        });
      } catch {
        return;
      }
      setFieldEdits({});
    }
    if (form.isDirty) await form.onSubmit();
  }

  function setIntent(next: OutcomeIntent | null) {
    setHasReport(false);
    onIntent(next);
  }

  const isArchived = !!contact.archived_at;
  /** Someone who is seen here, not only someone who asked about it. */
  const isPatient =
    isTherapy &&
    (inCare || !flow || !!person.sessions?.held || !!person.report);
  const isWorked = !!person.lead && !!stage && isOpenPhase(stage.phase);
  const pinned = columnField(flow);
  const pinnedValue = pinned && fieldValue(person, pinned.id);
  const attempts = lead.pipeline.attempts;
  const tabs: CardTab[] = [
    "history",
    ...(isPatient ? (["summary"] as const) : []),
    ...(hasFileStorage && (isPatient || !isTherapy)
      ? (["files"] as const)
      : []),
    "details",
  ];

  return (
    <>
      <div className="grow min-h-0 overflow-y-auto px-[20px] pb-[24px] flex flex-col gap-[18px]">
        <div className="flex items-center gap-[12px]">
          <Avatar
            src={contactPicture(contact)}
            fallback={nameInitials(contact.name || "?")}
            size={52}
            hue={contact.name ? avatarHue(contact.id) : null}
            className="bg-muted text-muted-foreground text-[18px] shrink-0"
          />
          <div className="min-w-0 grow">
            <div className="flex items-center gap-[8px] min-w-0">
              <h2 className="text-[19px] font-semibold truncate">{name}</h2>
              {contact.status === "removed" && <RemovedBadge size="md" />}
            </div>
            <div className="text-[14px] text-muted-foreground truncate">
              {phone && ltrIsolate(formatPhoneNumber(phone))}
              {person.waitingReply && (
                <span className="text-success-strong">
                  {phone && " · "}
                  {t("Waiting for a reply")}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-[8px] flex-wrap empty:hidden">
          {thread && !isTalking && (
            <Btn kind="primary" onClick={() => onOpenThread(thread)}>
              <MessageSquare className="w-[16px] h-[16px]" />
              {t("Message")}
            </Btn>
          )}
          {phone &&
            (canCall && !isTherapy ? (
              <CallButton
                contactId={contact.id}
                address={phone}
                name={contact.name || ltrIsolate(formatPhoneNumber(phone))}
                className="!w-[36px] !h-[36px] border border-border hover:bg-muted"
              />
            ) : (
              <a
                href={`tel:+${phone}`}
                title={t("Call")}
                aria-label={t("Call")}
                className="w-[36px] h-[36px] rounded-full inline-flex items-center justify-center border border-border hover:bg-muted"
              >
                <Phone className="w-[17px] h-[17px]" />
              </a>
            ))}
          {flow && !contact.archived_at && (
            <StagePicker
              flow={flow}
              stage={stage ?? stageOf(flow, person.tab)}
              onPick={onPickStage}
            />
          )}
          {isTherapy && !isPatient && isWorked && !isArchived && (
            <BookSession contact={contact} onDone={(text) => notify(text)} />
          )}
        </div>

        {contact.archived_at && (
          <div className="-mx-[20px]">
            <ArchivedPatientBanner
              contactId={contact.id}
              name={contact.name || terms.person}
              onDeleted={onDeleted}
            />
          </div>
        )}

        {isPatient && !isArchived && (
          <SessionBox person={person} screen={screen} notify={notify} />
        )}

        {flow && !stage && !inCare && !intent && !contact.archived_at && (
          <div className="rounded-2xl bg-muted px-[16px] py-[12px]">
            <div className="flex items-center justify-between gap-[12px] flex-wrap">
              <span className="text-[14px]">
                {isTherapy
                  ? t("Not in treatment")
                  : t("Not in the sales process")}
              </span>
              <div className="flex flex-wrap gap-[8px]">
                {isTherapy && !isPatient && (
                  <BookSession
                    contact={contact}
                    onDone={(text) => notify(text)}
                  />
                )}
                <Btn className="bg-background" onClick={onStart}>
                  {isTherapy ? t("Open an inquiry") : t("Add to the process")}
                </Btn>
              </div>
            </div>
            {isTherapy && !isPatient && (
              <div className="mt-[6px] text-[13px] text-muted-foreground">
                {t("Booking a session puts them in treatment.")}
              </div>
            )}
            {startError && (
              <div className="mt-[8px] text-[13px] text-destructive">
                {startError}
              </div>
            )}
          </div>
        )}

        {flow && isWorked && !intent && (
          <>
            <NextCard lead={lead} onSnooze={onSnooze}>
              {(pinnedValue || attempts > 0) && (
                <div className="mt-[8px] ps-[50px] text-[13px] text-muted-foreground">
                  {[
                    pinnedValue && `${pinned.label}: ${pinnedValue}`,
                    attempts === 1 && t("One attempt without an answer"),
                    attempts > 1 &&
                      fill(t, "{n} attempts without an answer", {
                        n: attempts,
                      }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              )}
            </NextCard>
            {flow.outcomes.length > 0 && (
              <div>
                <Label>{t("What happened?")}</Label>
                <OutcomeGrid flow={flow} onPick={setIntent} compact />
              </div>
            )}
          </>
        )}

        {flow && intent && (
          <div onChange={() => setHasReport(true)}>
            <OutcomeForm
              key={intent.outcome?.id ?? intent.toStage}
              flow={flow}
              lead={lead}
              intent={intent}
              queueMode={false}
              canFollow={canFollow}
              canMessage={contact.status !== "removed"}
              saving={isSaving}
              error={error}
              onCancel={() => setIntent(null)}
              onSwitch={setIntent}
              onSave={(submit, follow) =>
                void onSave(submit, follow && (hasUnsaved ? "ask" : "go")).then(
                  (isSaved) => isSaved && setHasReport(false),
                )
              }
            />
          </div>
        )}

        <div>
          <div
            role="tablist"
            className="sticky top-0 z-10 bg-background flex gap-[20px] border-b border-border mb-[16px]"
          >
            {tabs.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`text-[14px] py-[10px] border-b-2 -mb-px ${
                  tab === key
                    ? "text-primary border-primary"
                    : "text-muted-foreground border-transparent"
                }`}
                onClick={() => onTab(key)}
              >
                {t(TAB_LABELS[key])}
              </button>
            ))}
          </div>

          {(tab === "history" || !tabs.includes(tab)) && (
            <PersonHistory
              person={person}
              flow={flow}
              isTherapy={isTherapy}
              draft={note}
              onDraft={setNote}
            />
          )}
          {tab === "summary" && tabs.includes(tab) && record && (
            <div className="-mx-[20px] -mt-[16px]">
              <CaseSummaryTab
                contact={record}
                onOpenSource={({ kind, id }) => {
                  if (kind === "report") {
                    openScreen(person.id, { kind: "report", reportId: id });
                  } else onTab(kind === "note" ? "history" : "files");
                }}
              />
            </div>
          )}
          {tab === "files" && tabs.includes(tab) && record && (
            <div className="-mx-[20px]">
              <ContactFilesTab contact={record} />
            </div>
          )}
          {/* Kept mounted so switching tabs does not drop what was typed. */}
          <div className={tab === "details" ? "" : "hidden"}>
            {record ? (
              <PersonDetails
                person={person}
                flow={flow}
                isTherapy={isTherapy}
                formId={formId}
                form={form}
                fields={{ ...savedFields, ...fieldEdits }}
                onField={(id, value) =>
                  setFieldEdits((edits) => ({ ...edits, [id]: value }))
                }
                onSubmit={(event) => void saveDetails(event)}
                conversations={conversations.data}
                onOpenThread={onOpenThread}
                onDeleted={onDeleted}
              />
            ) : (
              <div className="flex justify-center py-[24px]">
                <Spinner size={24} />
              </div>
            )}
          </div>
        </div>
      </div>

      {isDetailsDirty && tab === "details" && (
        <div className="shrink-0 flex items-center gap-[8px] px-[20px] py-[12px] border-t border-border">
          <Btn
            kind="primary"
            type="submit"
            form={formId}
            disabled={!form.isValid || form.isSaving || updateFields.isPending}
          >
            {t("Update")}
          </Btn>
          <Btn
            kind="ghost"
            onClick={() => {
              form.reset();
              setFieldEdits({});
            }}
          >
            {t("Cancel")}
          </Btn>
          {updateFields.error && (
            <span className="text-[13px] text-destructive">
              {t("Could not save the contact. Please try again.")}
            </span>
          )}
        </div>
      )}

      <ConfirmModal
        open={leaving.status === "blocked"}
        title={t("Discard unsaved changes?")}
        body={fill(t, "What you wrote for {name} is not saved yet.", { name })}
        confirmLabel={t("Discard changes")}
        onConfirm={() => leaving.proceed?.()}
        onCancel={() => leaving.reset?.()}
      />
    </>
  );
}
