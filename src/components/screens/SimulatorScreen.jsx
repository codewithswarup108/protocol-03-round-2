import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  StepForward,
  ArrowLeft,
  Bot,
  Route,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Radar,
  ShieldAlert,
  Maximize2,
  Info,
} from 'lucide-react';
import {
  buildSimulationPlan,
  samplePathAtDistance,
  SIM_OUTCOMES,
} from '../../utils/simulationEngine';
import { getFeatureCanvasCoords } from '../../utils/coordinates';
import { getStatusColorHex, StatusBadge } from '../StatusBadge';

export function SimulatorScreen({
  facility,
  robots,
  initialRobotId,
  evaluation,
  onBackToMatch,
}) {
  const [selectedRobotId, setSelectedRobotId] = useState(
    initialRobotId || robots[0]?.id || null
  );
  const selectedRobot = robots.find((r) => r.id === selectedRobotId) || robots[0];

  const [isPlaying, setIsPlaying] = useState(false);
  const [progressDist, setProgressDist] = useState(0); // px along active path
  const [speedMultiplier, setSpeedMultiplier] = useState(1); // 1x | 2x | 4x
  const [hasStarted, setHasStarted] = useState(false);

  // Layer toggles
  const [showRoute, setShowRoute] = useState(true);
  const [showObstacles, setShowObstacles] = useState(true);
  const [showFootprint, setShowFootprint] = useState(true);
  const [showPerception, setShowPerception] = useState(true);

  const rafRef = useRef(null);
  const lastTsRef = useRef(null);

  const plan = useMemo(() => {
    if (!facility || !selectedRobot) return null;
    return buildSimulationPlan(facility, selectedRobot, evaluation);
  }, [facility, selectedRobot, evaluation]);

  // Reset playback cleanly when switching robot or facility
  useEffect(() => {
    setIsPlaying(false);
    setHasStarted(false);
    setProgressDist(0);
    lastTsRef.current = null;
  }, [selectedRobotId, facility?.id]);

  // Animation loop synchronized to playback speed
  useEffect(() => {
    if (!isPlaying || !plan) {
      lastTsRef.current = null;
      return undefined;
    }

    const pxPerSec = 95 * speedMultiplier;

    const tick = (ts) => {
      if (lastTsRef.current === null) lastTsRef.current = ts;
      const dt = Math.min(0.1, (ts - lastTsRef.current) / 1000);
      lastTsRef.current = ts;

      setProgressDist((prev) => {
        const next = prev + pxPerSec * dt;
        if (next >= plan.targetStopDistPx) {
          setIsPlaying(false);
          return plan.targetStopDistPx;
        }
        return next;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, speedMultiplier, plan]);

  if (!facility || !selectedRobot || !plan) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-[#64748B]">
        Select a facility and robot profile to launch deployment simulation.
      </div>
    );
  }

  const { width, height } = facility.viewBox;
  const isFinished = progressDist >= plan.targetStopDistPx - 0.5 && hasStarted;
  const progressFraction =
    plan.targetStopDistPx > 0 ? Math.min(1, progressDist / plan.targetStopDistPx) : 0;

  const robotPose = samplePathAtDistance(plan.activePath, progressDist);

  // Build visible events synchronized with actual playback progress
  const visibleEventCount = !hasStarted
    ? 2
    : isFinished
      ? plan.events.length
      : Math.max(2, Math.min(plan.events.length - 1, Math.ceil(progressFraction * plan.events.length)));
  const visibleEvents = plan.events.slice(0, visibleEventCount);

  const visitedPointsStr = plan.activePath
    .slice(0, robotPose.segIndex + 1)
    .map((p) => `${p.x},${p.y}`)
    .concat(`${robotPose.x.toFixed(1)},${robotPose.y.toFixed(1)}`)
    .join(' ');

  const primaryLineStr = plan.primaryPath.map((p) => `${p.x},${p.y}`).join(' ');
  const altLineStr = plan.alternatePath.map((p) => `${p.x},${p.y}`).join(' ');

  const handleStartPause = () => {
    if (isFinished) {
      setProgressDist(0);
      setHasStarted(true);
      setIsPlaying(true);
      return;
    }
    setHasStarted(true);
    setIsPlaying((v) => !v);
  };

  const handleRestart = () => {
    setIsPlaying(false);
    setHasStarted(false);
    setProgressDist(0);
    lastTsRef.current = null;
  };

  const handleStepForward = () => {
    setHasStarted(true);
    setIsPlaying(false);
    const step = Math.max(25, plan.targetStopDistPx / 8);
    setProgressDist((prev) => Math.min(plan.targetStopDistPx, prev + step));
  };

  const currentStateLabel = !hasStarted
    ? 'IDLE'
    : isPlaying
      ? 'NAVIGATING'
      : isFinished
        ? plan.outcome === SIM_OUTCOMES.NO_ROUTE
          ? 'BLOCKED'
          : plan.outcome === SIM_OUTCOMES.INCOMPLETE
            ? 'INCOMPLETE'
            : 'ARRIVED'
        : 'PAUSED';

  const stateBadgeTone =
    currentStateLabel === 'ARRIVED'
      ? 'PASS'
      : currentStateLabel === 'BLOCKED'
        ? 'BLOCKER'
        : currentStateLabel === 'INCOMPLETE' || currentStateLabel === 'PAUSED'
          ? 'UNKNOWN'
          : 'N/A';

  const distLabel = (px) => {
    if (plan.cmPerPx) {
      return `${((px * plan.cmPerPx) / 100).toFixed(1)} m (est.)`;
    }
    return `${Math.round(px)} px (uncalibrated)`;
  };

  const uploadedUrl = facility.floorPlan?.imageUrl || null;
  const s = Math.max(0.6, Math.min(3.5, Math.min(width, height) / 620));

  return (
    <div className="flex flex-col h-full overflow-hidden bg-[#F8FAFC]">
      {/* Top Simulation Control Bar */}
      <div className="bg-white border-b border-[#E2E8F0] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackToMatch}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#0F172A] text-white flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-[13.5px] font-semibold text-[#0F172A] leading-tight">
                Robot Deployment Simulator
              </h1>
              <p className="text-[10.5px] text-[#64748B]">
                {facility.name} · Software simulation only (no live robot telemetry)
              </p>
            </div>
          </div>
        </div>

        {/* Robot Switcher + Playback Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedRobot.id}
            onChange={(e) => setSelectedRobotId(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-[12px] font-semibold text-[#0F172A]"
            aria-label="Select robot to simulate"
          >
            {robots.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.clearanceCm} cm · {r.maxSlopeDeg}°)
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 bg-[#F8FAFC] border border-[#E2E8F0] p-1 rounded-xl">
            <button
              type="button"
              onClick={handleStartPause}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12px] font-semibold transition-colors"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{isFinished ? 'Replay' : hasStarted ? 'Resume' : 'Start Simulation'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleStepForward}
              title="Step Forward"
              className="p-1.5 rounded-lg text-[#475569] hover:bg-white hover:text-[#0F172A]"
            >
              <StepForward className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleRestart}
              title="Restart Simulation"
              className="p-1.5 rounded-lg text-[#475569] hover:bg-white hover:text-[#0F172A]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Speed selector */}
          <div className="flex items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-0.5 text-[11px] font-mono-tech font-semibold">
            {[1, 2, 4].map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setSpeedMultiplier(spd)}
                className={`px-2 py-1 rounded-md transition-colors ${
                  speedMultiplier === spd
                    ? 'bg-white text-[#2563EB] shadow-xs border border-[#E2E8F0]'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Split Workspace: Top-down Map + Live Explanation Panel */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left/Center Hero Simulation Canvas */}
        <div className="flex-1 min-w-0 relative cad-grid-bg flex flex-col overflow-hidden">
          {/* Layer Toggle Strip */}
          <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5">
            <LayerToggle active={showRoute} onClick={() => setShowRoute((v) => !v)} icon={Route} label="Routes" />
            <LayerToggle active={showObstacles} onClick={() => setShowObstacles((v) => !v)} icon={ShieldAlert} label="Obstacles" />
            <LayerToggle active={showFootprint} onClick={() => setShowFootprint((v) => !v)} icon={Maximize2} label="Footprint" />
            <LayerToggle active={showPerception} onClick={() => setShowPerception((v) => !v)} icon={Radar} label="Perception" />
          </div>

          <div className="flex-1 flex items-center justify-center p-4 sm:p-6 pt-14 overflow-hidden">
            <div
              className="relative w-full max-w-[980px] max-h-full bg-white rounded-xl border border-[#CBD5E1] shadow-[0_12px_36px_-12px_rgba(15,23,42,0.14)] overflow-hidden"
              style={{ aspectRatio: `${width} / ${height}` }}
            >
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full h-full block"
                role="img"
                aria-label={`Robot deployment simulation map for ${facility.name}`}
              >
                <defs>
                  <pattern id="sim-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                    <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#F1F5F9" strokeWidth="1" />
                  </pattern>
                  <radialGradient id="sim-radar" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#2563EB" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {uploadedUrl ? (
                  <image href={uploadedUrl} x="0" y="0" width={width} height={height} preserveAspectRatio="xMidYMid meet" />
                ) : (
                  <>
                    <rect width={width} height={height} fill="url(#sim-grid)" />
                    {facility.rooms.map((r) => (
                      <g key={r.id}>
                        <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} stroke="#334155" strokeWidth="4" />
                        <text x={r.x + 12} y={r.y + 20} fontSize="9.5" fontWeight="700" fill="#475569" letterSpacing="0.05em">
                          {r.label}
                        </text>
                      </g>
                    ))}
                    {facility.corridors.map((c) => (
                      <rect key={c.id} x={c.x} y={c.y} width={c.w} height={c.h} fill={c.fill} stroke="#CBD5E1" strokeWidth="1.2" />
                    ))}
                    {facility.rampZones?.map((rz) => (
                      <rect key={rz.id} x={rz.x} y={rz.y} width={rz.w} height={rz.h} fill="#F5F3FF" stroke="#7C3AED" strokeWidth="1.5" strokeDasharray="4 3" rx="3" />
                    ))}
                    {showObstacles &&
                      facility.obstacles?.map((obs) => (
                        <g key={obs.id}>
                          <rect x={obs.x} y={obs.y} width={obs.w} height={obs.h} fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.8" rx="2" />
                          <text x={obs.x + obs.w / 2} y={obs.y + obs.h / 2 + 3} textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#991B1B">
                            {obs.label}
                          </text>
                        </g>
                      ))}
                  </>
                )}

                {/* Planned Routes */}
                {showRoute && (
                  <g>
                    {primaryLineStr && (
                      <polyline
                        points={primaryLineStr}
                        fill="none"
                        stroke={plan.usedAlternate ? '#EF4444' : '#94A3B8'}
                        strokeWidth={2.5 * s}
                        strokeDasharray={`${7 * s} ${6 * s}`}
                        opacity={0.75}
                      />
                    )}
                    {altLineStr && (
                      <polyline
                        points={altLineStr}
                        fill="none"
                        stroke={plan.usedAlternate ? '#10B981' : '#6366F1'}
                        strokeWidth={(plan.usedAlternate ? 3.5 : 2.2) * s}
                        strokeDasharray={plan.usedAlternate ? 'none' : `${5 * s} ${5 * s}`}
                        opacity={plan.usedAlternate ? 0.9 : 0.55}
                      />
                    )}
                    {/* Visited trail behind robot */}
                    {visitedPointsStr && progressDist > 0 && (
                      <polyline
                        points={visitedPointsStr}
                        fill="none"
                        stroke="#2563EB"
                        strokeWidth={4 * s}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={0.92}
                      />
                    )}
                  </g>
                )}

                {/* Spatial feature pins with live evaluation status */}
                {facility.features.map((f) => {
                  const { x, y } = getFeatureCanvasCoords(f, facility.viewBox);
                  const chk = evaluation?.byRobot?.[selectedRobot.id]?.checks?.find((c) => c.featureId === f.id);
                  const st = chk?.status || 'UNKNOWN';
                  const color = getStatusColorHex(st);
                  const isBlockerHighlight = plan.blockedFeature?.featureCode === f.code && isFinished;

                  return (
                    <g key={f.id} transform={`translate(${x}, ${y})`}>
                      {isBlockerHighlight && (
                        <circle
                          r={28 * s}
                          fill={color}
                          fillOpacity="0.2"
                          stroke={color}
                          strokeWidth={2.5 * s}
                          strokeDasharray={`${5 * s} ${3 * s}`}
                        />
                      )}
                      <circle r={12.5 * s} fill="#FFFFFF" stroke={color} strokeWidth={2.6 * s} />
                      <text y={3.5 * s} textAnchor="middle" fontSize={8.5 * s} fontWeight="700" fill="#0F172A" className="font-mono-tech">
                        {f.code}
                      </text>
                    </g>
                  );
                })}

                {/* Top-down Autonomous Mobile Robot Vector */}
                <g
                  transform={`translate(${robotPose.x}, ${robotPose.y}) rotate(${robotPose.angle})`}
                  style={{ transition: isPlaying ? 'none' : 'transform 0.18s ease-out' }}
                >
                  {/* Perception / Radar radius */}
                  {showPerception && (
                    <>
                      <circle r={46 * s} fill="url(#sim-radar)" />
                      <circle r={46 * s} fill="none" stroke="#2563EB" strokeWidth={1.2 * s} strokeDasharray={`${5 * s} ${5 * s}`} opacity={0.45} />
                    </>
                  )}

                  {/* Operating clearance footprint */}
                  {showFootprint && (
                    <rect
                      x={-22 * s}
                      y={-18 * s}
                      width={44 * s}
                      height={36 * s}
                      rx={8 * s}
                      fill="none"
                      stroke={currentStateLabel === 'BLOCKED' ? '#EF4444' : '#2563EB'}
                      strokeWidth={1.5 * s}
                      strokeDasharray={`${4 * s} ${3 * s}`}
                    />
                  )}

                  {/* Wheels */}
                  <rect x={-10 * s} y={-14.5 * s} width={16 * s} height={4 * s} rx={1.5 * s} fill="#0F172A" />
                  <rect x={-10 * s} y={10.5 * s} width={16 * s} height={4 * s} rx={1.5 * s} fill="#0F172A" />

                  {/* Robot chassis body */}
                  <rect
                    x={-16 * s}
                    y={-12 * s}
                    width={32 * s}
                    height={24 * s}
                    rx={6 * s}
                    fill="#FFFFFF"
                    stroke={currentStateLabel === 'BLOCKED' ? '#DC2626' : '#0F172A'}
                    strokeWidth={2.2 * s}
                  />

                  {/* Heading arrow / sensor bar */}
                  <polygon
                    points={`${12 * s},0 ${4 * s},${-5.5 * s} ${4 * s},${5.5 * s}`}
                    fill={currentStateLabel === 'BLOCKED' ? '#EF4444' : currentStateLabel === 'ARRIVED' ? '#10B981' : '#2563EB'}
                  />
                  <circle cx={-6 * s} cy={0} r={3.2 * s} fill="#2563EB" />
                </g>
              </svg>

              {/* Progress scrubber bar */}
              <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-[#E2E8F0]">
                <div
                  className={`h-full transition-all duration-100 ${
                    currentStateLabel === 'BLOCKED'
                      ? 'bg-[#EF4444]'
                      : currentStateLabel === 'ARRIVED'
                        ? 'bg-[#10B981]'
                        : 'bg-[#2563EB]'
                  }`}
                  style={{ width: `${Math.round(progressFraction * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Live Navigation Explanation Panel */}
        <aside className="w-full lg:w-[360px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-[#E2E8F0] flex flex-col max-h-[42vh] lg:max-h-full overflow-hidden">
          <div className="p-4 border-b border-[#E2E8F0] space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                Navigation Reasoning
              </span>
              <StatusBadge status={stateBadgeTone} labelOverride={currentStateLabel} size="xs" />
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono-tech text-[11px]">
              <MetricBox label="Travelled" value={distLabel(progressDist)} />
              <MetricBox label="Remaining" value={distLabel(Math.max(0, plan.targetStopDistPx - progressDist))} />
              <MetricBox label="Blockers" value={String(plan.counts.blockers)} accent={plan.counts.blockers > 0 ? 'text-[#DC2626]' : 'text-[#059669]'} />
              <MetricBox label="Unknowns" value={String(plan.counts.unknowns)} accent={plan.counts.unknowns > 0 ? 'text-[#D97706]' : 'text-[#059669]'} />
            </div>
          </div>

          {/* Live Chronological Event Log */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8] mb-1">
              Live Event Timeline
            </h2>
            {visibleEvents.map((ev, idx) => (
              <div
                key={`${ev.phase}-${idx}`}
                className={`rounded-lg border px-3 py-2 text-[11.5px] leading-snug ${
                  ev.tone === 'error'
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                    : ev.tone === 'success'
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                      : ev.tone === 'warning'
                        ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]'
                }`}
              >
                <span className="font-mono-tech font-bold mr-1.5 opacity-80">{ev.timeLabel}</span>
                <span>{ev.message}</span>
              </div>
            ))}

            {/* Final Simulation Summary Card */}
            {isFinished && (
              <div className="mt-3 rounded-xl border-2 border-[#0F172A] bg-[#F8FAFC] p-3.5 space-y-2">
                <div className="flex items-center gap-2">
                  {plan.outcome === SIM_OUTCOMES.NO_ROUTE ? (
                    <XCircle className="w-4 h-4 text-[#EF4444] shrink-0" />
                  ) : plan.outcome === SIM_OUTCOMES.INCOMPLETE ? (
                    <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                  )}
                  <span className="text-[12px] font-bold text-[#0F172A]">{plan.outcome}</span>
                </div>
                <p className="text-[11px] text-[#475569] leading-relaxed">
                  Robot: <strong>{selectedRobot.name}</strong> ({selectedRobot.clearanceCm} cm clearance, {selectedRobot.maxSlopeDeg}° slope).{' '}
                  {plan.blockedFeature && (
                    <>Key constraint: <strong className="font-mono-tech">{plan.blockedFeature.featureCode}</strong>.</>
                  )}
                </p>
              </div>
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] text-[10.5px] text-[#64748B] flex items-center gap-1.5 shrink-0">
            <Info className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
            <span>Simulation uses evaluated floor-plan data, not live physical sensors.</span>
          </div>
        </aside>
      </div>
    </div>
  );
}

function LayerToggle({ active, onClick, icon: Icon, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors shadow-xs ${
        active
          ? 'bg-white border-[#2563EB] text-[#2563EB]'
          : 'bg-white/80 border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A]'
      }`}
    >
      <Icon className="w-3.5 h-3.5" />
      <span>{label}</span>
    </button>
  );
}

function MetricBox({ label, value, accent = 'text-[#0F172A]' }) {
  return (
    <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1.5">
      <span className="block text-[9.5px] font-sans uppercase text-[#64748B]">{label}</span>
      <span className={`font-semibold text-[11.5px] ${accent}`}>{value}</span>
    </div>
  );
}
