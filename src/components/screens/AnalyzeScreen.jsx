import React, { useEffect, useState } from 'react';
import {
  ScanSearch,
  Sparkles,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Layers,
  Bot,
  MapPin,
} from 'lucide-react';
import { FloorPlanCanvas } from '../FloorPlanCanvas';
import { StatusBadge } from '../StatusBadge';
import { FEATURE_TYPES } from '../../data/facilities';
import { RobotBlueprint, RobotComponentDetails, robotDimensions } from '../RobotBlueprint';
import { getFeatureCanvasCoords } from '../../utils/coordinates';

function initialRobotPose(facility) {
  const entrance=facility.features.find(f=>f.type==='entrance');
  const point=entrance ? getFeatureCanvasCoords(entrance,facility.viewBox) : {x:facility.viewBox.width/2,y:facility.viewBox.height/2};
  return {x:point.x/facility.viewBox.width,y:point.y/facility.viewBox.height,angle:0};
}

export function AnalyzeScreen({
  facility,
  evaluationByFeature,
  selectedFeatureId,
  onSelectFeature,
  onAddFeatureAt,
  canvasProps,
  isScanning,
  scanProgress,
  scanStageLabel,
  hasRunAnalysis,
  onRunAnalysis,
  onContinueToVerify,
  customImageUrl,
  robots = [],
  preferredRobotId,
}) {
  const [robotId,setRobotId]=useState(preferredRobotId || robots[0]?.id);
  const [pose,setPose]=useState(()=>initialRobotPose(facility));
  const [showRobot,setShowRobot]=useState(true);
  const [placing,setPlacing]=useState(false);
  const [details,setDetails]=useState(false);
  const robot=robots.find(r=>r.id===robotId) || robots[0];
  const dims=robotDimensions(robot);
  useEffect(()=>{
    setPose(initialRobotPose(facility)); setPlacing(false);
  },[facility.id]); // Reset the preview when changing buildings.
  const placeRobot=(point)=>{setPose(p=>({...p,...point}));setPlacing(false);};
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      {/* Compact Stage Header Strip */}
      <div className="bg-white border-b border-[#E2E8F0] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center shrink-0">
            <ScanSearch className="w-4 h-4 text-[#2563EB]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[14.5px] font-semibold text-[#0F172A]">
                Analyze Floor Plan
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-[10px] font-semibold text-[#92400E]">
                <Sparkles className="w-2.5 h-2.5" />
                Simulated AI Demonstration
              </span>
            </div>
            <p className="text-[11.5px] text-[#64748B] truncate">
              {isScanning
                ? scanStageLabel
                : hasRunAnalysis
                  ? `Extracted ${facility.features.length} candidate spatial zones — all marked UNKNOWN pending human review.`
                  : 'Run simulated extraction to detect doorways, corridors, slopes, obstacles, and connectivity zones.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRunAnalysis}
            disabled={isScanning}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#93C5FD] text-white text-[12.5px] font-semibold transition-colors shadow-xs"
          >
            {isScanning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Scanning {scanProgress}%</span>
              </>
            ) : (
              <>
                <ScanSearch className="w-3.5 h-3.5" />
                <span>{hasRunAnalysis ? 'Re-run Demo Scan' : 'Analyze Floor Plan'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onContinueToVerify}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] hover:bg-[#F8FAFC] text-[12.5px] font-semibold text-[#0F172A] transition-colors"
          >
            <span>Verify Features</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Progress Bar when scanning */}
      {isScanning && (
        <div className="h-1 bg-[#E2E8F0] shrink-0 overflow-hidden">
          <div
            className="h-full bg-[#2563EB] transition-all duration-150"
            style={{ width: `${scanProgress}%` }}
          />
        </div>
      )}

      {robot && <section className="shrink-0 border-b border-blue-100 bg-[#F8FAFF] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <RobotBlueprint robot={robot}/>
          <div className="min-w-[175px] flex-1">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-700"><Bot size={14}/> Robot profile preview</div>
            <select aria-label="Preview robot profile" value={robot.id} onChange={e=>setRobotId(e.target.value)} className="mt-1 max-w-full rounded-lg border border-blue-200 bg-white px-2 py-1 text-sm font-semibold text-slate-900">
              {robots.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <p className="mt-1 text-[11px] text-slate-600">{robot.category} · {dims ? `${dims.length} × ${dims.width} cm body` : 'Body size unknown'}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-5 gap-y-1 text-[11px] text-slate-700 sm:grid-cols-4">
            {[['Operating clearance',`${robot.clearanceCm} cm`],['Max slope',`${robot.maxSlopeDeg}°`],['Payload',robot.payload],['Rated speed',robot.speed],
              ['Turn radius',robot.turnRadiusCm != null ? `${robot.turnRadiusCm} cm` : 'Unknown'],['Connectivity',robot.wifiRequired?'Wi-Fi required':'Offline capable']].map(([k,v])=><div key={k}>
              <dt className="text-slate-500">{k}</dt><dd className="font-semibold text-slate-900">{v || 'Unknown'}</dd>
            </div>)}
          </dl>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button type="button" aria-expanded={details} onClick={()=>setDetails(v=>!v)} className="rounded-lg border border-blue-200 bg-white px-2 py-1.5 font-semibold text-blue-700">
              {details?'Hide components':'Component details'}
            </button>
            <label className="flex items-center gap-1 text-slate-700"><input type="checkbox" checked={showRobot} onChange={e=>{setShowRobot(e.target.checked);setPlacing(false);}}/> Map overlay</label>
            <button type="button" disabled={!showRobot} onClick={()=>{setPlacing(v=>!v);canvasProps.onToolModeChange('select');}} className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2 py-1.5 font-semibold text-blue-700 disabled:opacity-40">
              <MapPin size={13}/> {placing?'Cancel placement':'Place on map'}
            </button>
            <label className="text-slate-600">Heading <input aria-label="Robot preview heading" type="number" min="0" max="359" value={pose.angle} onChange={e=>setPose(p=>({...p,angle:Math.max(0,Math.min(359,Number(e.target.value)||0))}))} className="w-14 rounded border border-slate-300 bg-white px-1 py-1"/>°</label>
          </div>
        </div>
        {details && <RobotComponentDetails robot={robot}/>}
        <p className="mt-1 text-[10.5px] text-slate-500">{placing ? 'Click a position on the floor plan to place the preview.' : facility.calibration?.isCalibrated ? 'Map overlay uses the saved scale. Placement is illustrative.' : 'Map is uncalibrated. Robot overlay is schematic and not to scale.'}</p>
      </section>}

      {/* Main Floor Plan Canvas */}
      <div className="flex-1 min-h-[340px] relative">
        <FloorPlanCanvas
          facility={facility}
          evaluationByFeature={evaluationByFeature}
          selectedFeatureId={selectedFeatureId}
          onSelectFeature={onSelectFeature}
          onAddFeatureAt={onAddFeatureAt}
          isScanning={isScanning}
          scanProgress={scanProgress}
          customImageUrl={customImageUrl}
          {...canvasProps}
          robotPreview={showRobot && robot ? {robot,pose,placing,onPlace:placeRobot} : null}
        />
      </div>

      {/* Bottom Candidate Extraction Tray */}
      <div className="bg-white border-t border-[#E2E8F0] px-4 py-3 shrink-0">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <Layers className="w-3.5 h-3.5 text-[#64748B]" />
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#475569]">
              Detected Candidate Zones ({facility.features.length})
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[10.5px] text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] px-2 py-0.5 rounded-full font-medium">
              <AlertTriangle className="w-2.5 h-2.5" />
              All simulated outputs require human verification
            </span>
          </div>

          {hasRunAnalysis && !isScanning && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#059669]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Demo scan complete
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {facility.features.map((f) => {
            const evalEntry = evaluationByFeature?.[f.id];
            const isSelected = f.id === selectedFeatureId;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelectFeature(f.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border shrink-0 transition-all text-left ${
                  isSelected
                    ? 'bg-[#EFF6FF] border-[#2563EB] shadow-xs'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#CBD5E1] hover:bg-white'
                }`}
              >
                <span className="font-mono-tech text-[11px] font-bold text-[#0F172A]">{f.code}</span>
                <span className="text-[11.5px] text-[#475569]">{FEATURE_TYPES[f.type]?.short || f.type}</span>
                <StatusBadge status={evalEntry?.worstStatus || 'UNKNOWN'} size="xs" showIcon={false} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
