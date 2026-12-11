import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Alert, type AlertTone } from "./alert";

type ToastTone = "success" | "info" | "warning" | "error";
type ToastItem = { id: number; tone: ToastTone; title: string; message?: string };

type ToastContextValue = {
  success: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
  warning: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  dismiss: (id: number) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const toneMap: Record<ToastTone, AlertTone> = {
  success: "success",
  info: "info",
  warning: "warning",
  error: "danger",
};

export function ToastProvider({
  children,
  duration = 4000,
}: {
  children: ReactNode;
  duration?: number;
}) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (tone: ToastTone, title: string, message?: string) => {
      const id = ++counter.current;
      setItems((prev) => [...prev, { id, tone, title, message }]);
      if (duration > 0) setTimeout(() => dismiss(id), duration);
    },
    [dismiss, duration],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      success: (t, m) => push("success", t, m),
      info: (t, m) => push("info", t, m),
      warning: (t, m) => push("warning", t, m),
      error: (t, m) => push("error", t, m),
      dismiss,
    }),
    [push, dismiss],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 top-4 z-60 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-3"
      >
        {items.map((t) => (
          <Alert
            key={t.id}
            tone={toneMap[t.tone]}
            title={t.title}
            onClose={() => dismiss(t.id)}
            className="pointer-events-auto neu-raised"
          >
            {t.message}
          </Alert>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast harus dipakai di dalam <ToastProvider>");
  return ctx;
}
