import { useNavigate } from "@tanstack/react-router";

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

function targetOf(contactId: string, screen: PatientScreen | null) {
  if (screen?.kind === "record") {
    return {
      to: "/contacts/$contactId/record",
      params: { contactId },
    } as const;
  }
  if (screen?.kind === "report") {
    return {
      to: "/contacts/$contactId/reports/$reportId",
      params: { contactId, reportId: screen.reportId },
    } as const;
  }
  return { to: "/contacts/$contactId", params: { contactId } } as const;
}

/** Opens one of a patient's screens from anywhere, or with null their card. */
export function useOpenPatientScreen() {
  const navigate = useNavigate();
  return (
    personId: string,
    screen: PatientScreen | null,
    options?: { replace?: boolean },
  ) =>
    void navigate({
      ...targetOf(personId, screen),
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        contact: undefined,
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
