import { useNavigate } from "@tanstack/react-router";
import type { PatientBase } from "@/stores/useRecordingStore";

/** What takes the list's place while working on one patient. */
export type PatientScreen =
  | { kind: "record" }
  | {
      kind: "report";
      reportId: string;
      /** Session AI is open in the card's place. */
      ai?: boolean;
      /** A transcript line (1-based) to open. */
      line?: number;
    }
  | { kind: "ai" };

function targetOf(base: PatientBase, id: string, screen: PatientScreen | null) {
  const reportId = screen?.kind === "report" ? screen.reportId : null;
  if (base === "/contacts") {
    if (screen?.kind === "record") {
      return {
        to: "/contacts/$contactId/record",
        params: { contactId: id },
      } as const;
    }
    return reportId
      ? ({
          to: "/contacts/$contactId/reports/$reportId",
          params: { contactId: id, reportId },
        } as const)
      : ({
          to: "/contacts/$contactId",
          params: { contactId: id },
        } as const);
  }
  if (screen?.kind === "record") {
    return {
      to: "/people/$personId/record",
      params: { personId: id },
    } as const;
  }
  return reportId
    ? ({
        to: "/people/$personId/reports/$reportId",
        params: { personId: id, reportId },
      } as const)
    : ({ to: "/people/$personId", params: { personId: id } } as const);
}

/** Opens one of a patient's screens from anywhere, or with null their card. */
export function useOpenPatientScreen(base: PatientBase = "/people") {
  const navigate = useNavigate();
  return (
    personId: string,
    screen: PatientScreen | null,
    options?: { replace?: boolean },
  ) =>
    void navigate({
      ...targetOf(base, personId, screen),
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        contact: undefined,
        tab: undefined,
        ai:
          screen?.kind === "ai" || (screen?.kind === "report" && screen.ai)
            ? true
            : undefined,
        line: screen?.kind === "report" ? screen.line : undefined,
      }),
      // A chat would cover it.
      hash: "",
      replace: options?.replace,
    });
}
