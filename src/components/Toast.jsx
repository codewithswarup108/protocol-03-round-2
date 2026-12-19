import React, { useEffect } from 'react';
import { CheckCircle2, AlertTriangle, Info, X, XCircle } from 'lucide-react';

const TOAST_STYLES = {
  success: {
    border: 'border-[#A7F3D0]',
    bg: 'bg-white',
    iconColor: 'text-[#10B981]',
    icon: CheckCircle2,
  },
  warning: {
    border: 'border-[#FDE68A]',
    bg: 'bg-white',
    iconColor: 'text-[#F59E0B]',
    icon: AlertTriangle,
  },
  error: {
    border: 'border-[#FECACA]',
    bg: 'bg-white',
    iconColor: 'text-[#EF4444]',
    icon: XCircle,
  },
  info: {
    border: 'border-[#BFDBFE]',
    bg: 'bg-white',
    iconColor: 'text-[#2563EB]',
    icon: Info,
  },
};

export function ToastStack({ toasts, onDismiss }) {
  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function ToastItem({ toast, onDismiss }) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), toast.duration || 4200);
    return () => clearTimeout(timer);
  }, [toast.id, toast.duration, onDismiss]);

  const style = TOAST_STYLES[toast.type] || TOAST_STYLES.info;
  const Icon = style.icon;

  return (
    <div
      className={`pointer-events-auto animate-slide-up flex items-start gap-3 rounded-xl border ${style.border} ${style.bg} px-4 py-3 shadow-floating`}
      role="status"
    >
      <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${style.iconColor}`} strokeWidth={2.2} />
      <div className="min-w-0 flex-1">
        {toast.title && <p className="text-[12px] font-semibold text-[#0F172A]">{toast.title}</p>}
        <p className="text-[12px] text-[#475569] leading-relaxed">{toast.message}</p>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="text-[#94A3B8] hover:text-[#0F172A] p-0.5 rounded-md transition-colors"
        aria-label="Dismiss notification"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
