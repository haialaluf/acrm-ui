import { createFileRoute, useNavigate } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import { useCreateAgent, useCurrentAgent } from "@/queries/useAgents";
import { type HumanAgentInsert } from "@/supabase/client";
import { useForm } from "react-hook-form";
import SectionBody from "@/components/SectionBody";
import HeaderButton from "@/components/HeaderButton";
import { useCurrentOrganization } from "@/queries/useOrganizations";
import SelectField from "@/components/SelectField";
import { isOwnerRole } from "@/utils/roles";

export const Route = createFileRoute("/_auth/settings/members/new")({
  component: AddMember,
});

function AddMember() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const createAgent = useCreateAgent();
  const { data: agent } = useCurrentAgent();
  const { data: organization } = useCurrentOrganization();
  const isOwner = isOwnerRole(agent?.extra?.role);

  const {
    register,
    handleSubmit,
    control,
    formState: { isValid, isDirty },
  } = useForm<HumanAgentInsert>({
    defaultValues: {
      extra: {
        role: "member",
      },
    },
  });

  return (
    <>
      <SectionHeader
        action={
          <HeaderButton
            form="create-member-form"
            type="submit"
            disabled={!isOwner}
            invalid={!isValid || !isDirty}
            loading={createAgent.isPending}
            disabledReason={t("Requires owner permissions")}
            label={t("Invite")}
          />
        }
        title={t("Add member")}
      />

      <SectionBody>
        <form
          id="create-member-form"
          onSubmit={handleSubmit((data) =>
            createAgent.mutate(
              {
                ...data,
                ai: false,
                extra: {
                  role: data.extra!.role!,
                  invitation: {
                    organization_name: organization?.name || "",
                    email: data.extra!.invitation!.email!,
                    status: "pending",
                  },
                },
              },
              {
                onSuccess: (agent) =>
                  navigate({
                    to: `/settings/members/${agent!.id}`,
                    hash: (prevHash: string | undefined) => prevHash!,
                  }),
              },
            ),
          )}
        >
          <fieldset disabled={!isOwner} className="contents">
            <p>
              {t(
                "Owners have full control, admins manage settings, and members respond to conversations.",
              )}
            </p>

            <label>
              <div className="label">{t("Name")}</div>
              <input
                className="text"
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
                ]}
                required
              />
              <p className="text-[12px] text-muted-foreground">
                {t(
                  "Members see only the contacts assigned to them. Administrators and owners see everything.",
                )}
              </p>
            </div>

            <label>
              <div className="label">{t("Email")}</div>
              <input
                type="email"
                className="text"
                placeholder={t("user@example.com")}
                {...register("extra.invitation.email", {
                  required: true,
                  pattern: {
                    value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                    message: "Invalid email address",
                  },
                })}
              />
            </label>
          </fieldset>
        </form>
      </SectionBody>
    </>
  );
}
