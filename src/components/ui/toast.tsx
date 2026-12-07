"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

export type ToastTone = "success" | "error" | "info";
export interface ToastOptions {
  text: string;
  tone?: ToastTone;
  /** One action, e.g. Undo. */
  action?: { label: string; onClick: () => void };
  /** ms; errors and toasts with an action stay longer. */
  duration?: number;
}
interface ToastItem extends Required<Omit<ToastOptions, "action">> {
  id: number;
  action?: ToastOptions["action"];
  leaving: boolean;
}

const ToastContext = createContext<(t: ToastOptions) => void>(() => {});

/** Show a confirmation or error at the bottom centre of the screen. */
export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((cur) => cur.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    window.setTimeout(() => setItems((cur) => cur.filter((t) => t.id !== id)), 180);
  }, []);

  const toast = useCallback((o: ToastOptions) => {
    const tone = o.tone ?? "success";
    const id = nextId.current++;
    const duration = o.duration ?? (tone === "error" ? 7000 : o.action ? 6500 : 4000);
    // Newest at the bottom; at most three at once.
    setItems((cur) => [...cur.slice(-2), { id, text: o.text, tone, action: o.action, duration, leaving: false }]);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toast-stack" aria-label="Notifications">
        {/* Two live regions, so errors are announced right away and confirmations politely. */}
        <div role="status" aria-live="polite" className="contents">
          {items.filter((t) => t.tone !== "error").map((t) => <Toast key={t.id} item={t} onDismiss={dismiss} />)}
        </div>
        <div role="alert" aria-live="assertive" className="contents">
          {items.filter((t) => t.tone === "error").map((t) => <Toast key={t.id} item={t} onDismiss={dismiss} />)}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

function Toast({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  const t = useTranslations("toast");
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || item.leaving) return;
    const h = window.setTimeout(() => onDismiss(item.id), item.duration);
    return () => window.clearTimeout(h);
  }, [paused, item, onDismiss]);
  const Icon = item.tone === "error" ? AlertTriangle : item.tone === "info" ? Info : CheckCircle2;
  return (
    <div
      className={`toast ${item.leaving ? "toast-leave" : "toast-enter"}`}
      data-tone={item.tone}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon size={18} aria-hidden="true" className="toast-icon shrink-0" />
      <span className="flex-1 min-w-0">{item.text}</span>
      {item.action && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            item.action!.onClick();
            onDismiss(item.id);
          }}
        >
          {item.action.label}
        </button>
      )}
      <button type="button" className="toast-close" aria-label={t("dismiss")} onClick={() => onDismiss(item.id)}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
