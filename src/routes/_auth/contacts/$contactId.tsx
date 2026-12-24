import { useEffect, useMemo, useState } from "react";
import {
  createFileRoute,
  useLocation,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import { useScrollEdgeFade } from "@/hooks/useScrollEdgeFade";
import { useContact, useDeleteContact } from "@/queries/useContacts";
import SectionBody from "@/components/SectionBody";
import SectionFooter from "@/components/SectionFooter";
import Button from "@/components/Button";
import {
  ArchivedPatientBanner,
  ArchivePatientButton,
  ExportPatientButton,
} from "@/components/contacts/PatientArchive";
import { MessageSquare, Sparkles } from "lucide-react";
import type { InstagramContactAddressExtra } from "@/supabase/client";
import {
  formatPhoneNumber,
  ltrIsolate,
  nameInitials,
} from "@/utils/FormatUtils";
import Avatar from "@/components/Avatar";
import CallButton from "@/components/calls/CallButton";
import ContactEmailThreads from "@/components/contacts/ContactEmailThreads";
import ContactForm, { useContactForm } from "@/components/contacts/ContactForm";
import ContactActivityTab from "@/components/contacts/ContactActivityTab";
import ContactLeadTab from "@/components/contacts/ContactLeadTab";
import ContactNotesTab from "@/components/contacts/ContactNotesTab";
import CaseSummaryTab from "@/components/therapy/CaseSummaryTab";
import RemovedBadge from "@/components/contacts/RemovedBadge";
import ContactSessionsTab from "@/components/contacts/ContactSessionsTab";
import ContactFilesTab from "@/components/contacts/ContactFilesTab";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useContactConversations } from "@/queries/useContactConversations";
import { useCanCall } from "@/queries/useCalls";
import { useCaseSummary } from "@/queries/useCaseSummary";
import { threadKey } from "@/utils/ConversationUtils";

type Tab =
  | "details"
  | "summary"
  | "sessions"
  | "notes"
  | "files"
  | "activity"
  | "lead";

const COMPANY_TABS: Tab[] = ["details", "notes", "activity", "lead"];
const THERAPY_TABS: Tab[] = [
  "details",
  "summary",
  "sessions",
  "notes",
  "files",
];

const TAB_LABELS: Record<Tab, string> = {
  details: "Details",
  summary: "Patient summary",
  sessions: "Sessions",
  notes: "Notes",
  files: "Files",
  activity: "Activity",
  lead: "Lead",
};
export const Route = createFileRoute("/_auth/contacts/$contactId")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: Tab; ai?: boolean } => ({
    ...(typeof search.tab === "string" && search.tab in TAB_LABELS
      ? { tab: search.tab as Tab }
      : {}),
    ...(search.ai === true || search.ai === "true" ? { ai: true } : {}),
  }),
  component: ContactDetail,
});

function ContactDetail() {
  const { translate: t } = useTranslation();
  const { isTherapy, terms, hasFileStorage } = useWorkspace();
  const navigate = useNavigate();
  const router = useRouter();
  const { contactId } = Route.useParams();
  const { data: contact } = useContact(contactId);
  const deleteContact = useDeleteContact();
  const form = useContactForm(contact, (survivorId) => {
    void navigate({
      to: `/contacts/${survivorId}`,
      hash: (prevHash: string | undefined) => prevHash!,
      replace: true,
    });
  });
  const search = Route.useSearch();
  const location = useLocation();
  const [tab, setTab] = useState<Tab>(search.tab ?? "details");
  const tabsFade = useScrollEdgeFade<HTMLDivElement>();
  useEffect(() => {
    if (search.tab) setTab(search.tab);
  }, [search.tab]);
  const canCall = useCanCall();

  const conversations = useContactConversations(
    contactId,
    useMemo(() => contact?.addresses.map((a) => a.address) ?? [], [contact]),
  );

  // Loaded with the page so a cold patient-data start is over by the time the
  // Summary tab is opened.
  useCaseSummary(contactId, isTherapy);

  // Instagram profile details (avatar, @username) are read live from the
  // linked address, which the webhook keeps fresh - they are not copied onto
  // the contact record.
  const igExtra = contact?.addresses.find((a) => a.service === "instagram")
    ?.extra as InstagramContactAddressExtra | null | undefined;
  const phone = contact?.addresses.find(
    (a) => a.service === "whatsapp",
  )?.address;

  const hasFooter = tab === "details" || !isTherapy;

  function openConversation() {
    const conversation = conversations.data?.[0];
    if (!conversation) return;
    if (isTherapy) {
      void navigate({
        to: "/contacts/$contactId",
        params: { contactId },
        search: (prev) => ({ ...prev, ai: undefined }),
        hash: threadKey(conversation),
      });
      return;
    }
    void navigate({ to: "/conversations", hash: threadKey(conversation) });
  }

  function openAskAi() {
    void navigate({
      to: "/contacts/$contactId",
      params: { contactId },
      search: (prev) => ({ ...prev, ai: true }),
      hash: "",
      replace: true,
    });
  }

  return (
    contact && (
      <>
        <SectionHeader
          title={terms.person}
          // The contact page is opened both from the contacts list and from a
          // chat's header, so the depth-based `to=".."` back link is wrong half
          // the time - it always lands on /contacts. Step back through history
          // instead, falling back to the list on a direct/deep-link entry.
          onBack={() => {
            if (router.history.canGoBack()) {
              router.history.back();
            } else {
              void navigate({ to: "..", hash: (prevHash) => prevHash! });
            }
          }}
          onDelete={
            isTherapy
              ? undefined
              : () => {
                  deleteContact.mutate(contactId, {
                    onSuccess: () =>
                      navigate({ to: "..", hash: (prevHash) => prevHash! }),
                  });
                }
          }
          deleteLoading={deleteContact.isPending}
          action={
            isTherapy ? (
              <div className="flex items-center gap-[4px]">
                {conversations.data?.length ? (
                  <button
                    type="button"
                    className={
                      "h-[36px] px-[12px] rounded-full flex items-center gap-[6px] shrink-0 text-[14px] font-medium " +
                      (location.hash && !search.ai
                        ? "bg-primary text-primary-foreground"
                        : "bg-accent text-accent-foreground")
                    }
                    title={t("Open conversation")}
                    onClick={openConversation}
                  >
                    <MessageSquare className="w-[16px] h-[16px]" />
                    {t("Message")}
                  </button>
                ) : null}
                <ExportPatientButton contactId={contactId} />
                {!contact.archived_at && (
                  <ArchivePatientButton contactId={contactId} />
                )}
              </div>
            ) : undefined
          }
        />

        {isTherapy && contact.archived_at && (
          <ArchivedPatientBanner
            contactId={contactId}
            name={contact.name || terms.person}
            onDeleted={() =>
              navigate({ to: "..", hash: (prevHash) => prevHash! })
            }
          />
        )}

        {/* Identity + tabs. Sticky above the panel's scroll so the name and the
            tab you are on stay visible however long the tab's content runs. */}
        <div className="bg-background border-b border-border px-[20px] pt-[14px] shrink-0 flex flex-col gap-[14px]">
          <div className="flex items-center gap-[12px]">
            <Avatar
              src={igExtra?.profile_picture_url}
              fallback={nameInitials(contact.name || igExtra?.username || "?")}
              size={52}
              className="bg-accent text-accent-foreground border border-border text-[18px] shrink-0"
            />
            <div className="flex flex-col gap-[4px] grow min-w-0">
              <div className="flex items-center gap-[8px] min-w-0">
                <div className="text-[18px] font-semibold text-card-foreground truncate">
                  {contact.name || t("No name")}
                </div>
                {contact.status === "removed" && <RemovedBadge size="md" />}
              </div>
              {igExtra?.username && (
                <div className="text-[13px] text-muted-foreground truncate">
                  @{igExtra.username}
                </div>
              )}
            </div>
            {isTherapy && (
              <button
                type="button"
                className={
                  "h-[40px] px-[14px] rounded-full flex items-center gap-[6px] shrink-0 text-[14px] font-medium " +
                  (search.ai
                    ? "bg-primary text-primary-foreground"
                    : "bg-accent text-accent-foreground")
                }
                title={t("Ask Patient AI about this patient")}
                onClick={openAskAi}
              >
                <Sparkles className="w-[17px] h-[17px]" />
                {t("Patient AI")}
              </button>
            )}
            {!isTherapy && canCall && phone && (
              <CallButton
                contactId={contact.id}
                address={phone}
                name={contact.name || ltrIsolate(formatPhoneNumber(phone))}
                className="bg-accent text-accent-foreground"
              />
            )}
            {!isTherapy && conversations.data?.length ? (
              <button
                type="button"
                className="w-[40px] h-[40px] rounded-full flex items-center justify-center shrink-0 bg-accent text-accent-foreground"
                title={t("Open conversation")}
                onClick={openConversation}
              >
                <MessageSquare className="w-[18px] h-[18px]" />
              </button>
            ) : null}
          </div>

          <div
            ref={tabsFade.ref}
            onScroll={tabsFade.onScroll}
            style={tabsFade.style}
            className={
              "flex overflow-x-auto " +
              (isTherapy ? "gap-[16px]" : "gap-[22px]")
            }
          >
            {(isTherapy
              ? THERAPY_TABS
              : hasFileStorage
                ? [...COMPANY_TABS, "files" as const]
                : COMPANY_TABS
            ).map((key) => (
              <button
                key={key}
                type="button"
                className={
                  "text-[14px] py-[12px] px-[4px] border-b-2 whitespace-nowrap flex items-center gap-[5px] " +
                  (tab === key
                    ? "text-primary border-primary"
                    : "text-muted-foreground border-transparent")
                }
                onClick={() => {
                  setTab(key);
                  void navigate({
                    to: ".",
                    search: (prev) => ({ ...prev, tab: key }),
                    hash: (prevHash) => prevHash!,
                    replace: true,
                  });
                }}
              >
                {t(TAB_LABELS[key])}
              </button>
            ))}
          </div>
        </div>

        <div className="contents">
          <SectionBody>
            {tab === "details" && (
              <ContactEmailThreads conversations={conversations.data} />
            )}
            {/* Kept mounted so switching tabs does not drop what was typed.
              `form` is `flex-grow` in the base layer, so an empty one would
              still claim the panel and push another tab's content below the
              fold - it is hidden outright rather than emptied. */}
            <ContactForm
              id="contact-form"
              form={form}
              className={tab === "details" ? "" : "hidden"}
            />

            {tab === "summary" && (
              <CaseSummaryTab
                contact={contact}
                onOpenSource={(source) =>
                  source.kind === "report"
                    ? void navigate({
                        to: "/contacts/$contactId/reports/$reportId",
                        params: { contactId: contact.id, reportId: source.id },
                      })
                    : setTab(source.kind === "note" ? "notes" : "files")
                }
              />
            )}
            {tab === "sessions" && <ContactSessionsTab contact={contact} />}
            {tab === "notes" && <ContactNotesTab contact={contact} />}
            {tab === "files" && <ContactFilesTab contact={contact} />}
            {tab === "activity" && <ContactActivityTab contact={contact} />}
            {tab === "lead" && <ContactLeadTab contact={contact} />}
            {/* Sticky inside the scroll area so it stays off the scrollbar,
                and doubles as the bottom spacing once scrolled to the end. */}
            {!hasFooter && (
              <div className="pointer-events-none sticky bottom-0 h-[72px] shrink-0 bg-gradient-to-b from-transparent to-background" />
            )}
          </SectionBody>
        </div>

        {hasFooter && (
          <SectionFooter>
            {tab === "details" ? (
              <Button
                form="contact-form"
                type="submit"
                invalid={!form.isValid || !form.isDirty}
                loading={form.isSaving}
                className="primary"
              >
                {t("Update")}
              </Button>
            ) : (
              <Button
                type="button"
                className="primary"
                disabled={!conversations.data?.length}
                onClick={openConversation}
              >
                {t("Open conversation")}
              </Button>
            )}
          </SectionFooter>
        )}
      </>
    )
  );
}

export default ContactDetail;
