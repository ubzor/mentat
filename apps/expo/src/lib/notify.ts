import { create } from "zustand";

/**
 * Top-of-screen toast bus (stage 0010 pt.2). Non-React code (the
 * voice-input engine) cannot call gluestack's `useGToast` hook, so it
 * posts a request here; `<ToastBridge/>` (mounted in the root layout,
 * under the ToastProvider) renders it at the top of the screen — the
 * same style used by the food add/edit toasts.
 */
interface ToastRequest {
  id: number;
  /** i18n key resolved by the bridge (see translations.ts). */
  key: string;
  /** Optional extra detail appended to the message. */
  detail?: string | null;
}

interface ToastBusState {
  current: ToastRequest | null;
  request: (key: string, detail?: string | null) => void;
}

let seq = 0;
export const useToastBus = create<ToastBusState>((set) => ({
  current: null,
  request: (key, detail = null) => set({ current: { id: ++seq, key, detail } }),
}));

/** Fire a top-of-screen toast from anywhere (React or plain code). */
export function notify(key: string, detail?: string | null): void {
  useToastBus.getState().request(key, detail);
}
