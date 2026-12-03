import type { ReactNode } from "react";

export function ActionFeedback({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div role={error ? "alert" : "status"}
    className={"rounded-md border px-3 py-2 text-sm " + (error ? "border-red-200 bg-red-50 text-red-900" : "border-emerald-200 bg-emerald-50 text-emerald-900")}>
    {children}
  </div>;
}

export function SuccessToast({ children, onDismiss }: { children: ReactNode; onDismiss: () => void }) {
  return <div className="fixed bottom-4 right-4 z-30 flex w-[calc(100%-2rem)] max-w-xs items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-2 text-emerald-900 shadow-md">
    <p role="status" className="px-2 text-sm font-medium">{children}</p>
    <button className="button outline" type="button" onClick={onDismiss}>Dismiss</button>
  </div>;
}
