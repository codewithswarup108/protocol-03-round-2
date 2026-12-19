import React from 'react';
import {
  Printer,
  Copy,
  Download,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  MinusCircle,
  Wrench,
  Route as RouteIcon,
  Bot,
  Info,
  ArrowUpRight,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { FacilityThumbnail } from '../FacilityThumbnail';
import { getPrimaryPropertyKey, getVerificationStats } from '../../utils/rulesEngine';

export function ReportScreen({
  facility,
  robots,
  selectedRobotIds,
  evaluation,
  onPrint,
  onCopyJson,
  onExportJson,
  onInspectFeature,
}) {
  const selectedRobots = robots.filter((r) => selectedRobotIds.includes(r.id));
  const verStats = getVerificationStats(facility.features);

  const blockersList = evaluation.checks.filter((c) => c.status === 'BLOCKER');
  const unknownsList = evaluation.checks.filter((c) => c.status === 'UNKNOWN');

  // Primary executive verdict
  const readyCount = selectedRobots.filter(
    (r) => evaluation.byRobot[r.id]?.overallStatus === 'PASS'
  ).length;
  const blockedCount = selectedRobots.filter(
    (r) => evaluation.byRobot[r.id]?.overallStatus === 'BLOCKER'
  ).length;

  return (
    <div className="h-full overflow-y-auto bg-[#F8FAFC]">
      <div className="print-container max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Executive Report Header */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-card p-6">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0F172A] text-white text-[10.5px] font-semibold tracking-[0.04em]">
                  DEPLOYMENT READINESS REPORT
                </span>
                <span className="font-mono-tech text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#475569]">
                  {facility.assessmentId}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-[10.5px] font-medium text-[#92400E]">
                  <Info className="w-3 h-3" />
                  Phase 1 Frontend Demonstration Output
                </span>
              </div>

              <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.025em] text-[#0F172A]">
                {facility.name} — {facility.subtitle}
              </h1>
              <p className="text-[13px] text-[#64748B]">
                {facility.facilityType} · {facility.floorLabel} · Area{' '}
                <span className="font-mono-tech text-[#334155]">{facility.areaSqm} m²</span> · Owner:{' '}
                <span className="text-[#334155] font-medium">{facility.owner}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 no-print shrink-0">
              <button
                type="button"
                onClick={onPrint}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] text-[12.5px] font-semibold text-[#0F172A] transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Report
              </button>
              <button
                type="button"
                onClick={onCopyJson}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] text-[12.5px] font-semibold text-[#0F172A] transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy JSON
              </button>
              <button
                type="button"
                onClick={onExportJson}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12.5px] font-semibold shadow-xs transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Export Report
              </button>
            </div>
          </div>

          {/* 4-Column Assessment Summary KPI Strip */}
          <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3 pt-5 border-t border-[#E2E8F0]">
            <KpiCard
              label="Passed Checks"
              value={evaluation.totals.passed}
              sub={`Out of ${evaluation.totals.totalChecks} total checks`}
              icon={CheckCircle2}
              tone="pass"
            />
            <KpiCard
              label="Blockers"
              value={evaluation.totals.blockers}
              sub={`${blockedCount} robot profile(s) impacted`}
              icon={XCircle}
              tone="blocker"
            />
            <KpiCard
              label="Unknown Conditions"
              value={evaluation.totals.unknowns}
              sub="Excluded from PASS until verified"
              icon={AlertTriangle}
              tone="unknown"
            />
            <KpiCard
              label="N/A Checks"
              value={evaluation.totals.na}
              sub={`${verStats.verifiedFeatures}/${verStats.totalFeatures} features verified`}
              icon={MinusCircle}
              tone="na"
            />
          </div>
        </section>

        {/* Selected Robot Profiles Overview */}
        <section className="space-y-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#475569]">
            Selected Robot Profiles ({selectedRobots.length})
          </h2>

          {selectedRobots.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 text-center text-[13px] text-[#64748B]">
              No robots selected. Select robot profiles in the left sidebar to populate the comparison report.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {selectedRobots.map((robot) => {
                const rEval = evaluation.byRobot[robot.id];
                return (
                  <div
                    key={robot.id}
                    className="rounded-2xl bg-white border border-[#E2E8F0] shadow-card p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center">
                          <Bot className="w-[18px] h-[18px] text-[#0F172A]" />
                        </div>
                        <div>
                          <h3 className="text-[14px] font-semibold text-[#0F172A]">{robot.name}</h3>
                          <p className="text-[11px] text-[#64748B]">{robot.category}</p>
                        </div>
                      </div>
                      <StatusBadge status={rEval.overallStatus} size="xs" />
                    </div>

                    <p className="text-[12px] text-[#475569] leading-relaxed">{robot.summary}</p>

                    <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[#F1F5F9] font-mono-tech text-[11px]">
                      <div>
                        <span className="block text-[9.5px] text-[#94A3B8] uppercase">Clearance</span>
                        <span className="font-semibold text-[#0F172A]">{robot.clearanceCm} cm</span>
                      </div>
                      <div>
                        <span className="block text-[9.5px] text-[#94A3B8] uppercase">Slope</span>
                        <span className="font-semibold text-[#0F172A]">{robot.maxSlopeDeg}°</span>
                      </div>
                      <div>
                        <span className="block text-[9.5px] text-[#94A3B8] uppercase">Wi-Fi</span>
                        <span className="font-semibold text-[#0F172A]">
                          {robot.wifiRequired ? 'Required' : 'Not req.'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono-tech pt-2 border-t border-[#F1F5F9]">
                      <span className="text-[#059669] font-semibold">{rEval.counts.passed} Pass</span>
                      <span className="text-[#DC2626] font-semibold">{rEval.counts.blockers} Block</span>
                      <span className="text-[#D97706] font-semibold">{rEval.counts.unknowns} Unk</span>
                      <span className="text-[#64748B]">{rEval.counts.na} N/A</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Robot Comparison Matrix (Derived Live from State) */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-[#0F172A]">
                Robot Comparison Matrix
              </h2>
              <p className="text-[12px] text-[#64748B]">
                Live comparison derived directly from current facility measurements and verification toggles.
              </p>
            </div>
            <span className="text-[11px] text-[#64748B] font-mono-tech">
              {readyCount} fully cleared · {blockedCount} blocked
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                  <th className="py-3 px-5">Spatial Feature</th>
                  <th className="py-3 px-4">Verified Measurement</th>
                  {selectedRobots.map((robot) => (
                    <th key={robot.id} className="py-3 px-4">
                      <div>{robot.name}</div>
                      <div className="font-mono-tech text-[10px] font-normal text-[#94A3B8] normal-case mt-0.5">
                        {robot.clearanceCm} cm · {robot.maxSlopeDeg}° · {robot.wifiRequired ? 'Wi-Fi' : 'No Wi-Fi'}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {facility.features.map((feature) => {
                  const pk = getPrimaryPropertyKey(feature);
                  const prop = pk ? feature.properties[pk] : null;
                  const measureStr =
                    prop?.ruleKey === 'wifiRequired'
                      ? prop.humanVerified
                        ? String(prop.verified).toUpperCase()
                        : 'UNVERIFIED'
                      : prop
                        ? `${prop.humanVerified ? prop.verified : prop.estimated ?? '?'}${prop.unit === '°' ? '°' : ` ${prop.unit}`}`
                        : '—';

                  return (
                    <tr
                      key={feature.id}
                      onClick={() => onInspectFeature(feature.id)}
                      className="cursor-pointer hover:bg-[#F8FAFC] transition-colors"
                    >
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono-tech text-[11px] font-bold px-2 py-0.5 rounded bg-[#F1F5F9] text-[#0F172A]">
                            {feature.code}
                          </span>
                          <div>
                            <p className="font-semibold text-[#0F172A] leading-tight">{feature.name}</p>
                            <p className="text-[11px] text-[#64748B]">{feature.zone}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="font-mono-tech font-semibold text-[#0F172A]">
                            {measureStr}
                          </span>
                          <span
                            className={`text-[10px] font-medium ${
                              prop?.humanVerified ? 'text-[#059669]' : 'text-[#D97706]'
                            }`}
                          >
                            {prop?.humanVerified ? 'Human verified' : 'AI estimate only'}
                          </span>
                        </div>
                      </td>

                      {selectedRobots.map((robot) => {
                        const cell = evaluation.byRobot[robot.id]?.checks.find(
                          (c) => c.featureId === feature.id
                        );
                        if (!cell) return <td key={robot.id} className="py-3 px-4">—</td>;
                        return (
                          <td key={robot.id} className="py-3 px-4 whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <StatusBadge status={cell.status} size="xs" />
                              <span
                                className={`font-mono-tech text-[10.5px] ${
                                  cell.status === 'BLOCKER'
                                    ? 'text-[#DC2626] font-semibold'
                                    : cell.status === 'PASS'
                                      ? 'text-[#059669]'
                                      : 'text-[#64748B]'
                                }`}
                              >
                                {cell.status === 'BLOCKER' && cell.ruleType === 'clearance'
                                  ? `(${cell.diffLabel})`
                                  : cell.diffLabel}
                              </span>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Route Findings + Visual Map Snapshot */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl bg-white border border-[#E2E8F0] shadow-card p-4 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[14px] font-semibold text-[#0F172A]">Spatial Plan Snapshot</h2>
              <span className="font-mono-tech text-[10.5px] text-[#64748B]">{facility.scale}</span>
            </div>
            <div className="flex-1 min-h-[210px] rounded-xl border border-[#E2E8F0] overflow-hidden bg-[#F8FAFC] p-2">
              <FacilityThumbnail facility={facility} className="rounded-lg" />
            </div>
            <p className="mt-2.5 text-[11.5px] text-[#64748B]">{facility.description}</p>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white border border-[#E2E8F0] shadow-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <RouteIcon className="w-4 h-4 text-[#2563EB]" />
              <h2 className="text-[14.5px] font-semibold text-[#0F172A]">Route Findings</h2>
            </div>

            <div className="space-y-3">
              {evaluation.routeFindings.map(({ route, perRobot }) => (
                <div key={route.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13px] font-semibold text-[#0F172A]">{route.name}</h3>
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-[0.05em] px-2 py-0.5 rounded-full ${
                        route.type === 'primary'
                          ? 'bg-[#EFF6FF] text-[#2563EB]'
                          : 'bg-[#EEF2FF] text-[#6366F1]'
                      }`}
                    >
                      {route.type}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[#64748B] mt-1">{route.description}</p>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {perRobot.map((pr) => (
                      <div
                        key={pr.robot.id}
                        className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] text-[11.5px]"
                      >
                        <span className="font-medium text-[#334155]">{pr.robot.name}</span>
                        <StatusBadge status={pr.status} size="xs" />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Prioritized Retrofit & Verification Suggestions */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#0F172A]" />
              <h2 className="text-[15px] font-semibold text-[#0F172A]">
                Prioritized Retrofit &amp; Verification Suggestions ({evaluation.suggestions.length})
              </h2>
            </div>
            <span className="text-[11px] text-[#64748B]">
              Generated dynamically from blockers &amp; unverified checks
            </span>
          </div>

          {evaluation.suggestions.length === 0 ? (
            <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 flex items-center gap-3 text-[13px] text-[#065F46]">
              <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0" />
              <span>All evaluated checks passed with verified measurements. No retrofits required.</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {evaluation.suggestions.map((sug) => (
                <div
                  key={sug.id}
                  className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                    sug.priority === 'HIGH'
                      ? 'bg-[#FEF2F2]/40 border-[#FECACA]'
                      : 'bg-[#FFFBEB]/45 border-[#FDE68A]'
                  }`}
                >
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-[0.06em] px-2 py-0.5 rounded-full ${
                          sug.priority === 'HIGH'
                            ? 'bg-[#EF4444] text-white'
                            : 'bg-[#F59E0B] text-white'
                        }`}
                      >
                        {sug.priority} PRIORITY
                      </span>
                      <span className="font-mono-tech text-[11px] font-bold text-[#0F172A]">
                        {sug.featureCode}
                      </span>
                      <span className="text-[12px] font-semibold text-[#0F172A]">
                        {sug.featureName}
                      </span>
                      <span className="text-[11px] text-[#64748B]">· {sug.category}</span>
                    </div>
                    <p className="text-[13px] font-medium text-[#0F172A]">{sug.action}</p>
                    <p className="text-[11.5px] text-[#64748B]">
                      Affected: <span className="font-medium text-[#334155]">{sug.affectedRobots}</span> · {sug.rationale}
                    </p>
                  </div>

                  <div className="sm:text-right shrink-0 space-y-1">
                    <p className="font-mono-tech text-[11.5px] font-semibold text-[#0F172A]">
                      {sug.estimatedCost}
                    </p>
                    <p className="text-[10.5px] text-[#64748B]">Est. effort: {sug.effort}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Quick Blockers & Unknowns Audit Footer */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-card space-y-2.5">
            <h3 className="text-[13px] font-semibold text-[#991B1B] flex items-center gap-1.5">
              <XCircle className="w-4 h-4 text-[#EF4444]" />
              Active Blockers ({blockersList.length})
            </h3>
            {blockersList.length === 0 ? (
              <p className="text-[12px] text-[#64748B]">No active blockers detected.</p>
            ) : (
              <ul className="space-y-1.5">
                {blockersList.map((b) => (
                  <li key={`${b.robotId}-${b.featureId}`}>
                    <button
                      type="button"
                      onClick={() => onInspectFeature(b.featureId)}
                      className="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FEF2F2]/60 border border-[#FECACA]/70 hover:bg-[#FEF2F2] transition-colors text-[12px]"
                    >
                      <span className="truncate text-[#0F172A]">
                        <strong className="font-mono-tech">{b.featureCode}</strong> · {b.robotName}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] font-semibold text-[#DC2626] shrink-0">
                        {b.diffLabel}
                        <ArrowUpRight className="w-3 h-3" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-card space-y-2.5">
            <h3 className="text-[13px] font-semibold text-[#92400E] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
              Pending Verification ({unknownsList.length})
            </h3>
            {unknownsList.length === 0 ? (
              <p className="text-[12px] text-[#64748B]">All checks are human verified.</p>
            ) : (
              <ul className="space-y-1.5">
                {unknownsList.map((u) => (
                  <li key={`${u.robotId}-${u.featureId}`}>
                    <button
                      type="button"
                      onClick={() => onInspectFeature(u.featureId)}
                      className="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FFFBEB]/70 border border-[#FDE68A]/80 hover:bg-[#FFFBEB] transition-colors text-[12px]"
                    >
                      <span className="truncate text-[#0F172A]">
                        <strong className="font-mono-tech">{u.featureCode}</strong> · {u.robotName}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B45309] shrink-0">
                        Verify now
                        <ArrowUpRight className="w-3 h-3" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Disclaimer */}
        <footer className="text-center text-[11px] text-[#94A3B8] pb-4">
          Robot Deployment Readiness &amp; Spatial Compatibility · Assessment tool only, not a formal safety certification system · All values are Phase 1 frontend demonstration data.
        </footer>
      </div>
    </div>
  );
}

function KpiCard({ label, value, sub, icon: Icon, tone }) {
  const styles = {
    pass: 'bg-[#ECFDF5]/60 border-[#A7F3D0] text-[#059669]',
    blocker: 'bg-[#FEF2F2]/60 border-[#FECACA] text-[#DC2626]',
    unknown: 'bg-[#FFFBEB]/60 border-[#FDE68A] text-[#D97706]',
    na: 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]',
  };

  return (
    <div className={`rounded-xl border p-3.5 ${styles[tone]}`}>
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#475569]">
          {label}
        </span>
        <Icon className="w-4 h-4" strokeWidth={2.2} />
      </div>
      <p className="font-mono-tech text-[26px] font-bold text-[#0F172A] leading-tight mt-1.5">
        {value}
      </p>
      <p className="text-[11px] text-[#64748B] mt-0.5">{sub}</p>
    </div>
  );
}
