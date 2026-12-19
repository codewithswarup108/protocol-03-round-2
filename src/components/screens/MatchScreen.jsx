import React from 'react';
import {
  GitCompareArrows,
  Play,
  ArrowRight,
  Info,
  Route as RouteIcon,
  Bot,
  Filter,
} from 'lucide-react';
import { FloorPlanCanvas } from '../FloorPlanCanvas';
import { StatusBadge } from '../StatusBadge';

export function MatchScreen({
  facility,
  robots,
  selectedRobotIds,
  onToggleRobot,
  evaluation,
  selectedFeatureId,
  onSelectFeature,
  onAddFeatureAt,
  canvasProps,
  onRunMatchCheck,
  matchTimestamp,
  onContinueToReport,
  onOpenSimulation,
  customImageUrl,
}) {
  const [statusFilter, setStatusFilter] = React.useState('ALL');
  const selectedRobots = robots.filter((r) => selectedRobotIds.includes(r.id));

  const filteredChecks = evaluation.checks.filter((c) => {
    if (statusFilter === 'ALL') return true;
    return c.status === statusFilter;
  });

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-[#F8FAFC]">
      {/* Top Match Control Header */}
      <div className="bg-white border-b border-[#E2E8F0] px-4 sm:px-6 py-4 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center shrink-0">
              <GitCompareArrows className="w-[18px] h-[18px] text-[#2563EB]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-[16px] font-semibold text-[#0F172A]">
                  Match Robots to Facility
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F1F5F9] border border-[#CBD5E1] text-[10.5px] font-medium text-[#475569]">
                  <Info className="w-3 h-3 text-[#64748B]" />
                  {evaluation.source === 'backend' ? 'Backend evaluation' : 'Preview calculations'}
                </span>
              </div>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                Deterministic rules compare verified spatial values against robot clearance, slope, and Wi-Fi requirements.
                {matchTimestamp && (
                  <span className="font-mono-tech text-[#94A3B8]"> · Last run {matchTimestamp}</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRunMatchCheck}
              disabled={selectedRobotIds.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#CBD5E1] text-white text-[12.5px] font-semibold shadow-xs transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Run Match Check</span>
            </button>
            <button type="button" onClick={onOpenSimulation}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] text-[12.5px] font-semibold">
              <RouteIcon className="w-3.5 h-3.5" /> Simulate route
            </button>
            <button
              type="button"
              onClick={onContinueToReport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-[12.5px] font-semibold transition-colors"
            >
              <span>View Report</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Robot Selection Summary Strip */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          {robots.map((robot) => {
            const isSelected = selectedRobotIds.includes(robot.id);
            const rEval = evaluation.byRobot[robot.id];
            return (
              <button
                key={robot.id}
                type="button"
                onClick={() => onToggleRobot(robot.id)}
                className={`text-left rounded-xl border p-3.5 transition-all ${
                  isSelected
                    ? 'bg-white border-[#2563EB] shadow-[0_0_0_1px_rgba(37,99,235,0.2)]'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] opacity-70 hover:opacity-100'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                        isSelected ? 'bg-[#2563EB] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      <Bot className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-[13px] font-semibold text-[#0F172A]">{robot.name}</p>
                      <p className="font-mono-tech text-[10.5px] text-[#64748B]">
                        {robot.clearanceCm} cm · {robot.maxSlopeDeg}° · {robot.wifiRequired ? 'Wi-Fi' : 'Offline OK'}
                      </p>
                    </div>
                  </div>
                  {isSelected && rEval ? (
                    <StatusBadge status={rEval.overallStatus} size="xs" />
                  ) : (
                    <span className="text-[10.5px] font-medium text-[#94A3B8]">Excluded</span>
                  )}
                </div>

                {isSelected && rEval && (
                  <div className="mt-3 pt-2.5 border-t border-[#F1F5F9] grid grid-cols-4 gap-1 text-center font-mono-tech">
                    <MiniCount label="PASS" count={rEval.counts.passed} color="text-[#059669]" />
                    <MiniCount label="BLOCK" count={rEval.counts.blockers} color="text-[#DC2626]" />
                    <MiniCount label="UNK" count={rEval.counts.unknowns} color="text-[#D97706]" />
                    <MiniCount label="N/A" count={rEval.counts.na} color="text-[#64748B]" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Content Body */}
      <div className="p-4 sm:p-6 space-y-5 max-w-[1280px] w-full mx-auto">
        {/* Compact Embedded Spatial Map Preview */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-card overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC]">
            <span className="text-[12px] font-semibold text-[#334155]">
              Spatial Compatibility Overlay — Worst-Case Status Across Selected Robots
            </span>
            <span className="text-[11px] text-[#64748B]">Click any marker to inspect or override</span>
          </div>
          <div className="h-[340px] sm:h-[380px] relative">
            <FloorPlanCanvas
              facility={facility}
              evaluationByFeature={evaluation.byFeature}
              selectedFeatureId={selectedFeatureId}
              onSelectFeature={onSelectFeature}
              onAddFeatureAt={onAddFeatureAt}
              customImageUrl={customImageUrl}
              {...canvasProps}
            />
          </div>
        </div>

        {/* Route Viability Findings */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {evaluation.routeFindings.map(({ route, perRobot }) => (
            <div key={route.id} className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-card">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      route.type === 'primary'
                        ? 'bg-[#EFF6FF] text-[#2563EB]'
                        : 'bg-[#EEF2FF] text-[#6366F1]'
                    }`}
                  >
                    <RouteIcon className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h3 className="text-[13px] font-semibold text-[#0F172A]">{route.name}</h3>
                    <p className="text-[11px] text-[#64748B] mt-0.5">{route.description}</p>
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-3 border-t border-[#F1F5F9] space-y-1.5">
                {perRobot.map((pr) => (
                  <div key={pr.robot.id} className="flex items-center justify-between text-[12px]">
                    <span className="font-medium text-[#334155]">{pr.robot.name}</span>
                    <div className="flex items-center gap-2">
                      {pr.blockers.length > 0 && (
                        <span className="font-mono-tech text-[10.5px] text-[#DC2626]">
                          Blocked at {pr.blockers.map((b) => b.featureCode).join(', ')}
                        </span>
                      )}
                      {pr.blockers.length === 0 && pr.unknowns.length > 0 && (
                        <span className="font-mono-tech text-[10.5px] text-[#B45309]">
                          Unverified: {pr.unknowns.map((u) => u.featureCode).join(', ')}
                        </span>
                      )}
                      <StatusBadge status={pr.status} size="xs" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Deterministic Rules Evaluation Table */}
        <div className="rounded-2xl bg-white border border-[#E2E8F0] shadow-card overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold text-[#0F172A]">
                Rule Evaluation Breakdown ({filteredChecks.length} checks)
              </h2>
              <p className="text-[11.5px] text-[#64748B]">
                Every check shows measured value, requirement threshold, delta, and explicit status rationale.
              </p>
            </div>

            <div className="flex items-center gap-1 bg-[#F8FAFC] p-1 rounded-lg border border-[#E2E8F0]">
              <Filter className="w-3.5 h-3.5 text-[#94A3B8] mx-1" />
              {['ALL', 'PASS', 'BLOCKER', 'UNKNOWN', 'N/A'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2 py-1 rounded-md text-[10.5px] font-semibold transition-colors ${
                    statusFilter === st
                      ? 'bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {selectedRobots.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#64748B]">
              Select one or more robot profiles above or in the left sidebar to run match calculations.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                    <th className="py-2.5 px-4">Feature</th>
                    <th className="py-2.5 px-3">Robot</th>
                    <th className="py-2.5 px-3">Measured</th>
                    <th className="py-2.5 px-3">Required</th>
                    <th className="py-2.5 px-3">Difference</th>
                    <th className="py-2.5 px-3">Verification</th>
                    <th className="py-2.5 px-4 text-right">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                  {filteredChecks.map((check) => (
                    <tr
                      key={`${check.robotId}-${check.featureId}`}
                      onClick={() => onSelectFeature(check.featureId)}
                      className={`cursor-pointer transition-colors hover:bg-[#F8FAFC] ${
                        check.featureId === selectedFeatureId ? 'bg-[#EFF6FF]/50' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tech text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#0F172A]">
                            {check.featureCode}
                          </span>
                          <div>
                            <p className="font-medium text-[#0F172A] leading-tight">{check.featureName}</p>
                            <p className="text-[10.5px] text-[#64748B]">{check.zone}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#334155] whitespace-nowrap">
                        {check.robotName}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tech font-semibold text-[#0F172A] whitespace-nowrap">
                        {check.ruleType === 'wifi'
                          ? String(check.measured || 'unknown').toUpperCase()
                          : check.measured !== null && check.measured !== undefined
                            ? `${check.measured}${check.unit === '°' ? '°' : ` ${check.unit}`}`
                            : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tech text-[#475569] whitespace-nowrap">
                        {typeof check.required === 'number'
                          ? `${check.required}${check.unit === '°' ? '°' : ` ${check.unit}`}`
                          : check.required}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-mono-tech font-semibold whitespace-nowrap ${
                          check.status === 'BLOCKER'
                            ? 'text-[#DC2626]'
                            : check.status === 'PASS'
                              ? 'text-[#059669]'
                              : check.status === 'UNKNOWN'
                                ? 'text-[#B45309]'
                                : 'text-[#64748B]'
                        }`}
                      >
                        {check.diffLabel}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`text-[10.5px] font-medium px-2 py-0.5 rounded-full border ${
                            check.humanVerified
                              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                              : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                          }`}
                        >
                          {check.humanVerified ? 'Human Verified' : 'AI Estimate'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <StatusBadge status={check.status} size="xs" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MiniCount({ label, count, color }) {
  return (
    <div className="rounded-md bg-[#F8FAFC] py-1">
      <p className={`text-[13px] font-bold leading-none ${color}`}>{count}</p>
      <p className="text-[9px] text-[#64748B] font-semibold mt-0.5">{label}</p>
    </div>
  );
}
