import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ArrowLeft, Bot, CheckCircle2, Minus, Pause, Play, Plus, RotateCcw, StepForward } from 'lucide-react';
import { getNavigationGraph, requestNavigationScene, requestSimulationPlan } from '../../services/assessmentService';
import { createPlayback, initialPlaybackState, playbackAt, playbackReducer } from '../../utils/simulationPlayback';
import { UploadedSimulationScreen } from './UploadedSimulationScreen';
import { ManualNavigationScreen } from './ManualNavigationScreen';
import { WarehouseSimulationScreen } from './WarehouseSimulationScreen';
import { obstacleMeasurements, validatePlayback } from '../../utils/spatialNavigation';

const colors = { PASS: '#059669', BLOCKER: '#dc2626', UNKNOWN: '#d97706', 'N/A': '#64748b' };
const button = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';
const line = (points) => points.map((p) => p.join(',')).join(' ');

export function ConnectedSimulationScreen({ facility, robots, initialRobotId, onRobotSelect, onCalibrate, onBack }) {
  const [mode, setMode] = useState(facility.floorPlan ? 'manual' : 'autonomous');
  const [mapping,setMapping]=useState(Boolean(facility.floorPlan));
  useEffect(()=>{
    let live=true;
    if (!facility.floorPlan) { setMapping(false); return ()=>{live=false;}; }
    setMapping(true);
    getNavigationGraph(facility.id).then(g=>{
      if(live) { const ready=g.nodes.length>=2 && g.edges.length>0 && g.floor_plan_sha256===facility.floorPlan.sha256; setMapping(!ready); }
    }).catch(()=>{});
    return ()=>{live=false;};
  },[facility.id,facility.floorPlan?.sha256]);
  const [wifi, setWifi] = useState(facility.floorPlan ? 'project' : 'available');
  const [robotId, setRobotId] = useState(initialRobotId || robots.find((r) => r.id === 'cargomax-amr')?.id || robots[0]?.id);
  const changeRobot=id=>{setRobotId(id);onRobotSelect?.(id);};
  return <div className="flex h-full min-h-0 flex-col bg-slate-50">
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-2">
      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Navigation mode</span>
      {['manual','autonomous'].map((m) => <button key={m} type="button" onClick={() => setMode(m)}
        className={`rounded-lg px-3 py-2 text-xs font-semibold ${mode === m ? 'bg-blue-700 text-white' : 'border border-slate-200 text-slate-700'}`}>
        {m === 'manual' ? 'Manual navigation' : 'Autonomous navigation'}
      </button>)}
    </div>
    <div className="min-h-0 flex-1">
      {mode === 'manual' && facility.floorPlan && mapping ?
        <UploadedSimulationScreen facility={facility} robots={robots} initialRobotId={robotId} onRobotChange={changeRobot} onBack={onBack}
          mappingOnly onCalibrate={onCalibrate} onOpenManual={()=>{setMapping(false);}}/>
        : mode === 'manual' ? <div className="flex h-full min-h-0 flex-col">
          {facility.floorPlan && <button className="shrink-0 border-b bg-white px-4 py-2 text-left text-xs font-semibold text-blue-700" onClick={()=>setMapping(true)}>Edit uploaded navigation map</button>}
          <div className="min-h-0 flex-1"><ManualNavigationScreen facility={facility} robots={robots} robotId={robotId} onRobotChange={changeRobot} wifi={wifi} setWifi={setWifi} onBack={onBack} /></div></div>
        : <AutonomousSimulationScreen facility={facility} robots={robots} initialRobotId={robotId} onRobotChange={changeRobot} wifi={wifi} setWifi={setWifi} onBack={onBack} />}
    </div>
  </div>;
}

function AutonomousSimulationScreen({ facility, robots, initialRobotId, onRobotChange, wifi, setWifi, onBack }) {
  const [robotId, setRobotId] = useState(robots.find((r) => r.id === initialRobotId)?.id || robots.find((r) => r.id === 'cargomax-amr')?.id || robots[0]?.id);
  const [plan, setPlan] = useState(null);
  const [scene,setScene]=useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [{ time, playing }, dispatch] = useReducer(playbackReducer, initialPlaybackState);
  const [speed, setSpeed] = useState(1);
  const [layers, setLayers] = useState({ Routes: true, Obstacles: true, Footprint: true, Distances: true, 'Map analysis': true });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState([0, 0]);
  const svg = useRef(null);
  const drag = useRef(null);
  const supported = Boolean(facility && !facility.floorPlan);
  const robot = robots.find((r) => r.id === robotId);

  useEffect(() => {
    let live = true;
    setPlan(null); setScene(null); setError(''); dispatch({ type: 'reset' }); setZoom(1); setPan([0, 0]);
    if (supported && robotId) {
      Promise.all([requestSimulationPlan(facility.id, robotId, wifi), requestNavigationScene(facility.id, robotId, wifi)]).then(([result, scene]) => {
        const check = validatePlayback(scene, result);
        if (check.status !== 'VALID') throw new Error('Playback validation stopped · ' + check.reason);
        if (live) {setPlan(result);setScene(scene);}
      }).catch((err) => { if (live) setError(err.message); });
    }
    return () => { live = false; };
  }, [facility?.id, supported, robotId, wifi, retry]);

  const playback = useMemo(() => plan ? createPlayback(plan) : null, [plan]);
  const frame = playback ? playbackAt(playback, time) : null;
  useEffect(() => {
    if (!playing || !playback) return undefined;
    let raf, last;
    const tick = (stamp) => {
      if (last === undefined) last = stamp;
      const delta = Math.min(0.1, (stamp - last) / 1000) * speed;
      last = stamp;
      dispatch({ type: 'tick', playback, delta, speed: 1 });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, playback, speed]);
  const restart = () => dispatch({ type: 'reset' });
  const toggle = () => { if (playback) dispatch({ type: 'toggle', playback }); };
  const step = () => { if (playback) dispatch({ type: 'step', playback }); };
  const mapPoint = (event) => {
    const pt = svg.current.createSVGPoint();
    pt.x = event.clientX; pt.y = event.clientY;
    const p = pt.matrixTransform(svg.current.getScreenCTM().inverse());
    return [p.x, p.y];
  };
  const pointerDown = (event) => {
    if (zoom <= 1) return;
    drag.current = { point: mapPoint(event), pan };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const pointerMove = (event) => {
    if (!drag.current) return;
    const p = mapPoint(event);
    setPan([drag.current.pan[0] + drag.current.point[0] - p[0], drag.current.pan[1] + drag.current.point[1] - p[1]]);
  };
  const changeZoom = (z) => { setZoom(z); setPan([0, 0]); };
  const phase = frame?.phase?.kind;
  const status = !playing && !time ? 'Ready' : frame?.finished ? (plan?.arrived ? 'Arrived' : 'Stopped') : !playing ? 'Paused' : ({ scan: 'Map analysis', plan: 'Planning', blocked: 'Blocked', search: 'Searching', reroute: 'Rerouting' }[phase] || 'Navigating');
  const nearest=frame && scene ? obstacleMeasurements(scene,frame.at,frame.heading)[0] : null;
  const map = plan?.map;
  const checks = plan?.checks || {};
  const featureNames = { E1: 'Entrance', C1: 'Main corridor', D2: 'Doorway', C3: 'Bypass', R1: 'Ramp', W1: 'Wi-Fi zone' };
  const traveled = playback && frame ? playback.phases.slice(0, frame.index).filter((p) => p.kind === 'move').map((p) => [p.from, p.to]) : [];
  if (frame?.phase.kind === 'move') traveled.push([frame.phase.from, frame.at]);

  if (facility?.blueprintTemplate === 'warehouse-zone-a' && !facility.floorPlan) return <WarehouseSimulationScreen facility={facility} robots={robots} initialRobotId={initialRobotId} onRobotChange={onRobotChange} wifi={wifi} setWifi={setWifi} onBack={onBack}/>;
  if (facility?.floorPlan) return <UploadedSimulationScreen facility={facility} robots={robots} initialRobotId={initialRobotId} onRobotChange={onRobotChange} onBack={onBack} />;

  return (
    <div className="h-full overflow-y-auto bg-slate-50 p-4 lg:p-6">
      <div className="mx-auto max-w-[1500px] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <button className={button} onClick={onBack}><ArrowLeft size={14} className="mr-1 inline" /> Back to match</button>
            <p className="mt-4 text-xs font-bold uppercase tracking-widest text-blue-700">Deployment workspace</p>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Robot navigation simulation</h1>
            <p className="mt-1 text-sm text-slate-600">Hospital Wing B · Connected illustrative schematic · No live sensor data</p>
          </div>
        </div>
        {!supported ? <div className="rounded-xl border bg-white p-5 text-sm text-slate-600">Select a project to open navigation.</div> : (
          <>
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-semibold text-slate-600">Robot
                <select className="mt-1 block w-full rounded-lg border border-slate-200 p-2 text-sm text-slate-900" value={robotId} onChange={(e) => { setRobotId(e.target.value); onRobotChange(e.target.value); }}>
                  {robots.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">Start
                <select className="mt-1 block w-full rounded-lg border border-slate-200 p-2 text-sm"><option>Entrance E1</option></select>
              </label>
              <label className="text-xs font-semibold text-slate-600">Destination
                <select className="mt-1 block w-full rounded-lg border border-slate-200 p-2 text-sm"><option>Medicine storage</option></select>
              </label>
              <label className="text-xs font-semibold text-slate-600">Wi-Fi scenario
                <select className="mt-1 block w-full rounded-lg border border-slate-200 p-2 text-sm" value={wifi} onChange={(e) => setWifi(e.target.value)}>
                  <option value="available">Verified available (simulated)</option><option value="project">Project verification</option><option value="unknown">Unverified (demo)</option>
                </select>
              </label>
            </div>
            {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error} <button className={button} onClick={() => setRetry((v) => v + 1)}>Retry</button></div>}
            {!plan && !error && <div className="rounded-xl border bg-white p-5 text-sm">Evaluating connected routes…</div>}
            {plan && map && (
              <>
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_310px]">
                  <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                      <div><p className="text-xs font-bold uppercase tracking-wider text-blue-700">Spatial workspace</p><p className="text-sm font-semibold">Level 03 · Delivery route</p></div>
                      <div className="flex gap-1">
                        <button className={button} aria-label="Zoom out" onClick={() => changeZoom(Math.max(1, zoom - 0.5))}><Minus size={14} /></button>
                        <button className={button} aria-label="Zoom in" onClick={() => changeZoom(Math.min(3, zoom + 0.5))}><Plus size={14} /></button>
                        <button className={button} onClick={() => changeZoom(1)}>Fit</button>
                      </div>
                    </div>
                    <div className={'border-b px-4 py-2 text-xs ' + (phase === 'blocked' || phase === 'no_route' ? 'border-red-200 bg-red-50 text-red-800' : phase === 'reroute' || phase === 'arrived' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-blue-50 text-blue-800')} aria-live="polite">
                      <span className="font-semibold">{time ? status : 'Ready to simulate'} · </span>
                      {time ? frame?.phase.message || (phase === 'move' ? 'Following mapped route.' : 'Adjusting heading.') : 'Start to analyze the map and follow the primary route.'}
                    </div>
                    <div className="bg-slate-100 p-2 sm:p-3">
                      <svg ref={svg} viewBox={`${pan[0] + (1000 - 1000 / zoom) / 2} ${pan[1] + (560 - 560 / zoom) / 2} ${1000 / zoom} ${560 / zoom}`}
                        className="block w-full rounded-lg bg-white" role="img" aria-label="Connected hospital schematic and simulated robot"
                        style={{ touchAction: zoom > 1 ? 'none' : 'auto', cursor: zoom > 1 ? 'grab' : 'default' }}
                        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
                        <defs><pattern id="cad-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#e2e8f0" strokeWidth="1" /></pattern>
                          <radialGradient id="map-scan"><stop stopColor="#3b82f6" stopOpacity=".22" /><stop offset="1" stopColor="#3b82f6" stopOpacity="0" /></radialGradient></defs>
                        <rect width="1000" height="560" fill="#f8fafc" /><rect width="1000" height="560" fill="url(#cad-grid)" />
                        {[[60, 40, 220, 180, 'ENTRANCE LOBBY'], [300, 40, 220, 180, 'NURSE STATION'], [540, 40, 220, 180, 'CLINICAL WARD'], [780, 10, 180, 210, 'MEDICINE STORAGE'], [60, 360, 210, 170, 'PHARMACY'], [420, 350, 260, 60, 'SUPPLY'], [830, 360, 110, 170, 'SERVICE']].map(([x,y,w,h,label]) =>
                          <g key={label}><rect x={x} y={y} width={w} height={h} rx="3" fill="#eef2f6" stroke="#64748b" strokeWidth="3" /><text x={x + w / 2} y={y + 25} textAnchor="middle" fontSize="13" fontWeight="700" fill="#475569">{label}</text></g>)}
                        {map.corridors.map(([x,y,w,h], i) => <rect key={'wall'+i} x={x-3} y={y-3} width={w+6} height={h+6} fill="#64748b" />)}
                        {map.corridors.map(([x,y,w,h], i) => <rect key={i} x={x} y={y} width={w} height={h} fill="#fff" />)}
                        <circle cx={map.nodes.G[0]} cy={map.nodes.G[1]} r="15" fill="#d1fae5" stroke="#059669" strokeWidth="2" />
                        <text x={map.nodes.G[0]} y={map.nodes.G[1] - 23} textAnchor="middle" fontSize="12" fontWeight="700" fill="#047857">DESTINATION</text>
                        <path d="M550 220V260 M550 300V340" stroke={colors[checks.D2?.status] || colors.UNKNOWN} strokeWidth="8" />
                        <rect x="645" y="246" width="75" height="68" fill="#ede9fe" stroke="#8b5cf6" strokeDasharray="5 4" opacity=".7" />
                        {layers.Obstacles && map.obstacles.map(([x,y,w,h], i) => <g key={i}><rect x={x} y={y} width={w} height={h} rx="2" fill="#fecaca" stroke="#dc2626" strokeWidth="2" /><text x={x+w/2} y={y+h+15} textAnchor="middle" fontSize="11" fill="#b91c1c">Cart</text></g>)}
                        {layers.Routes && <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points={line(map.primary)} stroke={plan.primary.status === 'PASS' ? '#059669' : '#dc2626'} strokeWidth="4" strokeDasharray="8 7" />
                          <polyline points={line(map.alternate)} stroke={plan.alternate.status === 'PASS' && (phase === 'reroute' || plan.used_alternate && (time > 0 && frame?.events.some((e) => e.kind === 'reroute'))) ? '#059669' : '#94a3b8'} strokeWidth="4" strokeDasharray="6 6" />
                          {traveled.map((p,i) => <polyline key={i} points={line(p)} stroke="#2563eb" strokeWidth="5" />)}
                        </g>}
                        {Object.entries(map.features).map(([code, [x,y]]) => <g key={code} transform={`translate(${x} ${y})`}>
                          {phase === 'blocked' && frame?.phase.message?.includes(code) && <circle r="23" fill="#fecaca" stroke="#dc2626" strokeWidth="2" />}
                          {phase === 'scan' && layers['Map analysis'] && <circle r={15 + 4 * Math.sin(time * 8)} fill="none" stroke="#60a5fa" strokeWidth="2" />}
                          <circle r="13" fill="white" stroke={colors[checks[code]?.status] || '#d97706'} strokeWidth="3" />
                          <text y="4" fontSize="10" fontWeight="700" textAnchor="middle" fill="#0f172a">{code}</text>
                        </g>)}
                        {layers['Map analysis'] && phase === 'scan' && <circle cx={frame.at[0]} cy={frame.at[1]} r={25 + 720 * time / 1.6} fill="url(#map-scan)" stroke="#60a5fa" strokeDasharray="6 5" />}
                        {layers.Distances && nearest && <g pointerEvents="none">
                          <line x1={nearest.robotPoint[0]} y1={nearest.robotPoint[1]} x2={nearest.obstaclePoint[0]} y2={nearest.obstaclePoint[1]} stroke="#c2410c" strokeWidth="3" strokeDasharray="5 3"/>
                          <text x={(nearest.robotPoint[0]+nearest.obstaclePoint[0])/2} y={(nearest.robotPoint[1]+nearest.obstaclePoint[1])/2-10} textAnchor="middle" fontSize="14" fontWeight="700" fill="#9a3412" stroke="white" strokeWidth="3" paintOrder="stroke">{nearest.bodyCm.toFixed(1)} cm</text>
                        </g>}
                        {frame && <g transform={`translate(${frame.at[0]} ${frame.at[1]}) rotate(${frame.heading})`}>
                          {layers['Map analysis'] && <circle r="48" fill="url(#map-scan)" stroke="#60a5fa" strokeDasharray="4 5" />}
                          {layers.Footprint && plan.footprint_radius && <circle r={plan.footprint_radius} fill="none" stroke="#2563eb" strokeDasharray="4 3" strokeWidth="2" />}
                          <g transform={plan.footprint ? `scale(${plan.footprint.length / 34} ${plan.footprint.width / 34})` : undefined}>
                          <rect x="-17" y="-13" width="34" height="26" rx="6" fill="#1e293b" />
                          <rect x="-11" y="-17" width="19" height="5" rx="2" fill="#475569" /><rect x="-11" y="12" width="19" height="5" rx="2" fill="#475569" />
                          <path d="M13 0L3 -7V7Z" fill="#60a5fa" /><circle cx="-8" r="3" fill="#34d399" />
                          </g>
                        </g>}
                      </svg>
                    </div>
                    <div className="space-y-3 border-t border-slate-200 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <button className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50" onClick={toggle} disabled={!frame}>
                          {playing ? <Pause size={14} className="mr-1 inline" /> : <Play size={14} className="mr-1 inline" />}
                          {playing ? 'Pause' : frame?.finished ? 'Replay' : time ? 'Resume' : 'Start simulation'}
                        </button>
                        <button className={button} onClick={step} disabled={frame?.finished}><StepForward size={14} className="mr-1 inline" /> Step</button>
                        <button className={button} onClick={restart}><RotateCcw size={14} className="mr-1 inline" /> Restart</button>
                        {[1,2,4].map((s) => <button key={s} className={button + (speed === s ? ' !border-blue-500 !text-blue-700' : '')} onClick={() => setSpeed(s)}>{s}x</button>)}
                      </div>
                      <div className="flex flex-wrap gap-3 text-xs text-slate-600">
                        {Object.entries(layers).map(([name, on]) => <label key={name} className="flex items-center gap-1"><input type="checkbox" checked={on} onChange={() => setLayers((v) => ({ ...v, [name]: !on }))} />{name}</label>)}
                      </div>
                      <p className="text-xs text-slate-500">Blue visited · Red blocked · Green feasible · Amber unverified. Map analysis is simulated.</p>
                    </div>
                  </section>
                  <aside className="space-y-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-center gap-2"><Bot size={18} className="text-blue-700" /><h2 className="font-semibold">{robot?.name}</h2></div>
                      <p className="mt-2 text-xs text-slate-600">{robot?.clearanceCm} cm clearance · {robot?.maxSlopeDeg}° max slope · {robot?.wifiRequired ? 'Wi-Fi required' : 'Offline capable'}</p>
                      <div className="mt-3 border-t pt-3 text-sm"><span className="font-semibold">State </span><span className="text-blue-700">{status}</span></div>
                      <p className="mt-1 text-xs text-slate-600">Target · Medicine storage</p>
                      <p className="mt-1 text-xs text-slate-600">Nearest body clearance · {nearest ? nearest.bodyCm.toFixed(1)+' cm' : 'Unknown'}</p>
                      <p className="mt-1 text-xs text-slate-600">Position · {frame?.at.map((v) => Math.round(v)).join(', ')} map units</p>
                      {phase === 'blocked' && <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs font-semibold text-red-800">{frame.phase.message}</p>}
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <h2 className="text-sm font-semibold">Route evaluation</h2>
                      {[['Primary', plan.primary], ['Bypass', plan.alternate]].map(([name, result]) => <div key={name} className="mt-3">
                        <div className="flex justify-between text-xs font-semibold"><span>{name}</span><span style={{ color: colors[result.status] }}>{result.status === 'PASS' ? 'VERIFIED FEASIBLE*' : result.status}</span></div>
                        {result.issues.map((issue, i) => <p key={i} className="mt-1 text-xs text-slate-600">{issue.code} · {issue.reason}</p>)}
                      </div>)}
                      <p className="mt-3 text-xs text-slate-500">* Feasible within the selected schematic and Wi-Fi scenario.</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <h2 className="text-sm font-semibold">Navigation timeline</h2>
                      <ol className="mt-2 max-h-56 space-y-2 overflow-y-auto text-xs text-slate-600">
                        {(time ? frame?.events || [] : []).map((e, i) => <li key={i} className="flex gap-2"><span className="font-mono text-blue-700">{e.start.toFixed(1)}s</span><span>{e.message}</span></li>)}
                        {!time && <li>Start playback to analyze the map.</li>}
                      </ol>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <h2 className="text-sm font-semibold">Map evidence</h2>
                      <p className="mt-1 text-xs text-slate-600">Project verification and simulated inputs used by this route.</p>
                      <div className="mt-2 space-y-1.5">
                        {Object.keys(map.features).map((code) => <div key={code} className="flex justify-between gap-2 text-xs">
                          <span className="font-medium">{code} · {featureNames[code]}</span>
                          <span className="text-slate-500">{code === 'W1' && wifi !== 'project' ? 'Simulated scenario' : checks[code]?.human_verified ? 'Project verified' : 'Unverified'}</span>
                        </div>)}
                      </div>
                    </div>
                  </aside>
                </div>
                {frame?.finished && <section className="rounded-xl border border-slate-200 bg-white p-4">
                  <h2 className="flex items-center gap-2 font-semibold"><CheckCircle2 size={18} className={plan.arrived ? 'text-emerald-600' : 'text-amber-600'} /> Deployment report · {plan.arrived ? 'Destination reached' : 'No verified feasible route'}</h2>
                  <p className="mt-2 text-sm text-slate-600">{robot?.name} · Entrance E1 → Medicine storage · {plan.distance_m} m simulated travel</p>
                  <p className="mt-1 text-xs text-slate-600">Primary route · {plan.primary.status} · Bypass · {plan.alternate.status} · Distance remaining · {plan.arrived ? '0 m' : 'No verified route to destination'}</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {Object.keys(map.features).map((code) => <div key={code} className="rounded-lg border border-slate-100 p-2 text-xs">
                      <b>{code} · {featureNames[code]}</b> <span style={{ color: colors[checks[code]?.status] || colors.UNKNOWN }}>{checks[code]?.status || 'UNKNOWN'}</span>
                      {checks[code]?.status !== 'PASS' && checks[code]?.status !== 'N/A' && <p className="mt-1 text-slate-600">{checks[code]?.corrective_action || 'Verify this constraint before deployment.'}</p>}
                    </div>)}
                  </div>
                </section>}
                <p className="text-xs text-slate-500">The schematic and cart are illustrative. Project measurements drive the checks. Wi-Fi assumptions never change saved verification. This is a planning simulation, not a safety certification.</p>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
