/**
 * Consistent normalized coordinate system (0..1) independent of browser viewport,
 * zoom level, pan offset, or image resize.
 *
 * All spatial features store canonical (normX, normY) in [0, 1] and convert cleanly
 * into the active SVG viewBox dimensions for rendering.
 */

export const UNIT_TO_CM = {
  cm: 1,
  m: 100,
  ft: 30.48,
  in: 2.54,
};

export function clamp01(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0.5;
  return Math.max(0, Math.min(1, num));
}

export function canvasToNorm(x, y, viewBox) {
  const w = viewBox?.width || 1000;
  const h = viewBox?.height || 620;
  return {
    normX: Number(clamp01(x / w).toFixed(6)),
    normY: Number(clamp01(y / h).toFixed(6)),
  };
}

export function normToCanvas(normX, normY, viewBox) {
  const w = viewBox?.width || 1000;
  const h = viewBox?.height || 620;
  return {
    x: Number((clamp01(normX) * w).toFixed(2)),
    y: Number((clamp01(normY) * h).toFixed(2)),
  };
}

/**
 * Resolve display SVG coordinates for a feature pin from its normalized coordinates
 * (falling back cleanly to legacy x/y for backward compatibility).
 */
export function getFeatureCanvasCoords(feature, viewBox) {
  if (
    feature &&
    feature.normX !== null &&
    feature.normX !== undefined &&
    feature.normY !== null &&
    feature.normY !== undefined
  ) {
    return normToCanvas(feature.normX, feature.normY, viewBox);
  }
  return {
    x: Number(feature?.x ?? 0),
    y: Number(feature?.y ?? 0),
  };
}

/**
 * Compute pixel distance and scale ratio for two normalized points against a reference width/height.
 */
export function computeCalibrationPreview(point1, point2, distance, unit, refWidth, refHeight) {
  const numDist = Number(distance);
  const factor = UNIT_TO_CM[unit];
  if (!point1 || !point2 || !Number.isFinite(numDist) || numDist <= 0 || !factor) {
    return null;
  }

  const dxPx = (point2.x - point1.x) * refWidth;
  const dyPx = (point2.y - point1.y) * refHeight;
  const pixelDistance = Math.hypot(dxPx, dyPx);
  if (pixelDistance < 2) return null;

  const distanceCm = numDist * factor;
  const pxPerCm = pixelDistance / distanceCm;
  const cmPerPx = distanceCm / pixelDistance;

  return {
    pixelDistance: Number(pixelDistance.toFixed(1)),
    distanceCm: Number(distanceCm.toFixed(2)),
    pxPerCm: Number(pxPerCm.toFixed(4)),
    cmPerPx: Number(cmPerPx.toFixed(3)),
  };
}
