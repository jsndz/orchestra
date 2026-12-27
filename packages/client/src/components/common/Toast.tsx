import { useState, useEffect } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  message: string;
}

type Listener = (toasts: ToastMessage[]) => void;
let toastsState: ToastMessage[] = [];
const listeners = new Set<Listener>();
const timers = new Map<string, number>();

function notify() {
  listeners.forEach((listener) => listener([...toastsState]));
}

function push(type: ToastMessage["type"], message: string, duration: number) {
  const id = Math.random().toString(36).substring(2, 9);
  toastsState = [...toastsState, { id, type, message }];
  notify();
  const timer = window.setTimeout(() => toast.dismiss(id), duration);
  timers.set(id, timer);
}

export const toast = {
  success(message: string) {
    push("success", message, 4000);
  },
  error(message: string) {
    push("error", message, 5000);
  },
  info(message: string) {
    push("info", message, 4000);
  },
  dismiss(id: string) {
    const timer = timers.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.delete(id);
    }
    toastsState = toastsState.filter((t) => t.id !== id);
    notify();
  },
};

export function ToastContainer() {
  const [toasts, setToasts] = useState<ToastMessage[]>(toastsState);

  useEffect(() => {
    listeners.add(setToasts);
    return () => {
      listeners.delete(setToasts);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-10 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const isSuccess = t.type === "success";
        const isError = t.type === "error";

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 p-3 rounded-none border backdrop-blur-md shadow-2xl transition-[opacity,transform] animate-in fade-in slide-in-from-bottom-2 duration-150 ${
              isSuccess
                ? "bg-card/95 border-emerald-500/40 text-emerald-200"
                : isError
                ? "bg-card/95 border-red-500/40 text-red-200"
                : "bg-card/95 border-white/15 text-foreground"
            }`}
          >
            <div className="mt-0.5 shrink-0">
              {isSuccess && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
              {isError && <AlertCircle className="w-4 h-4 text-red-400" />}
              {!isSuccess && !isError && <Info className="w-4 h-4 text-accent" />}
            </div>
            <p className="text-xs font-mono leading-relaxed flex-1 break-words">{t.message}</p>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => toast.dismiss(t.id)}
              className="shrink-0 p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer focus-visible:outline-1 focus-visible:outline-accent"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
