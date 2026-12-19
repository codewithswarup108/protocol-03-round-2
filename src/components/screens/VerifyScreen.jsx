import React, { useState } from 'react';
import {
  CheckSquare,
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import { FloorPlanCanvas } from '../FloorPlanCanvas';
import { StatusBadge } from '../StatusBadge';
import { getPrimaryPropertyKey, getVerificationStats } from '../../utils/rulesEngine';

export function VerifyScreen({
  facility,
  evaluationByFeature,
  selectedFeatureId,
  onSelectFeature,
  onAddFeatureAt,
  canvasProps,
  onApplyDemoVerifiedPreset,
  onContinueToMatch,
  customImageUrl,
}) {
  const [filter, setFilter] = useState('all');
  const [showConceptStrip, setShowConceptStrip] = useState(true);
  const stats = getVerificationStats(facility.features);

  const filteredFeatures = facility.features.filter((f) => {
    const pk = getPrimaryPropertyKey(f);
    const verified = pk && f.properties[pk]?.humanVerified;
    const status = evaluationByFeature?.[f.id]?.worstStatus;
    if (filter === 'unverified') return !verified;
    if (filter === 'verified') return verified;
    if (filter === 'blockers') return status === 'BLOCKER';
    return true;
  });

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Verification Progress Bar Header */}
      <div className="bg-white border-b border-[#E2E8F0] px-4 py-3 space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center shrink-0">
              <CheckSquare className="w-4 h-4 text-[#059669]" />
            </div>
            <div>
              <h1 className="text-[14.5px] font-semibold text-[#0F172A]">
                Verify Spatial Measurements
              </h1>
              <p className="text-[11.5px] text-[#64748B]">
                Confirm each property individually before robot compatibility matching.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {stats.remainingFeatures > 0 && (
              <button
                type="button"
                onClick={onApplyDemoVerifiedPreset}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] hover:bg-[#FEF3C7] text-[#92400E] text-[11.5px] font-semibold transition-colors"
                title="Load verified demo preset measurements while keeping Wi-Fi W1 unknown"
              >
                <Sparkles className="w-3 h-3" />
                Load Demo Preset
              </button>
            )}

            <button
              type="button"
              onClick={onContinueToMatch}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12px] font-semibold transition-colors shadow-xs"
            >
              <span>Match Robots</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* KPI Pills + Progress Meter */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 border-t border-[#F1F5F9]">
          <div className="flex items-center gap-4 text-[12px]">
            <span className="text-[#64748B]">
              Total: <strong className="font-mono-tech text-[#0F172A]">{stats.totalFeatures}</strong>
            </span>
            <span className="inline-flex items-center gap-1 text-[#065F46]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
              Verified: <strong className="font-mono-tech">{stats.verifiedFeatures}</strong>
            </span>
            <span className="inline-flex items-center gap-1 text-[#92400E]">
              <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B]" />
              Remaining: <strong className="font-mono-tech">{stats.remainingFeatures}</strong>
            </span>
            <span className="hidden md:inline text-[#64748B] text-[11.5px]">
              ({stats.verifiedProperties}/{stats.totalProperties} individual properties signed off)
            </span>
          </div>

          <div className="flex-1 min-w-[140px] flex items-center gap-2.5">
            <div className="flex-1 h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#10B981] transition-all duration-300"
                style={{ width: `${stats.progressPct}%` }}
              />
            </div>
            <span className="font-mono-tech text-[11.5px] font-semibold text-[#0F172A] min-w-[34px] text-right">
              {stats.progressPct}%
            </span>
          </div>
        </div>
      </div>

      {/* Compact Value-Prop Callout (Dismissible) */}
      {showConceptStrip && (
        <div className="bg-[#EFF6FF] border-b border-[#BFDBFE] px-4 py-2 flex items-center justify-between gap-3 text-[12px] text-[#1E3A8A] shrink-0">
          <p className="leading-snug">
            <strong>Core Idea:</strong> Verify real doorway widths, ramp slopes &amp; Wi-Fi zones below so our engine tells you which robots can safely operate —{' '}
            <span className="font-mono-tech font-semibold">D2 = 80 cm</span> passes CareBot (70 cm) but blocks CargoMax (95 cm, <span className="text-[#DC2626] font-semibold">-15 cm</span>). Unverified items never PASS.
          </p>
          <button
            type="button"
            onClick={() => setShowConceptStrip(false)}
            className="text-[11px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap shrink-0"
          >
            Got it
          </button>
        </div>
      )}

      {/* Hero Floor Plan Canvas */}
      <div className="flex-1 min-h-[320px] relative">
        <FloorPlanCanvas
          facility={facility}
          evaluationByFeature={evaluationByFeature}
          selectedFeatureId={selectedFeatureId}
          onSelectFeature={onSelectFeature}
          onAddFeatureAt={onAddFeatureAt}
          customImageUrl={customImageUrl}
          {...canvasProps}
        />
      </div>

      {/* Bottom Interactive Feature Queue */}
      <div className="bg-white border-t border-[#E2E8F0] px-4 py-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1">
            {[
              { id: 'all', label: `All (${facility.features.length})` },
              { id: 'unverified', label: `Unverified (${stats.remainingFeatures})` },
              { id: 'verified', label: `Verified (${stats.verifiedFeatures})` },
              { id: 'blockers', label: 'Blockers' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                  filter === tab.id
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="hidden sm:inline text-[11px] text-[#94A3B8]">
            Select a chip or canvas pin to edit in Inspector →
          </span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {filteredFeatures.length === 0 ? (
            <span className="text-[12px] text-[#94A3B8] py-1">
              No features match this filter.
            </span>
          ) : (
            filteredFeatures.map((f) => {
              const pk = getPrimaryPropertyKey(f);
              const prop = pk ? f.properties[pk] : null;
              const isSelected = f.id === selectedFeatureId;
              const valLabel =
                prop?.ruleKey === 'wifiRequired'
                  ? prop.humanVerified
                    ? String(prop.verified).toUpperCase()
                    : 'UNVERIFIED'
                  : prop
                    ? `${prop.humanVerified ? prop.verified : prop.estimated ?? '?'} ${prop.unit}`
                    : '—';

              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onSelectFeature(f.id)}
                  className={`flex items-center gap-2.5 px-3 py-1.5 rounded-xl border shrink-0 transition-all text-left ${
                    isSelected
                      ? 'bg-[#EFF6FF] border-[#2563EB] shadow-xs'
                      : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1]'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-tech text-[11px] font-bold text-[#0F172A]">
                        {f.code}
                      </span>
                      <span className="text-[11px] font-medium text-[#475569] truncate max-w-[110px]">
                        {f.name}
                      </span>
                    </div>
                    <p className="font-mono-tech text-[10px] text-[#64748B] mt-0.5">{valLabel}</p>
                  </div>
                  <StatusBadge
                    status={prop?.humanVerified ? 'VERIFIED' : 'UNKNOWN'}
                    labelOverride={prop?.humanVerified ? 'Verified' : 'Unverified'}
                    size="xs"
                    showIcon={false}
                  />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
