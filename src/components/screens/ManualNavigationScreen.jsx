import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { requestNavigationScene } from '../../services/assessmentService';
import { TemplateBlueprint } from '../TemplateBlueprint';
import { navigationGuidance, navigationMetrics, obstacleMeasurements, recordAcceptedPose, recordRejectedAttempt, validateMovement } from '../../utils/spatialNavigation';

const btn = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40';
const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';
const tone = { VALID: '#059669', PASS: '#059669', BLOCKED: '#dc2626', BLOCKER: '#dc2626', UNKNOWN: '#d97706', WARNING: '#d97706', 'N/A': '#64748b' };
const stamp = () => new Date().toISOString();
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const degrees = (v) => ((v % 360)+360)%360;

export function ManualNavigationScreen({ facility, robots, robotId, onRobotChange, wifi, setWifi, onBack }) {
  const [scene, setScene] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [start, setStart] = useState('');
  const [goal, setGoal] = useState('');
  const [trial, setTrial] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [events, setEvents] = useState([]);
  const [attempt, setAttempt] = useState(null);
  const [rejections, setRejections] = useState([]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState([0,0]);
  const [panMode, setPanMode] = useState(false);
  const [showFootprint, setShowFootprint] = useState(true);
  const [showRadius, setShowRadius] = useState(false);
  const [showGuidance, setShowGuidance] = useState(true);
  const [showMeasurements, setShowMeasurements] = useState(true);
  const [guidance, setGuidance] = useState(null);
  const [angleInput, setAngleInput] = useState('0');
  const [speed, setSpeed] = useState(null);
  const svg = useRef(null), poseRef = useRef(null), history = useRef([]), drag = useRef(null);
  const pending = useRef(null), raf = useRef(null), lastMove = useRef(null), lastNotice = useRef('');
  const lastEventTime = useRef(0);
  const activeFeatures = useRef([]);
  const robot = robots.find((r) => r.id === robotId);

  const reset = useCallback(() => {
    poseRef.current = null; history.current = []; drag.current = null; pending.current = null;
    lastMove.current = null; lastNotice.current = ''; activeFeatures.current = []; setTrial(null); setFeedback(null);
    setAttempt(null); setRejections([]); setEvents([]); setSpeed(null); setAngleInput('0');
  }, []);
  useEffect(() => {
    let live = true;
    reset(); setScene(null); setError('');
    requestNavigationScene(facility.id, robotId, wifi).then((data) => {
      if (!live) return;
      setScene(data);
      setStart(data.nodes.find((n)=>n.kind==='start')?.id || data.nodes[0]?.id || '');
      setGoal(data.nodes.find((n)=>n.kind==='goal')?.id || data.nodes.at(-1)?.id || '');
    }).catch((e) => { if (live) setError(e.message); });
    return () => { live = false; if (raf.current) cancelAnimationFrame(raf.current); };
  }, [facility.id, robotId, wifi, retry, reset]);

  const trialActive = !!trial;
  useEffect(() => {
    if (!trialActive || !scene || !showGuidance) { setGuidance(null); return; }
    const update = () => setGuidance(navigationGuidance(scene,poseRef.current,goal));
    update();
    const timer = setInterval(update,500);
    return () => clearInterval(timer);
  }, [trialActive, scene, goal, showGuidance]);

  const log = (kind, detail, point) => setEvents((e) => [...e.slice(-999), { time: stamp(), kind, detail, point }]);
  const startTrial = () => {
    const n = scene?.nodes.find((v) => v.id === start);
    if (!n || !goal || start === goal) return;
    reset();
    const edge = scene.edges.find((e) => e.start === start || e.end === start);
    const other = edge ? (edge.start === start ? edge.b : edge.a) : n.point;
    const angle = degrees(Math.atan2(other[1]-n.point[1],other[0]-n.point[0])*180/Math.PI);
    const check = validateMovement(scene,n.point,n.point,angle);
    activeFeatures.current = (check.checks || []).map((c)=>c.id);
    const initial = { point: n.point, angle, edgeId: check.edgeId, distance: 0, path: [n.point], heading: angle };
    poseRef.current = initial; history.current = [initial]; setTrial(initial);
    setAngleInput(String(Math.round(angle))); setFeedback(check);
    setEvents([{ time: stamp(), kind: 'Trial started', detail: robot?.name },
      { time: stamp(), kind: 'Robot selected', detail: robot?.name },
      { time: stamp(), kind: 'Start established', detail: n.label + ' · ' + check.status }]);
    lastMove.current = performance.now(); lastEventTime.current = performance.now();
  };
  const propose = (point, angle) => {
    const prev = poseRef.current;
    if (!prev || !scene) return;
    if (distance(prev.point,point) < .001 && Math.abs(degrees(angle)-prev.angle) < .001) return;
    const check = validateMovement(scene,prev.point,point,angle,prev.angle,prev.edgeId);
    setFeedback(check);
    if (check.status !== 'VALID') {
      setAttempt(point); setSpeed(null);
      const key = check.status + check.reason;
      if (lastNotice.current !== key) {
        log(check.obstacle != null ? 'Obstacle encountered' : 'Movement rejected', check.reason, point);
        setRejections((r) => recordRejectedAttempt(r,point,check.status));
        lastNotice.current = key;
      }
      return;
    }
    lastNotice.current = ''; setAttempt(null);
    const features = (check.checks || []).map((c)=>c.id);
    for (const c of check.checks || []) {
      if (!activeFeatures.current.includes(c.id))
        log(c.status === 'PASS' ? 'Feature evaluated · pass' : 'Feature evaluated', c.id + ' · ' + (c.reason || c.status));
      if (c.feature_type === 'doorway' && c.status === 'PASS' && c.rect) {
        const middle = c.rect[0] + c.rect[2]/2;
        if ((prev.point[0] < middle && point[0] >= middle) || (prev.point[0] > middle && point[0] <= middle))
          log('Doorway passed', c.id + ' · ' + c.reason, point);
      }
    }
    for (const id of activeFeatures.current) {
      if (!features.includes(id)) log('Feature cleared', id);
    }
    activeFeatures.current = features;
    const d = distance(prev.point,point), now = performance.now(), dt = now-(lastMove.current || now);
    const next = recordAcceptedPose(prev,point,angle,check.edgeId);
    history.current.push(prev); if (history.current.length > 1500) history.current.shift();
    poseRef.current = next; setTrial(next); setAngleInput(String(Math.round(next.angle)));
    setSpeed(scene.px_per_cm && dt > 0 ? d/scene.px_per_cm/(dt/1000) : null);
    lastMove.current = now;
    if (now-lastEventTime.current > 500 || Math.abs(angle-prev.angle) > .1) {
      log('Movement accepted', d > .01 ? 'Validated swept movement.' : 'Heading validated.');
      lastEventTime.current = now;
    }
    const target = scene.nodes.find((n)=>n.id===goal);
    if (target && distance(point,target.point) <= (scene.px_per_cm || 1)*10 && !prev.arrived) {
      next.arrived = true; log('Destination reached',target.label);
    } else next.arrived = prev.arrived && target && distance(point,target.point) <= (scene.px_per_cm || 1)*10;
  };
  const mapPoint = (e) => {
    const p = svg.current.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    const q = p.matrixTransform(svg.current.getScreenCTM().inverse()); return [q.x,q.y];
  };
  const downRobot = (e, kind) => {
    if (!poseRef.current || panMode) return;
    e.stopPropagation(); e.preventDefault();
    const p = mapPoint(e), at = poseRef.current.point;
    drag.current = { kind, offset: [p[0]-at[0],p[1]-at[1]] };
    svg.current.setPointerCapture(e.pointerId);
  };
  const downMap = (e) => {
    if (!panMode) return;
    e.preventDefault(); drag.current = { kind: 'pan', client: [e.clientX,e.clientY], pan };
    svg.current.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!drag.current) return;
    const d = drag.current;
    if (d.kind === 'pan') {
      const rect = svg.current.getBoundingClientRect();
      setPan([d.pan[0]-(e.clientX-d.client[0])*scene.width/zoom/rect.width,
              d.pan[1]-(e.clientY-d.client[1])*scene.height/zoom/rect.height]); return;
    }
    pending.current = { p: mapPoint(e), kind: d.kind, offset: d.offset };
    if (!raf.current) raf.current = requestAnimationFrame(() => {
      raf.current = null; const next = pending.current; pending.current = null;
      if (!next || !poseRef.current) return;
      const p = poseRef.current;
      if (next.kind === 'rotate') propose(p.point,degrees(Math.atan2(next.p[1]-p.point[1],next.p[0]-p.point[0])*180/Math.PI));
      else propose([next.p[0]-next.offset[0],next.p[1]-next.offset[1]],p.angle);
    });
  };
  const up = () => { drag.current = null; setSpeed(null); };
  const undo = () => {
    const prev = history.current.pop(); if (!prev) return;
    poseRef.current = prev; setTrial(prev); setAngleInput(String(Math.round(prev.angle)));
    const check = validateMovement(scene,prev.point,prev.point,prev.angle,prev.angle,prev.edgeId);
    activeFeatures.current = (check.checks || []).map((c)=>c.id);
    setAttempt(null); setFeedback(check);
    log('Undo','Restored the previous accepted pose.');
  };
  const resetStart = () => { if (history.current.length) { startTrial(); } };
  const rotate = (angle) => { if (poseRef.current && Number.isFinite(angle)) propose(poseRef.current.point,degrees(angle)); };
  const keyboard = (e) => {
    if (!poseRef.current) return;
    const p = poseRef.current, delta = e.shiftKey ? 20 : 5;
    const dirs = { ArrowLeft: [-delta,0], ArrowRight: [delta,0], ArrowUp: [0,-delta], ArrowDown: [0,delta] };
    if (dirs[e.key]) { e.preventDefault(); propose([p.point[0]+dirs[e.key][0],p.point[1]+dirs[e.key][1]],p.angle); }
    else if (['q','e','Q','E'].includes(e.key)) { e.preventDefault(); rotate(p.angle + (e.key.toLowerCase()==='q' ? -15 : 15)); }
  };
  const saveTrial = () => {
    const blob = new Blob([JSON.stringify({ project: facility.id, robot: robotId, start, goal, wifi,
      saved_at: stamp(), accepted: trial?.path || [], rejected: rejections, pose: trial, events },null,2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'navigation-trial.json'; a.click(); URL.revokeObjectURL(url);
  };
  const goalPoint = scene?.nodes.find((n)=>n.id===goal)?.point;
  const metrics = trial && scene ? navigationMetrics(scene,trial.point,trial.angle,goalPoint) : null;
  const measurements = useMemo(() => trial && scene ? obstacleMeasurements(scene,trial.point,trial.angle) : [], [scene, trial?.point, trial?.angle]);
  const nearest = measurements[0];
  const scale = scene?.px_per_cm, radius = scene?.robot?.radius_px;
  const color = tone[feedback?.status] || '#64748b';
  const num = (n, unit) => n == null ? 'Unknown' : `${n.toFixed(1)} ${unit}`;
  const drawRobot = trial && scene?.robot && scale;
  return <div className="h-full overflow-y-auto bg-slate-50 p-4 lg:p-6">
    <div className="mx-auto max-w-[1500px] space-y-4">
      <div><button className={btn} onClick={onBack}>Back to match</button><p className="mt-3 text-xs font-bold uppercase tracking-widest text-blue-700">Digital twin workspace</p>
        <h1 className="text-2xl font-semibold text-slate-900">Manual navigation</h1>
        <p className="text-sm text-slate-600">Drag the robot or use arrow keys. Rotate with the handle, Q and E, or the heading input.</p></div>
      <div className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-semibold">Robot<select className={field} value={robotId || ''} onChange={(e)=>onRobotChange(e.target.value)}>{robots.map((r)=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label className="text-xs font-semibold">Start<select className={field} value={start} onChange={(e)=>{setStart(e.target.value); reset();}}><option value="">Select start</option>{scene?.nodes.map((n)=><option key={n.id} value={n.id}>{n.label}</option>)}</select></label>
        <label className="text-xs font-semibold">Destination<select className={field} value={goal} onChange={(e)=>{setGoal(e.target.value); reset();}}><option value="">Select destination</option>{scene?.nodes.map((n)=><option key={n.id} value={n.id}>{n.label}</option>)}</select></label>
        {!facility.floorPlan && <label className="text-xs font-semibold">Wi-Fi scenario<select className={field} value={wifi} onChange={(e)=>setWifi(e.target.value)}><option value="available">Verified available (simulated)</option><option value="project">Project verification</option><option value="unknown">Unverified (demo)</option></select></label>}
      </div>
      {error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error} <button className={btn} onClick={()=>setRetry((v)=>v+1)}>Retry</button></div>}
      {!scene && !error && <p className="text-sm">Loading spatial map…</p>}
      {scene && <>
        {scene.issues.length > 0 && <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{scene.issues.join(' ')}</div>}
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <section className="space-y-3">
            <div className="overflow-hidden rounded-2xl border bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-700">Interactive floor plan</span>
                <div className="flex gap-1">
                  <button className={btn} onClick={()=>{setZoom((v)=>Math.max(1,v-.5)); setPan([0,0]);}}>−</button>
                  <button className={btn} onClick={()=>{setZoom((v)=>Math.min(4,v+.5)); setPan([0,0]);}}>+</button>
                  <button className={btn + (panMode ? ' !border-blue-600' : '')} onClick={()=>setPanMode(!panMode)}>Pan</button>
                  <button className={btn} onClick={()=>{setZoom(1);setPan([0,0]);}}>Fit</button>
                </div>
              </div>
              <svg ref={svg} tabIndex={0} onKeyDown={keyboard} onPointerDown={downMap} onPointerMove={move}
                onPointerUp={up} onPointerCancel={up} style={{ touchAction: 'none' }}
                viewBox={`${(scene.width-scene.width/zoom)/2+pan[0]} ${(scene.height-scene.height/zoom)/2+pan[1]} ${scene.width/zoom} ${scene.height/zoom}`}
                className="block w-full bg-slate-100 outline-blue-500" aria-label="Interactive robot floor plan">
                {scene.template === 'warehouse-zone-a' ? <TemplateBlueprint facility={facility} scene={scene}/> : scene.sample ? <>
                  <rect width={scene.width} height={scene.height} fill="#e2e8f0" />
                  {[[60,40,220,180,'ENTRANCE'],[300,40,220,180,'NURSE STATION'],[540,40,220,180,'CLINICAL WARD'],[780,10,180,210,'MEDICINE STORAGE'],[60,360,210,170,'PHARMACY']].map(([x,y,w,h,label])=><g key={label}><rect x={x} y={y} width={w} height={h} fill="#f1f5f9" stroke="#64748b" strokeWidth="3"/><text x={x+w/2} y={y+22} textAnchor="middle" fontSize="13" fill="#475569">{label}</text></g>)}
                  {scene.corridors.map((c,i)=><rect key={'w'+i} x={c.rect[0]-3} y={c.rect[1]-3} width={c.rect[2]+6} height={c.rect[3]+6} fill="#64748b"/>)}
                  {scene.corridors.map((c,i)=><rect key={i} x={c.rect[0]} y={c.rect[1]} width={c.rect[2]} height={c.rect[3]} fill="white"/>)}
                </> : <image href={facility.floorPlan?.imageUrl} width={scene.width} height={scene.height}/>}
                {scene.sample ? scene.edges.map((e)=><line key={e.id} x1={e.a[0]} y1={e.a[1]} x2={e.b[0]} y2={e.b[1]} stroke="#94a3b8" strokeDasharray="6 6" strokeWidth="2"/>) :
                  scene.corridors.map((e)=><line key={e.id} x1={e.a[0]} y1={e.a[1]} x2={e.b[0]} y2={e.b[1]} stroke={e.status==='PASS'?'#2563eb':'#d97706'} strokeWidth={scene.width/350} strokeDasharray="6 5"/>)}
                {(scene.constraints || []).filter((c)=>scene.template === 'warehouse-zone-a' || ['D2','R1','W1'].includes(c.id)).map((c)=><g key={c.id}>
                  <rect x={c.rect[0]} y={c.rect[1]} width={c.rect[2]} height={c.rect[3]} fill={tone[c.status] || '#64748b'} fillOpacity={(feedback?.checks || []).some((v)=>v.id===c.id) ? '.5' : '.22'} stroke={tone[c.status] || '#64748b'} strokeWidth="2"/>
                  <text x={c.rect[0]+c.rect[2]/2} y={c.rect[1]+18} textAnchor="middle" fontSize="14" fontWeight="bold" fill={tone[c.status]}>{c.id}</text></g>)}
                {scene.obstacles.map(([x,y,w,h],i)=><rect key={i} x={x} y={y} width={w} height={h} fill="#ef4444" fillOpacity=".45" stroke="#b91c1c" strokeWidth="2"/>)}
                {goalPoint && <g><circle cx={goalPoint[0]} cy={goalPoint[1]} r={scene.width/90} fill="#d1fae5" stroke="#059669" strokeWidth="3"/><text x={goalPoint[0]} y={goalPoint[1]-scene.width/60} textAnchor="middle" fontSize={scene.width/65} fill="#047857">Goal</text></g>}
                {showGuidance && guidance?.points.length > 1 && <polyline points={guidance.points.map(p=>p.join(',')).join(' ')} fill="none" stroke="#7c3aed" strokeWidth={scene.width/300} strokeDasharray="9 6" strokeLinecap="round"/>}
                {trial?.path.length > 1 && <polyline points={trial.path.map((p)=>p.join(',')).join(' ')} fill="none" stroke="#2563eb" strokeWidth={scene.width/250} strokeLinecap="round" strokeLinejoin="round"/>}
                {showMeasurements && nearest && <g pointerEvents="none">
                  <line x1={nearest.robotPoint[0]} y1={nearest.robotPoint[1]} x2={nearest.obstaclePoint[0]} y2={nearest.obstaclePoint[1]} stroke="#c2410c" strokeWidth={scene.width/400} strokeDasharray="5 3"/>
                  {[nearest.robotPoint,nearest.obstaclePoint].map((p,i)=><circle key={i} cx={p[0]} cy={p[1]} r={scene.width/250} fill="#c2410c" stroke="white" strokeWidth="1"/>)}
                  <text x={(nearest.robotPoint[0]+nearest.obstaclePoint[0])/2} y={(nearest.robotPoint[1]+nearest.obstaclePoint[1])/2-scene.width/85} textAnchor="middle" fontSize={scene.width/65} fontWeight="bold" fill="#9a3412" stroke="white" strokeWidth="3" paintOrder="stroke">{nearest.bodyCm.toFixed(1)} cm</text>
                </g>}
                {rejections.map((r,i)=><circle key={i} cx={r.point[0]} cy={r.point[1]} r={scene.width/200} fill={tone[r.status]} opacity=".7"/>)}
                {attempt && <g><circle cx={attempt[0]} cy={attempt[1]} r={radius || scene.width/80} fill={color} fillOpacity=".2" stroke={color} strokeWidth="3" strokeDasharray="5 4"/></g>}
                {trial && <g transform={`translate(${trial.point[0]} ${trial.point[1]}) rotate(${trial.angle})`} onPointerDown={(e)=>downRobot(e,'move')} style={{ cursor: 'grab' }}>
                  {showRadius && <circle r={(radius || scene.width/50)*2} fill="#60a5fa" fillOpacity=".12" stroke="#60a5fa" strokeDasharray="5 5"/>}
                  {drawRobot ? <>
                    {showFootprint && <rect x={-scene.robot.length_cm*scale/2} y={-Math.max(scene.robot.width_cm,scene.robot.clearance_cm)*scale/2} width={scene.robot.length_cm*scale} height={Math.max(scene.robot.width_cm,scene.robot.clearance_cm)*scale} fill="#2563eb" fillOpacity=".13" stroke="#2563eb" strokeDasharray="4 3"/>}
                    <rect x={-scene.robot.length_cm*scale/2} y={-scene.robot.width_cm*scale/2} width={scene.robot.length_cm*scale} height={scene.robot.width_cm*scale} rx={scene.robot.width_cm*scale/6} fill="#1e293b" stroke="#0f172a"/>
                    {[-1,1].map((s)=><rect key={s} x={-scene.robot.length_cm*scale*.3} y={s*scene.robot.width_cm*scale*.38-scene.robot.width_cm*scale*.07} width={scene.robot.length_cm*scale*.5} height={scene.robot.width_cm*scale*.14} rx="2" fill="#64748b"/>)}
                    <path d={`M ${scene.robot.length_cm*scale*.42} 0 L ${scene.robot.length_cm*scale*.15} ${-scene.robot.width_cm*scale*.2} L ${scene.robot.length_cm*scale*.15} ${scene.robot.width_cm*scale*.2} Z`} fill="#60a5fa"/>
                  </> : <circle r={scene.width/70} fill="#334155"/>}
                  <circle r="3" fill="#34d399"/>
                  <circle cx={(scene.robot?.length_cm*scale/2 || scene.width/60)+scene.width/45} r={scene.width/110} fill="#fff" stroke="#2563eb" strokeWidth="3" onPointerDown={(e)=>downRobot(e,'rotate')} style={{cursor:'crosshair'}}/>
                </g>}
              </svg>
              <div className="flex flex-wrap gap-3 border-t p-3 text-xs text-slate-600">
                <label><input type="checkbox" checked={showFootprint} onChange={(e)=>setShowFootprint(e.target.checked)}/> Operating envelope</label>
                <label><input type="checkbox" checked={showRadius} onChange={(e)=>setShowRadius(e.target.checked)}/> Simulation radius</label>
                <label><input type="checkbox" checked={showGuidance} onChange={(e)=>setShowGuidance(e.target.checked)}/> Navigation guide</label>
                <label><input type="checkbox" checked={showMeasurements} onChange={(e)=>setShowMeasurements(e.target.checked)}/> Obstacle measurements</label>
                <span>{scale ? `Scale · ${(1/scale).toFixed(2)} cm / pixel` : 'UNCALIBRATED · pixels only'}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-white p-3">
              <button className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" disabled={!start || !goal || start===goal} onClick={startTrial}>{trial?'Restart trial':'Start trial'}</button>
              <button className={btn} disabled={!trial} onClick={undo}>Undo</button><button className={btn} disabled={!trial} onClick={resetStart}>Reset to start</button>
              <button className={btn} onClick={reset}>Clear trial</button><button className={btn} disabled={!trial} onClick={saveTrial}>Save trial JSON</button>
              <label className="text-xs">Heading ° <input className="w-20 rounded border p-1" type="number" value={angleInput} onChange={(e)=>setAngleInput(e.target.value)} onBlur={()=>rotate(Number(angleInput))} onKeyDown={(e)=>{if(e.key==='Enter') e.currentTarget.blur();}} disabled={!trial}/></label>
            </div>
          </section>
          <aside className="space-y-3">
            {showGuidance && <div className="rounded-xl border border-violet-200 bg-violet-50 p-4">
              <h2 className="font-semibold text-violet-900">Navigation guide</h2>
              {!trial ? <p className="mt-2 text-xs text-violet-800">Start a trial to calculate a route.</p>
                : !guidance ? <p className="mt-2 text-xs text-violet-800">No verified guide route from this pose. Return to a mapped corridor or verify missing constraints.</p>
                : guidance.arrived ? <p className="mt-2 text-sm text-emerald-700">Destination reached.</p>
                : <><p className="mt-2 text-sm font-semibold text-violet-900">{(guidance.distanceCm/100).toFixed(2)} m along mapped route</p>
                  <ol className="mt-2 max-h-44 space-y-2 overflow-auto text-xs text-violet-900">{guidance.steps.map((s,i)=><li key={i}>{i+1}. {s.label} · {(s.distanceCm/100).toFixed(2)} m · {Math.round(s.heading)}°</li>)}</ol>
                  <p className="mt-2 text-xs text-violet-700">Purple dashed line · Recalculates as you move.</p></>}
            </div>}
            {showMeasurements && <div className="rounded-xl border border-orange-200 bg-white p-4">
              <h2 className="font-semibold">Obstacle distances</h2>
              {!trial ? <p className="mt-2 text-xs text-slate-600">Start a trial to measure distances.</p>
                : !scale || !scene.robot ? <p className="mt-2 text-xs text-slate-600">Unknown · Calibration and robot dimensions required.</p>
                : !nearest ? <p className="mt-2 text-xs text-slate-600">No mapped obstacles available.</p>
                : <><p className="mt-2 text-xs text-slate-600">Orange line measures the nearest physical body edge to the obstacle.</p>
                  <div className="mt-3 max-h-56 space-y-3 overflow-auto">{measurements.map((m)=><div key={m.index} className="border-t pt-2 text-xs">
                    <p className="font-semibold text-orange-800">Obstacle {m.index+1}{m.index===nearest.index ? ' · Nearest' : ''}</p>
                    <dl className="mt-1 space-y-1">{[['Body clearance',m.bodyCm],['Operating envelope',m.envelopeCm],['From robot center',m.centerCm]].map(([label,value])=><div key={label} className="flex justify-between gap-2"><dt className="text-slate-600">{label}</dt><dd className="font-medium">{value.toFixed(1)} cm</dd></div>)}</dl>
                  </div>)}</div></>}
            </div>}
            <div className="rounded-xl border bg-white p-4" aria-live="polite">
              <p className="text-xs font-bold uppercase tracking-wider" style={{color}}>{feedback?.status || 'Ready'}</p>
              <h2 className="mt-1 font-semibold">{trial?.arrived ? 'Destination reached' : feedback?.reason || 'Start a trial to move the robot'}</h2>
              <p className="mt-2 text-xs text-slate-600">{feedback?.action}</p>
              {(feedback?.checks || []).filter((c)=>c.measured != null).map((c)=><p key={c.id} className="mt-2 text-xs text-slate-700">
                <b>{c.id}</b> · {c.measured} {c.unit} available · {c.required} {c.unit} required{c.delta != null ? ` · Difference ${c.delta} ${c.unit}` : ''}
              </p>)}
            </div>
            <div className="rounded-xl border bg-white p-4">
              <h2 className="font-semibold">Live telemetry</h2>
              <p className="mt-1 text-xs text-slate-600">{robot?.name} · {robot?.physicalWidthCm} cm physical · {robot?.clearanceCm} cm clearance</p>
              <dl className="mt-3 space-y-2 text-xs">{[
                ['Position', metrics ? `${num(metrics.x,scale?'cm':'px')} / ${num(metrics.y,scale?'cm':'px')}` : '—'],
                ['Heading', trial ? `${Math.round(trial.angle)}°` : '—'],
                ['Movement direction', trial ? `${Math.round(trial.heading)}°` : '—'],
                ['Simulated speed', speed == null ? 'Stopped / unavailable' : num(speed,'cm/s')],
                ['Travelled', trial && scale ? num(trial.distance/scale/100,'m') : 'Unknown'],
                ['Remaining (straight line)', metrics ? num(metrics.remaining/(scale?100:1),scale?'m':'px') : '—'],
                ['Nearest body clearance', nearest ? num(nearest.bodyCm,'cm') : 'Unknown'],
                ['Mapped route deviation', metrics ? num(metrics.deviation,scale?'cm':'px') : '—'],
                ['Nearest segment', metrics?.segment || '—'],
                ['Checks passed', feedback?.checks?.filter((c)=>c.status==='PASS').length ?? '—'],
                ['Checks evaluated', feedback?.checks?.length ?? '—'],
                ['Checks blocked', feedback?.checks?.filter((c)=>c.status==='BLOCKER').length ?? '—'],
                ['Checks unknown', feedback?.checks?.filter((c)=>c.status==='UNKNOWN').length ?? '—'],
                ['Rejected attempts', rejections.length],
                ['Collision', feedback?.obstacle != null ? 'Blocked' : feedback?.status === 'VALID' ? 'Clear' : 'Unknown'],
              ].map(([k,v])=><div key={k} className="flex justify-between gap-2 border-b pb-1"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>
            </div>
            <div className="rounded-xl border bg-white p-4"><h2 className="font-semibold">Trial timeline</h2>
              <ol className="mt-2 max-h-64 space-y-2 overflow-auto text-xs">{events.map((e,i)=><li key={i}><span className="font-mono text-blue-700">{new Date(e.time).toLocaleTimeString()}</span> · <b>{e.kind}</b><p className="text-slate-600">{e.detail}</p></li>)}</ol>
            </div>
          </aside>
        </div>
        <p className="text-xs text-slate-500">Software pose validation. Turning uses a conservative envelope. Movement speed is calculated from pointer movement, and the optional radius is a visual simulation. No physical sensors or robot are connected.</p>
      </>}
    </div>
  </div>;
}
