import React, { lazy, Suspense, useState } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Box, Building2, Github, Layers3, Linkedin, RotateCcw, ScanLine, ShieldCheck, Waypoints } from 'lucide-react';
import './landing.css';

const RobotScene=lazy(()=>import('./RobotScene'));
const repository='https://github.com/codewithswarup108/protocol-03-round-2';
const linkedin='https://www.linkedin.com/in/swarupholkar21/';

function SpatialMark() {
  return <svg viewBox="0 0 40 40" aria-hidden="true">
    <path d="M4 13V4h9M27 4h9v9M36 27v9h-9M13 36H4v-9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"/>
    <path d="M12 13l8-4 8 4v13l-8 5-8-5z M12 13l8 5 8-5 M20 18v13" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/>
  </svg>;
}

function CircuitBoard() {
  const routes=[
    'M0 143 H166 L207 184 H404 L455 235 H525',
    'M0 154 H160 L202 195 H397 L448 246 H525',
    'M0 165 H154 L197 206 H389 L441 257 H525',
    'M0 338 H176 L214 300 H396 L453 300 H525',
    'M0 349 H181 L219 311 H400 L455 311 H525',
    'M0 360 H187 L225 322 H403 L458 322 H525',
    'M0 529 H171 L217 483 H390 L445 428 H525',
    'M0 540 H177 L222 495 H397 L452 440 H525',
    'M875 235 H942 L996 181 H1191 L1230 142 H1400',
    'M875 246 H947 L1001 192 H1197 L1236 153 H1400',
    'M875 257 H953 L1007 203 H1203 L1242 164 H1400',
    'M875 300 H954 L997 343 H1201 L1240 382 H1400',
    'M875 311 H948 L992 355 H1195 L1234 394 H1400',
    'M875 322 H942 L986 366 H1189 L1228 405 H1400',
    'M875 428 H938 L996 486 H1178 L1224 532 H1400',
    'M875 440 H933 L990 498 H1172 L1218 544 H1400',
  ];
  return <svg className="board-circuits" viewBox="0 0 1400 650" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <pattern id="board-dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".8" fill="#74828b" opacity=".36"/></pattern>
      <pattern id="board-hatch" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5L5 0" stroke="#788790" strokeWidth=".6" opacity=".25"/></pattern>
    </defs>
    <rect width="1400" height="650" fill="url(#board-dots)"/>
    <g fill="none" stroke="#8c9ba4" strokeWidth="2" opacity=".55">{routes.map((d,i)=><path key={i} d={d}/>)}</g>
    <g fill="none" stroke="#f6f8f8" strokeWidth="1" opacity=".8" transform="translate(0 -2)">{routes.map((d,i)=><path key={i} d={d}/>)}</g>
    <g className="board-signals" fill="none" stroke="#e36e43" strokeWidth="3" strokeLinecap="round" strokeDasharray="4 34">
      {[1,4,8,12,15].map(i=><path key={i} d={routes[i]} pathLength="500"/>)}
    </g>
    <g fill="url(#board-hatch)" stroke="#9ba8af" strokeWidth="1" opacity=".7">
      <path d="M0 0H285L320 35H470L495 60H205L165 20H0Z"/>
      <path d="M905 0H1400V35H1240L1205 70H940L915 45H870Z"/>
      <path d="M0 610H160L200 570H395L430 605H270L225 650H0Z"/>
      <path d="M1000 610L1040 570H1200L1240 610H1400V650H1190L1160 620H1060L1030 650H960Z"/>
    </g>
    {[[110,55],[1280,55],[205,600],[1170,590],[360,72],[1010,70],[445,550],[950,560]].map(([x,y],i)=>
      <g key={i} transform={`translate(${x} ${y})`}>
        <g className="board-chip" style={{animationDelay:`${.55+i*.13}s`}}>
          <rect x="-17" y="-8" width="34" height="16" rx="3" fill="#a7b5bd" stroke="#82949e"/>
          <path d="M-12 -11v3m6-3v3m6-3v3m6-3v3m6-3v3M-12 8v3m6-3v3m6-3v3m6-3v3m6-3v3"
            stroke="#788b96" strokeWidth="2"/>
          <path d="M-10 -4h20" stroke="#e9eff1" strokeWidth="2"/>
        </g>
      </g>)}
    <g fill="#9ca9b1" stroke="#e7edef" strokeWidth="2">
      {[35,1365].map(x=>[35,615].map(y=><g key={x+'-'+y}><circle cx={x} cy={y} r="9"/><path d={`M${x-4} ${y+4}l8 -8`} stroke="#687983"/></g>))}
    </g>
  </svg>;
}

function OpeningSequence() {
  return <div className="board-boot" aria-hidden="true">
    <div className="boot-console">
      <div className="boot-mark"><SpatialMark/></div>
      <div className="boot-copy">
        <span className="boot-kicker">RDR / SYSTEM INITIALIZATION</span>
        <strong>Assembling spatial control</strong>
      </div>
      <div className="boot-track"><span/></div>
      <div className="boot-steps"><span>CHASSIS</span><span>SENSORS</span><span>ONLINE</span></div>
    </div>
  </div>;
}
function Module({icon:Icon, index, title, detail}) {
  return <div className="board-module">
    <div className="module-display"><Icon size={16}/><span className="display-bars"><i/><i/><i/><i/><i/></span></div>
    <div className="module-caption"><strong>{title}</strong><span>{detail}</span></div>
    <span className="module-led" aria-hidden="true"/>
    <span className="module-index">{index}</span>
  </div>;
}

export function LandingPage({ onEnter }) {
  const [replay,setReplay]=useState(0);
  return <div className="landing-page">
    <div className="landing-shell">
      <header className="landing-nav">
        <div className="landing-brand"><span className="landing-mark"><SpatialMark/></span><span>RDR <small>Spatial systems</small></span></div>
        <div className="landing-nav-center">Code Variant <span> / </span> National Level Hackathon</div>
        <button type="button" className="landing-replay" onClick={()=>setReplay(v=>v+1)}><RotateCcw size={15}/> Replay intro</button>
      </header>
      <main className="board" key={'board'+replay}>
        <CircuitBoard/>
        <OpeningSequence/>
        <div className="board-scan" aria-hidden="true"/>
        <div className="board-topline"><span><i/> SPATIAL CONTROL SYSTEM</span><span>CV-P03-042</span></div>
        <div className="board-layout">
          <aside className="board-column board-inputs" aria-label="Assessment inputs">
            <div className="column-label"><span>01</span> Input modules</div>
            <Module icon={Building2} index="IN / 01" title="Floor plans" detail="Building capture"/>
            <Module icon={Box} index="IN / 02" title="Robot profiles" detail="Physical requirements"/>
            <Module icon={ScanLine} index="IN / 03" title="Measurements" detail="Human verification"/>
          </aside>
          <section className="core-module" aria-label="Robot Deployment Readiness">
            <div className="core-inner">
              <div className="core-label"><span className="core-led"/> CORE / RDR <span>03.02</span></div>
              <h1>Robot Deployment Readiness</h1>
              <p className="core-subtitle">Spatial Compatibility</p>
              <div className="core-scene">
                <div className="core-orbit" aria-hidden="true"/>
                <Suspense fallback={<div className="scene-loading">Loading robot model…</div>}>
                  <RobotScene key={replay} replay={replay}/>
                </Suspense>
              </div>
              <div className="core-action">
                <button type="button" className="landing-enter" onClick={onEnter}>Enter workspace <ArrowRight size={17}/></button>
              </div>
            </div>
          </section>
          <aside className="board-column board-outputs" aria-label="Project information and links">
            <div className="column-label"><span>02</span> Project access</div>
            <div className="access-module">
              <div className="access-heading"><Layers3 size={16}/> Challenge</div>
              <strong>Protocol 03</strong>
              <span>Hostile Takeover · Round 2</span>
              <span className="access-organizer">Organizer · Code Variant</span>
            </div>
            <a className="access-link" href={repository} target="_blank" rel="noreferrer"><Github size={18}/><span>GitHub repository<small>Project source</small></span><ArrowUpRight size={15}/></a>
            <a className="access-link" href={linkedin} target="_blank" rel="noreferrer"><Linkedin size={18}/><span>LinkedIn<small>Swarup Holkar</small></span><ArrowUpRight size={15}/></a>
          </aside>
        </div>
        <div className="board-bottomline"><span><Waypoints size={14}/> Assess · Match · Deploy</span><span><ShieldCheck size={14}/> Verified inputs required</span></div>
      </main>
      <footer className="landing-footer">
        <span>A project by <strong>Swarup Holkar</strong> · Built for Protocol 03 Round 2</span>
        <span className="footer-organizer">Organized by <strong>Code Variant</strong></span>
      </footer>
    </div>
  </div>;
}
