import { useBlocker } from "@tanstack/react-router";
import ConfirmModal from "@/components/ConfirmModal";
import { useTranslation } from "@/hooks/useTranslation";

/** The question itself, for leaving something that is not a page. */
export function LeaveConfirm({
  isOpen,
  body,
  onLeave,
  onStay,
}: {
  isOpen: boolean;
  body: string;
  onLeave: () => void;
  onStay: () => void;
}) {
  const { translate: t } = useTranslation();
  return (
    <ConfirmModal
      open={isOpen}
      title={t("Discard unsaved changes?")}
      body={body}
      confirmLabel={t("Discard changes")}
      onConfirm={onLeave}
      onCancel={onStay}
    />
  );
}

/** Asks before leaving throws away what was not saved. Going on after a save
 *  needs `ignoreBlocker`, since the page still holds the changes then. */
export default function LeaveGuard({
  isDirty,
  body,
}: {
  isDirty: boolean;
  body: string;
}) {
  const leaving = useBlocker({
    shouldBlockFn: () => isDirty,
    enableBeforeUnload: isDirty,
    withResolver: true,
  });

  return (
    <LeaveConfirm
      isOpen={leaving.status === "blocked"}
      body={body}
      onLeave={() => leaving.proceed?.()}
      onStay={() => leaving.reset?.()}
    />
  );
}
