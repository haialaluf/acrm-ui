import { useBlocker } from "@tanstack/react-router";
import ConfirmModal from "@/components/ConfirmModal";
import { useTranslation } from "@/hooks/useTranslation";

/** Asks before leaving throws away what was not saved. Going on after a save
 *  needs `ignoreBlocker`, since the page still holds the changes then. */
export default function LeaveGuard({
  isDirty,
  body,
}: {
  isDirty: boolean;
  body: string;
}) {
  const { translate: t } = useTranslation();
  const leaving = useBlocker({
    shouldBlockFn: () => isDirty,
    enableBeforeUnload: isDirty,
    withResolver: true,
  });

  return (
    <ConfirmModal
      open={leaving.status === "blocked"}
      title={t("Discard unsaved changes?")}
      body={body}
      confirmLabel={t("Discard changes")}
      onConfirm={() => leaving.proceed?.()}
      onCancel={() => leaving.reset?.()}
    />
  );
}
