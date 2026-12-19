import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useAppContext } from '../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useAppContext();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)]"
    >
      {toasts.map((toast) => {
        const icon =
          toast.tone === 'error' ? (
            <AlertTriangle className="h-4 w-4 text-[#EF231A] shrink-0" />
          ) : toast.tone === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
          ) : toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          ) : (
            <Info className="h-4 w-4 text-zinc-300 shrink-0" />
          );

        const borderClass =
          toast.tone === 'error'
            ? 'border-[#EF231A]/45'
            : toast.tone === 'warning'
            ? 'border-amber-500/40'
            : toast.tone === 'success'
            ? 'border-emerald-500/40'
            : 'border-white/15';

        return (
          <div
            key={toast.id}
            role="status"
            className={`flex items-start gap-3 rounded-[4px] border ${borderClass} bg-[#18181D]/95 backdrop-blur-md px-4 py-3 text-sm text-zinc-100 shadow-2xl`}
          >
            <div className="mt-0.5">{icon}</div>
            <p className="flex-1 text-[13px] leading-snug text-zinc-200">{toast.text}</p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-zinc-500 hover:text-white transition-colors p-0.5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
