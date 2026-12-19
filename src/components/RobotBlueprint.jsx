import React from 'react';

export function robotDimensions(robot) {
  const match = String(robot?.footprint || '').match(/^\s*(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*cm\s*$/);
  if (!match || !Number.isFinite(robot?.physicalWidthCm) || Math.abs(Number(match[1])-robot.physicalWidthCm)>.01) return null;
  const width=Number(match[1]), length=Number(match[2]);
  return width>0 && length>0 ? {width,length,clearance:Math.max(width,robot.clearanceCm || width)} : null;
}

// Top-down illustration. Length runs along the positive X axis.
export function RobotGlyph({ length, width }) {
  const l=length, w=width;
  return <g transform={`translate(${-l/2} ${-w/2})`} pointerEvents="none">
    <rect x={0} y={0} width={l} height={w} rx={w*.16} fill="#0f172a" stroke="#334155" strokeWidth={w*.035}/>
    <rect x={l*.06} y={w*.09} width={l*.88} height={w*.82} rx={w*.13} fill="#334155" stroke="#64748b" strokeWidth={w*.02}/>
    {[.23,.67].map(x=><g key={x}>{[.02,.83].map(y=><rect key={y} x={l*x} y={w*y} width={l*.17} height={w*.15} rx={w*.035} fill="#111827" stroke="#94a3b8" strokeWidth={w*.02}/>)}</g>)}
    <rect x={l*.23} y={w*.25} width={l*.43} height={w*.5} rx={w*.06} fill="#64748b" stroke="#94a3b8" strokeWidth={w*.018}/>
    {[.34,.45,.56].map(x=><line key={x} x1={l*x} x2={l*x} y1={w*.31} y2={w*.69} stroke="#475569" strokeWidth={w*.025}/>)}
    <circle cx={l*.78} cy={w*.5} r={w*.13} fill="#0f172a" stroke="#38bdf8" strokeWidth={w*.035}/>
    <circle cx={l*.78} cy={w*.5} r={w*.055} fill="#7dd3fc"/>
    <path d={`M ${l*.96} ${w*.5} L ${l*.87} ${w*.35} L ${l*.87} ${w*.65} Z`} fill="#38bdf8"/>
    <rect x={l*.08} y={w*.38} width={l*.04} height={w*.24} rx={w*.02} fill="#34d399"/>
  </g>;
}

export function RobotBlueprint({ robot }) {
  const dims=robotDimensions(robot);
  if (!dims) return <div className="text-xs text-slate-500">Footprint unavailable</div>;
  const scale=Math.min(106/dims.length,48/dims.clearance);
  const l=dims.length*scale, w=dims.width*scale, c=dims.clearance*scale;
  return <svg viewBox="0 0 180 100" className="w-40 shrink-0" role="img" aria-label={`Robot top view, ${dims.length} by ${dims.width} centimetres`}>
    <rect x="1" y="1" width="178" height="98" rx="9" fill="#eff6ff" stroke="#bfdbfe"/>
    <g transform="translate(85 48)">
      <rect x={-l/2} y={-c/2} width={l} height={c} fill="#dbeafe" fillOpacity=".6" stroke="#2563eb" strokeDasharray="3 2"/>
      <RobotGlyph length={l} width={w}/>
      <path d={`M ${-l/2} ${-c/2-4} V ${-c/2-13} M ${l/2} ${-c/2-4} V ${-c/2-13} M ${-l/2} ${-c/2-9} H ${l/2}`} stroke="#475569" fill="none"/>
      <text y={-c/2-12} textAnchor="middle" fontSize="9" fontWeight="700" fill="#1e40af">{dims.length} cm</text>
      <text y={c/2+13} textAnchor="middle" fontSize="9" fontWeight="700" fill="#1e40af">{dims.width} cm body</text>
    </g>
  </svg>;
}

export function RobotComponentDetails({ robot }) {
  const dims=robotDimensions(robot);
  if (!dims) return <p className="text-xs text-slate-600">Robot dimensions are unavailable.</p>;
  const scale=Math.min(142/dims.length,76/dims.clearance);
  const l=dims.length*scale, w=dims.width*scale, c=dims.clearance*scale;
  const parts=[
    ['Payload area','Illustrative deck location. Rated payload comes from the robot profile.'],
    ['Drive wheels','Illustrative wheel positions along the chassis.'],
    ['Front sensor','Illustrative forward sensing area and travel direction.'],
    ['Operating envelope','Dashed boundary uses the configured clearance and body length.'],
  ];
  const markers=[[-l*.12,0],[-l*.27,-w*.43],[l*.29,0],[-l/2,-c/2]];
  return <div className="mt-2 grid gap-3 rounded-xl border border-blue-100 bg-white p-3 sm:grid-cols-[minmax(180px,280px)_1fr]">
    <svg viewBox="0 0 230 145" className="w-full max-w-[280px]" role="img" aria-label="Illustrative robot components and dimensions">
      <rect width="230" height="145" rx="8" fill="#f1f5f9"/>
      <g transform="translate(115 72)">
        <rect x={-l/2} y={-c/2} width={l} height={c} fill="#dbeafe" stroke="#2563eb" strokeDasharray="4 3"/>
        <RobotGlyph length={l} width={w}/>
        <path d={`M ${-l/2} ${c/2+8} V ${c/2+18} M ${l/2} ${c/2+8} V ${c/2+18} M ${-l/2} ${c/2+13} H ${l/2}`} fill="none" stroke="#475569"/>
        <text y={c/2+26} fontSize="9" textAnchor="middle" fill="#1e40af" fontWeight="700">Length {dims.length} cm</text>
        {markers.map(([x,y],i)=><g key={i} transform={`translate(${x} ${y})`}>
          <circle r="7" fill="#1d4ed8" stroke="white" strokeWidth="1.5"/>
          <text y="3" textAnchor="middle" fontSize="9" fill="white" fontWeight="700">{i+1}</text>
        </g>)}
      </g>
      <text x="8" y="13" fontSize="8" fill="#475569">TOP VIEW</text>
    </svg>
    <div>
      <div className="mb-2 flex flex-wrap gap-2 text-xs font-semibold text-slate-800">
        <span>Body width · {dims.width} cm</span><span>Operating clearance · {dims.clearance} cm</span>
      </div>
      <ol className="grid gap-x-4 gap-y-1 text-[11px] text-slate-600 sm:grid-cols-2">
        {parts.map(([name,description],i)=><li key={name}><b className="text-blue-700">{i+1}. {name}</b> · {description}</li>)}
      </ol>
      <p className="mt-2 text-[10px] text-slate-500">Component layout is illustrative. Dimensions and operating limits come from the selected profile.</p>
    </div>
  </div>;
}

export function RobotMapPreview({ robot, pose, viewBox, calibration }) {
  if (!robot || !pose) return null;
  const dims=robotDimensions(robot);
  const calibrated=!!(dims && calibration?.isCalibrated && calibration.cmPerPx>0);
  const visual=Math.min(viewBox.width,viewBox.height)*.085;
  const l=calibrated ? dims.length/calibration.cmPerPx : visual;
  const w=calibrated ? dims.width/calibration.cmPerPx : visual*.65;
  const c=calibrated ? dims.clearance/calibration.cmPerPx : w*1.22;
  const x=pose.x*viewBox.width, y=pose.y*viewBox.height;
  const label=calibrated ? 'Robot · scaled' : 'Robot · schematic';
  const fs=Math.min(viewBox.width,viewBox.height)*.016;
  const labelW=label.length*fs*.57+fs;
  const lx=Math.max(labelW/2,Math.min(viewBox.width-labelW/2,x));
  const ly=Math.max(fs*1.5, y-Math.max(l,c)/2-fs*.8);
  return <g pointerEvents="none" aria-label={label}>
    <g transform={`translate(${x} ${y}) rotate(${pose.angle})`}>
      <rect x={-l/2} y={-c/2} width={l} height={c} fill="#3b82f6" fillOpacity=".12" stroke="#2563eb" strokeWidth={Math.max(w*.025,1)} strokeDasharray={`${w*.1} ${w*.06}`}/>
      <RobotGlyph length={l} width={w}/>
      <circle r={w*.065} fill="#34d399" stroke="#fff" strokeWidth={w*.025}/>
    </g>
    <rect x={lx-labelW/2} y={ly-fs*1.1} width={labelW} height={fs*1.5} rx={fs*.35} fill="#1e3a8a"/>
    <text x={lx} y={ly} textAnchor="middle" fontSize={fs} fontWeight="700" fill="white">{label}</text>
  </g>;
}
