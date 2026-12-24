import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { MessageSquare } from "lucide-react";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useAgent,
  useDeleteAgent,
  useUpdateAgent,
  useCurrentAgent,
} from "@/queries/useAgents";
import { useForm, useWatch } from "react-hook-form";
import SectionBody from "@/components/SectionBody";
import useBoundStore from "@/stores/useBoundStore";
import { type AIAgentRow, type AIAgentUpdate } from "@/supabase/client";
import { startConversation, threadKey } from "@/utils/ConversationUtils";
import { useOrganizationsAddresses } from "@/queries/useOrganizationsAddresses";
import ChatPane from "@/components/ChatPane";
import HeaderButton from "@/components/HeaderButton";
import SidePanel from "@/components/SidePanel";
import { Btn } from "@/components/leads/LeadBits";
import { useActiveConversation } from "@/hooks/useThread";
import SelectField from "@/components/SelectField";
import DurationField from "@/components/DurationField";
import TextAreaField from "@/components/TextAreaField";
import SectionField from "@/components/SectionField";
import PersonaSection from "@/components/PersonaSection";
import SkillsSection from "@/components/SkillsSection";
import FaqSection from "@/components/FaqSection";
import ResourcesSection from "@/components/ResourcesSection";
import SwitchField from "@/components/SwitchField";
import { MODEL_OPTIONS } from "@/models/catalog";
import { isAdminRole } from "@/utils/roles";

export const Route = createFileRoute("/_auth/agents/$agentId")({
  component: AgentDetail,
});

function AgentDetail() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { agentId } = Route.useParams();
  const { data: agent } = useAgent<AIAgentRow>(agentId);
  const { data: currentAgent } = useCurrentAgent();
  const isAdmin = isAdminRole(currentAgent?.extra?.role);
  const deleteAgent = useDeleteAgent();
  const updateAgent = useUpdateAgent();
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);

  const isTesting = useActiveConversation()?.service === "local";

  const localAddress = useOrganizationsAddresses().data?.find(
    (address) => address.service === "local",
  );

  // Normalize agent data so the skills and FAQ field arrays always have an
  // array, and so the scope guard and update_contact read as on for agents
  // saved before they existed (the API treats undefined as on too). Normalizing here also keeps
  // it out of the dirty check: `values` is the baseline the form compares
  // against.
  const normalizedAgent = useMemo(() => {
    if (!agent) return undefined;
    return {
      ...agent,
      extra: {
        ...agent.extra,
        skills: agent.extra?.skills ?? [],
        faq: agent.extra?.faq ?? [],
        resources: agent.extra?.resources ?? [],
        on_topic_only: agent.extra?.on_topic_only ?? true,
        update_contact: agent.extra?.update_contact ?? true,
      },
    };
  }, [agent]);

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { isDirty, isValid },
  } = useForm<AIAgentUpdate>({ values: normalizedAgent });

  const kind =
    useWatch({ control, name: "kind" }) ?? agent?.kind ?? "customer_facing";
  const isBackOffice = kind === "back_office";
  const isPersonalAssistant = kind === "personal_assistant";

  const testAgent = () => {
    if (!activeOrgId || !localAddress) return;

    const conv = startConversation({
      organization_id: activeOrgId,
      organization_address: localAddress.address,
      service: "local",
      extra: { default_agent_id: agentId },
      name: agent?.name,
    });

    // Agent chats have no contact address, so their thread key is built from
    // the conversation id - see `threadKey`.
    navigate({ hash: threadKey(conv) });
  };

  return (
    agent && (
      <>
        <SectionHeader
          title={agent.name}
          onDelete={() => {
            deleteAgent.mutate(agentId, {
              onSuccess: () =>
                navigate({ to: "..", hash: (prevHash) => prevHash! }),
            });
          }}
          deleteDisabled={!isAdmin || isPersonalAssistant}
          deleteDisabledReason={
            isPersonalAssistant
              ? t("The personal assistant can't be deleted")
              : t("Requires administrator permissions")
          }
          deleteLoading={deleteAgent.isPending}
          action={
            <>
              {!isBackOffice && !isTesting && (
                <Btn
                  onClick={testAgent}
                  disabled={isDirty || !localAddress}
                  title={
                    isDirty
                      ? t("Save your changes to try them out")
                      : t("Test chat")
                  }
                >
                  <MessageSquare className="w-[16px] h-[16px]" />
                  <span className="@max-[560px]:sr-only">{t("Test chat")}</span>
                </Btn>
              )}
              <HeaderButton
                form="agent-form"
                type="submit"
                disabled={!isAdmin}
                invalid={!isValid || !isDirty}
                loading={updateAgent.isPending}
                disabledReason={t("Requires administrator permissions")}
                label={t("Update")}
              />
            </>
          }
        />

        <div className="relative grow min-h-0 flex">
          <SectionBody>
            <form
              id="agent-form"
              onSubmit={handleSubmit((data) => updateAgent.mutate(data))}
            >
              <fieldset disabled={!isAdmin} className="contents">
                <label>
                  <div className="label">{t("Name")}</div>
                  <input
                    type="text"
                    className="text"
                    placeholder={t("Agent name")}
                    {...register("name", { required: true })}
                  />
                </label>

                {!isPersonalAssistant && (
                  <SelectField
                    name="kind"
                    control={control}
                    label={t("Type")}
                    options={[
                      { value: "customer_facing", label: t("Customer facing") },
                      { value: "back_office", label: t("Back office") },
                    ]}
                  />
                )}

                <SelectField
                  name="extra.mode"
                  control={control}
                  label={t("Status")}
                  options={[
                    { value: "active", label: t("Active") },
                    { value: "draft", label: t("Draft") },
                    { value: "inactive", label: t("Inactive") },
                  ]}
                />

                <div className="border-t border-border" />

                {!isBackOffice && !isPersonalAssistant && (
                  <>
                    <PersonaSection control={control} disabled={!isAdmin} />

                    <SkillsSection
                      control={control}
                      register={register}
                      setValue={setValue}
                      disabled={!isAdmin}
                    />

                    <FaqSection
                      control={control}
                      register={register}
                      disabled={!isAdmin}
                    />

                    <SwitchField
                      name="extra.on_topic_only"
                      control={control}
                      label={t("Only reply when relevant")}
                      description={t(
                        "Stay silent on small talk and anything outside the business's services and this agent's skills.",
                      )}
                      disabled={!isAdmin}
                    />

                    <p className="text-muted-foreground text-[14px]">
                      {t("Business details are configured in")}{" "}
                      <Link
                        to="/settings/organization"
                        className="underline"
                        hash={(prevHash) => prevHash!}
                      >
                        {t("the organization settings")}
                      </Link>
                      .
                    </p>
                  </>
                )}

                <SectionField label={t("Advanced")}>
                  <TextAreaField
                    name="extra.instructions"
                    control={control}
                    label={
                      isBackOffice
                        ? t("Analysis instructions")
                        : t("Additional instructions")
                    }
                    placeholder={
                      isBackOffice
                        ? t(
                            "Describe what this agent should look for and record…",
                          )
                        : t("You are a helpful assistant...")
                    }
                  />
                  {!isBackOffice && (
                    <ResourcesSection
                      control={control}
                      register={register}
                      setValue={setValue}
                      disabled={!isAdmin}
                    />
                  )}
                  <SelectField
                    name="extra.model"
                    control={control}
                    label={t("Model")}
                    options={MODEL_OPTIONS}
                    placeholder={t("Default")}
                  />

                  {!isBackOffice && (
                    <DurationField
                      name="extra.pause_after_human_reply_minutes"
                      control={control}
                      label={t("Pause after a human replies")}
                      description={t(
                        "How long this agent stays silent after someone from the business answers in the thread. Leave blank for 12 hours; 0 means it never pauses.",
                      )}
                      placeholder="12"
                      disabled={!isAdmin}
                    />
                  )}
                </SectionField>
              </fieldset>
            </form>
          </SectionBody>
          {isTesting && (
            <SidePanel
              label={t("Test chat")}
              title={t("Test chat")}
              onClose={() => void navigate({ hash: "" })}
            >
              <ChatPane header={null} />
            </SidePanel>
          )}
        </div>
      </>
    )
  );
}
