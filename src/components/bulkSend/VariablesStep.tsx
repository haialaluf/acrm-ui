import HeaderButton from "@/components/HeaderButton";
import WithPreview from "@/components/WithPreview";
import WhatsAppPreview from "@/components/messagePreview/WhatsAppPreview";
import TemplateVarsEditor, {
  varsIntro,
} from "@/components/templateFill/TemplateVarsEditor";
import {
  bindingPreviewValues,
  templatePreviewData,
} from "@/components/templateFill/previewData";
import {
  applyBindingPatch,
  headerMediaFormat as headerMediaFormatOf,
  templateSlots,
} from "@/components/templateFill/types";
import { useTranslation } from "@/hooks/useTranslation";
import { useSignedMediaUrl } from "@/hooks/useSignedMediaUrl";
import { type TemplateData } from "@/supabase/client";

import WizardHeader, { type WizardPlace } from "./WizardHeader";
import {
  FIELD_OPTIONS,
  isValidMediaUrl,
  type ContactField,
  type VarValue,
} from "./types";

/** Step 3 - for each `{{N}}`, choose a static value or a per-recipient field.
 *  There is no recipient to resolve against yet, so in the preview a field
 *  reads as its own name. */
export default function VariablesStep({
  place,
  template,
  vars,
  setVars,
  headerMedia,
  headerMediaName,
  headerMediaSize,
  setHeaderMedia,
  onNext,
}: {
  place: WizardPlace;
  template: TemplateData;
  vars: Record<string, VarValue>;
  setVars: (v: Record<string, VarValue>) => void;
  headerMedia: string;
  headerMediaName: string;
  /** Only a document header shows its size, as "PDF · 21 KB". */
  headerMediaSize?: number;
  setHeaderMedia: (url: string, name: string, size?: number) => void;
  onNext: () => void;
}) {
  const { translate: t } = useTranslation();
  const headerMediaPreviewUrl = useSignedMediaUrl(headerMedia || undefined);

  const mediaFormat = headerMediaFormatOf(template.components);
  // A media header requires a valid public URL before the user can continue.
  const mediaOk = !mediaFormat || isValidMediaUrl(headerMedia);
  const hasInputs =
    templateSlots(template.components).length > 0 || !!mediaFormat;

  const allFilled =
    mediaOk &&
    Object.values(vars).every(
      (v) =>
        v.mode === "field" || (v.mode === "static" && v.static.trim() !== ""),
    );

  const intro = varsIntro(template.components, t);

  const preview = templatePreviewData({
    components: template.components,
    category: template.category,
    values: bindingPreviewValues({
      components: template.components,
      bindings: vars,
      fields: FIELD_OPTIONS,
      t,
    }),
    language: template.language,
    media: {
      url: headerMediaPreviewUrl ?? "",
      name: headerMediaName,
      size: headerMediaSize,
    },
    copyCodeLabel: t("Copy code"),
  });

  return (
    <>
      <WizardHeader
        {...place}
        action={
          <HeaderButton
            label={t("Continue")}
            onClick={onNext}
            invalid={!allFilled}
          />
        }
      />
      <WithPreview
        preview={
          <>
            <div className="@min-[760px]:hidden px-[10px] pb-[24px]">
              <div className="text-[12px] font-semibold mb-[8px] text-muted-foreground">
                {t("Preview")}
              </div>
              <div className="rounded-[14px] overflow-hidden">
                <WhatsAppPreview variant="bubble" data={preview} />
              </div>
            </div>
            <div className="hidden @min-[760px]:flex min-h-full items-center justify-center">
              <WhatsAppPreview data={preview} />
            </div>
          </>
        }
      >
        {intro && (
          <div className="text-[14px] leading-[20px] mb-[16px]">{intro}</div>
        )}

        {hasInputs && (
          <div className="text-[12px] font-semibold mb-[8px] text-muted-foreground">
            {t("Variables")}
          </div>
        )}

        <TemplateVarsEditor<ContactField>
          components={template.components}
          bindings={vars}
          fields={FIELD_OPTIONS}
          onUpdate={(scope, n, patch) => {
            const key = `${scope}.${n}`;
            setVars({
              ...vars,
              [key]: applyBindingPatch(vars[key], patch, FIELD_OPTIONS),
            });
          }}
          media={{
            value: headerMedia,
            name: headerMediaName,
            onChange: setHeaderMedia,
          }}
          empty={t("This template has no variables - you can continue")}
        />
      </WithPreview>
    </>
  );
}
