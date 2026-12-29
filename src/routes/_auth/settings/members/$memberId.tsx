import { createFileRoute, useNavigate } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import SectionBody from "@/components/SectionBody";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useAgent,
  useUpdateAgent,
  useDeleteAgent,
  useCurrentAgent,
  useCurrentAgents,
  useResendInvitation,
} from "@/queries/useAgents";
import useBoundStore from "@/stores/useBoundStore";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import type { HumanAgentRow, HumanAgentUpdate } from "@/supabase/client";
import SectionItem from "@/components/SectionItem";
import { Bell } from "lucide-react";
import Button from "@/components/Button";
import SelectField from "@/components/SelectField";
import { queryKeys } from "@/queries/queryKeys";
import { isGhost, isOwnerRole } from "@/utils/roles";
import HeaderButton from "@/components/HeaderButton";

export const Route = createFileRoute("/_auth/settings/members/$memberId")({
  component: EditMember,
});

function EditMember() {
  const { memberId } = Route.useParams();
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: agent } = useAgent<HumanAgentRow>(memberId);
  const { data: allAgents } = useCurrentAgents(); // Fetch all agents to check for owners
  const { data: currentAgent } = useCurrentAgent();
  const isOwner = isOwnerRole(currentAgent?.extra?.role);
  const isMe = currentAgent?.id === memberId;
  const setActiveOrg = useBoundStore((state) => state.ui.setActiveOrg);
  const queryClient = useQueryClient();

  // Count owners to prevent deleting the last one
  const ownersCount =
    allAgents?.filter((a) => !a.ai && a.extra?.role === "owner").length || 0;
  const isLastOwner = agent?.extra?.role === "owner" && ownersCount <= 1;

  const updateAgent = useUpdateAgent();
  const deleteAgent = useDeleteAgent();
  const resendInvitation = useResendInvitation();

  const onDelete = () => {
    deleteAgent.mutate(memberId, {
      onSuccess: () => {
        if (isMe) {
          // If the user deletes themself, invalidate organizations and redirect to conversations
          queryClient.invalidateQueries({
            queryKey: queryKeys.organizations.all(),
          });
          setActiveOrg(null);
          navigate({ to: "/conversations" });
        } else {
          navigate({ to: "..", hash: (prevHash) => prevHash! });
        }
      },
    });
  };

  const {
    register,
    handleSubmit,
    control,
    formState: { isValid, isDirty },
  } = useForm<HumanAgentUpdate>({
    values: agent,
  });

  if (!agent) return;

  const invitation = agent.extra?.invitation;

  return (
    <>
      <SectionHeader
        action={
          <HeaderButton
            form="member-form"
            type="submit"
            disabled={!isOwner && !isMe}
            invalid={!isValid || !isDirty}
            loading={updateAgent.isPending}
            disabledReason={t("Requires owner permissions")}
            label={t("Update")}
          />
        }
        title={agent.name}
        onDelete={onDelete}
        deleteDisabled={
          (!isOwner && !isMe) ||
          (isOwner && isLastOwner && memberId === agent.id)
        } // Prevent deleting last owner
        deleteDisabledReason={
          isLastOwner
            ? t("Cannot delete the only owner")
            : t("Requires owner permissions")
        }
        deleteLoading={deleteAgent.isPending}
      />
      <SectionBody>
        <form
          id="member-form"
          onSubmit={handleSubmit((data) => updateAgent.mutate(data))}
        >
          {invitation && invitation.status === "pending" && (
            <div className="flex flex-col gap-[8px]">
              <SectionItem
                title={t("Pending invitation")}
                description={
                  resendInvitation.isSuccess
                    ? t("Invitation resent")
                    : resendInvitation.isError
                      ? t("Could not resend invitation")
                      : t("The invitation email has not been accepted yet")
                }
                aside={
                  <div className="p-[8px]">
                    <Bell className="w-[24px] h-[24px] text-primary" />
                  </div>
                }
                className="bg-primary/10"
              />
              <Button
                type="button"
                onClick={() => resendInvitation.mutate(memberId)}
                disabled={!isOwner}
                loading={resendInvitation.isPending}
                disabledReason={t("Requires owner permissions")}
                className="self-start px-[16px] py-[8px] rounded-full border border-primary text-primary hover:bg-primary/10 disabled:opacity-50 text-[16px]"
              >
                {t("Resend invitation")}
              </Button>
            </div>
          )}

          <label>
            <div className="label">{t("Name")}</div>
            <input
              className="text"
              disabled={!isOwner && !isMe}
              placeholder={t("Member name")}
              {...register("name", { required: true })}
            />
          </label>

          <div className="flex flex-col gap-[8px]">
            <SelectField
              name="extra.role"
              control={control}
              label={t("Role")}
              options={[
                { value: "member", label: t("Member") },
                { value: "admin", label: t("Administrator") },
                { value: "owner", label: t("Owner") },
                ...(isGhost(agent.extra?.role)
                  ? [{ value: "super_admin", label: t("Super admin") }]
                  : []),
              ]}
              disabled={!isOwner}
              required
            />
            <p className="text-[12px] text-muted-foreground">
              {t(
                "Members see only the contacts assigned to them. Administrators and owners see everything.",
              )}
            </p>
          </div>

          {invitation && invitation.email && (
            <label>
              <div className="label">{t("Email")}</div>
              <input
                type="email"
                className="text"
                readOnly
                placeholder={t("user@example.com")}
                {...register("extra.invitation.email")}
              />
            </label>
          )}
        </form>
      </SectionBody>
    </>
  );
}
