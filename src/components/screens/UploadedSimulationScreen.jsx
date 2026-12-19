import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { getNavigationGraph, requestNavigationScene, requestSimulationPlan, saveNavigationGraph } from '../../services/assessmentService';
import { createPlayback, initialPlaybackState, playbackAt, playbackReducer } from '../../utils/simulationPlayback';
import { validatePlayback } from '../../utils/spatialNavigation';

const btn = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40';
const field = 'w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900';
const emptyEdge = { start: '', end: '', width_cm: '', slope_deg: '', verified: false, wifi_zone_id: '', zone_ids: [] };
const blankGraph = { nodes: [], edges: [], obstacles: [], obstacle_survey_verified: false };

export function UploadedSimulationScreen({ facility, robots, initialRobotId, onRobotChange, onBack, mappingOnly=false, onOpenManual, onCalibrate }) {
  const [graph, setGraph] = useState(blankGraph);
  const [mode, setMode] = useState('start');
  const [nodeId, setNodeId] = useState('');
  const [edge, setEdge] = useState(emptyEdge);
  const [editingEdge, setEditingEdge] = useState('');
  const [corner, setCorner] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState('');
  const [robotId, setRobotId] = useState(initialRobotId || robots.find((r) => r.id === 'cargomax-amr')?.id || robots[0]?.id);
  const [start, setStart] = useState('');
  const [goal, setGoal] = useState('');
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [{ time, playing }, dispatch] = useReducer(playbackReducer, initialPlaybackState);
  const svg = useRef(null);
  const { width, height } = facility.viewBox;
  const playback = useMemo(() => plan ? createPlayback(plan) : null, [plan]);
  const frame = playback ? playbackAt(playback, time) : null;
  const node = graph.nodes.find((n) => n.id === nodeId);

  useEffect(() => {
    let live = true;
    getNavigationGraph(facility.id).then((data) => {
      if (!live) return;
      if (data.floor_plan_sha256 && data.floor_plan_sha256 !== facility.floorPlan.sha256) {
        data = { ...data, obstacle_survey_verified: false, edges: data.edges.map((e) => ({ ...e, verified: false })) };
        setMessage('The image changed. Review all mapped positions and verify connections again.');
        setDirty(true);
      }
      setGraph(data); setLoaded(true);
    }).catch((e) => { if (live) setMessage(e.message); });
    return () => { live = false; };
  }, [facility.id, facility.floorPlan.sha256]);

  useEffect(() => {
    if (!playing || !playback) return undefined;
    let raf, last;
    const tick = (stamp) => {
      if (last === undefined) last = stamp;
      dispatch({ type: 'tick', playback, delta: Math.min(0.1, (stamp-last)/1000), speed });
      last = stamp; raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, playback, speed]);

  const change = (update) => {
    setGraph((g) => update(g)); setDirty(true); setPlan(null); dispatch({ type: 'reset' });
  };
  const clickMap = (event) => {
    if (!loaded || !svg.current) return;
    const p = svg.current.createSVGPoint(); p.x = event.clientX; p.y = event.clientY;
    const q = p.matrixTransform(svg.current.getScreenCTM().inverse());
    const x = Math.max(0, Math.min(1, q.x / width)), y = Math.max(0, Math.min(1, q.y / height));
    if (mode === 'obstacle') {
      if (!corner) { setCorner([x,y]); return; }
      const w = Math.abs(x-corner[0]), h = Math.abs(y-corner[1]);
      if (w > 0 && h > 0) change((g) => ({ ...g, obstacle_survey_verified: false,
        obstacles: [...g.obstacles, { id: crypto.randomUUID(), x: Math.min(x,corner[0]), y: Math.min(y,corner[1]), w, h }] }));
      setCorner(null); return;
    }
    const id = crypto.randomUUID();
    change((g) => ({ ...g, nodes: [...g.nodes, { id, x, y, kind: mode, label: mode === 'waypoint' ? 'Waypoint ' + (g.nodes.length+1) : mode + ' ' + (g.nodes.length+1) }] }));
    setNodeId(id);
  };
  const updateNode = (patch) => change((g) => ({ ...g,
    nodes: g.nodes.map((n) => n.id === nodeId ? { ...n, ...patch } : n),
    edges: g.edges.map((e) => e.start === nodeId || e.end === nodeId ? { ...e, verified: false } : e),
    obstacle_survey_verified: false,
  }));
  const removeNode = () => {
    change((g) => ({ ...g, nodes: g.nodes.filter((n) => n.id !== nodeId),
      edges: g.edges.filter((e) => e.start !== nodeId && e.end !== nodeId), obstacle_survey_verified: false }));
    setNodeId('');
  };
  const updateEdge = (patch) => setEdge((e) => ({ ...e, verified: false, ...patch }));
  const saveEdge = () => {
    if (!edge.start || !edge.end || edge.start === edge.end) { setMessage('Choose two distinct nodes.'); return; }
    const next = { ...edge, id: editingEdge || crypto.randomUUID(),
      width_cm: edge.width_cm === '' ? null : Number(edge.width_cm),
      slope_deg: edge.slope_deg === '' ? null : Number(edge.slope_deg), wifi_zone_id: edge.wifi_zone_id || null };
    if ((next.width_cm !== null && !(next.width_cm > 0)) || (next.slope_deg !== null && (next.slope_deg < 0 || next.slope_deg > 45))) {
      setMessage('Enter a positive width and a slope from 0 to 45 degrees.'); return;
    }
    change((g) => ({ ...g, obstacle_survey_verified: false, edges: [...g.edges.filter((e) => e.id !== next.id), next] }));
    setEdge(emptyEdge); setEditingEdge(''); setMessage('');
  };
  const save = async () => {
    setBusy(true); setMessage('');
    try { setGraph(await saveNavigationGraph(facility.id, graph)); setDirty(false); setMessage('Navigation map saved.'); }
    catch (e) { setMessage(e.message); } finally { setBusy(false); }
  };
  const run = async () => {
    setBusy(true); setMessage(''); setPlan(null); dispatch({ type: 'reset' });
    try {
      const [result, scene] = await Promise.all([
        requestSimulationPlan(facility.id, robotId, 'project', { start_id: start, goal_id: goal }),
        requestNavigationScene(facility.id, robotId),
      ]);
      const check = validatePlayback(scene, result);
      if (check.status !== 'VALID') throw new Error('Playback validation stopped · ' + check.reason);
      setPlan(result);
    }
    catch (e) { setMessage(e.message); } finally { setBusy(false); }
  };
  const name = (id) => graph.nodes.find((n) => n.id === id)?.label || 'Unknown node';
  const options = <><option value="">Select node</option>{graph.nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}</>;
  const point = (id) => { const n = graph.nodes.find((v) => v.id === id); return n ? [n.x*width, n.y*height] : null; };
  const resetPlan = () => { setPlan(null); dispatch({ type: 'reset' }); };
  return <div className="h-full overflow-y-auto bg-slate-50 p-4 lg:p-6">
    <div className="mx-auto max-w-[1500px] space-y-4">
      <div><button className={btn} onClick={onBack}>Back to match</button>
        <p className="mt-3 text-xs font-bold uppercase tracking-widest text-blue-700">Spatial navigation</p>
        <h1 className="text-2xl font-semibold text-slate-900">Map uploaded plan</h1>
        <p className="text-sm text-slate-600">{facility.name} · {facility.floorPlan.originalFilename}</p>
        {mappingOnly && onCalibrate && !facility.calibration?.isCalibrated && <button className={btn} onClick={onCalibrate}>Calibrate in Analyze</button>}
        {mappingOnly && <p className="mt-2 text-sm text-blue-800">Place start, destination and waypoints. Connect them, mark obstacles, verify measurements and save before opening manual navigation.</p>}
      </div>
      {!facility.calibration?.isCalibrated && <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Calibrate this image in Analyze before planning. Map edits can be prepared now.</div>}
      {message && <div role="status" className="rounded-xl border bg-white p-3 text-sm text-slate-700">{message}</div>}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_330px]">
        <section className="space-y-3">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center gap-2 border-b p-3">
              <span className="text-xs font-semibold text-slate-600">Place on image</span>
              {['start','waypoint','goal','obstacle'].map((m) => <button key={m} className={btn + (mode === m ? ' !border-blue-600 !text-blue-700' : '')}
                onClick={() => { setMode(m); setCorner(null); }}>{m}</button>)}
            </div>
            <svg ref={svg} viewBox={`0 0 ${width} ${height}`} className="block w-full cursor-crosshair bg-slate-100" onClick={clickMap} aria-label="Editable uploaded floor plan">
              <image href={facility.floorPlan.imageUrl} width={width} height={height} />
              {graph.edges.map((e) => { const a=point(e.start), b=point(e.end); return a && b && <line key={e.id} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={e.verified ? '#2563eb' : '#d97706'} strokeWidth={Math.max(width/400, 2)} strokeDasharray={e.verified ? undefined : '8 6'} />; })}
              {graph.obstacles.map((o) => <rect key={o.id} x={o.x*width} y={o.y*height} width={o.w*width} height={o.h*height} fill="#ef4444" fillOpacity=".35" stroke="#dc2626" strokeWidth="2" />)}
              {corner && <circle cx={corner[0]*width} cy={corner[1]*height} r={width/150} fill="#dc2626" />}
              {plan?.map.primary?.length > 1 && <polyline points={plan.map.primary.map((p) => p.join(',')).join(' ')} fill="none" stroke="#059669" strokeWidth={width/250} />}
              {graph.nodes.map((n) => <g key={n.id} transform={`translate(${n.x*width} ${n.y*height})`}>
                <circle r={width/110} fill={n.id === nodeId ? '#2563eb' : 'white'} stroke="#2563eb" strokeWidth="2" />
                <text y={-width/75} textAnchor="middle" fontSize={width/65} fontWeight="700" fill="#1e40af">{n.label}</text>
              </g>)}
              {frame && <g transform={`translate(${frame.at[0]} ${frame.at[1]}) rotate(${frame.heading})`}>
                <circle r={plan.footprint_radius || width/100} fill="#2563eb" fillOpacity=".13" stroke="#2563eb" strokeDasharray="5 4" />
                <rect x={-width/90} y={-width/130} width={width/45} height={width/65} rx={width/350} fill="#1e293b" />
                <path d={`M ${width/110} 0 L 0 ${-width/200} L 0 ${width/200} Z`} fill="#60a5fa" />
              </g>}
            </svg>
            <div className="p-3 text-xs text-slate-600">{mode === 'obstacle' ? 'Click two opposite corners to map a wall or obstacle.' : 'Click the image to place a node. Add waypoints around bends and walls.'} Blue lines are verified connections.</div>
          </div>
          {!mappingOnly && <div className="rounded-xl border bg-white p-4 space-y-3">
            <h2 className="font-semibold">Run route simulation</h2>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="text-xs">Robot<select className={field} value={robotId || ''} onChange={(e) => { setRobotId(e.target.value); onRobotChange(e.target.value); resetPlan(); }}>{robots.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
              <label className="text-xs">Start<select className={field} value={start} onChange={(e) => { setStart(e.target.value); resetPlan(); }}>{options}</select></label>
              <label className="text-xs">Destination<select className={field} value={goal} onChange={(e) => { setGoal(e.target.value); resetPlan(); }}>{options}</select></label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className={btn} disabled={dirty || busy || !start || !goal || start === goal} onClick={run}>Evaluate route</button>
              <button className={btn} disabled={!playback} onClick={() => dispatch({ type: 'toggle', playback })}>{playing ? 'Pause' : time ? 'Resume / replay' : 'Start'}</button>
              <button className={btn} disabled={!playback} onClick={() => dispatch({ type: 'step', playback })}>Step</button>
              <button className={btn} onClick={() => dispatch({ type: 'reset' })}>Restart</button>
              {[1,2,4].map((s) => <button key={s} className={btn + (s === speed ? ' !text-blue-700 !border-blue-500' : '')} onClick={() => setSpeed(s)}>{s}x</button>)}
            </div>
            {plan && <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <b>{plan.arrived ? 'Verified route found' : 'No verified feasible route'}</b>
              <p>{frame?.phase.message} {plan.distance_m != null && `· ${plan.distance_m} m mapped route`}</p>
              {[...plan.issues, ...plan.edges.filter((e) => e.status !== 'PASS').flatMap((e) => e.issues)].map((s,i) => <p key={i} className="text-xs text-amber-800">{s}</p>)}
              <ol className="mt-2 max-h-40 overflow-auto text-xs">{frame?.events.map((e,i) => <li key={i}>{e.start.toFixed(1)}s · {e.message}</li>)}</ol>
            </div>}
          </div>}
          {mappingOnly && <button className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={!loaded || dirty || graph.nodes.length<2 || !graph.edges.length} onClick={onOpenManual}>Open manual navigation</button>}
        </section>
        <aside className="space-y-3">
          <section className="space-y-2 rounded-xl border bg-white p-4">
            <h2 className="font-semibold">Nodes</h2>
            <select className={field} value={nodeId} onChange={(e) => setNodeId(e.target.value)}><option value="">Select node to edit</option>{graph.nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}</select>
            {node && <><input className={field} value={node.label} onChange={(e) => updateNode({ label: e.target.value })} aria-label="Node label" />
              <select className={field} value={node.kind} onChange={(e) => updateNode({ kind: e.target.value })}>{['start','waypoint','goal'].map((k) => <option key={k}>{k}</option>)}</select>
              <button className={btn} onClick={removeNode}>Remove node and connections</button></>}
          </section>
          <section className="space-y-2 rounded-xl border bg-white p-4">
            <h2 className="font-semibold">Verified connections</h2>
            {['start','end'].map((key) => <label key={key} className="block text-xs">{key === 'start' ? 'From' : 'To'}<select className={field} value={edge[key]} onChange={(e) => updateEdge({ [key]: e.target.value })}>{options}</select></label>)}
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs">Clear width (cm)<input type="number" min="0" className={field} value={edge.width_cm} onChange={(e) => updateEdge({ width_cm: e.target.value })} /></label>
              <label className="text-xs">Max slope (°)<input type="number" min="0" max="45" className={field} value={edge.slope_deg} onChange={(e) => updateEdge({ slope_deg: e.target.value })} /></label>
            </div>
            <label className="block text-xs">Wi-Fi zone<select className={field} value={edge.wifi_zone_id || ''} onChange={(e) => updateEdge({ wifi_zone_id: e.target.value })}><option value="">Unverified / none</option>{facility.features.filter((f) => f.type === 'wifi').map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
            <label className="block text-xs">Additional features<select multiple className={field} value={edge.zone_ids} onChange={(e) => updateEdge({ zone_ids: Array.from(e.target.selectedOptions, (o) => o.value) })}>{facility.features.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
            <label className="flex gap-2 text-xs"><input type="checkbox" checked={edge.verified} onChange={(e) => setEdge({ ...edge, verified: e.target.checked })} /> I verified this connection, clear width and slope.</label>
            <button className={btn} onClick={saveEdge}>{editingEdge ? 'Update connection' : 'Add connection'}</button>
            {graph.edges.map((e) => <div key={e.id} className="flex flex-wrap items-center gap-2 border-t pt-2 text-xs"><span className="flex-1">{name(e.start)} → {name(e.end)} · {e.verified ? 'verified' : 'unverified'}</span>
              <button className={btn} onClick={() => { setEditingEdge(e.id); setEdge({ ...e, width_cm: e.width_cm ?? '', slope_deg: e.slope_deg ?? '', wifi_zone_id: e.wifi_zone_id || '' }); }}>Edit</button>
              <button className={btn} onClick={() => change((g) => ({ ...g, edges: g.edges.filter((v) => v.id !== e.id) }))}>Remove</button></div>)}
          </section>
          <section className="space-y-2 rounded-xl border bg-white p-4">
            <h2 className="font-semibold">Wall and obstacle survey</h2>
            <p className="text-xs text-slate-600">Draw blocked areas using the obstacle tool. Verify the complete mapped area after reviewing walls, obstacles and connections.</p>
            {graph.obstacles.map((o,i) => <div key={o.id} className="flex justify-between text-xs">Obstacle {i+1}<button className={btn} onClick={() => change((g) => ({ ...g, obstacle_survey_verified: false, obstacles: g.obstacles.filter((v) => v.id !== o.id) }))}>Remove</button></div>)}
            <label className="flex gap-2 text-xs"><input type="checkbox" checked={graph.obstacle_survey_verified} onChange={(e) => change((g) => ({ ...g, obstacle_survey_verified: e.target.checked }))} /> I verified all walls and obstacles for these connections.</label>
            <button className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={!loaded || busy || !dirty} onClick={save}>Save navigation map</button>
          </section>
        </aside>
      </div>
    </div>
  </div>;
}
