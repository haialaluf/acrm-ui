import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Btn } from "@/components/leads/LeadBits";
import { useTranslation } from "@/hooks/useTranslation";
import useBoundStore from "@/stores/useBoundStore";

const storageKey = (orgId: string | null) => `setupInviteHidden:${orgId}`;

function wasHidden(orgId: string | null) {
  try {
    return !!localStorage.getItem(storageKey(orgId));
  } catch {
    return false;
  }
}

/** Offers a clinic that only sees patients to follow new inquiries as well. */
export default function SetupInvite() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const [hiddenFor, setHiddenFor] = useState(() =>
    wasHidden(orgId) ? orgId : null,
  );
  if (hiddenFor === orgId) return null;

  function hide() {
    try {
      localStorage.setItem(storageKey(orgId), "1");
    } catch {
      // It shows again next time.
    }
    setHiddenFor(orgId);
  }

  return (
    <div className="shrink-0 mx-[20px] mt-[12px] rounded-2xl bg-accent text-accent-foreground ps-[16px] pe-[10px] py-[8px] flex items-center gap-[8px] flex-wrap">
      <span className="grow text-[14px]">
        {t("Want to follow new inquiries until they become patients?")}
      </span>
      <Btn
        className="bg-background"
        onClick={() => void navigate({ to: "/contacts/setup" })}
      >
        {t("Set up stages")}
      </Btn>
      <Btn kind="ghost" onClick={hide}>
        {t("Not now")}
      </Btn>
    </div>
  );
}
