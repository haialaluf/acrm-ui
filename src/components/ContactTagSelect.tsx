import { ConfigProvider, Select } from "antd";
import { fieldSelectTheme } from "@/components/antdTokens";
import { useTranslation } from "@/hooks/useTranslation";
import { useContactTags } from "@/queries/useContactTags";

interface ContactTagSelectProps {
  value?: string[] | null;
  onChange?: (value: string[]) => void;
  onBlur?: () => void;
}

/**
 * Tag picker for contact forms: a free-entry (tags mode) Ant Design Select that
 * suggests every tag already used across the org's contacts (via useContactTags)
 * and is themed to match the underlined `.text` inputs. Controlled - wire it up
 * with react-hook-form's <Controller>.
 */
export default function ContactTagSelect({
  value,
  onChange,
  onBlur,
}: ContactTagSelectProps) {
  const { translate: t } = useTranslation();
  const { data: allTags } = useContactTags();

  return (
    <ConfigProvider theme={fieldSelectTheme}>
      <Select
        mode="tags"
        aria-label={t("Add tags")}
        variant="underlined"
        className="text-select"
        style={{ width: "100%" }}
        value={value ?? []}
        onChange={onChange}
        onBlur={onBlur}
        options={allTags.map((tag) => ({ label: tag, value: tag }))}
        placeholder={t("Add tags")}
        tokenSeparators={[","]}
        notFoundContent={null}
      />
    </ConfigProvider>
  );
}
