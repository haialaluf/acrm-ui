import { useId, type ReactNode } from "react";
import { ConfigProvider, Select } from "antd";
import {
  Controller,
  type Control,
  type FieldValues,
  type Path,
} from "react-hook-form";
import { fieldSelectTheme } from "@/components/antdTokens";
import { useTranslation } from "@/hooks/useTranslation";

export interface SelectOption {
  value: string;
  label: string;
}

/** Options under a heading of their own. */
export interface SelectOptionGroup {
  label: string;
  options: SelectOption[];
}

type FieldProps = {
  label: string;
  placeholder?: string;
  options: (SelectOption | SelectOptionGroup)[];
  /** Shows an option as more than its label. */
  renderOption?: (value: string) => ReactNode;
  disabled?: boolean;
};

type FormFieldProps<T extends FieldValues> = FieldProps & {
  name: Path<T>;
  control: Control<T>;
  required?: boolean;
  multiple?: boolean;
};

type ValueFieldProps = FieldProps & {
  value: string;
  onChange: (value: string) => void;
};

function SelectInput({
  label,
  placeholder,
  options,
  renderOption,
  disabled,
  multiple,
  value,
  onChange,
  onBlur,
}: FieldProps & {
  multiple?: boolean;
  value: string | string[] | null | undefined;
  onChange: (value: string | string[]) => void;
  onBlur?: () => void;
}) {
  const { translate: t } = useTranslation();
  const id = useId();
  // An empty value is a choice of its own only where an option says so.
  const choices = options.flatMap((o) => ("options" in o ? o.options : o));
  const isUnset = !value && !choices.some((o) => o.value === value);

  return (
    <div>
      {label && (
        <label htmlFor={id} className="label block">
          {label}
        </label>
      )}
      <ConfigProvider theme={fieldSelectTheme}>
        <Select<string | string[]>
          id={id}
          mode={multiple ? "multiple" : undefined}
          variant="underlined"
          className="text-select w-full"
          placeholder={placeholder || `${t("Select")}...`}
          options={options}
          optionRender={
            renderOption && (({ value }) => renderOption(String(value)))
          }
          labelRender={
            renderOption && (({ value }) => renderOption(String(value)))
          }
          optionFilterProp="label"
          showSearch={choices.length > 8}
          disabled={disabled}
          value={isUnset ? undefined : value}
          onChange={onChange}
          onBlur={onBlur}
        />
      </ConfigProvider>
    </div>
  );
}

export default function SelectField<T extends FieldValues>(
  props: FormFieldProps<T> | ValueFieldProps,
) {
  if (!("control" in props)) {
    return (
      <SelectInput
        {...props}
        onChange={(value) => props.onChange(value as string)}
      />
    );
  }

  const { name, control, required, ...field } = props;
  return (
    <Controller
      name={name}
      control={control}
      rules={{ required }}
      render={({ field: { value, onChange, onBlur } }) => (
        <SelectInput
          {...field}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
        />
      )}
    />
  );
}
