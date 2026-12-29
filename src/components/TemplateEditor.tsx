import { useEffect, useState, type ComponentProps } from "react";
import { Alert, ConfigProvider, Modal } from "antd";
import { type TemplateData } from "@/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { useForm } from "react-hook-form";
import { useNavigate } from "@tanstack/react-router";
import { modalTokens } from "@/components/antdTokens";
import SectionHeader from "./SectionHeader";
import Button from "./Button";
import ConfirmModal from "./ConfirmModal";
import HeaderButton from "./HeaderButton";
import WithPreview from "./WithPreview";
import LeaveGuard, { LeaveConfirm } from "./builder/LeaveGuard";
import SelectField from "./SelectField";
import FieldError from "./FieldError";
import TemplateButtonsField from "./TemplateButtonsField";
import HeaderTypeField from "./templateEditor/HeaderTypeField";
import BodyField from "./templateEditor/BodyField";
import VariableMapper from "./templateEditor/VariableMapper";
import LiveMessagePreview from "./messagePreview/LiveMessagePreview";
import { detectRtl } from "./messagePreview/rtl";
import type { MessagePreviewData } from "./messagePreview/types";
import {
  componentToFormButton,
  formButtonToComponent,
  formButtonsToComponent,
  buttonDefToPreview,
  type PreviewButton,
} from "./templateButtons";
import { getVarNumbers, renumberVars } from "./templateVars";
import {
  newTemplateDraftKey,
  type HeaderType,
  type TemplateFormData,
} from "./templateEditorTypes";
import { useCreateTemplate, useUpdateTemplate } from "@/queries/useTemplates";
import { useSetMessagePreview } from "@/hooks/useMessagePreview";
import { useFormDraft } from "@/hooks/useFormDraft";
import { useSignedMediaUrl } from "@/hooks/useSignedMediaUrl";
import { useTheme } from "@/contexts/ThemeContext";
import { isRtl, type Language } from "@/stores/uiSlice";
import useBoundStore from "@/stores/useBoundStore";

export default function TemplateEditor({
  header,
  existingTemplate,
  organizationAddress,
  onSaved,
  persistDraft,
}: {
  header: Pick<
    ComponentProps<typeof SectionHeader>,
    "title" | "onBack" | "deleteLoading"
  > & { onDelete?: (onError: (error: Error) => void) => void };
  existingTemplate?: TemplateData;
  organizationAddress: string;
  /** Called after a successful save. When omitted, navigates up to the
   *  templates list (route behaviour). Supplied when the editor is embedded
   *  in an overlay (e.g. the bulk-send wizard) that must not change routes. */
  onSaved?: () => void;
  /** Keep the unsaved create form in localStorage across refreshes. The owner
   *  must `clearFormDraft(newTemplateDraftKey(...))` on back/cancel. */
  persistDraft?: boolean;
}) {
  "use no memo";
  const { translate: t, currentLanguage } = useTranslation();
  const navigate = useNavigate();
  const setPreview = useSetMessagePreview();

  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const createMutation = useCreateTemplate();
  const updateMutation = useUpdateTemplate();
  const isPending = createMutation.isPending || updateMutation.isPending;
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isConfirmingBack, setIsConfirmingBack] = useState(false);
  const [utilityWarning, setUtilityWarning] = useState<TemplateFormData | null>(
    null,
  );

  const existingHeader = existingTemplate?.components.find(
    (c) => c.type === "HEADER",
  );
  const existingBody = existingTemplate?.components.find(
    (c) => c.type === "BODY",
  );
  const existingButtons = existingTemplate?.components.find(
    (c) => c.type === "BUTTONS",
  );
  const defaultHeaderType: HeaderType = existingHeader
    ? (existingHeader.format ?? "TEXT")
    : "NONE";

  const { register, handleSubmit, control, watch, setValue, reset, formState } =
    useForm<TemplateFormData>({
      mode: "onTouched",
      defaultValues: {
        name: existingTemplate?.name || "",
        language: existingTemplate?.language || currentLanguage || "en",
        category: existingTemplate?.category || "MARKETING",
        headerType: defaultHeaderType,
        header:
          existingHeader?.format === "TEXT" ? (existingHeader.text ?? "") : "",
        headerVariable: existingHeader?.example?.header_text?.[0] || "",
        // For a media header, prefill the preview from the reviewed sample Meta
        // returns (a scontent handle). It is left untouched on save unless the
        // user picks a new file - see buildHeaderComponent / the edge function.
        mediaUrl:
          existingHeader && existingHeader.format !== "TEXT"
            ? existingHeader.example?.header_handle?.[0] || ""
            : "",
        mediaName:
          existingHeader && existingHeader.format !== "TEXT"
            ? t("Current sample")
            : "",
        body: existingBody?.text || "",
        // Templates authored with named variables (parameter_format NAMED, e.g.
        // created in WhatsApp Manager) carry `body_text_named_params` instead -
        // no positional samples to prefill, so fall back to an empty list.
        bodyVariables: (existingBody?.example?.body_text?.[0] || []).map(
          (v: string) => ({ value: v }),
        ),
        footer:
          existingTemplate?.components.find((c) => c.type === "FOOTER")?.text ||
          "",
        buttons: (existingButtons?.buttons || []).map(componentToFormButton),
      },
    });
  const { isDirty, isValid, errors } = formState;
  const keepsDraft = !!persistDraft && !existingTemplate;
  const unsavedText = t(
    "This template has unsaved changes. Leaving now will discard them.",
  );
  const clearDraft = useFormDraft(
    keepsDraft ? newTemplateDraftKey(organizationAddress) : undefined,
    { watch, reset },
  );

  const headerType = watch("headerType");
  const headerText = watch("header");
  const headerVariable = watch("headerVariable");
  const mediaUrl = watch("mediaUrl");
  const mediaName = watch("mediaName");
  const body = watch("body");
  const footer = watch("footer");
  const category = watch("category");
  const language = watch("language");
  const bodyVariables = watch("bodyVariables");
  const buttons = watch("buttons");

  const bodyVarNumbers = getVarNumbers(body);
  const { isDark: appDark } = useTheme();

  // Keep the bodyVariables rows in sync with the {{n}} found in the body.
  useEffect(() => {
    const current = bodyVariables || [];
    if (bodyVarNumbers.length !== current.length) {
      setValue(
        "bodyVariables",
        Array.from({ length: bodyVarNumbers.length }, (_, i) => ({
          value: current[i]?.value || "",
          field: current[i]?.field,
        })),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body]);

  // Copy-code buttons are MARKETING-only - drop them if the category changes.
  useEffect(() => {
    if (category !== "MARKETING") {
      const current = watch("buttons") || [];
      const filtered = current.filter((b) => b.kind !== "COPY");
      if (filtered.length !== current.length) {
        setValue("buttons", filtered, { shouldDirty: true });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  // Live preview: build the normalized payload and publish it to the shared
  // React Query cache (read by the phone preview in the center panel / mobile).
  const headerVars =
    headerType === "TEXT" && headerText.includes("{{1}}")
      ? [headerVariable]
      : [];
  const previewButtons: PreviewButton[] = (buttons || []).map((b) =>
    buttonDefToPreview(formButtonToComponent(b), t("Copy code")),
  );
  // `mediaUrl` is an unsigned `internal://media/...` reference, which no <img>
  // can load - re-sign it for display only. The raw reference is what gets
  // submitted (see buildHeaderComponent); the edge function resolves it there.
  const previewMediaUrl = useSignedMediaUrl(mediaUrl || undefined);
  const previewData: MessagePreviewData = {
    category,
    headerType,
    headerText: headerType === "TEXT" ? headerText : "",
    headerVars,
    mediaUrl: previewMediaUrl || "",
    mediaName,
    body,
    bodyVars: bodyVarNumbers.map((_, i) => bodyVariables?.[i]?.value || ""),
    footer,
    buttons: previewButtons,
    rtl:
      detectRtl(body, headerType === "TEXT" ? headerText : "", footer) ||
      isRtl(language as Language),
  };
  const serializedPreview = JSON.stringify(previewData);
  useEffect(() => {
    setPreview(previewData);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serializedPreview]);
  useEffect(() => () => void setPreview(null), [setPreview]);

  // Sample values are required by Meta for every variable - gate submit on them.
  const bodyVarsComplete = bodyVarNumbers.every(
    (_, i) => !!bodyVariables?.[i]?.value?.trim(),
  );
  const headerVarComplete =
    !(headerType === "TEXT" && headerText.includes("{{1}}")) ||
    !!headerVariable.trim();
  // Media headers need a sample asset for Meta's review - gate submit on it.
  const isMediaHeader =
    headerType === "IMAGE" ||
    headerType === "VIDEO" ||
    headerType === "DOCUMENT";
  const mediaHeaderComplete = !isMediaHeader || !!mediaUrl;

  function buildHeaderComponent(data: TemplateFormData) {
    if (data.headerType === "NONE") return null;
    if (data.headerType === "TEXT") {
      if (!data.header) return null;
      return {
        type: "HEADER" as const,
        format: "TEXT" as const,
        text: data.header,
        ...(data.header.includes("{{1}}") && data.headerVariable
          ? { example: { header_text: [data.headerVariable] as [string] } }
          : {}),
      };
    }
    // IMAGE / VIDEO / DOCUMENT: Meta requires a sample asset to review the
    // template. We submit the uploaded sample's internal storage reference as
    // header_handle; the edge function reads those bytes and swaps them for a
    // real Meta asset handle (Resumable Upload API) before creating. An
    // unchanged existing handle (edit) passes through as-is.
    // The real per-message file is still attached at send time (see bulk-send).
    return {
      type: "HEADER" as const,
      format: data.headerType,
      ...(data.mediaUrl ? { example: { header_handle: [data.mediaUrl] } } : {}),
    };
  }

  function confirmDelete() {
    setSubmitError(null);
    header.onDelete?.((error) => {
      setIsConfirmingDelete(false);
      setSubmitError(error.message || t("Couldn't delete the template"));
    });
  }

  function onSubmit(data: TemplateFormData) {
    if (!existingTemplate && data.category === "UTILITY") {
      setUtilityWarning(data);
      return;
    }
    submitTemplate(data);
  }

  function submitTemplate(data: TemplateFormData) {
    const { text: renumberedBody, ordered } = renumberVars(data.body);
    const reorderedVars = ordered.map(
      (_, i) => data.bodyVariables[i]?.value || "",
    );
    const headerComponent = buildHeaderComponent(data);
    const buttonsComponent = formButtonsToComponent(data.buttons);

    const template: TemplateData = {
      id: existingTemplate?.id || "",
      name: data.name,
      status: existingTemplate?.status || "PENDING",
      category: data.category,
      sub_category: "CUSTOM",
      language: data.language,
      components: [
        ...(headerComponent ? [headerComponent] : []),
        {
          type: "BODY",
          text: renumberedBody,
          ...(reorderedVars.length
            ? { example: { body_text: [reorderedVars] } }
            : {}),
        },
        ...(data.footer
          ? [{ type: "FOOTER" as const, text: data.footer }]
          : []),
        ...(buttonsComponent ? [buttonsComponent] : []),
      ],
    };

    setSubmitError(null);
    setUtilityWarning(null);
    const mutation = existingTemplate ? updateMutation : createMutation;
    mutation.mutate(
      { template, organizationAddress },
      {
        onSuccess: () => {
          clearDraft();
          if (onSaved) onSaved();
          else {
            void navigate({
              to: "..",
              hash: (prevHash) => prevHash!,
              ignoreBlocker: true,
            });
          }
        },
        onError: (error) =>
          setSubmitError(
            error instanceof Error
              ? error.message
              : t("Couldn't save the template"),
          ),
      },
    );
  }

  const varRows = bodyVarNumbers.map((n, i) => ({
    n,
    field: bodyVariables?.[i]?.field,
    sample: bodyVariables?.[i]?.value || "",
  }));

  return (
    <>
      <SectionHeader
        {...header}
        onBack={
          header.onBack && isDirty
            ? () => setIsConfirmingBack(true)
            : header.onBack
        }
        onDelete={header.onDelete && (() => setIsConfirmingDelete(true))}
        action={
          <HeaderButton
            type="submit"
            form="template-form"
            invalid={
              !isValid ||
              !isDirty ||
              !bodyVarsComplete ||
              !headerVarComplete ||
              !mediaHeaderComplete
            }
            loading={isPending}
            label={t("Submit for review")}
          />
        }
      />
      {submitError && (
        <div className="shrink-0 px-[20px] py-[14px]">
          <Alert
            type="error"
            showIcon
            closable={{ afterClose: () => setSubmitError(null) }}
            title={submitError}
          />
        </div>
      )}
      <WithPreview
        previewFirst
        preview={
          <>
            <div className="@min-[760px]:hidden mx-[14px] mt-[14px] h-[320px] rounded-[16px] overflow-hidden border border-border flex flex-col">
              <LiveMessagePreview variant="bubble" />
            </div>
            <div className="hidden @min-[760px]:flex min-h-full items-center justify-center">
              <LiveMessagePreview variant="phone" />
            </div>
          </>
        }
      >
        <form id="template-form" onSubmit={handleSubmit(onSubmit)}>
          <SelectField<TemplateFormData>
            name="category"
            control={control}
            label={t("Category")}
            disabled={!!existingTemplate}
            options={[
              { value: "MARKETING", label: t("Marketing") },
              { value: "UTILITY", label: t("Utility") },
            ]}
          />

          <SelectField<TemplateFormData>
            name="language"
            control={control}
            label={t("Language")}
            disabled={!!existingTemplate}
            options={[
              { value: "en", label: "English" },
              { value: "he", label: "עברית" },
              { value: "es", label: "Español" },
              { value: "pt", label: "Português" },
            ]}
          />

          <label>
            <div className="label">{t("Name")}</div>
            <input
              type="text"
              className="text"
              placeholder={t("template_name")}
              disabled={!!existingTemplate}
              {...register("name", {
                required: "The name is required",
                onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                  e.target.value = e.target.value
                    .toLowerCase()
                    .replace(/\s+/g, "_") // spaces become underscores
                    .replace(/[^a-z0-9_]/g, ""); // drop anything else (e.g. Hebrew)
                },
              })}
            />
            <div className="hint mt-[4px]">
              {t(
                "The name can only contain lowercase English letters, numbers and underscores.",
              )}
            </div>
            <div className="min-h-[18px] mt-[4px]">
              <FieldError error={errors.name} />
            </div>
          </label>

          <HeaderTypeField
            headerType={headerType}
            onHeaderType={(v) =>
              setValue("headerType", v, { shouldDirty: true })
            }
            headerText={headerText}
            onHeaderText={(v) => setValue("header", v, { shouldDirty: true })}
            headerVariable={headerVariable}
            onHeaderVariable={(v) =>
              setValue("headerVariable", v, { shouldDirty: true })
            }
            mediaUrl={mediaUrl}
            mediaName={mediaName}
            orgId={activeOrgId ?? undefined}
            onMedia={(url, name) => {
              setValue("mediaUrl", url, { shouldDirty: true });
              setValue("mediaName", name);
            }}
            onClearMedia={() => {
              setValue("mediaUrl", "", { shouldDirty: true });
              setValue("mediaName", "");
            }}
            dark={appDark}
          />

          <BodyField
            register={register}
            setValue={setValue}
            value={body}
            error={errors.body}
            dark={appDark}
          />

          <VariableMapper
            vars={varRows}
            onChange={(i, patch) => {
              const next = [...(bodyVariables || [])];
              const cur = next[i] || { value: "" };
              next[i] = {
                value: patch.sample !== undefined ? patch.sample : cur.value,
                field: patch.field !== undefined ? patch.field : cur.field,
              };
              setValue("bodyVariables", next, { shouldDirty: true });
            }}
          />

          <label>
            <div className="label">
              {t("Footer")} ({t("optional")})
            </div>
            <input
              type="text"
              className="text"
              placeholder={t("Footer text")}
              maxLength={60}
              {...register("footer", {
                maxLength: { value: 60, message: t("Maximum 60 characters") },
              })}
            />
          </label>

          <TemplateButtonsField
            control={control}
            register={register}
            setValue={setValue}
            category={category}
          />
        </form>
      </WithPreview>

      <ConfigProvider
        theme={{
          token: { borderRadius: 10 },
          components: { Modal: modalTokens },
        }}
      >
        <Modal
          open={!!utilityWarning}
          onCancel={() => setUtilityWarning(null)}
          title={t("Meta decides the final category")}
          width={420}
          destroyOnHidden
          footer={
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                className="text-[16px] px-[16px] py-[8px] rounded-full text-muted-foreground hover:text-foreground"
                onClick={() => setUtilityWarning(null)}
              >
                {t("Cancel")}
              </Button>
              <Button
                type="button"
                className="primary px-[20px]"
                loading={isPending}
                onClick={() => utilityWarning && submitTemplate(utilityWarning)}
              >
                {t("Submit anyway")}
              </Button>
            </div>
          }
        >
          <div className="py-1 space-y-3 text-[14px] text-muted-foreground">
            <p>
              {t(
                "You're requesting Utility, but Meta's automated review reads your message content and assigns the category itself. If it decides this looks promotional, the template is approved as Marketing.",
              )}
            </p>
            <p>
              {t(
                "Utility templates must relate to something the customer already has: an order, a booking, an account, or a payment. Offers, promotions and general updates count as Marketing.",
              )}
            </p>
            <p>
              {t(
                "Meta can also re-categorise a template later, after it has been approved.",
              )}
            </p>
          </div>
        </Modal>
      </ConfigProvider>
      {/* A new template is kept as a draft wherever they go, except for the
          back arrow, which throws it away. */}
      <LeaveGuard isDirty={isDirty && !keepsDraft} body={unsavedText} />
      <LeaveConfirm
        isOpen={isConfirmingBack}
        body={unsavedText}
        onLeave={() => {
          setIsConfirmingBack(false);
          header.onBack?.();
        }}
        onStay={() => setIsConfirmingBack(false)}
      />
      <ConfirmModal
        open={isConfirmingDelete}
        title={t("Delete this template?")}
        confirmLabel={t("Delete")}
        loading={header.deleteLoading}
        onConfirm={confirmDelete}
        onCancel={() => setIsConfirmingDelete(false)}
        body={
          <>
            <p className="text-[15px] text-foreground">
              {existingTemplate?.name}
            </p>
            <p className="text-[13px] text-muted-foreground mt-2">
              {t("This action cannot be undone.")}
            </p>
          </>
        }
      />
    </>
  );
}
