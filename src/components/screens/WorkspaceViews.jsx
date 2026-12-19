import React, { useState } from 'react';
import {
  Building2,
  Warehouse,
  ArrowRight,
  PlusCircle,
  CheckCircle2,
  Ruler,
  Layers,
  ShieldCheck,
  GitCompareArrows,
  AlertTriangle,
  Trash2,
  Bot,
  Route,
} from 'lucide-react';
import { FacilityThumbnail } from '../FacilityThumbnail';
import { StatusBadge } from '../StatusBadge';
import { getVerificationStats, runCompatibilityEvaluation } from '../../utils/rulesEngine';

export function OverviewView({
  facilities,
  robots,
  selectedRobotIds,
  activeFacilityId,
  onOpenFacility,
  onStartNewAssessment,
  onLaunchSimulation,
}) {
  const [heroRobotId, setHeroRobotId] = useState('cargomax-amr');
  const heroRobot = robots.find((r) => r.id === heroRobotId) || robots[0];
  const hospital = facilities['hospital-wing-b'];
  const feature = (code) => hospital?.features.find((f) => f.code === code);
  const door = feature('D2')?.properties.clearance;
  const ramp = feature('R1')?.properties.slope;
  const wifi = feature('W1')?.properties.wifi;
  const selectedRobots = robots.filter((r) => selectedRobotIds.includes(r.id));
  const facilityList = Object.values(facilities);

  const totalFeatures = facilityList.reduce((acc, f) => acc + f.features.length, 0);
  const totalBlockers = facilityList.reduce((acc, f) => {
    return acc + runCompatibilityEvaluation(f, selectedRobots).totals.blockers;
  }, 0);
  const totalUnknowns = facilityList.reduce((acc, f) => {
    return acc + runCompatibilityEvaluation(f, selectedRobots).totals.unknowns;
  }, 0);

  return (
    <div className="h-full overflow-y-auto bg-[#F8FAFC]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#2563EB]">
              Deployment assessment
            </p>
            <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-[#0F172A] mt-0.5">
              Will this robot fit and operate inside your building?
            </h1>
            <p className="text-[13px] text-[#64748B] mt-1">
              Compare building constraints with robot requirements before deployment.
            </p>
          </div>

          <button
            type="button"
            onClick={onStartNewAssessment}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold shadow-sm transition-colors shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            New Assessment
          </button>
        </div>

        {hospital && heroRobot && (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-blue-300">Spatial compatibility</p>
                <h2 className="mt-1 text-lg font-semibold">{hospital.name}</h2>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-200">
                <Bot size={17} /> Robot
                <select value={heroRobot.id} onChange={(e) => setHeroRobotId(e.target.value)} className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-white">
                  {robots.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
            </div>
            <div className="grid gap-3 p-4 md:grid-cols-3">
              {[
                { name: 'Doorway D2', measured: door?.humanVerified && door.unit?.toLowerCase() === 'cm' ? door.verified : null, required: heroRobot.clearanceCm, unit: 'cm', fails: door?.verified < heroRobot.clearanceCm, delta: door?.verified - heroRobot.clearanceCm },
                { name: 'Ramp R1', measured: ramp?.humanVerified ? ramp.verified : null, required: heroRobot.maxSlopeDeg, unit: '°', fails: ramp?.verified > heroRobot.maxSlopeDeg, delta: heroRobot.maxSlopeDeg - ramp?.verified },
                { name: 'Wi-Fi W1', measured: wifi?.humanVerified ? wifi.verified : null, required: heroRobot.wifiRequired ? 'available' : 'optional', wifi: true, fails: heroRobot.wifiRequired && wifi?.verified === 'missing' },
              ].map((item) => {
                const unknown = item.measured == null || (item.wifi && item.measured === 'unknown');
                const na = item.wifi && !heroRobot.wifiRequired;
                const state = na ? 'N/A' : unknown ? 'UNKNOWN' : item.fails ? 'BLOCKER' : 'PASS';
                const color = state === 'BLOCKER' ? 'text-red-700 bg-red-50 border-red-200' : state === 'UNKNOWN' ? 'text-amber-700 bg-amber-50 border-amber-200' : state === 'PASS' ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-slate-600 bg-slate-50 border-slate-200';
                return <div key={item.name} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">{item.name}</h3><span className={'rounded-full border px-2 py-1 text-[10px] font-bold ' + color}>{state}</span></div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-slate-50 p-2"><p className="text-[10px] uppercase text-slate-500">Building</p><p className="mt-1 font-mono text-sm font-semibold">{unknown ? 'Unverified' : item.measured + (item.unit || '')}</p></div>
                    <div className="rounded-lg bg-slate-50 p-2"><p className="text-[10px] uppercase text-slate-500">Robot needs</p><p className="mt-1 font-mono text-sm font-semibold">{item.required}{item.unit || ''}</p></div>
                  </div>
                  <p className="mt-2 text-xs text-slate-600">{state === 'BLOCKER' && !item.wifi ? `${Math.abs(item.delta)}${item.unit} outside requirement` : state === 'UNKNOWN' ? 'Field verification required' : state === 'PASS' ? 'Requirement satisfied' : state === 'BLOCKER' ? 'Coverage missing' : 'Not required by robot'}</p>
                </div>;
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3">
              <p className="text-xs text-slate-600">Explore the connected sample route and watch the robot respond to constraints.</p>
              <button onClick={() => onLaunchSimulation(heroRobot.id)} className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"><Route size={16} /> Launch simulation</button>
            </div>
          </section>
        )}

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <SummaryStat label="Active Facilities" value={facilityList.length} icon={Building2} />
          <SummaryStat label="Spatial Nodes" value={totalFeatures} icon={Layers} />
          <SummaryStat label="Flagged Blockers" value={totalBlockers} icon={AlertTriangle} accent="text-[#DC2626]" />
          <SummaryStat label="Pending Checks" value={totalUnknowns} icon={ShieldCheck} accent="text-[#D97706]" />
        </div>

        {/* Facility Portfolio Cards */}
        <section className="space-y-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#475569]">
            Assessment Portfolio
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {facilityList.map((fac) => {
              const ev = runCompatibilityEvaluation(fac, selectedRobots);
              const ver = getVerificationStats(fac.features);
              const isActive = fac.id === activeFacilityId;

              return (
                <div
                  key={fac.id}
                  className={`rounded-2xl bg-white border overflow-hidden shadow-card flex flex-col ${
                    isActive ? 'border-[#2563EB]' : 'border-[#E2E8F0]'
                  }`}
                >
                  <div className="h-40 border-b border-[#E2E8F0] p-2 bg-[#F8FAFC]">
                    <FacilityThumbnail facility={fac} className="rounded-lg" />
                  </div>
                  <div className="p-4 flex-1 flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-[15px] font-semibold text-[#0F172A]">
                          {fac.name} — {fac.subtitle}
                        </h3>
                        <p className="text-[12px] text-[#64748B]">{fac.floorLabel}</p>
                      </div>
                      <StatusBadge
                        status={
                          ev.totals.blockers > 0
                            ? 'BLOCKER'
                            : ev.totals.unknowns > 0
                              ? 'UNKNOWN'
                              : 'PASS'
                        }
                        size="xs"
                      />
                    </div>

                    <div className="mt-3 flex items-center gap-3 text-[11.5px] font-mono-tech text-[#475569]">
                      <span>{fac.areaSqm} m²</span>
                      <span>·</span>
                      <span>{ver.progressPct}% verified</span>
                      <span>·</span>
                      <span className="text-[#DC2626]">{ev.totals.blockers} blockers</span>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenFacility(fac.id, 'verify')}
                        className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
                      >
                        Open Assessment
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenFacility(fac.id, 'report')}
                        className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#64748B] hover:text-[#0F172A]"
                      >
                        <GitCompareArrows className="w-3.5 h-3.5" />
                        Report
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

export function ProjectsView({ facilities, activeFacilityId, onOpenFacility, onDeleteFacility }) {
  const facilityList = Object.values(facilities);
  return (
    <div className="h-full overflow-y-auto bg-[#F8FAFC]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#0F172A]">Projects</h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Switch between persistent database facilities, open verification, or remove unused assessments.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E2E8F0] shadow-card overflow-hidden">
          {facilityList.length === 0 ? (
            <div className="p-10 text-center text-[13px] text-[#64748B]">
              No projects stored in the database yet. Create a new assessment from the sidebar.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                    <th className="py-3 px-5">Facility</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Area</th>
                    <th className="py-3 px-4">Features</th>
                    <th className="py-3 px-4">Verified</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
                  {facilityList.map((fac) => {
                    const Icon = fac.id.includes('warehouse') ? Warehouse : Building2;
                    const ver = getVerificationStats(fac.features);
                    const isActive = fac.id === activeFacilityId;
                    return (
                      <tr key={fac.id} className={isActive ? 'bg-[#EFF6FF]/40' : 'hover:bg-[#F8FAFC]'}>
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-[#F1F5F9] flex items-center justify-center">
                              <Icon className="w-4 h-4 text-[#334155]" />
                            </div>
                            <div>
                              <p className="font-semibold text-[#0F172A]">{fac.name}</p>
                              <p className="text-[11px] text-[#64748B]">{fac.subtitle}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-[#475569]">{fac.facilityType}</td>
                        <td className="py-3.5 px-4 font-mono-tech text-[#334155]">{fac.areaSqm} m²</td>
                        <td className="py-3.5 px-4 font-mono-tech text-[#334155]">{fac.features.length}</td>
                        <td className="py-3.5 px-4 font-mono-tech">
                          <span className="inline-flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                            {ver.verifiedFeatures}/{ver.totalFeatures}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenFacility(fac.id, 'capture')}
                              className="px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-[12px] font-medium transition-colors"
                            >
                              Open
                            </button>
                            {onDeleteFacility && (
                              <button
                                type="button"
                                onClick={() => onDeleteFacility(fac)}
                                className="p-1.5 rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                                title={`Delete ${fac.name}`}
                                aria-label={`Delete ${fac.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function NewAssessmentView({ onCreateFromTemplate }) {
  const [name, setName] = useState('Hotel Atrium Floor 1');
  const [subtitle, setSubtitle] = useState('Concierge Robot Trial');
  const [template, setTemplate] = useState('hospital-wing-b');
  const [owner, setOwner] = useState('Operations Team');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreateFromTemplate({ name: name.trim(), subtitle: subtitle.trim(), template, owner: owner.trim() });
  };

  return (
    <div className="h-full overflow-y-auto bg-[#F8FAFC]">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#0F172A]">
            New Assessment
          </h1>
          <p className="text-[13px] text-[#64748B] mt-1">
            Initialize a new facility assessment draft from a base architectural template (stored locally in Phase 1).
          </p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-2xl bg-white border border-[#E2E8F0] shadow-card p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#334155] mb-1">
                Facility Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-[13px] text-[#0F172A]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#334155] mb-1">
                Pilot Scope / Subtitle
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-[13px] text-[#0F172A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#334155] mb-1">
              Assessment Owner
            </label>
            <input
              type="text"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-[13px] text-[#0F172A]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#334155] mb-2">
              Base Blueprint Template
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { id: 'hospital-wing-b', title: 'Clinical Wing Layout', sub: 'Corridors, doors, ramp & Wi-Fi' },
                { id: 'warehouse-zone-a', title: 'Logistics Bay Layout', sub: 'Loading dock, racking & aisle' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTemplate(opt.id)}
                  className={`text-left p-3.5 rounded-xl border transition-all ${
                    template === opt.id
                      ? 'bg-[#EFF6FF] border-[#2563EB]'
                      : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1]'
                  }`}
                >
                  <p className="text-[13px] font-semibold text-[#0F172A]">{opt.title}</p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">{opt.sub}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold shadow-xs transition-colors"
            >
              <Ruler className="w-4 h-4" />
              Create &amp; Launch Capture
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SummaryStat({ label, value, icon: Icon, accent = 'text-[#0F172A]' }) {
  return (
    <div className="rounded-2xl bg-white border border-[#E2E8F0] shadow-card p-4">
      <div className="flex items-center justify-between text-[#64748B]">
        <span className="text-[11px] font-semibold uppercase tracking-[0.05em]">{label}</span>
        <Icon className="w-4 h-4 text-[#94A3B8]" />
      </div>
      <p className={`font-mono-tech text-[26px] font-bold mt-1.5 leading-none ${accent}`}>
        {value}
      </p>
    </div>
  );
}
