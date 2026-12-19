import React from 'react';
import { CheckCircle2, XCircle, AlertTriangle, MinusCircle, ShieldCheck, Sparkles } from 'lucide-react';

const STATUS_CONFIG = {
  PASS: {
    bg: 'bg-[#ECFDF5]',
    border: 'border-[#A7F3D0]',
    text: 'text-[#065F46]',
    dot: 'bg-[#10B981]',
    icon: CheckCircle2,
    label: 'PASS',
  },
  BLOCKER: {
    bg: 'bg-[#FEF2F2]',
    border: 'border-[#FECACA]',
    text: 'text-[#991B1B]',
    dot: 'bg-[#EF4444]',
    icon: XCircle,
    label: 'BLOCKER',
  },
  UNKNOWN: {
    bg: 'bg-[#FFFBEB]',
    border: 'border-[#FDE68A]',
    text: 'text-[#92400E]',
    dot: 'bg-[#F59E0B]',
    icon: AlertTriangle,
    label: 'UNKNOWN',
  },
  'N/A': {
    bg: 'bg-[#F1F5F9]',
    border: 'border-[#CBD5E1]',
    text: 'text-[#475569]',
    dot: 'bg-[#64748B]',
    icon: MinusCircle,
    label: 'N/A',
  },
  VERIFIED: {
    bg: 'bg-[#ECFDF5]',
    border: 'border-[#A7F3D0]',
    text: 'text-[#065F46]',
    dot: 'bg-[#10B981]',
    icon: ShieldCheck,
    label: 'VERIFIED',
  },
  ESTIMATE: {
    bg: 'bg-[#FFFBEB]',
    border: 'border-[#FDE68A]',
    text: 'text-[#92400E]',
    dot: 'bg-[#F59E0B]',
    icon: Sparkles,
    label: 'AI ESTIMATE',
  },
};

export function StatusBadge({ status, size = 'sm', labelOverride, showIcon = true, className = '' }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.UNKNOWN;
  const Icon = cfg.icon;

  const sizeStyles =
    size === 'xs'
      ? 'px-1.5 py-0.5 text-[10px] gap-1'
      : size === 'md'
        ? 'px-2.5 py-1 text-xs gap-1.5'
        : 'px-2 py-0.5 text-[11px] gap-1';

  return (
    <span
      className={`inline-flex items-center font-semibold tracking-[0.03em] rounded-full border whitespace-nowrap ${cfg.bg} ${cfg.border} ${cfg.text} ${sizeStyles} ${className}`}
    >
      {showIcon ? (
        <Icon className={size === 'xs' ? 'w-2.5 h-2.5 shrink-0' : 'w-3 h-3 shrink-0'} strokeWidth={2.2} />
      ) : (
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dot}`} />
      )}
      <span>{labelOverride || cfg.label}</span>
    </span>
  );
}

export function getStatusColorHex(status) {
  switch (status) {
    case 'PASS':
      return '#10B981';
    case 'BLOCKER':
      return '#EF4444';
    case 'UNKNOWN':
      return '#F59E0B';
    case 'N/A':
      return '#64748B';
    default:
      return '#F59E0B';
  }
}
