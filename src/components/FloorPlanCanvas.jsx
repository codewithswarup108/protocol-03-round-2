import React, { useEffect, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Hand,
  MousePointer2,
  MapPinPlus,
  Route,
  Tag,
  Compass,
  ScanLine,
  Ruler,
  X,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { FEATURE_TYPES } from '../data/facilities';
import { getPrimaryPropertyKey } from '../utils/rulesEngine';
import {
  canvasToNorm,
  computeCalibrationPreview,
  getFeatureCanvasCoords,
  normToCanvas,
} from '../utils/coordinates';
import { getStatusColorHex } from './StatusBadge';
import { RobotMapPreview } from './RobotBlueprint';

/**
 * Architectural SVG Floor Plan Canvas — Unified Coordinate Hero.
 *
 * Uses canonical normalized (0..1) coordinates converted into the active SVG viewBox
 * so BOTH uploaded persisted floor-plan images AND sample architectural templates
 * stay 100% aligned with pins, labels, routes, and calibration calipers across
 * zoom, pan, and viewport resizing.
 */
export function FloorPlanCanvas({
  facility,
  evaluationByFeature,
  selectedFeatureId,
  onSelectFeature,
  onAddFeatureAt,
  onSaveCalibration,
  onClearCalibration,
  toolMode,
  onToolModeChange,
  zoom,
  onZoomChange,
  pan,
  onPanChange,
  showRoutes,
  onToggleRoutes,
  showLabels,
  onToggleLabels,
  isScanning = false,
  scanProgress = 0,
  robotPreview = null,
}) {
  const svgRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hoveredFeatureId, setHoveredFeatureId] = useState(null);

  // Manual placement state (click -> label popover -> save via backend API)
  const [addFeatureType, setAddFeatureType] = useState('doorway');
  const [pendingPin, setPendingPin] = useState(null); // { normX, normY, label }
  const [savingPin, setSavingPin] = useState(false);

  // Two-point calibration state
  const [calP1, setCalP1] = useState(null); // { x: normX, y: normY }
  const [calP2, setCalP2] = useState(null);
  const [calDistance, setCalDistance] = useState('5');
  const [calUnit, setCalUnit] = useState('m');
  const [savingCal, setSavingCal] = useState(false);

  const { width, height } = facility.viewBox;
  const uploadedUrl = facility.floorPlan?.imageUrl || null;
  const calibration = facility.calibration || { isCalibrated: false, status: 'UNCALIBRATED' };

  // Scale marker geometry smoothly relative to the active viewBox height (baseline 620px)
  const s = Math.max(0.55, Math.min(4, Math.min(width, height) / 620));

  // Clear transient placement / calibration points when switching projects or exiting mode
  useEffect(() => {
    setPendingPin(null);
    setCalP1(null);
    setCalP2(null);
  }, [facility.id]);

  useEffect(() => {
    if (toolMode !== 'add') setPendingPin(null);
    if (toolMode !== 'calibrate') {
      setCalP1(null);
      setCalP2(null);
    }
  }, [toolMode]);

  const toNormalizedPoint = (clientX, clientY) => {
    if (!svgRef.current) return null;
    const svg = svgRef.current;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const transformed = pt.matrixTransform(ctm.inverse());
    const clampedX = Math.max(0, Math.min(width, transformed.x));
    const clampedY = Math.max(0, Math.min(height, transformed.y));
    const { normX, normY } = canvasToNorm(clampedX, clampedY, facility.viewBox);
    return { x: clampedX, y: clampedY, normX, normY };
  };

  const handleMouseDown = (e) => {
    if (e.button !== 0) return;
    if (toolMode === 'pan') {
      setDragging(true);
      setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  };

  const handleMouseMove = (e) => {
    if (!dragging || toolMode !== 'pan') return;
    onPanChange({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  };

  const handleMouseUp = () => {
    setDragging(false);
  };

  const handleSvgClick = (e) => {
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    if (robotPreview?.placing && toolMode === 'select') {
      robotPreview.onPlace({x:pt.normX,y:pt.normY});
      return;
    }

    if (toolMode === 'add') {
      const defaultLabel = `${FEATURE_TYPES[addFeatureType]?.label || 'Feature'} ${facility.features.length + 1}`;
      setPendingPin({ normX: pt.normX, normY: pt.normY, label: defaultLabel, type: addFeatureType });
      return;
    }

    if (toolMode === 'calibrate') {
      if (!calP1 || (calP1 && calP2)) {
        setCalP1({ x: pt.normX, y: pt.normY });
        setCalP2(null);
      } else {
        setCalP2({ x: pt.normX, y: pt.normY });
      }
    }
  };

  const handleConfirmPendingPin = async (e) => {
    e?.preventDefault();
    if (!pendingPin || !onAddFeatureAt) return;
    setSavingPin(true);
    try {
      const coords = normToCanvas(pendingPin.normX, pendingPin.normY, facility.viewBox);
      await onAddFeatureAt({
        x: Math.round(coords.x),
        y: Math.round(coords.y),
        normX: pendingPin.normX,
        normY: pendingPin.normY,
        type: pendingPin.type,
        name: pendingPin.label.trim() || `${FEATURE_TYPES[pendingPin.type]?.label || 'Feature'}`,
      });
      setPendingPin(null);
    } finally {
      setSavingPin(false);
    }
  };

  const calPreview =
    calP1 && calP2
      ? computeCalibrationPreview(calP1, calP2, calDistance, calUnit, width, height)
      : null;

  const handleSubmitCalibration = async (e) => {
    e?.preventDefault();
    if (!calPreview || !onSaveCalibration) return;
    setSavingCal(true);
    try {
      await onSaveCalibration({
        point1: calP1,
        point2: calP2,
        distance: Number(calDistance),
        unit: calUnit,
      });
      setCalP1(null);
      setCalP2(null);
      onToolModeChange('select');
    } finally {
      setSavingCal(false);
    }
  };

  const handleWheel = (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      onZoomChange(Math.max(0.6, Math.min(2.5, Number((zoom + delta).toFixed(2)))));
    }
  };

  const resetView = () => {
    onZoomChange(1);
    onPanChange({ x: 0, y: 0 });
  };

  const cursorClass =
    toolMode === 'pan'
      ? dragging
        ? 'cursor-grabbing'
        : 'cursor-grab'
      : toolMode === 'add' || toolMode === 'calibrate'
        ? 'cursor-crosshair'
        : 'cursor-default';

  const getPinStatus = (feature) => {
    const evalEntry = evaluationByFeature?.[feature.id];
    if (evalEntry) return evalEntry.worstStatus;
    const pk = getPrimaryPropertyKey(feature);
    return pk && feature.properties[pk]?.humanVerified ? 'PASS' : 'UNKNOWN';
  };

  const getPinMeasureLabel = (feature) => {
    const pk = getPrimaryPropertyKey(feature);
    const prop = pk ? feature.properties[pk] : null;
    if (!prop) return '';
    if (prop.ruleKey === 'wifiRequired') {
      if (!prop.humanVerified) return 'Unverified';
      if (prop.verified === 'available') return 'Online';
      if (prop.verified === 'missing') return 'No Wi-Fi';
      return 'Unknown';
    }
    const val = prop.humanVerified ? prop.verified : prop.estimated;
    if (val === null || val === undefined || val === '') return '?';
    return `${val}${prop.unit === '°' ? '°' : ` ${prop.unit}`}`;
  };

  // Displayed calibration caliper line (either active draft or persisted reference)
  const displayCalP1 = calP1 || calibration.point1;
  const displayCalP2 = calP2 || calibration.point2;
  const showCalLine =
    (toolMode === 'calibrate' && (calP1 || calP2)) ||
    (calibration.isCalibrated && displayCalP1 && displayCalP2);

  const calSvg1 = displayCalP1 ? normToCanvas(displayCalP1.x, displayCalP1.y, facility.viewBox) : null;
  const calSvg2 = displayCalP2 ? normToCanvas(displayCalP2.x, displayCalP2.y, facility.viewBox) : null;

  return (
    <div className="relative flex flex-col h-full w-full cad-grid-bg overflow-hidden select-none">
      {/* Top-left Metadata & Calibration Status Ribbon */}
      <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2 pointer-events-none max-w-[60%]">
        <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/95 backdrop-blur border border-[#E2E8F0] shadow-xs">
          <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
          <span className="text-[12px] font-semibold text-[#0F172A]">{facility.name}</span>
          <span className="text-[#CBD5E1]">|</span>
          <span className="text-[11px] text-[#64748B] truncate max-w-[140px]">
            {uploadedUrl ? facility.floorPlan.originalFilename : facility.floorLabel}
          </span>
        </div>

        {/* Calibration Status Pill */}
        <button
          type="button"
          onClick={() => onToolModeChange(toolMode === 'calibrate' ? 'select' : 'calibrate')}
          title={
            calibration.isCalibrated
              ? `Calibrated reference: ${calibration.inputValue} ${calibration.inputUnit} (${calibration.cmPerPx} cm/px). User-provided only — never auto-verifies features.`
              : 'No scale reference saved. Click to calibrate using two known points.'
          }
          className={`pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold shadow-xs transition-colors ${
            calibration.isCalibrated
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46] hover:bg-[#D1FAE5]'
              : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E] hover:bg-[#FEF3C7]'
          }`}
        >
          {calibration.isCalibrated ? (
            <>
              <Ruler className="w-3 h-3" />
              <span className="font-mono-tech">CALIBRATED · 1px ≈ {calibration.cmPerPx} cm</span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-3 h-3" />
              <span>UNCALIBRATED</span>
            </>
          )}
        </button>

        {/* Active Add Feature Type Selector */}
        {toolMode === 'add' && (
          <div className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#2563EB] text-white text-[11px] font-medium shadow-sm animate-fade-in">
            <MapPinPlus className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Type:</span>
            <select
              value={addFeatureType}
              onChange={(e) => setAddFeatureType(e.target.value)}
              className="bg-white/15 border border-white/30 rounded px-1.5 py-0.5 text-[11px] text-white outline-none"
            >
              {Object.entries(FEATURE_TYPES).map(([k, info]) => (
                <option key={k} value={k} className="text-[#0F172A]">
                  {info.label}
                </option>
              ))}
            </select>
            <span className="hidden md:inline text-white/90">Click plan to place</span>
          </div>
        )}

        {toolMode === 'calibrate' && (
          <div className="pointer-events-auto px-2.5 py-1 rounded-lg bg-[#7C3AED] text-white text-[11px] font-medium shadow-sm flex items-center gap-1.5 animate-fade-in">
            <Ruler className="w-3.5 h-3.5" />
            {!calP1
              ? 'Step 1/2: Click first reference point'
              : !calP2
                ? 'Step 2/2: Click second reference point'
                : 'Enter known distance below & save'}
          </div>
        )}
      </div>

      {/* Top-right Floating Canvas Toolbar */}
      <div
        className="absolute top-3 right-3 z-20 flex items-center gap-1 p-1 rounded-xl bg-white/95 backdrop-blur border border-[#E2E8F0] shadow-panel"
        role="toolbar"
        aria-label="Floor plan canvas tools"
      >
        <ToolbarButton
          active={toolMode === 'select'}
          onClick={() => onToolModeChange('select')}
          title="Select Mode — Click features to inspect"
        >
          <MousePointer2 className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={toolMode === 'pan'}
          onClick={() => onToolModeChange('pan')}
          title="Pan Mode — Drag to move floor plan"
        >
          <Hand className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={toolMode === 'add'}
          onClick={() => onToolModeChange('add')}
          title="Add Feature Mode — Click canvas to place a spatial marker"
        >
          <MapPinPlus className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={toolMode === 'calibrate'}
          onClick={() => onToolModeChange(toolMode === 'calibrate' ? 'select' : 'calibrate')}
          title="Scale Calibration Mode — Pick two points & enter real-world distance"
        >
          <Ruler className="w-3.5 h-3.5" />
        </ToolbarButton>

        <div className="w-px h-5 bg-[#E2E8F0] mx-0.5" />

        {!uploadedUrl && (
          <ToolbarButton
            active={showRoutes}
            onClick={onToggleRoutes}
            title={showRoutes ? 'Hide Routes' : 'Show Routes'}
          >
            <Route className="w-3.5 h-3.5" />
          </ToolbarButton>
        )}
        <ToolbarButton
          active={showLabels}
          onClick={onToggleLabels}
          title={showLabels ? 'Hide Feature Labels' : 'Show Feature Labels'}
        >
          <Tag className="w-3.5 h-3.5" />
        </ToolbarButton>

        <div className="w-px h-5 bg-[#E2E8F0] mx-0.5" />

        <ToolbarButton
          onClick={() => onZoomChange(Math.max(0.6, Number((zoom - 0.15).toFixed(2))))}
          title="Zoom Out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </ToolbarButton>
        <span className="font-mono-tech text-[11px] font-medium text-[#475569] min-w-[40px] text-center">
          {Math.round(zoom * 100)}%
        </span>
        <ToolbarButton
          onClick={() => onZoomChange(Math.min(2.5, Number((zoom + 0.15).toFixed(2))))}
          title="Zoom In"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton onClick={resetView} title="Reset Zoom & Pan">
          <RotateCcw className="w-3.5 h-3.5" />
        </ToolbarButton>
      </div>

      {/* Inline Manual Placement Confirmation Popover */}
      {pendingPin && (
        <form
          onSubmit={handleConfirmPendingPin}
          className="absolute top-16 left-3 z-30 w-[290px] rounded-xl bg-white border border-[#BFDBFE] shadow-floating p-3.5 space-y-2.5 animate-slide-up"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#0F172A]">Place Spatial Marker</span>
            <button
              type="button"
              onClick={() => setPendingPin(null)}
              className="text-[#94A3B8] hover:text-[#0F172A]"
              aria-label="Cancel marker placement"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-medium text-[#64748B] mb-0.5">Type</label>
              <select
                value={pendingPin.type}
                onChange={(e) => setPendingPin((p) => ({ ...p, type: e.target.value }))}
                className="w-full px-2 py-1 rounded-md border border-[#E2E8F0] text-[11.5px] bg-white"
              >
                {Object.entries(FEATURE_TYPES).map(([k, info]) => (
                  <option key={k} value={k}>
                    {info.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-medium text-[#64748B] mb-0.5">Norm Coords</label>
              <p className="font-mono-tech text-[10.5px] text-[#475569] px-2 py-1 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                {pendingPin.normX.toFixed(2)}, {pendingPin.normY.toFixed(2)}
              </p>
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-medium text-[#64748B] mb-0.5">Feature Label</label>
            <input
              type="text"
              autoFocus
              required
              value={pendingPin.label}
              onChange={(e) => setPendingPin((p) => ({ ...p, label: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-md border border-[#CBD5E1] text-[12px] text-[#0F172A]"
            />
          </div>
          <p className="text-[10px] text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-md px-2 py-1">
            Created as UNKNOWN until measurement is human verified.
          </p>
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setPendingPin(null)}
              className="px-2.5 py-1 rounded-lg text-[11.5px] font-medium text-[#475569] border border-[#E2E8F0] hover:bg-[#F8FAFC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPin}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11.5px] font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#93C5FD]"
            >
              <Check className="w-3 h-3" />
              {savingPin ? 'Saving…' : 'Save Feature'}
            </button>
          </div>
        </form>
      )}

      {/* Floating Calibration Form Panel */}
      {toolMode === 'calibrate' && (
        <form
          onSubmit={handleSubmitCalibration}
          className="absolute bottom-14 right-3 z-30 w-[300px] rounded-xl bg-white border border-[#DDD6FE] shadow-floating p-3.5 space-y-2.5 animate-slide-up"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#5B21B6]">
              <Ruler className="w-3.5 h-3.5" />
              Scale Calibration
            </span>
            <button
              type="button"
              onClick={() => onToolModeChange('select')}
              className="text-[#94A3B8] hover:text-[#0F172A]"
              aria-label="Close calibration"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-medium text-[#64748B] mb-0.5">
                Known Distance
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={calDistance}
                onChange={(e) => setCalDistance(e.target.value)}
                className="w-full font-mono-tech px-2.5 py-1.5 rounded-md border border-[#CBD5E1] text-[12px] text-[#0F172A]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-medium text-[#64748B] mb-0.5">Unit</label>
              <select
                value={calUnit}
                onChange={(e) => setCalUnit(e.target.value)}
                className="w-full px-2 py-1.5 rounded-md border border-[#CBD5E1] text-[12px] bg-white"
              >
                <option value="m">Meters (m)</option>
                <option value="cm">Centimetres (cm)</option>
                <option value="ft">Feet (ft)</option>
                <option value="in">Inches (in)</option>
              </select>
            </div>
          </div>

          <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tech text-[10.5px] text-[#475569] space-y-0.5">
            {calPreview ? (
              <>
                <p>Span: <strong>{calPreview.pixelDistance} px</strong> = <strong>{calPreview.distanceCm} cm</strong></p>
                <p>Ratio: <strong>{calPreview.pxPerCm} px/cm</strong> (1 px ≈ {calPreview.cmPerPx} cm)</p>
              </>
            ) : (
              <p className="font-sans text-[#64748B]">
                Click two distinct points on the floor plan to compute scale ratio.
              </p>
            )}
          </div>

          <p className="text-[10px] text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-md px-2 py-1 leading-snug">
            Reference scale only. Never marks any doorway or feature as human verified.
          </p>

          <div className="flex items-center justify-between gap-2">
            {calibration.isCalibrated ? (
              <button
                type="button"
                onClick={async () => {
                  await onClearCalibration?.();
                  setCalP1(null);
                  setCalP2(null);
                }}
                className="text-[11px] font-medium text-[#DC2626] hover:underline"
              >
                Clear scale
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCalP1(null);
                  setCalP2(null);
                }}
                className="px-2 py-1 rounded-lg text-[11px] font-medium text-[#475569] border border-[#E2E8F0]"
              >
                Reset pts
              </button>
              <button
                type="submit"
                disabled={!calPreview || savingCal}
                className="px-3 py-1 rounded-lg text-[11.5px] font-semibold text-white bg-[#7C3AED] hover:bg-[#6D28D9] disabled:bg-[#CBD5E1]"
              >
                {savingCal ? 'Saving…' : 'Save Scale'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Interactive Viewport */}
      <div
        className={`flex-1 flex items-center justify-center overflow-hidden p-4 sm:p-6 pt-14 pb-14 ${cursorClass}`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
      >
        <div
          className="relative w-full h-full flex items-center justify-center transition-transform duration-75"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          {/* Architectural Sheet Container locked precisely to viewBox aspect ratio */}
          <div
            className="relative w-full max-w-[1040px] max-h-full bg-white rounded-xl border border-[#CBD5E1] shadow-[0_12px_36px_-12px_rgba(15,23,42,0.14)] overflow-hidden"
            style={{ aspectRatio: `${width} / ${height}` }}
          >
            <svg
              ref={svgRef}
              viewBox={`0 0 ${width} ${height}`}
              className={`w-full h-full block ${robotPreview?.placing && toolMode==='select' ? 'cursor-crosshair' : ''}`}
              onClick={handleSvgClick}
              role="img"
              aria-label={`Interactive architectural floor plan of ${facility.name}`}
            >
              <defs>
                <pattern id="arch-minor-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                  <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#F1F5F9" strokeWidth="1" />
                </pattern>
                <pattern id="arch-major-grid" width="100" height="100" patternUnits="userSpaceOnUse">
                  <rect width="100" height="100" fill="url(#arch-minor-grid)" />
                  <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#E2E8F0" strokeWidth="1" />
                </pattern>
                <pattern id="ramp-hatch" width="14" height="14" patternUnits="userSpaceOnUse">
                  <path d="M2 2 L10 7 L2 12" fill="none" stroke="#7C3AED" strokeWidth="1.2" strokeOpacity="0.45" />
                </pattern>
                <pattern id="obstacle-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="10" stroke="#DC2626" strokeWidth="3" strokeOpacity="0.22" />
                </pattern>
                <radialGradient id="wifi-zone-grad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#0D9488" stopOpacity="0.18" />
                  <stop offset="65%" stopColor="#0D9488" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#0D9488" stopOpacity="0" />
                </radialGradient>
                <marker id="arrow-primary" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 8 5 L 0 9 z" fill="#2563EB" />
                </marker>
                <marker id="arrow-alt" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M 0 1 L 8 5 L 0 9 z" fill="#6366F1" />
                </marker>
                <filter id="pin-shadow" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#0F172A" floodOpacity="0.18" />
                </filter>
              </defs>

              {uploadedUrl ? (
                /* Persisted Uploaded Raster Floor Plan inside the SAME SVG coordinate space */
                <>
                  <rect width={width} height={height} fill="#FFFFFF" />
                  <image
                    href={uploadedUrl}
                    x="0"
                    y="0"
                    width={width}
                    height={height}
                    preserveAspectRatio="xMidYMid meet"
                  />
                </>
              ) : (
                /* Sample Architectural SVG Blueprint Template */
                <>
                  <rect width={width} height={height} fill="url(#arch-major-grid)" />
                  <rect
                    x="32"
                    y="52"
                    width="936"
                    height="526"
                    fill="none"
                    stroke="#94A3B8"
                    strokeWidth="1.5"
                    strokeDasharray="6 4"
                    rx="4"
                  />

                  <g className="pointer-events-none" opacity="0.72">
                    <line x1="40" y1="30" x2="960" y2="30" stroke="#94A3B8" strokeWidth="1" />
                    <line x1="40" y1="24" x2="40" y2="36" stroke="#64748B" strokeWidth="1.2" />
                    <line x1="960" y1="24" x2="960" y2="36" stroke="#64748B" strokeWidth="1.2" />
                    <rect x="442" y="20" width="116" height="19" fill="#FFFFFF" rx="3" />
                    <text x="500" y="33" textAnchor="middle" className="font-mono-tech" fontSize="10" fill="#475569" fontWeight="600">
                      {facility.id === 'hospital-wing-b' ? '32.0 m OVERALL SPAN' : '44.5 m BAY SPAN'}
                    </text>
                    <line x1="18" y1="60" x2="18" y2="570" stroke="#94A3B8" strokeWidth="1" />
                    <line x1="13" y1="60" x2="23" y2="60" stroke="#64748B" strokeWidth="1.2" />
                    <line x1="13" y1="570" x2="23" y2="570" stroke="#64748B" strokeWidth="1.2" />
                  </g>

                  {facility.rooms.map((room) => (
                    <g key={room.id}>
                      <rect x={room.x} y={room.y} width={room.w} height={room.h} fill={room.fill} stroke="#334155" strokeWidth="5" />
                      <rect x={room.x + 3} y={room.y + 3} width={room.w - 6} height={room.h - 6} fill="none" stroke="#FFFFFF" strokeWidth="1" opacity="0.7" />
                      <text x={room.x + 14} y={room.y + 22} fontSize="10" fontWeight="700" fill="#334155" letterSpacing="0.06em" className="pointer-events-none">
                        {room.label}
                      </text>
                      <text x={room.x + 14} y={room.y + 36} fontSize="9" fill="#64748B" fontWeight="500" className="pointer-events-none">
                        {room.sub}
                      </text>
                    </g>
                  ))}

                  {facility.corridors.map((cor) => (
                    <g key={cor.id}>
                      <rect x={cor.x} y={cor.y} width={cor.w} height={cor.h} fill={cor.fill} stroke="#CBD5E1" strokeWidth="1.2" />
                      {cor.label && !cor.hidden && (
                        <text x={cor.x + cor.w / 2} y={cor.y + cor.h - 10} textAnchor="middle" fontSize="9" fontWeight="600" letterSpacing="0.08em" fill="#94A3B8" className="font-mono-tech pointer-events-none">
                          {cor.label}
                        </text>
                      )}
                    </g>
                  ))}

                  {facility.furniture?.map((item, idx) => {
                    if (item.type === 'bed') {
                      return (
                        <g key={`furn-${idx}`} className="pointer-events-none" opacity="0.75">
                          <rect x={item.x} y={item.y} width={item.w} height={item.h} rx="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" />
                          <rect x={item.x + 4} y={item.y + 5} width="12" height={item.h - 10} rx="2" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="0.8" />
                          <line x1={item.x + 22} y1={item.y} x2={item.x + 22} y2={item.y + item.h} stroke="#CBD5E1" strokeWidth="1" />
                        </g>
                      );
                    }
                    if (item.type === 'shelf') {
                      return (
                        <g key={`furn-${idx}`} className="pointer-events-none" opacity="0.72">
                          <rect x={item.x} y={item.y} width={item.w} height={item.h} rx="1.5" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1" />
                          <line x1={item.x} y1={item.y + item.h / 2} x2={item.x + item.w} y2={item.y + item.h / 2} stroke="#CBD5E1" strokeWidth="0.8" />
                        </g>
                      );
                    }
                    if (item.type === 'desk' || item.type === 'equipment' || item.type === 'dock' || item.type === 'elevator') {
                      return (
                        <g key={`furn-${idx}`} className="pointer-events-none" opacity="0.85">
                          <rect
                            x={item.x}
                            y={item.y}
                            width={item.w}
                            height={item.h}
                            rx={item.type === 'dock' ? 6 : 3}
                            fill={item.type === 'dock' ? '#DBEAFE' : '#E2E8F0'}
                            stroke={item.type === 'dock' ? '#60A5FA' : '#94A3B8'}
                            strokeWidth="1.2"
                          />
                          {item.type === 'elevator' && (
                            <>
                              <line x1={item.x} y1={item.y} x2={item.x + item.w} y2={item.y + item.h} stroke="#94A3B8" strokeWidth="0.9" strokeOpacity="0.6" />
                              <line x1={item.x + item.w} y1={item.y} x2={item.x} y2={item.y + item.h} stroke="#94A3B8" strokeWidth="0.9" strokeOpacity="0.6" />
                            </>
                          )}
                          {item.label && (
                            <text x={item.x + item.w / 2} y={item.y + item.h / 2 + 3} textAnchor="middle" fontSize="8.5" fontWeight="600" fill={item.type === 'dock' ? '#1D4ED8' : '#475569'} className="font-mono-tech">
                              {item.label}
                            </text>
                          )}
                        </g>
                      );
                    }
                    return null;
                  })}

                  {facility.rampZones?.map((rz) => (
                    <g key={rz.id} className="pointer-events-none">
                      <rect x={rz.x} y={rz.y} width={rz.w} height={rz.h} fill="#F5F3FF" stroke="#7C3AED" strokeWidth="1.5" strokeDasharray="4 3" rx="3" />
                      <rect x={rz.x} y={rz.y} width={rz.w} height={rz.h} fill="url(#ramp-hatch)" rx="3" />
                      <line x1={rz.x + 12} y1={rz.y + rz.h - 14} x2={rz.x + rz.w - 14} y2={rz.y + rz.h - 14} stroke="#7C3AED" strokeWidth="1.8" />
                      <polygon points={`${rz.x + rz.w - 16},${rz.y + rz.h - 18} ${rz.x + rz.w - 8},${rz.y + rz.h - 14} ${rz.x + rz.w - 16},${rz.y + rz.h - 10}`} fill="#7C3AED" />
                      <rect x={rz.x + 8} y={rz.y + 6} width="64" height="15" rx="3" fill="#FFFFFF" fillOpacity="0.92" />
                      <text x={rz.x + 12} y={rz.y + 17} fontSize="8.5" fontWeight="700" fill="#6D28D9" className="font-mono-tech">
                        {rz.gradeLabel}
                      </text>
                    </g>
                  ))}

                  {facility.wifiZones?.map((wz) => (
                    <g key={wz.id} className="pointer-events-none">
                      <circle cx={wz.cx} cy={wz.cy} r={wz.r} fill="url(#wifi-zone-grad)" />
                      <circle cx={wz.cx} cy={wz.cy} r={wz.r * 0.72} fill="none" stroke="#0D9488" strokeWidth="1.3" strokeDasharray="5 5" opacity="0.6" />
                      <circle cx={wz.cx} cy={wz.cy} r={wz.r * 0.42} fill="none" stroke="#0D9488" strokeWidth="1" strokeDasharray="3 4" opacity="0.5" />
                      <text x={wz.cx} y={wz.cy + wz.r * 0.88} textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#0F766E">
                        {wz.label}
                      </text>
                    </g>
                  ))}

                  {facility.obstacles?.map((obs) => (
                    <g key={obs.id} className="pointer-events-none">
                      <rect x={obs.x} y={obs.y} width={obs.w} height={obs.h} fill="url(#obstacle-hatch)" stroke="#DC2626" strokeWidth="1.5" rx="2" />
                      <text x={obs.x + obs.w / 2} y={obs.y + obs.h / 2 + 3} textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#991B1B">
                        {obs.label}
                      </text>
                    </g>
                  ))}

                  {facility.doors?.map((door) => {
                    if (door.orientation === 'v') {
                      return (
                        <g key={door.id} className="pointer-events-none">
                          <line x1={door.x} y1={door.y} x2={door.x} y2={door.y + door.width} stroke="#FFFFFF" strokeWidth="7" />
                          <line x1={door.x - 4} y1={door.y} x2={door.x + 4} y2={door.y} stroke="#0F172A" strokeWidth="2.2" />
                          <line x1={door.x - 4} y1={door.y + door.width} x2={door.x + 4} y2={door.y + door.width} stroke="#0F172A" strokeWidth="2.2" />
                          {door.double ? (
                            <>
                              <path d={`M ${door.x} ${door.y} A ${door.width / 2} ${door.width / 2} 0 0 1 ${door.x + door.width / 2} ${door.y + door.width / 2}`} fill="none" stroke="#64748B" strokeWidth="1" strokeDasharray="3 2" />
                              <path d={`M ${door.x} ${door.y + door.width} A ${door.width / 2} ${door.width / 2} 0 0 0 ${door.x + door.width / 2} ${door.y + door.width / 2}`} fill="none" stroke="#64748B" strokeWidth="1" strokeDasharray="3 2" />
                              <line x1={door.x} y1={door.y} x2={door.x + door.width / 2} y2={door.y} stroke="#334155" strokeWidth="1.6" />
                              <line x1={door.x} y1={door.y + door.width} x2={door.x + door.width / 2} y2={door.y + door.width} stroke="#334155" strokeWidth="1.6" />
                            </>
                          ) : (
                            <>
                              <path d={`M ${door.x} ${door.y + door.width} A ${door.width} ${door.width} 0 0 0 ${door.x + door.width} ${door.y}`} fill="none" stroke="#64748B" strokeWidth="1" strokeDasharray="3 2" />
                              <line x1={door.x} y1={door.y} x2={door.x + door.width * 0.85} y2={door.y} stroke="#334155" strokeWidth="2" />
                            </>
                          )}
                        </g>
                      );
                    }
                    return (
                      <g key={door.id} className="pointer-events-none">
                        <line x1={door.x} y1={door.y} x2={door.x + door.width} y2={door.y} stroke="#FFFFFF" strokeWidth="7" />
                        <line x1={door.x} y1={door.y - 4} x2={door.x} y2={door.y + 4} stroke="#0F172A" strokeWidth="2.2" />
                        <line x1={door.x + door.width} y1={door.y - 4} x2={door.x + door.width} y2={door.y + 4} stroke="#0F172A" strokeWidth="2.2" />
                        {door.double ? (
                          <line x1={door.x} y1={door.y} x2={door.x + door.width} y2={door.y} stroke="#2563EB" strokeWidth="2.4" strokeDasharray="6 3" />
                        ) : (
                          <line x1={door.x} y1={door.y} x2={door.x} y2={door.swing === 'up' ? door.y - door.width * 0.72 : door.y + door.width * 0.72} stroke="#334155" strokeWidth="1.8" />
                        )}
                      </g>
                    );
                  })}

                  {showRoutes &&
                    facility.routes?.map((route) => {
                      const isAlt = route.type === 'alternate';
                      return (
                        <g key={route.id} className="pointer-events-none">
                          <polyline points={route.points} fill="none" stroke={isAlt ? '#6366F1' : '#2563EB'} strokeWidth={isAlt ? '6' : '8'} strokeOpacity={isAlt ? '0.1' : '0.14'} strokeLinejoin="round" strokeLinecap="round" />
                          <polyline
                            points={route.points}
                            fill="none"
                            stroke={isAlt ? '#6366F1' : '#2563EB'}
                            strokeWidth={isAlt ? '2.2' : '2.8'}
                            strokeDasharray={isAlt ? '6 6' : '10 6'}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                            markerEnd={isAlt ? 'url(#arrow-alt)' : 'url(#arrow-primary)'}
                            className={isAlt ? '' : 'route-flow'}
                            opacity={isAlt ? 0.85 : 0.92}
                          />
                        </g>
                      );
                    })}

                  <g transform="translate(925, 535)" className="pointer-events-none" opacity="0.8">
                    <circle r="18" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.2" />
                    <polygon points="0,-13 4,2 0,-1 -4,2" fill="#0F172A" />
                    <polygon points="0,13 4,2 0,5 -4,2" fill="#CBD5E1" />
                    <text y="-21" textAnchor="middle" fontSize="8" fontWeight="700" fill="#475569">N</text>
                  </g>

                  <g transform="translate(46, 596)" className="pointer-events-none" opacity="0.8">
                    <line x1="0" y1="0" x2="90" y2="0" stroke="#475569" strokeWidth="1.5" />
                    <line x1="0" y1="-4" x2="0" y2="4" stroke="#475569" strokeWidth="1.5" />
                    <line x1="45" y1="-3" x2="45" y2="3" stroke="#475569" strokeWidth="1" />
                    <line x1="90" y1="-4" x2="90" y2="4" stroke="#475569" strokeWidth="1.5" />
                    <text x="0" y="13" fontSize="8" className="font-mono-tech" fill="#64748B">0</text>
                    <text x="41" y="13" fontSize="8" className="font-mono-tech" fill="#64748B">1m</text>
                    <text x="80" y="13" fontSize="8" className="font-mono-tech" fill="#64748B">2m</text>
                  </g>
                </>
              )}

              {/* Two-Point Scale Calibration Caliper Overlay */}
              {showCalLine && (
                <g className="pointer-events-none">
                  {calSvg1 && calSvg2 && (
                    <>
                      <line
                        x1={calSvg1.x}
                        y1={calSvg1.y}
                        x2={calSvg2.x}
                        y2={calSvg2.y}
                        stroke="#7C3AED"
                        strokeWidth={2.5 * s}
                        strokeDasharray={`${8 * s} ${5 * s}`}
                      />
                      <g transform={`translate(${(calSvg1.x + calSvg2.x) / 2}, ${(calSvg1.y + calSvg2.y) / 2 - 14 * s})`}>
                        <rect
                          x={-48 * s}
                          y={-10 * s}
                          width={96 * s}
                          height={20 * s}
                          rx={10 * s}
                          fill="#5B21B6"
                        />
                        <text
                          y={3.5 * s}
                          textAnchor="middle"
                          fontSize={9.5 * s}
                          fontWeight="700"
                          fill="#FFFFFF"
                          className="font-mono-tech"
                        >
                          {calPreview
                            ? `${calDistance} ${calUnit}`
                            : `${calibration.inputValue} ${calibration.inputUnit}`}
                        </text>
                      </g>
                    </>
                  )}
                  {calSvg1 && (
                    <circle cx={calSvg1.x} cy={calSvg1.y} r={6.5 * s} fill="#7C3AED" stroke="#FFFFFF" strokeWidth={2 * s} />
                  )}
                  {calSvg2 && (
                    <circle cx={calSvg2.x} cy={calSvg2.y} r={6.5 * s} fill="#7C3AED" stroke="#FFFFFF" strokeWidth={2 * s} />
                  )}
                </g>
              )}

              {/* Preview Pending Marker Drop */}
              {pendingPin && (() => {
                const pos = normToCanvas(pendingPin.normX, pendingPin.normY, facility.viewBox);
                return (
                  <g transform={`translate(${pos.x}, ${pos.y})`} className="pointer-events-none">
                    <circle r={18 * s} fill="#2563EB" fillOpacity="0.18" stroke="#2563EB" strokeWidth={2 * s} strokeDasharray={`${4 * s} ${3 * s}`} />
                    <circle r={6 * s} fill="#2563EB" stroke="#FFFFFF" strokeWidth={2 * s} />
                  </g>
                );
              })()}

              {/* Spatial Feature Markers (ALWAYS aligned using normalized coordinates) */}
              {facility.features.map((feature) => {
                const { x, y } = getFeatureCanvasCoords(feature, facility.viewBox);
                const status = getPinStatus(feature);
                const statusHex = getStatusColorHex(status);
                const isSelected = feature.id === selectedFeatureId;
                const isHovered = feature.id === hoveredFeatureId;
                const measureText = getPinMeasureLabel(feature);
                const labelWidth = Math.max(54, `${feature.code} · ${measureText}`.length * 5.8 + 14) * s;

                return (
                  <g
                    key={feature.id}
                    transform={`translate(${x}, ${y})`}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (robotPreview?.placing && toolMode==='select') { handleSvgClick(e); return; }
                      if (toolMode === 'add' || toolMode === 'calibrate') return;
                      onSelectFeature(feature.id);
                    }}
                    onMouseEnter={() => setHoveredFeatureId(feature.id)}
                    onMouseLeave={() => setHoveredFeatureId(null)}
                    role="button"
                    aria-label={`${feature.name}, status ${status}, measurement ${measureText}`}
                  >
                    {isSelected && (
                      <>
                        <circle r={24 * s} fill={statusHex} fillOpacity="0.14" stroke={statusHex} strokeWidth={1.8 * s} strokeDasharray={`${4 * s} ${3 * s}`} />
                        <circle r={19 * s} fill="none" stroke="#2563EB" strokeWidth={2.4 * s} opacity="0.95" />
                      </>
                    )}

                    {isHovered && !isSelected && <circle r={20 * s} fill={statusHex} fillOpacity="0.12" />}

                    <circle
                      r={(isSelected ? 15 : 13.5) * s}
                      fill="#FFFFFF"
                      stroke={statusHex}
                      strokeWidth={(isSelected ? 3.2 : 2.6) * s}
                      filter="url(#pin-shadow)"
                    />

                    <text
                      y={3.5 * s}
                      textAnchor="middle"
                      fontSize={(feature.code.length > 3 ? 7.5 : 9) * s}
                      fontWeight="700"
                      fill="#0F172A"
                      className="font-mono-tech pointer-events-none"
                    >
                      {feature.code}
                    </text>

                    {showLabels && (
                      <g transform={`translate(0, ${-28 * s})`} className="pointer-events-none">
                        <rect
                          x={-labelWidth / 2}
                          y={-9 * s}
                          width={labelWidth}
                          height={18 * s}
                          rx={9 * s}
                          fill={isSelected ? '#0F172A' : '#FFFFFF'}
                          stroke={isSelected ? '#0F172A' : statusHex}
                          strokeWidth={1.2 * s}
                          filter="url(#pin-shadow)"
                        />
                        <circle cx={-labelWidth / 2 + 8 * s} cy="0" r={3 * s} fill={statusHex} />
                        <text
                          x={4 * s}
                          y={3.2 * s}
                          textAnchor="middle"
                          fontSize={8.8 * s}
                          fontWeight="600"
                          fill={isSelected ? '#FFFFFF' : '#0F172A'}
                          className="font-mono-tech"
                        >
                          {measureText}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
              {robotPreview && <RobotMapPreview robot={robotPreview.robot} pose={robotPreview.pose} viewBox={facility.viewBox} calibration={calibration}/>}
            </svg>

            {/* Simulated AI Analysis Scanning Overlay */}
            {isScanning && (
              <div className="absolute inset-0 pointer-events-none overflow-hidden bg-[#2563EB]/[0.03]">
                <div
                  className="absolute left-0 right-0 h-1 bg-[#2563EB] shadow-[0_0_24px_6px_rgba(37,99,235,0.45)] transition-all duration-150"
                  style={{ top: `${scanProgress}%` }}
                />
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0F172A] text-white text-[12px] font-medium shadow-floating">
                  <ScanLine className="w-4 h-4 text-[#60A5FA] animate-pulse" />
                  <span>Simulated AI extraction scanning…</span>
                  <span className="font-mono-tech text-[#93C5FD] font-semibold">{scanProgress}%</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Legend Bar */}
      <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3 px-3 py-1.5 rounded-lg bg-white/95 backdrop-blur border border-[#E2E8F0] shadow-xs text-[11px] font-medium text-[#475569]">
          <LegendDot color="#10B981" label="PASS" />
          <LegendDot color="#EF4444" label="BLOCKER" />
          <LegendDot color="#F59E0B" label="UNKNOWN" />
          <LegendDot color="#64748B" label="N/A" />
          {!uploadedUrl && showRoutes && (
            <>
              <span className="w-px h-3 bg-[#E2E8F0]" />
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t-2 border-dashed border-[#2563EB]" />
                Primary route
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t-2 border-dashed border-[#6366F1]" />
                Alternate route
              </span>
            </>
          )}
        </div>

        <div className="hidden sm:flex pointer-events-auto items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/90 border border-[#E2E8F0] text-[10.5px] text-[#64748B]">
          <Compass className="w-3.5 h-3.5 text-[#94A3B8]" />
          <span>Ctrl + Scroll to zoom · Normalized (0–1) coords</span>
        </div>
      </div>
    </div>
  );
}

function ToolbarButton({ active = false, onClick, title, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors ${
        active
          ? 'bg-[#EFF6FF] text-[#2563EB] shadow-[inset_0_0_0_1px_rgba(37,99,235,0.2)]'
          : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
      }`}
    >
      {children}
    </button>
  );
}

function LegendDot({ color, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="w-2.5 h-2.5 rounded-full border-2 bg-white" style={{ borderColor: color }} />
      <span>{label}</span>
    </span>
  );
}
