import React from 'react';
import { Bot, Check, Wifi, WifiOff, ArrowLeftRight, TrendingUp } from 'lucide-react';
import { StatusBadge } from './StatusBadge';

export function RobotCard({ robot, selected, onToggle, compact = true, matchSummary = null }) {
  return (
    <button
      type="button"
      onClick={() => onToggle(robot.id)}
      className={`group w-full text-left rounded-xl border transition-all duration-150 ${
        selected
          ? 'bg-[#EFF6FF]/60 border-[#2563EB] shadow-[0_0_0_1px_rgba(37,99,235,0.22)]'
          : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1] hover:bg-[#F8FAFC]'
      } ${compact ? 'p-3' : 'p-4'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 transition-colors ${
              selected
                ? 'bg-[#2563EB] border-[#1D4ED8] text-white'
                : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] group-hover:border-[#CBD5E1]'
            }`}
          >
            <Bot className="w-4 h-4" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[#0F172A] truncate leading-tight">{robot.name}</p>
            <p className="text-[11px] text-[#64748B] truncate mt-0.5">{robot.category}</p>
          </div>
        </div>

        <span
          className={`w-[18px] h-[18px] rounded-md border flex items-center justify-center shrink-0 transition-colors ${
            selected
              ? 'bg-[#2563EB] border-[#2563EB] text-white'
              : 'bg-white border-[#CBD5E1] text-transparent group-hover:border-[#94A3B8]'
          }`}
        >
          <Check className="w-3 h-3" strokeWidth={3} />
        </span>
      </div>

      {/* Specs grid */}
      <div className={`grid grid-cols-3 gap-1.5 ${compact ? 'mt-2.5 pt-2.5' : 'mt-3.5 pt-3'} border-t border-[#E2E8F0]/80`}>
        <div className="flex flex-col">
          <span className="inline-flex items-center gap-1 text-[10px] text-[#64748B] font-medium">
            <ArrowLeftRight className="w-2.5 h-2.5 text-[#94A3B8]" />
            Clearance
          </span>
          <span className="font-mono-tech text-[11px] font-semibold text-[#0F172A] mt-0.5">
            {robot.clearanceCm} cm
          </span>
        </div>

        <div className="flex flex-col">
          <span className="inline-flex items-center gap-1 text-[10px] text-[#64748B] font-medium">
            <TrendingUp className="w-2.5 h-2.5 text-[#94A3B8]" />
            Max Slope
          </span>
          <span className="font-mono-tech text-[11px] font-semibold text-[#0F172A] mt-0.5">
            {robot.maxSlopeDeg}°
          </span>
        </div>

        <div className="flex flex-col">
          <span className="inline-flex items-center gap-1 text-[10px] text-[#64748B] font-medium">
            {robot.wifiRequired ? (
              <Wifi className="w-2.5 h-2.5 text-[#2563EB]" />
            ) : (
              <WifiOff className="w-2.5 h-2.5 text-[#94A3B8]" />
            )}
            Wi-Fi
          </span>
          <span className="text-[11px] font-semibold text-[#0F172A] mt-0.5">
            {robot.wifiRequired ? 'Req.' : 'Not req.'}
          </span>
        </div>
      </div>

      {matchSummary && (
        <div className="mt-2.5 pt-2 border-t border-[#E2E8F0]/80 flex items-center justify-between gap-2">
          <StatusBadge status={matchSummary.overallStatus} size="xs" />
          <span className="font-mono-tech text-[10px] text-[#64748B]">
            {matchSummary.counts.passed}P · {matchSummary.counts.blockers}B · {matchSummary.counts.unknowns}U
          </span>
        </div>
      )}
    </button>
  );
}
