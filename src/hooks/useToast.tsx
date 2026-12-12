import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

type Toast = { id: number; kind: "success" | "error"; message: string };
type ToastApi = { success: (m: string) => void; error: (m: string) => void };

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts(t => t.filter(x => x.id !== id)), []);
  const push = useCallback((kind: Toast["kind"], message: string) => {
    const id = nextId.current++;
    setToasts(t => [...t.slice(-3), { id, kind, message }]);
    window.setTimeout(() => dismiss(id), kind === "error" ? 7000 : 3500);
  }, [dismiss]);

  const api = useMemo<ToastApi>(() => ({ success: m => push("success", m), error: m => push("error", m) }), [push]);

  return <ToastContext.Provider value={api}>
    {children}
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map(t => <div key={t.id} className={`toast toast-${t.kind}`}>
        {t.kind === "success" ? <CheckCircle2 size={17}/> : <AlertCircle size={17}/>}
        <span>{t.message}</span>
        <button className="icon-button" onClick={() => dismiss(t.id)} aria-label="Dismiss notification"><X size={15}/></button>
      </div>)}
    </div>
  </ToastContext.Provider>;
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
