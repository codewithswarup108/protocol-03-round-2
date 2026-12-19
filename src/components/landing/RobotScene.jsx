import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function createRobot() {
  const robot=new THREE.Group();
  const material=(color,metalness=.2,roughness=.45,extra={})=>new THREE.MeshStandardMaterial({color,metalness,roughness,...extra});
  const shell=material(0xe9eef2,.55,.22), edge=material(0x8898a6,.72,.24);
  const dark=material(0x202a35,.55,.34), rubber=material(0x111820,.05,.83);
  const deck=material(0x465666,.65,.38), steel=material(0x9ba9b5,.7,.28);
  const light=material(0x4dbbff,.25,.25,{emissive:0x168bff,emissiveIntensity:2});
  const green=material(0x36e6ae,.1,.3,{emissive:0x16bb8a,emissiveIntensity:1.3});
  const mesh=(geo,mat,x,y,z,parent=robot)=>{
    const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; parent.add(m); return m;
  };
  const box=(x,y,z,a,b,c,mat,r=.06,parent=robot)=>mesh(new RoundedBoxGeometry(a,b,c,3,Math.min(r,a/2,b/2,c/2)),mat,x,y,z,parent);
  const cylinder=(x,y,z,r,h,mat,parent=robot)=>mesh(new THREE.CylinderGeometry(r,r,h,32),mat,x,y,z,parent);
  // Low chassis, protective bumper and upper shell.
  box(0,.27,0,2.5,.3,1.65,rubber,.14);
  box(0,.43,0,2.56,.22,1.69,dark,.1);
  box(0,.68,0,2.42,.46,1.58,shell,.19);
  box(0,.48,0,2.48,.035,1.65,edge,.015);
  box(-.32,.925,0,1.45,.07,1.28,dark,.04);
  box(-.32,.97,0,1.36,.055,1.18,deck,.025);
  for (let i=0;i<7;i++) box(-.86+i*.17,1.002,0,.024,.018,1.04,edge,.008);
  for (const z of [-.59,.59]) box(-.32,1.025,z,1.36,.065,.045,steel,.02);
  for (const x of [-.93,.29]) for (const z of [-.51,.51]) cylinder(x,1.025,z,.04,.025,dark);
  // Four independently visible wheels with inset hubs and tread.
  for (const x of [-.78,.78]) for (const z of [-.83,.83]) {
    const wheel=new THREE.Group(); wheel.position.set(x,.28,z); robot.add(wheel);
    const tire=cylinder(0,0,0,.25,.18,rubber,wheel); tire.rotation.x=Math.PI/2;
    const hub=cylinder(0,0,Math.sign(z)*.105,.13,.035,steel,wheel); hub.rotation.x=Math.PI/2;
    const cap=cylinder(0,0,Math.sign(z)*.127,.055,.04,dark,wheel); cap.rotation.x=Math.PI/2;
    for (let i=0;i<10;i++) {
      const t=i*Math.PI/5;
      const tread=box(Math.sin(t)*.238,Math.cos(t)*.238,0,.047,.032,.16,dark,.012,wheel);
      tread.rotation.z=-t;
    }
  }
  // Front sensor array, light bars, side vents and status indicators.
  box(1.19,.65,0,.13,.23,1.27,dark,.055);
  box(1.262,.68,0,.025,.045,.82,light,.012);
  for (const z of [-.52,.52]) {
    const sensor=cylinder(1.27,.62,z,.067,.035,edge);
    sensor.rotation.z=Math.PI/2;
  }
  for (const z of [-.79,.79]) {
    for (let i=0;i<5;i++) box(-.38+i*.12,.72,z,.065,.11,.018,dark,.008);
    for (let i=0;i<3;i++) box(.43+i*.11,.69,z,.055,.04,.025,i===0?green:light,.01);
  }
  const turret=new THREE.Group(); turret.position.set(.77,.92,0); robot.add(turret);
  cylinder(0,.055,0,.24,.11,dark,turret);
  cylinder(0,.14,0,.19,.12,edge,turret);
  cylinder(0,.215,0,.16,.045,dark,turret);
  cylinder(0,.244,0,.105,.015,light,turret);
  for (const z of [-.49,.49]) {
    cylinder(.42,.925,z,.035,.02,dark);
    cylinder(-1.04,.91,z,.032,.02,dark);
  }
  return {robot,turret};
}



export default function RobotScene({ replay }) {
  const host=useRef(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const el=host.current;
    if (!el) return;
    let renderer;
    try {
      renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
    } catch { setFailed(true); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.75));
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.3;
    el.appendChild(renderer.domElement);
    const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(28,1,.1,80);
    const {robot,turret}=createRobot();
    // Preserve the assembled transforms so each machined part can dock independently.
    const parts=robot.children.map((part,index)=>{
      const position=part.position.clone();
      const rotation=part.rotation.clone();
      const layer=position.y>.9 ? 2 : position.y>.48 ? 1 : 0;
      const side=index%2 ? 1 : -1;
      const offset=new THREE.Vector3(side*(.18+(index%3)*.10),.22+layer*.25,((index%3)-1)*.22);
      return {part,position,rotation,offset,layer,side};
    });
    scene.add(robot);
    scene.add(new THREE.HemisphereLight(0xf3f8ff,0x7b8da1,2.2));
    const key=new THREE.DirectionalLight(0xffffff,3.2);
    key.position.set(3,7,4); key.castShadow=true;
    key.shadow.mapSize.set(1024,1024);
    Object.assign(key.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:.5,far:25});
    key.shadow.bias=-.0003; key.shadow.normalBias=.025; key.shadow.radius=4;
    scene.add(key);
    const rim=new THREE.DirectionalLight(0x76b9ff,2.2); rim.position.set(-4,3,-4); scene.add(rim);
    const glint=new THREE.DirectionalLight(0xffe1ba,0);
    glint.position.set(-5,3,4); scene.add(glint);
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.ShadowMaterial({opacity:.19}));
    ground.rotation.x=-Math.PI/2; ground.position.y=.015; ground.receiveShadow=true; scene.add(ground);
    let motionScale=1;
    const resize=()=>{
      const {width,height}=el.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width,height,false);
      camera.aspect=width/height;
      motionScale=Math.min(1,Math.max(.22,(camera.aspect-.85)/1.15));
      camera.position.set(3.6,2.8,5.2).multiplyScalar(.78*Math.max(1,1.25/camera.aspect));
      camera.lookAt(0,.43,0); camera.updateProjectionMatrix();
    };
    const observer=new ResizeObserver(resize); observer.observe(el); resize();
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointer={down:false,x:0,offset:0,parallax:0};
    const down=e=>{pointer.down=true;pointer.x=e.clientX;el.setPointerCapture(e.pointerId);};
    const move=e=>{
      const rect=el.getBoundingClientRect();
      pointer.parallax=((e.clientX-rect.left)/rect.width-.5)*.16;
      if (pointer.down) {pointer.offset+=(e.clientX-pointer.x)*.012;pointer.x=e.clientX;}
    };
    const up=()=>{pointer.down=false;pointer.parallax=0;};
    const keydown=e=>{
      if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
        e.preventDefault(); pointer.offset+=(e.key==='ArrowLeft' ? -.18 : .18);
      }
    };
    el.addEventListener('pointerdown',down); el.addEventListener('pointermove',move);
    el.addEventListener('pointerup',up); el.addEventListener('pointercancel',up); el.addEventListener('pointerleave',up);
    el.addEventListener('keydown',keydown);
    const start=performance.now(); let frame;
    const smooth=t=>t*t*(3-2*t);
    const render=now=>{
      const elapsed=(now-start)/1000;
      for (const {part,position,rotation,offset,layer,side} of parts) {
        const phase=reduced.matches ? 1 : Math.max(0,Math.min(1,(elapsed-.48-layer*.24)/1.05));
        const dock=phase*phase*(3-2*phase);
        part.position.copy(position).addScaledVector(offset,1-dock);
        part.rotation.copy(rotation);
        part.rotation.y+=side*(1-dock)*.14;
        part.rotation.z+=side*(1-dock)*.09;
      }
      const flash=reduced.matches ? 0 : Math.max(0,1-Math.abs(elapsed-1.65)/1.15);
      glint.intensity=flash*3.2;
      glint.position.set(-6+Math.min(1,elapsed/2.8)*12,4,4);
      const t=reduced.matches ? 1 : Math.min(1,Math.max(0,now-start-1150)/4200);
      const spin=smooth(Math.min(1,t/.52));
      const sweep=smooth(Math.max(0,Math.min(1,(t-.48)/.52)));
      robot.rotation.y=-.3+spin*Math.PI*2+.65+pointer.offset+(reduced.matches?0:pointer.parallax+Math.sin(Math.max(0,now-start-5350)*.00055)*.13);
      robot.position.x=(-1.7*(1-sweep)+.1*sweep)+Math.sin(sweep*Math.PI)*2.7;
      robot.position.x*=motionScale;
      robot.position.z=Math.sin(sweep*Math.PI)*-.55*motionScale;
      if (reduced.matches) robot.position.set(.1,0,0);
      turret.rotation.y=reduced.matches?0:Math.sin((now-start)*.0012)*.42;
      renderer.render(scene,camera);
      frame=requestAnimationFrame(render);
    };
    frame=requestAnimationFrame(render);
    return ()=>{
      cancelAnimationFrame(frame); observer.disconnect();
      el.removeEventListener('pointerdown',down); el.removeEventListener('pointermove',move);
      el.removeEventListener('pointerup',up); el.removeEventListener('pointercancel',up); el.removeEventListener('pointerleave',up);
      el.removeEventListener('keydown',keydown);
      scene.traverse(obj=>{
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach(m=>m.dispose());
        else obj.material?.dispose();
      });
      renderer.dispose(); renderer.domElement.remove();
    };
  },[replay]);
  return <div ref={host} className="robot-scene-canvas" tabIndex={0} aria-label="Interactive 3D robot model. Drag horizontally or use arrow keys to rotate." role="img">
    {failed && <RobotFallback/>}
  </div>;
}

export function RobotFallback() {
  return <svg className="robot-fallback" viewBox="0 0 460 270" role="img" aria-label="Illustrative robot model">
    <ellipse cx="232" cy="222" rx="157" ry="20" fill="#0f172a" opacity=".12"/>
    <path d="M78 153L236 194 379 132 379 165 237 229 78 186Z" fill="#263442" stroke="#172330" strokeWidth="3"/>
    {[119,202].map((x,i)=><g key={x}><ellipse cx={x} cy={183+i*22} rx="18" ry="24" fill="#18212b"/><ellipse cx={x} cy={183+i*22} rx="9" ry="13" fill="#8293a0"/></g>)}
    <path d="M82 140L220 78 375 116 237 180Z" fill="#e8eef2" stroke="#8193a2" strokeWidth="3"/>
    <path d="M82 140L237 180 237 199 82 160Z" fill="#a2b1bc"/>
    <path d="M237 180L375 116 375 136 237 199Z" fill="#c4d0d8"/>
    <path d="M115 134L223 87 315 109 209 158Z" fill="#415363" stroke="#263442" strokeWidth="3"/>
    <path d="M135 132L231 91 M153 138L249 97 M172 143L268 102 M191 149L286 108" stroke="#8293a0" strokeWidth="3"/>
    <ellipse cx="331" cy="119" rx="19" ry="9" fill="#263442"/><path d="M312 119V104L350 104V119" fill="#415363"/><ellipse cx="331" cy="104" rx="19" ry="9" fill="#8496a5"/>
    <path d="M265 180L351 141" stroke="#38bdf8" strokeWidth="5" strokeLinecap="round"/>
  </svg>;
}
