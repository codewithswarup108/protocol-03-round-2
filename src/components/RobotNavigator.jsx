import React from 'react';
import { Bot } from 'lucide-react';
import { RobotGlyph, robotDimensions } from './RobotBlueprint';
import { useReducedMotion } from '../utils/useReducedMotion';

const descriptions={
  overview:'Review deployment constraints',
  projects:'Select a building to assess',
  'new-assessment':'Prepare a new assessment',
  capture:'Capture the building layout',
  analyze:'Identify spatial features',
  verify:'Confirm dimensions and connectivity',
  match:'Compare robot requirements',
  simulate:'Follow the navigation route',
  report:'Review readiness and improvements',
};

export function RobotNavigator({robot,phase}) {
  const reduced=useReducedMotion();
  const dims=robotDimensions(robot);
  return <section aria-label="Persistent robot navigator" className="robot-navigator shrink-0 border-t border-slate-200 bg-white px-3 py-2 sm:px-5">
    <div className="mx-auto flex max-w-[1600px] items-center gap-3">
      <svg viewBox="0 0 160 62" className="h-12 w-28 shrink-0 rounded-lg border border-blue-100 bg-blue-50 sm:w-36"
        role="img" aria-label="Illustrative robot navigation route">
        <path d="M8 48H48L65 14H111L135 42H151" fill="none" stroke="#93c5fd" strokeWidth="2" strokeDasharray="4 3"/>
        <rect x="76" y="28" width="24" height="20" rx="3" fill="#fee2e2" stroke="#dc2626"/>
        <circle cx="151" cy="42" r="4" fill="#10b981"/>
        <g transform="translate(8 48)">
          {!reduced && <animateMotion dur="7s" repeatCount="indefinite" rotate="auto" path="M0 0H40L57 -34H103L127 -6H143"/>}
          <RobotGlyph length={18} width={11}/>
        </g>
      </svg>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-700"><Bot size={13}/> Robot navigator</p>
        <p className="truncate text-sm font-semibold text-slate-900">{robot?.name || 'Robot profile pending'}</p>
        <p className="hidden text-xs text-slate-600 sm:block">{descriptions[phase] || 'Spatial assessment'} · {dims ? dims.width+' cm body width' : 'Illustrative route'}</p>
      </div>
    </div>
    <p className="sr-only">The navigator is an illustrative route preview. The simulation screen shows the evaluated route.</p>
  </section>;
}
