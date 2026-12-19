import React from 'react';
import { getFeatureCanvasCoords } from '../utils/coordinates';

/**
 * Crisp mini architectural SVG thumbnail used on Capture cards, Overview, and Report.
 * Supports BOTH persisted uploaded raster images AND sample architectural SVG templates
 * using identical normalized feature coordinate alignment.
 */
export function FacilityThumbnail({ facility, className = '' }) {
  if (!facility) return null;
  const { width, height } = facility.viewBox;
  const uploadedUrl = facility.floorPlan?.imageUrl;

  if (uploadedUrl) {
    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={`w-full h-full bg-[#F8FAFC] ${className}`}
        role="img"
        aria-label={`${facility.name} uploaded floor plan preview`}
      >
        <image
          href={uploadedUrl}
          x="0"
          y="0"
          width={width}
          height={height}
          preserveAspectRatio="xMidYMid meet"
        />
        {facility.features.map((f) => {
          const { x, y } = getFeatureCanvasCoords(f, facility.viewBox);
          const r = Math.max(10, Math.min(width, height) * 0.022);
          return (
            <circle
              key={f.id}
              cx={x}
              cy={y}
              r={r}
              fill="#FFFFFF"
              stroke="#2563EB"
              strokeWidth={Math.max(2.5, r * 0.35)}
            />
          );
        })}
      </svg>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`w-full h-full bg-[#F8FAFC] ${className}`}
      role="img"
      aria-label={`${facility.name} floor plan preview`}
    >
      <defs>
        <pattern id={`thumb-grid-${facility.id}`} width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#E2E8F0" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={width} height={height} fill={`url(#thumb-grid-${facility.id})`} />

      {/* Rooms */}
      {facility.rooms.map((r) => (
        <rect
          key={r.id}
          x={r.x}
          y={r.y}
          width={r.w}
          height={r.h}
          fill={r.fill}
          stroke="#475569"
          strokeWidth="6"
          rx="2"
        />
      ))}

      {/* Corridors */}
      {facility.corridors.map((c) => (
        <rect key={c.id} x={c.x} y={c.y} width={c.w} height={c.h} fill={c.fill} stroke="#CBD5E1" strokeWidth="2" />
      ))}

      {/* Ramp highlight */}
      {facility.rampZones.map((rz) => (
        <rect
          key={rz.id}
          x={rz.x}
          y={rz.y}
          width={rz.w}
          height={rz.h}
          fill="#EDE9FE"
          stroke="#7C3AED"
          strokeWidth="3"
          rx="3"
        />
      ))}

      {/* Wi-Fi zone */}
      {facility.wifiZones.map((wz) => (
        <circle
          key={wz.id}
          cx={wz.cx}
          cy={wz.cy}
          r={wz.r * 0.72}
          fill="#CCFBF1"
          fillOpacity="0.45"
          stroke="#0D9488"
          strokeWidth="3"
          strokeDasharray="10 8"
        />
      ))}

      {/* Route path */}
      {facility.routes[0] && (
        <polyline
          points={facility.routes[0].points}
          fill="none"
          stroke="#2563EB"
          strokeWidth="7"
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray="16 10"
        />
      )}

      {/* Feature pins */}
      {facility.features.map((f) => {
        const { x, y } = getFeatureCanvasCoords(f, facility.viewBox);
        return (
          <circle key={f.id} cx={x} cy={y} r="14" fill="#FFFFFF" stroke="#0F172A" strokeWidth="5" />
        );
      })}
    </svg>
  );
}
