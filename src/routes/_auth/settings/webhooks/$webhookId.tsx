import { createFileRoute, useNavigate } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useWebhook,
  useUpdateWebhook,
  useDeleteWebhook,
  type WebhookUpdate,
} from "@/queries/useWebhooks";
import { useForm } from "react-hook-form";
import { WEBHOOK_OPERATIONS, WEBHOOK_TABLES } from "@/utils/webhookOptions";
import SectionBody from "@/components/SectionBody";
import { useCurrentAgent } from "@/queries/useAgents";
import HeaderButton from "@/components/HeaderButton";
import SelectField from "@/components/SelectField";
import { isAdminRole } from "@/utils/roles";

export const Route = createFileRoute("/_auth/settings/webhooks/$webhookId")({
  component: EditWebhook,
});

function EditWebhook() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { webhookId } = Route.useParams();
  const { data: webhook } = useWebhook(webhookId);
  const { data: currentAgent } = useCurrentAgent();
  const isAdmin = isAdminRole(currentAgent?.extra?.role);
  const updateWebhook = useUpdateWebhook();
  const deleteWebhook = useDeleteWebhook();

  const {
    register,
    handleSubmit,
    control,
    formState: { isValid, isDirty },
  } = useForm<WebhookUpdate>({
    values: webhook,
  });

  return (
    webhook && (
      <>
        <SectionHeader
          action={
            <HeaderButton
              form="webhook-form"
              type="submit"
              disabled={!isAdmin}
              invalid={!isValid || !isDirty}
              loading={updateWebhook.isPending}
              disabledReason={t("Requires administrator permissions")}
              label={t("Update")}
            />
          }
          title={t("Edit webhook")}
          onDelete={() =>
            deleteWebhook.mutate(webhookId, {
              onSuccess: () =>
                navigate({ to: "..", hash: (prevHash) => prevHash! }),
            })
          }
          deleteDisabled={!isAdmin}
          deleteDisabledReason={t("Requires administrator permissions")}
          deleteLoading={deleteWebhook.isPending}
        />

        <SectionBody>
          <form
            id="webhook-form"
            onSubmit={handleSubmit((data) =>
              updateWebhook.mutate({
                id: webhookId,
                ...data,
              }),
            )}
          >
            <label>
              <div className="label">{t("URL")}</div>
              <input
                type="url"
                className="text"
                placeholder={t("https://example.com/webhook")}
                {...register("url", { required: true })}
              />
            </label>

            <SelectField
              name="table_name"
              control={control}
              label={t("Table")}
              options={Object.entries(WEBHOOK_TABLES).map(([value, label]) => ({
                value,
                label: t(label),
              }))}
              required
            />

            <SelectField
              name="operations"
              control={control}
              label={t("Operations")}
              multiple
              options={Object.entries(WEBHOOK_OPERATIONS).map(
                ([value, label]) => ({ value, label: t(label) }),
              )}
            />

            <label>
              <div className="label">{t("Token (optional)")}</div>
              <input
                className="text"
                type="text"
                placeholder={t("Authentication token")}
                {...register("token")}
              />
            </label>
          </form>
        </SectionBody>
      </>
    )
  );
}
