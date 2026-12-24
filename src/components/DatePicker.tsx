import {
  DatePicker as AntdDatePicker,
  TimePicker as AntdTimePicker,
  type DatePickerProps,
  type TimePickerProps,
} from "antd";
import type { RangePickerProps } from "antd/es/date-picker";
import { useHoverCapable } from "@/hooks/useHoverCapable";

/* On touch the calendar is the picker: a focused text field would pop the
   keyboard over it. */

export function DatePicker(props: DatePickerProps) {
  const hoverCapable = useHoverCapable();
  return <AntdDatePicker inputReadOnly={!hoverCapable} {...props} />;
}

export function RangePicker(props: RangePickerProps) {
  const hoverCapable = useHoverCapable();
  return (
    <AntdDatePicker.RangePicker inputReadOnly={!hoverCapable} {...props} />
  );
}

export function TimePicker(props: TimePickerProps) {
  const hoverCapable = useHoverCapable();
  return <AntdTimePicker inputReadOnly={!hoverCapable} {...props} />;
}
