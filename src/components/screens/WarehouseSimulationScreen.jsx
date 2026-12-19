import React, { useEffect, useMemo, useReducer, useState } from 'react';
import { Bot, Pause, Play, RotateCcw, StepForward } from 'lucide-react';
import { requestNavigationScene, requestSimulationPlan } from '../../services/assessmentService';
import { createPlayback, initialPlaybackState, playbackAt, playbackReducer } from '../../utils/simulationPlayback';
import { obstacleMeasurements, validatePlayback } from '../../utils/spatialNavigation';
import { TemplateBlueprint } from '../TemplateBlueprint';
import { RobotGlyph } from '../RobotBlueprint';

const btn='inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40';
const field='mt-1 block w-full rounded-lg border border-slate-200 bg-white p-2 text-sm';
const points=p=>p.map(v=>v.join(',')).join(' ');
const colors={PASS:'#059669',BLOCKER:'#dc2626',UNKNOWN:'#d97706','N/A':'#64748b'};

export function WarehouseSimulationScreen({facility,robots,initialRobotId,onRobotChange,wifi,setWifi,onBack}) {
  const [robotId,setRobotId]=useState(initialRobotId || robots[0]?.id);
  const [scene,setScene]=useState(null), [plan,setPlan]=useState(null), [error,setError]=useState('');
  const [retry,setRetry]=useState(0), [speed,setSpeed]=useState(1);
  const [{time,playing},dispatch]=useReducer(playbackReducer,initialPlaybackState);
  useEffect(()=>{
    let live=true;
    setScene(null);setPlan(null);setError('');dispatch({type:'reset'});
    if(robotId) Promise.all([requestNavigationScene(facility.id,robotId,wifi),requestSimulationPlan(facility.id,robotId,wifi)])
      .then(([s,p])=>{
        const check=validatePlayback(s,p);
        if(check.status!=='VALID') throw new Error('Route validation stopped · '+check.reason);
        if(live) {setScene(s);setPlan(p);}
      }).catch(e=>{if(live) setError(e.message);});
    return ()=>{live=false;};
  },[facility.id,robotId,wifi,retry]);
  const playback=useMemo(()=>plan ? createPlayback(plan) : null,[plan]);
  const frame=playback ? playbackAt(playback,time) : null;
  useEffect(()=>{
    if(!playing || !playback) return;
    let id,last;
    const tick=now=>{if(last!==undefined) dispatch({type:'tick',playback,delta:Math.min(.1,(now-last)/1000),speed});last=now;id=requestAnimationFrame(tick);};
    id=requestAnimationFrame(tick);return ()=>cancelAnimationFrame(id);
  },[playing,playback,speed]);
  const nearest=frame && scene ? obstacleMeasurements(scene,frame.at,frame.heading)[0] : null;
  const status=frame?.finished ? (plan.arrived ? 'Arrived' : 'No verified route') : playing ? 'Navigating' : time ? 'Paused' : 'Ready';
  return <div className="h-full overflow-y-auto bg-slate-50 p-4 lg:p-6">
    <div className="mx-auto max-w-[1500px] space-y-4">
      <div><button className={btn} onClick={onBack}>Back to match</button>
        <p className="mt-3 text-xs font-bold uppercase tracking-widest text-blue-700">Spatial navigation</p>
        <h1 className="text-2xl font-semibold text-slate-900">Warehouse navigation simulation</h1>
        <p className="text-sm text-slate-600">{facility.name} · Illustrative default blueprint</p>
      </div>
      <div className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-3">
        <label className="text-xs font-semibold">Robot<select className={field} value={robotId || ''} onChange={e=>{setRobotId(e.target.value);onRobotChange(e.target.value);}}>
          {robots.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <div className="text-xs font-semibold">Start<p className="mt-1 rounded-lg bg-slate-100 p-2 text-sm">Loading entrance LE1</p></div>
        <label className="text-xs font-semibold">Wi-Fi scenario<select className={field} value={wifi} onChange={e=>setWifi(e.target.value)}>
          <option value="available">Available (simulated)</option><option value="project">Project verification</option><option value="unknown">Unverified (demo)</option>
        </select></label>
      </div>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error} <button className={btn} onClick={()=>setRetry(v=>v+1)}>Retry</button></p>}
      {!plan && !error && <p className="rounded-xl border bg-white p-4 text-sm">Loading the default warehouse route…</p>}
      {scene && plan && <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className="space-y-3">
          <div className="overflow-hidden rounded-xl border bg-white">
            <div className="flex items-center justify-between border-b p-3"><span className="text-sm font-semibold">Warehouse spatial map</span><span className="text-xs text-blue-700">{status}</span></div>
            <svg viewBox={`0 0 ${scene.width} ${scene.height}`} className="block w-full" role="img" aria-label="Warehouse robot navigation map">
              <TemplateBlueprint facility={facility} scene={scene}/>
              {scene.obstacles.map(([x,y,w,h],i)=><g key={i}><rect x={x} y={y} width={w} height={h} fill="#fecaca" stroke="#dc2626" strokeWidth="3"/><text x={x+w/2} y={y+h/2} textAnchor="middle" fontSize="11" fill="#991b1b">Pallet</text></g>)}
              {plan.map.primary.length>1 && <polyline points={points(plan.map.primary)} fill="none" stroke={colors[plan.primary.status]} strokeWidth="4" strokeDasharray="8 6"/>}
              <polyline points={points(plan.map.alternate)} fill="none" stroke={colors[plan.alternate.status]} strokeWidth="4" strokeDasharray="6 6"/>
              {scene.constraints.map(c=><g key={c.id} transform={`translate(${c.rect[0]+c.rect[2]/2} ${c.rect[1]+c.rect[3]/2})`}>
                <circle r="12" fill="white" stroke={colors[c.status] || '#d97706'} strokeWidth="3"/>
                <text y="4" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">{c.id}</text>
              </g>)}
              {frame && <g transform={`translate(${frame.at[0]} ${frame.at[1]}) rotate(${frame.heading})`}>
                {plan.footprint_radius && <circle r={plan.footprint_radius} fill="#dbeafe" fillOpacity=".35" stroke="#2563eb" strokeDasharray="4 3"/>}
                <RobotGlyph length={plan.footprint?.length || 30} width={plan.footprint?.width || 20}/>
              </g>}
              {nearest && <line x1={nearest.robotPoint[0]} y1={nearest.robotPoint[1]} x2={nearest.obstaclePoint[0]} y2={nearest.obstaclePoint[1]} stroke="#c2410c" strokeWidth="3" strokeDasharray="4 3"/>}
            </svg>
            <div className="space-y-2 border-t p-3">
              <p className="text-xs text-slate-600">{frame?.phase.message || 'Ready to follow the evaluated route.'}</p>
              <div className="flex flex-wrap gap-2">
                <button className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white" onClick={()=>dispatch({type:'toggle',playback})}>
                  {playing ? <Pause size={14} className="mr-1 inline"/> : <Play size={14} className="mr-1 inline"/>}{playing?'Pause':'Start simulation'}</button>
                <button className={btn} onClick={()=>dispatch({type:'step',playback})}><StepForward size={14}/> Step</button>
                <button className={btn} onClick={()=>dispatch({type:'reset'})}><RotateCcw size={14}/> Restart</button>
                {[1,2,4].map(s=><button key={s} className={btn+(speed===s?' !border-blue-600 !text-blue-700':'')} onClick={()=>setSpeed(s)}>{s}x</button>)}
              </div>
            </div>
          </div>
        </section>
        <aside className="space-y-3">
          <div className="rounded-xl border bg-white p-4"><h2 className="flex items-center gap-2 font-semibold"><Bot size={18}/> Robot telemetry</h2>
            <dl className="mt-2 space-y-2 text-xs">
              <div>State · <b>{status}</b></div>
              <div>Position · {frame?.at.map(v=>Math.round(v)).join(', ') || '—'} map units</div>
              <div>Heading · {frame ? Math.round(frame.heading)+'°' : '—'}</div>
              <div>Body-to-pallet clearance · <b>{nearest ? nearest.bodyCm.toFixed(1)+' cm' : 'Unknown'}</b></div>
              <div>Operating envelope · {nearest ? nearest.envelopeCm.toFixed(1)+' cm from pallet' : 'Unknown'}</div>
              <div>Route distance · {plan.distance_m ?? 'Unknown'} m</div>
            </dl>
          </div>
          <div className="rounded-xl border bg-white p-4"><h2 className="font-semibold">Route decisions</h2>
            {[['Primary',plan.primary],['Bypass',plan.alternate]].map(([name,r])=><div key={name} className="mt-3 border-t pt-2 text-xs">
              <b style={{color:colors[r.status]}}>{name} · {r.status}</b>
              {r.issues.map((issue,i)=><p key={i} className="mt-1 text-slate-600">{issue.reason}</p>)}
            </div>)}
          </div>
          <div className="rounded-xl border bg-white p-4"><h2 className="font-semibold">Feature checks</h2>
            {Object.entries(plan.checks).map(([code,c])=><div key={code} className="mt-2 border-t pt-2 text-xs"><b style={{color:colors[c.status]}}>{code} · {c.status}</b><p>{c.reason}</p></div>)}
          </div>
          <div className="rounded-xl border bg-white p-4"><h2 className="font-semibold">Navigation timeline</h2>
            <ol className="mt-2 space-y-2 text-xs">{frame?.events.map((e,i)=><li key={i}>{e.start.toFixed(1)}s · {e.message}</li>)}</ol>
          </div>
        </aside>
      </div>}
    </div>
  </div>;
}
