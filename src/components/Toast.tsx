import { CheckCircle2, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'success' | 'info' | 'warning';
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const isSuccess = toast.tone !== 'info' && toast.tone !== 'warning';

  return (
    <div className="fixed bottom-5 right-5 z-[60] no-print">
      <div className="flex items-center gap-3 rounded-lg bg-slate-900 px-4 py-3 text-sm text-white shadow-lg border border-slate-800 max-w-sm">
        {isSuccess ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
        ) : (
          <Info className="h-4 w-4 shrink-0 text-amber-400" />
        )}
        <span className="leading-snug">{toast.text}</span>
        <button
          onClick={onDismiss}
          className="ml-1 text-slate-400 hover:text-white cursor-pointer"
          aria-label="Tutup notifikasi"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
