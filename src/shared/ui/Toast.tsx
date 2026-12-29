"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { t } from "@/shared/i18n";

/** A button on the message, such as Undo after a delete. */
export interface ToastAction {
  label: string;
  onClick: () => void | Promise<void>;
}

type ShowToast = (message: string, isError?: boolean, action?: ToastAction) => void;

const ToastContext = createContext<ShowToast | null>(null);

/** Long enough to read; longer when there is a button to reach. */
const SHOW_FOR = 3200;
const SHOW_WITH_ACTION_FOR = 7000;

interface ToastState {
  id: number;
  message: string;
  isError: boolean;
  visible: boolean;
  action?: ToastAction | undefined;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>({ id: 0, message: "", isError: false, visible: false });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const duration = useRef(SHOW_FOR);
  const box = useRef<HTMLDivElement>(null);

  const hide = useCallback(() => setToast((current) => ({ ...current, visible: false })), []);
  const schedule = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(hide, duration.current);
  }, [hide]);

  const show = useCallback<ShowToast>(
    (message, isError = false, action) => {
      duration.current = action ? SHOW_WITH_ACTION_FOR : SHOW_FOR;
      setToast((current) => ({ id: current.id + 1, message, isError, visible: true, action }));
      schedule();
    },
    [schedule],
  );

  useEffect(() => () => clearTimeout(timer.current), []);

  // Keep the message while the pointer rests on it, so Undo stays in reach.
  useEffect(() => {
    const element = box.current;
    if (!element || !toast.visible) return;
    const stay = () => clearTimeout(timer.current);
    element.addEventListener("mouseenter", stay);
    element.addEventListener("mouseleave", schedule);
    return () => {
      element.removeEventListener("mouseenter", stay);
      element.removeEventListener("mouseleave", schedule);
    };
  }, [toast.visible, schedule]);

  const action = toast.visible ? toast.action : undefined;

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        className={`toast${toast.visible ? " visible" : ""}${toast.isError ? " error" : ""}${action ? " has-action" : ""}`}
        role="status"
        aria-live="polite"
        ref={box}
      >
        <span className="toast-icon" aria-hidden="true">
          {toast.isError ? "!" : "✓"}
        </span>
        {/* The key replays the entry animation when a new message replaces a shown one. */}
        <span className="toast-message" key={toast.id}>
          {toast.message}
        </span>
        {action && (
          <button
            className="toast-action"
            type="button"
            onClick={() => {
              hide();
              void action.onClick();
            }}
          >
            {action.label}
          </button>
        )}
        {toast.visible && (
          <button className="toast-close" type="button" aria-label={t("Dismiss message")} onClick={hide}>
            ×
          </button>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ShowToast {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside <ToastProvider>");
  return context;
}
