import React, { useRef, useState } from 'react';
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
} from 'lucide-react';
import { getPrimaryPropertyKey } from '../utils/rulesEngine';
import { getStatusColorHex } from './StatusBadge';

/**
 * Architectural SVG Floor Plan Canvas — The Visual Hero.
 * Supports pan, zoom, select, add feature mode, route overlays, labels toggle,
 * scanning animation overlay, and live status pin coloring.
 */
export function FloorPlanCanvas({
  facility,
  evaluationByFeature,
  selectedFeatureId,
  onSelectFeature,
  onAddFeatureAt,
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
  customImageUrl = null,
}) {
  const svgRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hoveredFeatureId, setHoveredFeatureId] = useState(null);

  const { width, height } = facility.viewBox;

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
    if (toolMode !== 'add' || !svgRef.current) return;
    const svg = svgRef.current;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const transformed = pt.matrixTransform(ctm.inverse());
    const clampedX = Math.max(48, Math.min(width - 48, Math.round(transformed.x)));
    const clampedY = Math.max(68, Math.min(height - 56, Math.round(transformed.y)));
    onAddFeatureAt?.(clampedX, clampedY);
  };

  const handleWheel = (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      onZoomChange(Math.max(0.6, Math.min(2.2, Number((zoom + delta).toFixed(2)))));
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
      : toolMode === 'add'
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

  return (
    <div className="relative flex flex-col h-full w-full cad-grid-bg overflow-hidden select-none">
      {/* Top-left Metadata Ribbon */}
      <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/95 backdrop-blur border border-[#E2E8F0] shadow-xs">
          <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
          <span className="text-[12px] font-semibold text-[#0F172A]">{facility.name}</span>
          <span className="text-[#CBD5E1]">|</span>
          <span className="text-[11px] text-[#64748B]">{facility.floorLabel}</span>
          <span className="hidden sm:inline text-[#CBD5E1]">|</span>
          <span className="hidden sm:inline font-mono-tech text-[10.5px] text-[#64748B]">
            {facility.scale}
          </span>
        </div>

        {toolMode === 'add' && (
          <div className="pointer-events-auto px-2.5 py-1 rounded-lg bg-[#2563EB] text-white text-[11px] font-medium shadow-sm flex items-center gap-1.5 animate-fade-in">
            <MapPinPlus className="w-3.5 h-3.5" />
            Click anywhere on plan to drop a feature pin
          </div>
        )}
      </div>

      {/* Top-right Floating Canvas Toolbar */}
      <div
        className="absolute top-3 right-3 z-20 flex items-center gap-1 p-1 rounded-xl bg-white/95 backdrop-blur border border-[#E2E8F0] shadow-panel"
        role="toolbar"
        aria-label="Floor plan canvas tools"
      >
        {/* Mode group */}
        <ToolbarButton
          active={toolMode === 'select'}
          onClick={() => onToolModeChange('select')}
          title="Select Mode — Click features to inspect"
          label="Select"
        >
          <MousePointer2 className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={toolMode === 'pan'}
          onClick={() => onToolModeChange('pan')}
          title="Pan Mode — Drag to move floor plan"
          label="Pan"
        >
          <Hand className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={toolMode === 'add'}
          onClick={() => onToolModeChange('add')}
          title="Add Feature Mode — Click canvas to place pin"
          label="Add"
        >
          <MapPinPlus className="w-3.5 h-3.5" />
        </ToolbarButton>

        <div className="w-px h-5 bg-[#E2E8F0] mx-0.5" />

        {/* Overlay toggles */}
        <ToolbarButton
          active={showRoutes}
          onClick={onToggleRoutes}
          title={showRoutes ? 'Hide Routes' : 'Show Routes'}
          label="Routes"
        >
          <Route className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={showLabels}
          onClick={onToggleLabels}
          title={showLabels ? 'Hide Feature Labels' : 'Show Feature Labels'}
          label="Labels"
        >
          <Tag className="w-3.5 h-3.5" />
        </ToolbarButton>

        <div className="w-px h-5 bg-[#E2E8F0] mx-0.5" />

        {/* Zoom group */}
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
          onClick={() => onZoomChange(Math.min(2.2, Number((zoom + 0.15).toFixed(2))))}
          title="Zoom In"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton onClick={resetView} title="Reset Zoom & Pan">
          <RotateCcw className="w-3.5 h-3.5" />
        </ToolbarButton>
      </div>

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
          {/* Architectural Sheet Container */}
          <div className="relative w-full max-w-[1040px] aspect-[1000/620] bg-white rounded-xl border border-[#CBD5E1] shadow-[0_12px_36px_-12px_rgba(15,23,42,0.14)] overflow-hidden">
            {/* Uploaded custom background image (if user uploaded one in Capture) */}
            {customImageUrl && (
              <img
                src={customImageUrl}
                alt="Uploaded floor plan overlay"
                className="absolute inset-0 w-full h-full object-contain opacity-30 pointer-events-none"
              />
            )}

            <svg
              ref={svgRef}
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-full block"
              onClick={handleSvgClick}
              role="img"
              aria-label={`Interactive architectural floor plan of ${facility.name}`}
            >
              <defs>
                {/* Fine architectural blueprint grid */}
                <pattern id="arch-minor-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                  <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#F1F5F9" strokeWidth="1" />
                </pattern>
                <pattern id="arch-major-grid" width="100" height="100" patternUnits="userSpaceOnUse">
                  <rect width="100" height="100" fill="url(#arch-minor-grid)" />
                  <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#E2E8F0" strokeWidth="1" />
                </pattern>

                {/* Ramp chevron hatching */}
                <pattern id="ramp-hatch" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(0)">
                  <path d="M2 2 L10 7 L2 12" fill="none" stroke="#7C3AED" strokeWidth="1.2" strokeOpacity="0.45" />
                </pattern>

                {/* Obstacle hazard diagonal hatch */}
                <pattern id="obstacle-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="10" stroke="#DC2626" strokeWidth="3" strokeOpacity="0.22" />
                </pattern>

                {/* Wi-Fi radial gradient */}
                <radialGradient id="wifi-zone-grad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#0D9488" stopOpacity="0.18" />
                  <stop offset="65%" stopColor="#0D9488" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#0D9488" stopOpacity="0" />
                </radialGradient>

                {/* Route arrow marker */}
                <marker id="arrow-primary" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 8 5 L 0 9 z" fill="#2563EB" />
                </marker>
                <marker id="arrow-alt" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M 0 1 L 8 5 L 0 9 z" fill="#6366F1" />
                </marker>

                {/* Soft shadow for pins */}
                <filter id="pin-shadow" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#0F172A" floodOpacity="0.18" />
                </filter>
              </defs>

              {/* Base Blueprint Grid */}
              <rect width={width} height={height} fill="url(#arch-major-grid)" />

              {/* Outer structural perimeter footprint */}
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

              {/* Dimension tick headers (CAD authenticity) */}
              <g className="pointer-events-none" opacity="0.72">
                <line x1="40" y1="30" x2="960" y2="30" stroke="#94A3B8" strokeWidth="1" />
                <line x1="40" y1="24" x2="40" y2="36" stroke="#64748B" strokeWidth="1.2" />
                <line x1="960" y1="24" x2="960" y2="36" stroke="#64748B" strokeWidth="1.2" />
                <rect x="442" y="20" width="116" height="19" fill="#FFFFFF" rx="3" />
                <text
                  x="500"
                  y="33"
                  textAnchor="middle"
                  className="font-mono-tech"
                  fontSize="10"
                  fill="#475569"
                  fontWeight="600"
                >
                  {facility.id === 'hospital-wing-b' ? '32.0 m OVERALL SPAN' : '44.5 m BAY SPAN'}
                </text>

                {/* Left dimension rail */}
                <line x1="18" y1="60" x2="18" y2="570" stroke="#94A3B8" strokeWidth="1" />
                <line x1="13" y1="60" x2="23" y2="60" stroke="#64748B" strokeWidth="1.2" />
                <line x1="13" y1="570" x2="23" y2="570" stroke="#64748B" strokeWidth="1.2" />
              </g>

              {/* Rooms Fill + Double Architectural Walls */}
              {facility.rooms.map((room) => (
                <g key={room.id}>
                  <rect
                    x={room.x}
                    y={room.y}
                    width={room.w}
                    height={room.h}
                    fill={room.fill}
                    stroke="#334155"
                    strokeWidth="5"
                    strokeLinejoin="miter"
                  />
                  {/* Inner trim line */}
                  <rect
                    x={room.x + 3}
                    y={room.y + 3}
                    width={room.w - 6}
                    height={room.h - 6}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="1"
                    opacity="0.7"
                  />
                  {/* Room Label */}
                  <text
                    x={room.x + 14}
                    y={room.y + 22}
                    fontSize="10"
                    fontWeight="700"
                    fill="#334155"
                    letterSpacing="0.06em"
                    className="pointer-events-none"
                  >
                    {room.label}
                  </text>
                  <text
                    x={room.x + 14}
                    y={room.y + 36}
                    fontSize="9"
                    fill="#64748B"
                    fontWeight="500"
                    className="pointer-events-none"
                  >
                    {room.sub}
                  </text>
                </g>
              ))}

              {/* Corridors */}
              {facility.corridors.map((cor) => (
                <g key={cor.id}>
                  <rect
                    x={cor.x}
                    y={cor.y}
                    width={cor.w}
                    height={cor.h}
                    fill={cor.fill}
                    stroke="#CBD5E1"
                    strokeWidth="1.2"
                  />
                  {cor.label && !cor.hidden && (
                    <text
                      x={cor.x + cor.w / 2}
                      y={cor.y + cor.h - 10}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="600"
                      letterSpacing="0.08em"
                      fill="#94A3B8"
                      className="font-mono-tech pointer-events-none"
                    >
                      {cor.label}
                    </text>
                  )}
                </g>
              ))}

              {/* Architectural Furniture / Fixtures */}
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
                        <text
                          x={item.x + item.w / 2}
                          y={item.y + item.h / 2 + 3}
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="600"
                          fill={item.type === 'dock' ? '#1D4ED8' : '#475569'}
                          className="font-mono-tech"
                        >
                          {item.label}
                        </text>
                      )}
                    </g>
                  );
                }
                return null;
              })}

              {/* Ramp Zones */}
              {facility.rampZones?.map((rz) => (
                <g key={rz.id} className="pointer-events-none">
                  <rect
                    x={rz.x}
                    y={rz.y}
                    width={rz.w}
                    height={rz.h}
                    fill="#F5F3FF"
                    stroke="#7C3AED"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                    rx="3"
                  />
                  <rect x={rz.x} y={rz.y} width={rz.w} height={rz.h} fill="url(#ramp-hatch)" rx="3" />
                  <line
                    x1={rz.x + 12}
                    y1={rz.y + rz.h - 14}
                    x2={rz.x + rz.w - 14}
                    y2={rz.y + rz.h - 14}
                    stroke="#7C3AED"
                    strokeWidth="1.8"
                  />
                  <polygon
                    points={`${rz.x + rz.w - 16},${rz.y + rz.h - 18} ${rz.x + rz.w - 8},${rz.y + rz.h - 14} ${rz.x + rz.w - 16},${rz.y + rz.h - 10}`}
                    fill="#7C3AED"
                  />
                  <rect x={rz.x + 8} y={rz.y + 6} width="64" height="15" rx="3" fill="#FFFFFF" fillOpacity="0.92" />
                  <text x={rz.x + 12} y={rz.y + 17} fontSize="8.5" fontWeight="700" fill="#6D28D9" className="font-mono-tech">
                    {rz.gradeLabel}
                  </text>
                </g>
              ))}

              {/* Wi-Fi Coverage Zones */}
              {facility.wifiZones?.map((wz) => (
                <g key={wz.id} className="pointer-events-none">
                  <circle cx={wz.cx} cy={wz.cy} r={wz.r} fill="url(#wifi-zone-grad)" />
                  <circle
                    cx={wz.cx}
                    cy={wz.cy}
                    r={wz.r * 0.72}
                    fill="none"
                    stroke="#0D9488"
                    strokeWidth="1.3"
                    strokeDasharray="5 5"
                    opacity="0.6"
                  />
                  <circle
                    cx={wz.cx}
                    cy={wz.cy}
                    r={wz.r * 0.42}
                    fill="none"
                    stroke="#0D9488"
                    strokeWidth="1"
                    strokeDasharray="3 4"
                    opacity="0.5"
                  />
                  <text
                    x={wz.cx}
                    y={wz.cy + wz.r * 0.88}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="600"
                    fill="#0F766E"
                  >
                    {wz.label}
                  </text>
                </g>
              ))}

              {/* Physical Obstacles */}
              {facility.obstacles?.map((obs) => (
                <g key={obs.id} className="pointer-events-none">
                  <rect
                    x={obs.x}
                    y={obs.y}
                    width={obs.w}
                    height={obs.h}
                    fill="url(#obstacle-hatch)"
                    stroke="#DC2626"
                    strokeWidth="1.5"
                    rx="2"
                  />
                  <text
                    x={obs.x + obs.w / 2}
                    y={obs.y + obs.h / 2 + 3}
                    textAnchor="middle"
                    fontSize="7.5"
                    fontWeight="700"
                    fill="#991B1B"
                  >
                    {obs.label}
                  </text>
                </g>
              ))}

              {/* Architectural Doorways + Swing Arcs */}
              {facility.doors?.map((door) => {
                if (door.orientation === 'v') {
                  return (
                    <g key={door.id} className="pointer-events-none">
                      {/* Doorway clear opening mask */}
                      <line x1={door.x} y1={door.y} x2={door.x} y2={door.y + door.width} stroke="#FFFFFF" strokeWidth="7" />
                      {/* Door frame jambs */}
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
                          <path
                            d={`M ${door.x} ${door.y + door.width} A ${door.width} ${door.width} 0 0 0 ${door.x + door.width} ${door.y}`}
                            fill="none"
                            stroke="#64748B"
                            strokeWidth="1"
                            strokeDasharray="3 2"
                          />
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
                      <>
                        <line x1={door.x} y1={door.y} x2={door.x + door.width} y2={door.y} stroke="#2563EB" strokeWidth="2.4" strokeDasharray="6 3" />
                      </>
                    ) : (
                      <line
                        x1={door.x}
                        y1={door.y}
                        x2={door.x}
                        y2={door.swing === 'up' ? door.y - door.width * 0.72 : door.y + door.width * 0.72}
                        stroke="#334155"
                        strokeWidth="1.8"
                      />
                    )}
                  </g>
                );
              })}

              {/* Connected Routes Layer */}
              {showRoutes &&
                facility.routes?.map((route) => {
                  const isAlt = route.type === 'alternate';
                  return (
                    <g key={route.id} className="pointer-events-none">
                      {/* Soft route glow underlay */}
                      <polyline
                        points={route.points}
                        fill="none"
                        stroke={isAlt ? '#6366F1' : '#2563EB'}
                        strokeWidth={isAlt ? '6' : '8'}
                        strokeOpacity={isAlt ? '0.1' : '0.14'}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      {/* Animated dashed centerline */}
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

              {/* Spatial Feature Markers / Interactive Pins */}
              {facility.features.map((feature) => {
                const status = getPinStatus(feature);
                const statusHex = getStatusColorHex(status);
                const isSelected = feature.id === selectedFeatureId;
                const isHovered = feature.id === hoveredFeatureId;
                const measureText = getPinMeasureLabel(feature);
                const labelWidth = Math.max(54, `${feature.code} · ${measureText}`.length * 5.8 + 14);

                return (
                  <g
                    key={feature.id}
                    transform={`translate(${feature.x}, ${feature.y})`}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (toolMode === 'add') return;
                      onSelectFeature(feature.id);
                    }}
                    onMouseEnter={() => setHoveredFeatureId(feature.id)}
                    onMouseLeave={() => setHoveredFeatureId(null)}
                    role="button"
                    aria-label={`${feature.name}, status ${status}, measurement ${measureText}`}
                  >
                    {/* Selection pulse halo */}
                    {isSelected && (
                      <>
                        <circle
                          r="24"
                          fill={statusHex}
                          fillOpacity="0.14"
                          stroke={statusHex}
                          strokeWidth="1.8"
                          strokeDasharray="4 3"
                        />
                        <circle r="19" fill="none" stroke="#2563EB" strokeWidth="2.4" opacity="0.95" />
                      </>
                    )}

                    {/* Hover ring */}
                    {isHovered && !isSelected && (
                      <circle r="20" fill={statusHex} fillOpacity="0.12" />
                    )}

                    {/* Main pin body */}
                    <circle
                      r={isSelected ? 15 : 13.5}
                      fill="#FFFFFF"
                      stroke={statusHex}
                      strokeWidth={isSelected ? 3.2 : 2.6}
                      filter="url(#pin-shadow)"
                    />

                    {/* Feature code inside pin */}
                    <text
                      y="3.5"
                      textAnchor="middle"
                      fontSize={feature.code.length > 3 ? '7.5' : '9'}
                      fontWeight="700"
                      fill="#0F172A"
                      className="font-mono-tech pointer-events-none"
                    >
                      {feature.code}
                    </text>

                    {/* Floating measurement label pill */}
                    {showLabels && (
                      <g transform="translate(0, -28)" className="pointer-events-none">
                        <rect
                          x={-labelWidth / 2}
                          y="-9"
                          width={labelWidth}
                          height="18"
                          rx="9"
                          fill={isSelected ? '#0F172A' : '#FFFFFF'}
                          stroke={isSelected ? '#0F172A' : statusHex}
                          strokeWidth="1.2"
                          filter="url(#pin-shadow)"
                        />
                        <circle
                          cx={-labelWidth / 2 + 8}
                          cy="0"
                          r="3"
                          fill={statusHex}
                        />
                        <text
                          x={4}
                          y="3.2"
                          textAnchor="middle"
                          fontSize="8.8"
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

              {/* North Compass & Scale Bar baked inside CAD sheet */}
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
          {showRoutes && (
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
          <span>Ctrl + Scroll to zoom · Click pins to inspect</span>
        </div>
      </div>
    </div>
  );
}

function ToolbarButton({ active = false, onClick, title, label, children }) {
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
      {label && <span className="hidden 2xl:inline">{label}</span>}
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
