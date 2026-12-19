import React from 'react';

// The same template geometry is used by the capture canvas and both navigation modes.
export function TemplateBlueprint({facility,scene}) {
  return <>
    <rect width={scene.width} height={scene.height} fill="#e2e8f0"/>
    {(facility.rooms || []).map(r=><g key={r.id}>
      <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill || '#f1f5f9'} stroke="#64748b" strokeWidth="3"/>
      <text x={r.x+r.w/2} y={r.y+20} textAnchor="middle" fontSize="12" fontWeight="700" fill="#475569">{r.label}</text>
    </g>)}
    {scene.corridors.map((c,i)=><rect key={'wall'+i} x={c.rect[0]-2} y={c.rect[1]-2} width={c.rect[2]+4} height={c.rect[3]+4} fill="#64748b"/>)}
    {scene.corridors.map((c,i)=><rect key={i} x={c.rect[0]} y={c.rect[1]} width={c.rect[2]} height={c.rect[3]} fill="#fff"/>)}
  </>;
}
