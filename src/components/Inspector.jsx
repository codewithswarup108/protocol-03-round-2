import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Save,
  X,
  Wifi,
  WifiOff,
  HelpCircle,
  ShieldCheck,
  Bot,
  MousePointerClick,
  MapPin,
} from 'lucide-react';
import { FEATURE_TYPES } from '../data/facilities';
import { getPrimaryPropertyKey, evaluateFeatureForRobot } from '../utils/rulesEngine';
import { StatusBadge } from './StatusBadge';

export function Inspector({
  feature,
  selectedRobots,
  evaluationEntry,
  onSaveFeature,
  onRequestDeleteFeature,
  mobileOpen = false,
  onCloseMobile,
}) {
  const [draftName, setDraftName] = useState('');
  const [draftType, setDraftType] = useState('doorway');
  const [draftZone, setDraftZone] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftProperties, setDraftProperties] = useState({});
  const [isDirty, setIsDirty] = useState(false);

  // Sync draft state when selected feature changes
  useEffect(() => {
    if (!feature) {
      setIsDirty(false);
      return;
    }
    setDraftName(feature.name || '');
    setDraftType(feature.type || 'doorway');
    setDraftZone(feature.zone || '');
    setDraftNotes(feature.notes || '');
    setDraftProperties(JSON.parse(JSON.stringify(feature.properties || {})));
    setIsDirty(false);
  }, [feature]);

  const updatePropertyField = (propKey, field, value) => {
    setDraftProperties((prev) => ({
      ...prev,
      [propKey]: {
        ...prev[propKey],
        [field]: value,
      },
    }));
    setIsDirty(true);
  };

  const handleSave = () => {
    if (!feature) return;
    onSaveFeature({
      ...feature,
      name: draftName.trim() || feature.name,
      type: draftType,
      zone: draftZone.trim() || feature.zone,
      notes: draftNotes,
      properties: draftProperties,
    });
    setIsDirty(false);
  };

  const primaryKey = feature ? getPrimaryPropertyKey(feature) : null;
  const primaryDraftProp = primaryKey ? draftProperties[primaryKey] : null;
  const anyUnverifiedRule = primaryDraftProp && !primaryDraftProp.humanVerified;

  // Build live preview feature so robot comparisons update smoothly as user edits
  const previewFeature = feature
    ? {
        ...feature,
        name: draftName,
        type: draftType,
        zone: draftZone,
        notes: draftNotes,
        properties: draftProperties,
      }
    : null;

  const liveChecks = previewFeature
    ? selectedRobots.map((robot) => evaluateFeatureForRobot(previewFeature, robot))
    : [];

  const body = (
    <div className="flex flex-col h-full bg-white border-l border-[#E2E8F0]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0] shrink-0">
        <div>
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#475569]">
            Feature Inspector
          </h2>
          <p className="text-[11px] text-[#94A3B8] mt-0.5">
            {feature ? `ID: ${feature.code} · Per-property verification` : 'Select a spatial pin'}
          </p>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          className="xl:hidden p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          aria-label="Close inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Empty State */}
      {!feature ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center mb-3">
            <MousePointerClick className="w-5 h-5 text-[#64748B]" strokeWidth={1.8} />
          </div>
          <h3 className="text-[14px] font-semibold text-[#0F172A]">No feature selected</h3>
          <p className="mt-1.5 text-[12.5px] text-[#64748B] leading-relaxed max-w-[230px]">
            Click any doorway, corridor, ramp, obstacle, or Wi-Fi marker on the floor plan to inspect and verify its measurements.
          </p>
          <div className="mt-5 w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-left text-[11.5px] text-[#64748B] space-y-1.5">
            <p className="font-semibold text-[#334155]">Quick tips</p>
            <p>• Verification is tracked per individual property.</p>
            <p>• Unverified AI estimates are excluded from PASS.</p>
            <p>• Use <span className="font-medium text-[#0F172A]">Add Feature</span> mode to place new pins.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {/* Title + Status Summary */}
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-[#0F172A] text-white font-mono-tech text-[11px] font-bold flex items-center justify-center shrink-0">
                    {feature.code}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#0F172A] truncate">
                      {draftName || feature.name}
                    </p>
                    <p className="text-[11px] text-[#64748B] flex items-center gap-1 truncate mt-0.5">
                      <MapPin className="w-3 h-3 shrink-0 text-[#94A3B8]" />
                      {draftZone}
                    </p>
                  </div>
                </div>
                <StatusBadge status={evaluationEntry?.worstStatus || (anyUnverifiedRule ? 'UNKNOWN' : 'PASS')} size="xs" />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] text-[11px]">
                <span className="text-[#64748B] font-medium">
                  Type: <span className="text-[#0F172A]">{FEATURE_TYPES[draftType]?.label || draftType}</span>
                </span>
                <StatusBadge
                  status={primaryDraftProp?.humanVerified ? 'VERIFIED' : 'ESTIMATE'}
                  size="xs"
                />
              </div>
            </div>

            {/* Required Amber Warning when unverified */}
            {anyUnverifiedRule && (
              <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" strokeWidth={2.2} />
                <p className="text-[11.5px] font-medium text-[#92400E] leading-relaxed">
                  AI estimate only — excluded from PASS until confirmed.
                </p>
              </div>
            )}

            {/* Metadata Editors */}
            <div className="grid grid-cols-1 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-[#475569] mb-1">
                  Feature Name
                </label>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => {
                    setDraftName(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-[12.5px] text-[#0F172A] bg-white hover:border-[#CBD5E1] transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#475569] mb-1">
                    Feature Type
                  </label>
                  <select
                    value={draftType}
                    onChange={(e) => {
                      setDraftType(e.target.value);
                      setIsDirty(true);
                    }}
                    className="w-full px-2 py-1.5 rounded-lg border border-[#E2E8F0] text-[12px] text-[#0F172A] bg-white"
                  >
                    {Object.entries(FEATURE_TYPES).map(([k, info]) => (
                      <option key={k} value={k}>
                        {info.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#475569] mb-1">
                    Location / Zone
                  </label>
                  <input
                    type="text"
                    value={draftZone}
                    onChange={(e) => {
                      setDraftZone(e.target.value);
                      setIsDirty(true);
                    }}
                    className="w-full px-2 py-1.5 rounded-lg border border-[#E2E8F0] text-[12px] text-[#0F172A] bg-white"
                  />
                </div>
              </div>
            </div>

            {/* Per-Property Measurement & Verification Section */}
            <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                  Spatial Properties
                </h3>
                <span className="text-[10px] font-medium text-[#94A3B8]">
                  Independent sign-off
                </span>
              </div>

              {Object.entries(draftProperties).map(([propKey, prop]) => {
                const isRuleProp = prop.ruleKey && prop.ruleKey !== 'informational';
                const isWifi = prop.ruleKey === 'wifiRequired';
                const isSlope = prop.ruleKey === 'maxSlopeDeg';

                return (
                  <div
                    key={propKey}
                    className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
                      prop.humanVerified
                        ? 'bg-[#ECFDF5]/35 border-[#A7F3D0]'
                        : isRuleProp
                          ? 'bg-[#FFFBEB]/40 border-[#FDE68A]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[12px] font-semibold text-[#0F172A]">{prop.label}</p>
                        <p className="text-[10px] text-[#64748B]">
                          {isRuleProp ? 'Used in robot match rules' : 'Informational metadata'}
                        </p>
                      </div>

                      {/* Per-Property Human Verified Toggle */}
                      <button
                        type="button"
                        onClick={() => {
                          const next = !prop.humanVerified;
                          setDraftProperties((prev) => ({
                            ...prev,
                            [propKey]: {
                              ...prev[propKey],
                              humanVerified: next,
                              // Pre-fill verified field from estimate if empty on toggle
                              verified:
                                next &&
                                (prev[propKey].verified === null ||
                                  prev[propKey].verified === undefined ||
                                  prev[propKey].verified === '')
                                  ? prev[propKey].estimated
                                  : prev[propKey].verified,
                            },
                          }));
                          setIsDirty(true);
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-semibold border transition-colors ${
                          prop.humanVerified
                            ? 'bg-[#10B981] text-white border-[#059669]'
                            : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#2563EB] hover:text-[#2563EB]'
                        }`}
                        title="Toggle human verification for this specific property"
                      >
                        {prop.humanVerified ? (
                          <>
                            <ShieldCheck className="w-3 h-3" />
                            Verified
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            Mark Verified
                          </>
                        )}
                      </button>
                    </div>

                    {/* Wi-Fi State Controls */}
                    {isWifi ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                          <span>Estimated (AI / Map):</span>
                          <span className="font-mono-tech font-semibold uppercase text-[#475569]">
                            {prop.estimated || 'unknown'}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[
                            { val: 'available', label: 'Available', icon: Wifi, active: 'bg-[#10B981] text-white border-[#059669]' },
                            { val: 'missing', label: 'Missing', icon: WifiOff, active: 'bg-[#EF4444] text-white border-[#DC2626]' },
                            { val: 'unknown', label: 'Unknown', icon: HelpCircle, active: 'bg-[#F59E0B] text-white border-[#D97706]' },
                          ].map((opt) => {
                            const Icon = opt.icon;
                            const isSelected = (prop.verified || 'unknown') === opt.val;
                            return (
                              <button
                                key={opt.val}
                                type="button"
                                onClick={() => updatePropertyField(propKey, 'verified', opt.val)}
                                className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border text-[10.5px] font-semibold transition-all ${
                                  isSelected
                                    ? opt.active
                                    : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#CBD5E1]'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      /* Numeric measurement editor (cm / ° / dBm / μ) */
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-lg bg-white/80 border border-[#E2E8F0] px-2.5 py-1.5">
                          <span className="block text-[10px] text-[#64748B]">Estimated</span>
                          <span className="font-mono-tech text-[12.5px] font-medium text-[#475569]">
                            {prop.estimated !== null && prop.estimated !== undefined
                              ? `${prop.estimated}${prop.unit === '°' ? '°' : ` ${prop.unit}`}`
                              : '—'}
                          </span>
                        </div>

                        <div className="rounded-lg bg-white border border-[#CBD5E1] px-2.5 py-1 focus-within:border-[#2563EB] focus-within:ring-1 focus-within:ring-[#2563EB]/20">
                          <label className="block text-[10px] text-[#64748B]">
                            Verified ({prop.unit})
                          </label>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step={isSlope ? '0.1' : prop.unit === 'μ' ? '0.05' : '1'}
                              value={
                                prop.verified === null || prop.verified === undefined
                                  ? ''
                                  : prop.verified
                              }
                              placeholder="Enter"
                              onChange={(e) => {
                                const raw = e.target.value;
                                updatePropertyField(
                                  propKey,
                                  'verified',
                                  raw === '' ? null : Number(raw)
                                );
                              }}
                              className="w-full font-mono-tech text-[12.5px] font-semibold text-[#0F172A] bg-transparent outline-none p-0"
                            />
                            <span className="font-mono-tech text-[11px] text-[#94A3B8] shrink-0">
                              {prop.unit}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Robot Requirement Comparison Table */}
            <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                  Robot Compatibility
                </h3>
                <span className="text-[10px] text-[#94A3B8]">Live preview</span>
              </div>

              {liveChecks.length === 0 ? (
                <p className="text-[11.5px] text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3">
                  Select at least one robot profile in the left sidebar to compare requirements.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {liveChecks.map((check) => (
                    <div
                      key={check.robotId}
                      className="rounded-lg border border-[#E2E8F0] bg-white p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Bot className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                          <span className="text-[12px] font-semibold text-[#0F172A] truncate">
                            {check.robotName}
                          </span>
                        </div>
                        <p className="font-mono-tech text-[10.5px] text-[#64748B] mt-0.5">
                          Req: {check.required}
                          {typeof check.required === 'number' ? ` ${check.unit}` : ''}
                          {' · '}
                          <span
                            className={
                              check.status === 'BLOCKER'
                                ? 'text-[#DC2626] font-semibold'
                                : check.status === 'PASS'
                                  ? 'text-[#059669] font-semibold'
                                  : 'text-[#B45309] font-medium'
                            }
                          >
                            {check.diffLabel}
                          </span>
                        </p>
                      </div>
                      <StatusBadge status={check.status} size="xs" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Field Notes */}
            <div className="pt-2 border-t border-[#E2E8F0]">
              <label className="block text-[11px] font-medium text-[#475569] mb-1">
                Inspection Notes
              </label>
              <textarea
                rows={2}
                value={draftNotes}
                onChange={(e) => {
                  setDraftNotes(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="Add field notes, obstacle timing, or hardware observations..."
                className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] text-[12px] text-[#0F172A] bg-white resize-none hover:border-[#CBD5E1]"
              />
            </div>
          </div>

          {/* Sticky Footer Actions */}
          <div className="p-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC]/80 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSave}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[12.5px] font-semibold transition-all shadow-xs ${
                isDirty
                  ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                  : 'bg-[#0F172A] hover:bg-[#1E293B] text-white'
              }`}
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isDirty ? 'Save Changes' : 'Saved'}</span>
            </button>

            <button
              type="button"
              onClick={() => onRequestDeleteFeature(feature)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[12.5px] font-medium text-[#DC2626] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] transition-colors"
              title="Delete feature from floor plan"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop 340px right inspector */}
      <aside className="hidden xl:block w-[340px] shrink-0 h-full overflow-hidden no-print">
        {body}
      </aside>

      {/* Tablet / Mobile slide-over / bottom drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 xl:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-[1px] animate-fade-in"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-full max-w-[360px] h-full z-50 shadow-floating animate-fade-in">
            {body}
          </aside>
        </div>
      )}
    </>
  );
}
