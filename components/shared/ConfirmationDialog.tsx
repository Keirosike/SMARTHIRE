"use client";

import { useEffect, useId, useRef } from "react";

export function ConfirmationDialog({ title, description, confirmLabel, onClose, onConfirm }: {
  title: string; description: string; confirmLabel: string; onClose: () => void; onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element?.showModal();
    cancel.current?.focus();
    return () => {
      element?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);
  return <dialog ref={dialog} aria-labelledby={id} aria-describedby={id + "-description"}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-auto rounded-lg border border-slate-200 p-5 text-slate-900 shadow-xl backdrop:bg-slate-950/50">
    <h2 id={id} className="text-lg font-bold">{title}</h2>
    <p id={id + "-description"} className="muted mt-2 text-sm">{description}</p>
    <div className="mt-4 flex flex-wrap gap-2">
      <button ref={cancel} className="button outline" type="button" onClick={onClose}>Cancel</button>
      <button className="button primary" type="button" onClick={onConfirm}>{confirmLabel}</button>
    </div>
  </dialog>;
}
