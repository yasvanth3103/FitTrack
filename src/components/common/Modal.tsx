import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, X } from "lucide-react";

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Run once per open: focus the first control, close on Escape, lock page scroll.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>("input, select, textarea, button:not(.icon-button)");
    first?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; previous?.focus?.(); };
  }, []);

  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className={`modal ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
      <div className="modal-head"><h3>{title}</h3><button type="button" className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={18}/></button></div>
      {children}
    </div>
  </div>;
}

export function ConfirmDialog({ title, message, confirmLabel = "Delete", onConfirm, onCancel }: {
  title: string; message: ReactNode; confirmLabel?: string; onConfirm: () => Promise<void> | void; onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return <Modal title={title} onClose={() => { if (!busy) onCancel(); }}>
    <div className="confirm-body"><span className="confirm-icon"><AlertTriangle size={20}/></span><div>{message}</div></div>
    <div className="form-actions">
      <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
      <button type="button" className="btn btn-danger" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await onConfirm(); } finally { setBusy(false); }
      }}>{busy ? "Working…" : confirmLabel}</button>
    </div>
  </Modal>;
}

export function FormActions({ onCancel, busy, label }: { onCancel: () => void; busy: boolean; label: string }) {
  return <div className="form-actions full">
    <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
    <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : label}</button>
  </div>;
}
