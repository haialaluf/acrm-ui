import { create } from "zustand";
import type { Call, Device } from "@twilio/voice-sdk";
import { type CallRecipient, requestCall } from "@/queries/useCalls";
import { isAssignedToOther } from "@/queries/useContacts";

export type CallTarget = CallRecipient & {
  organizationId: string;
  name: string;
};

type CallPhase = "idle" | "connecting" | "ringing" | "active" | "ended";

type CallState = {
  phase: CallPhase;
  name: string;
  target: CallTarget | null;
  /** Known once the call is set up: a typed number may be a new contact. */
  contactId: string | null;
  recorded: boolean;
  answeredAt: number | null;
  endedAt: number | null;
  muted: boolean;
  /** The browser is taking long to hand over the microphone. */
  waitingForMicrophone: boolean;
  /** `taken`: the number belongs to a contact of another team member. */
  error: "microphone" | "taken" | "failed" | null;
  start: (target: CallTarget) => Promise<void>;
  hangUp: () => void;
  toggleMute: () => void;
  dismiss: () => void;
};

const MICROPHONE_ERRORS = [31401, 31402];
const SLOW_MICROPHONE_MS = 5000;

const IDLE = {
  phase: "idle" as const,
  name: "",
  target: null,
  contactId: null,
  recorded: false,
  answeredAt: null,
  endedAt: null,
  muted: false,
  waitingForMicrophone: false,
  error: null,
};

let device: Device | null = null;
let call: Call | null = null;
let wakeLock: WakeLockSentinel | null = null;

/** A phone that locks its screen suspends the page, and the call with it. */
async function keepScreenOn() {
  wakeLock =
    (await navigator.wakeLock?.request("screen").catch(() => null)) ?? null;
}

function release() {
  device?.destroy();
  void wakeLock?.release();
  device = null;
  call = null;
  wakeLock = null;
}

const useCallStore = create<CallState>()((set, get) => {
  const isLive = () => !["idle", "ended"].includes(get().phase);

  const end = (error: CallState["error"] = null) => {
    if (!isLive()) return;
    release();
    set({ phase: "ended", endedAt: Date.now(), error });
  };

  const fail = (error: unknown) => {
    const code = (error as { code?: number } | null)?.code;
    end(
      MICROPHONE_ERRORS.includes(code ?? 0)
        ? "microphone"
        : isAssignedToOther(error)
          ? "taken"
          : "failed",
    );
  };

  return {
    ...IDLE,

    start: async (target) => {
      if (isLive()) return;
      set({ ...IDLE, phase: "connecting", target, name: target.name });
      const isCurrent = () => isLive() && get().target === target;

      try {
        const [{ Device }, setup] = await Promise.all([
          import("@twilio/voice-sdk"),
          requestCall(target.organizationId, target),
        ]);
        if (!isCurrent()) return;
        set({
          contactId: setup.contact_id,
          name: setup.contact_name || target.name,
          recorded: setup.recorded,
        });

        const getUserMedia = async (constraints: MediaStreamConstraints) => {
          const setWaiting = (waitingForMicrophone: boolean) => {
            if (isCurrent()) set({ waitingForMicrophone });
          };
          const timer = setTimeout(() => setWaiting(true), SLOW_MICROPHONE_MS);
          try {
            return await navigator.mediaDevices.getUserMedia(constraints);
          } finally {
            clearTimeout(timer);
            setWaiting(false);
          }
        };

        device = new Device(setup.token, { getUserMedia } as object);
        const outgoing = await device.connect({
          params: { call_id: setup.call_id },
        });
        if (!isCurrent()) {
          outgoing.disconnect();
          return;
        }

        call = outgoing;
        void keepScreenOn();
        outgoing.on("ringing", () => set({ phase: "ringing" }));
        outgoing.on("accept", () =>
          set({ phase: "active", answeredAt: Date.now() }),
        );
        outgoing.on("disconnect", () => end());
        outgoing.on("cancel", () => end());
        outgoing.on("error", fail);
      } catch (error) {
        if (isCurrent()) fail(error);
      }
    },

    hangUp: () => {
      call?.disconnect();
      end();
    },

    toggleMute: () => {
      const muted = !get().muted;
      call?.mute(muted);
      set({ muted });
    },

    dismiss: () => {
      if (!isLive()) set(IDLE);
    },
  };
});

export default useCallStore;
