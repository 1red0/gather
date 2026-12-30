"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

import { useUndoKey } from "@/shared/hooks/useUndoKey";
import { useToastTimer } from "@/shared/hooks/useToastTimer";
import { t } from "@/shared/i18n";

/** A button on the message, such as Undo after a delete. */
export interface ToastAction {
  label: string;
  onClick: () => void | Promise<void>;
  /** Ctrl+Z does it too while the message shows. */
  isUndo?: boolean;
}

type ShowToast = (message: string, isError?: boolean, action?: ToastAction) => void;

const ToastContext = createContext<ShowToast | null>(null);

/** Long enough to read; much longer when there is a button to reach, by keyboard too. */
const SHOW_FOR = 3200;
const SHOW_WITH_ACTION_FOR = 20_000;

interface ToastState {
  id: number;
  message: string;
  isError: boolean;
  visible: boolean;
  action?: ToastAction | undefined;
}

function ActionButton({ action, onClick }: { action: ToastAction; onClick: () => void }) {
  const canUndo = action.isUndo === true;
  useUndoKey(canUndo, onClick);
  return (
    <button
      className="toast-action"
      type="button"
      title={canUndo ? "Ctrl+Z" : undefined}
      aria-keyshortcuts={canUndo ? "Control+Z Meta+Z" : undefined}
      onClick={onClick}
    >
      {action.label}
    </button>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>({ id: 0, message: "", isError: false, visible: false });
  const box = useRef<HTMLDivElement>(null);

  const hide = useCallback(() => setToast((current) => ({ ...current, visible: false })), []);
  const hideAfter = useToastTimer(box, toast.visible, hide);

  const show = useCallback<ShowToast>(
    (message, isError = false, action) => {
      setToast((current) => ({ id: current.id + 1, message, isError, visible: true, action }));
      hideAfter(action ? SHOW_WITH_ACTION_FOR : SHOW_FOR);
    },
    [hideAfter],
  );

  const action = toast.visible ? toast.action : undefined;
  const act = () => {
    hide();
    void action?.onClick();
  };

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        className={`toast${toast.visible ? " visible" : ""}${toast.isError ? " error" : ""}${action ? " has-action" : ""}`}
        role="status"
        aria-live="polite"
        ref={box}
        data-about-row
      >
        <span className="toast-icon" aria-hidden="true">
          {toast.isError ? "!" : "✓"}
        </span>
        {/* The key replays the entry animation when a new message replaces a shown one. */}
        <span className="toast-message" key={toast.id}>
          {toast.message}
        </span>
        {action && <ActionButton action={action} onClick={act} />}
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
