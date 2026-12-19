import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  const btnStyle =
    variant === 'danger'
      ? 'bg-[#EF4444] hover:bg-[#DC2626] text-white'
      : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white';

  const iconBg = variant === 'danger' ? 'bg-[#FEF2F2] text-[#EF4444]' : 'bg-[#EFF6FF] text-[#2563EB]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 backdrop-blur-[2px] p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#E2E8F0] shadow-floating overflow-hidden animate-slide-up">
        <div className="flex items-start justify-between gap-3 p-5 pb-4">
          <div className="flex items-start gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
              <AlertTriangle className="w-[18px] h-[18px]" strokeWidth={2} />
            </div>
            <div>
              <h3 className="text-[15px] font-semibold text-[#0F172A]">{title}</h3>
              <p className="mt-1 text-[13px] text-[#64748B] leading-relaxed">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-[#94A3B8] hover:text-[#0F172A] p-1 rounded-lg transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-1.5 rounded-lg text-[13px] font-medium text-[#475569] bg-white border border-[#E2E8F0] hover:bg-[#F1F5F9] transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors shadow-xs ${btnStyle}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
