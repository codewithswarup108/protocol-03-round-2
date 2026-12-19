// Shared local validation for manual proposals and autonomous playback.
const hypot = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const expand = ([x,y,w,h], r) => [x-r,y-r,w+2*r,h+2*r];
const inside = ([x,y], [a,b,w,h]) => x >= a && x <= a+w && y >= b && y <= b+h;

export function projectToSegment(p, a, b) {
  const dx=b[0]-a[0], dy=b[1]-a[1], length=dx*dx+dy*dy;
  const t=length ? clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/length,0,1) : 0;
  return [a[0]+t*dx,a[1]+t*dy];
}

function crossing(a,b,c,d) {
  const cross=(u,v)=>u[0]*v[1]-u[1]*v[0];
  const u=[b[0]-a[0],b[1]-a[1]], v=[d[0]-c[0],d[1]-c[1]], q=[c[0]-a[0],c[1]-a[1]];
  const den=cross(u,v);
  if (Math.abs(den)<1e-9) return null;
  const t=cross(q,v)/den, s=cross(q,u)/den;
  return t>=0 && t<=1 && s>=0 && s<=1 ? [a[0]+t*u[0],a[1]+t*u[1]] : null;
}

// Closest points between an oriented footprint and an axis-aligned obstacle.
export function footprintObstacleDistance(corners, rect) {
  if (corners.length!==4) return null;
  const [x,y,w,h]=rect, box=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
  const inPolygon=(p)=>{
    const signs=corners.map((a,i)=>{
      const b=corners[(i+1)%4];
      return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
    });
    return signs.every(v=>v>=-1e-8) || signs.every(v=>v<=1e-8);
  };
  if (inside(corners[0],rect)) return { distance:0, robotPoint:corners[0], obstaclePoint:corners[0] };
  if (inPolygon(box[0])) return { distance:0, robotPoint:box[0], obstaclePoint:box[0] };
  let best=null;
  const consider=(a,b)=>{
    const distance=hypot(a,b);
    if (!best || distance<best.distance) best={distance,robotPoint:a,obstaclePoint:b};
  };
  for (let i=0;i<4;i++) for (let j=0;j<4;j++) {
    const a=corners[i], b=corners[(i+1)%4], c=box[j], d=box[(j+1)%4];
    const hit=crossing(a,b,c,d);
    if (hit) return {distance:0,robotPoint:hit,obstaclePoint:hit};
    consider(a,projectToSegment(a,c,d));
    consider(projectToSegment(c,a,b),c);
  }
  return best;
}

export function obstacleMeasurements(scene, point, angle) {
  if (!scene?.px_per_cm || !scene.robot) return [];
  const {robot,px_per_cm:scale}=scene;
  const physical=footprintCorners(point,angle,{...robot,clearance_cm:robot.width_cm},scale);
  const envelope=footprintCorners(point,angle,robot,scale);
  return (scene.obstacles || []).map((rect,index)=>{
    const body=footprintObstacleDistance(physical,rect), operating=footprintObstacleDistance(envelope,rect);
    const [x,y,w,h]=rect;
    const centerPoint=[clamp(point[0],x,x+w),clamp(point[1],y,y+h)];
    return {index, bodyCm:body.distance/scale, envelopeCm:operating.distance/scale,
      centerCm:hypot(point,centerPoint)/scale, robotPoint:body.robotPoint, obstaclePoint:body.obstaclePoint};
  }).sort((a,b)=>a.bodyCm-b.bodyCm);
}

// Build an advisory route from the current pose over verified mapped connections.
// Every proposed leg is checked with the same validator used for dragging.
export function navigationGuidance(scene, pose, goalId) {
  if (!scene || !pose || !scene.px_per_cm || scene.issues?.length) return null;
  const goal=scene.nodes.find(n=>n.id===goalId);
  if (!goal) return null;
  const edges=scene.edges.filter(e=>e.status==='PASS');
  const leg=(a,b,heading,edge)=>{
    if (hypot(a,b)<.01) return {heading,edge};
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI;
    const turn=validateMovement(scene,a,a,angle,heading,edge);
    if (turn.status!=='VALID') return null;
    const move=validateMovement(scene,a,b,angle,angle,turn.edgeId ?? edge);
    return move.status==='VALID' ? {heading:angle,edge:move.edgeId} : null;
  };
  if (hypot(pose.point,goal.point)/scene.px_per_cm <= 10)
    return {points:[pose.point], distanceCm:0, steps:[], arrived:true};
  const queue=[], best=new Map();
  for (const e of edges) {
    const projection=projectToSegment(pose.point,e.a,e.b);
    if (hypot(pose.point,projection)>Math.max(scene.robot.radius_px*1.5,10)) continue;
    const entry=leg(pose.point,projection,pose.angle,pose.edgeId);
    if (!entry) continue;
    for (const id of [e.start,e.end]) {
      const node=scene.nodes.find(n=>n.id===id);
      if (!node) continue;
      const next=leg(projection,node.point,entry.heading,entry.edge);
      if (!next) continue;
      const points=[pose.point,projection,node.point].filter((p,i,a)=>!i || hypot(p,a[i-1])>.01);
      queue.push({id, cost:points.slice(1).reduce((s,p,i)=>s+hypot(points[i],p),0), points,
        nodes:[id], heading:next.heading, edge:next.edge});
    }
  }
  while (queue.length) {
    queue.sort((a,b)=>b.cost-a.cost);
    const current=queue.pop();
    const key=current.id+'|'+Math.round(((current.heading%360)+360)%360);
    if (best.has(key) && best.get(key)<=current.cost) continue;
    best.set(key,current.cost);
    if (current.id===goalId) {
      const steps=current.points.slice(1).map((p,i)=>{
        const a=current.points[i], angle=((Math.atan2(p[1]-a[1],p[0]-a[0])*180/Math.PI)%360+360)%360;
        const node=scene.nodes.find(n=>hypot(n.point,p)<.01);
        return {point:p, label:node?.label || 'Join mapped corridor', heading:angle, distanceCm:hypot(a,p)/scene.px_per_cm};
      });
      return {points:current.points, distanceCm:current.cost/scene.px_per_cm, steps, arrived:false};
    }
    const from=current.points.at(-1);
    for (const e of edges) {
      if (e.start!==current.id && e.end!==current.id) continue;
      const id=e.start===current.id ? e.end : e.start;
      const node=scene.nodes.find(n=>n.id===id);
      if (!node || hypot(from,node.point)<.01) continue;
      const next=leg(from,node.point,current.heading,current.edge);
      if (!next) continue;
      queue.push({id,cost:current.cost+hypot(from,node.point),points:[...current.points,node.point],
        nodes:[...current.nodes,id],heading:next.heading,edge:next.edge});
    }
  }
  return null;
}

export function pointSegmentDistance(p, a, b) {
  const dx = b[0]-a[0], dy = b[1]-a[1], d = dx*dx+dy*dy;
  const t = d ? clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/d, 0, 1) : 0;
  return hypot(p, [a[0]+t*dx, a[1]+t*dy]);
}

// Slab intersection against an expanded rectangle conservatively covers the swept footprint.
export function segmentHitsRect(a, b, rect, radius = 0) {
  const [x,y,w,h] = expand(rect, radius);
  let lo = 0, hi = 1;
  for (const [s,e,min,max] of [[a[0],b[0],x,x+w],[a[1],b[1],y,y+h]]) {
    const d = e-s;
    if (!d) { if (s < min || s > max) return false; }
    else {
      const u = (min-s)/d, v = (max-s)/d;
      lo = Math.max(lo, Math.min(u,v)); hi = Math.min(hi, Math.max(u,v));
      if (lo > hi) return false;
    }
  }
  return true;
}

// Exact coverage of an axis-aligned swept bounding box by rectangular map regions.
function covered(box, rects) {
  const [x0,y0,x1,y1] = box;
  const xs = [...new Set([x0,x1,...rects.flatMap(([x,,w]) => [clamp(x,x0,x1),clamp(x+w,x0,x1)])])].sort((a,b)=>a-b);
  const ys = [...new Set([y0,y1,...rects.flatMap(([,y,,h]) => [clamp(y,y0,y1),clamp(y+h,y0,y1)])])].sort((a,b)=>a-b);
  for (let i=1;i<xs.length;i++) for (let j=1;j<ys.length;j++)
    if (!rects.some((r) => inside([(xs[i-1]+xs[i])/2,(ys[j-1]+ys[j])/2],r))) return false;
  return true;
}

export function footprintCorners(point, angle, robot, scale) {
  if (!robot || !scale) return [];
  const t = angle*Math.PI/180, c = Math.cos(t), s = Math.sin(t);
  const l = robot.length_cm*scale/2;
  // Operating clearance is a lateral envelope around the physical body.
  const w = Math.max(robot.width_cm,robot.clearance_cm)*scale/2;
  return [[-l,-w],[l,-w],[l,w],[-l,w]].map(([x,y]) => [point[0]+x*c-y*s,point[1]+x*s+y*c]);
}

function inConnection(p, angle, edge, robot, scale, turning) {
  if (!edge.a || !edge.b || !edge.width_cm || !scale) return false;
  const [a,b] = [edge.a,edge.b], len = hypot(a,b);
  if (!len) return false;
  const ux = (b[0]-a[0])/len, uy = (b[1]-a[1])/len;
  const dx = p[0]-a[0], dy = p[1]-a[1];
  const along = dx*ux+dy*uy, across = Math.abs(-dx*uy+dy*ux);
  const half = edge.width_cm*scale/2;
  const theta = angle*Math.PI/180;
  const ex = Math.cos(theta), ey = Math.sin(theta);
  const length = robot.length_cm*scale/2, width = Math.max(robot.width_cm,robot.clearance_cm)*scale/2;
  const lateral = turning ? Math.hypot(length,width) : Math.abs(-uy*ex+ux*ey)*length + Math.abs(ux*ex+uy*ey)*width;
  const longitudinal = turning ? Math.hypot(length,width) : Math.abs(ux*ex+uy*ey)*length + Math.abs(-uy*ex+ux*ey)*width;
  return across+lateral <= half+1e-6 && along-longitudinal >= -half-1e-6 && along+longitudinal <= len+half+1e-6;
}

export function navigationMetrics(scene, point, angle, goal) {
  const scale = scene?.px_per_cm;
  const radius = scene?.robot?.radius_px;
  const obstacles = scene?.obstacles || [];
  const nearest = obstacles.length ? Math.min(...obstacles.map(([x,y,w,h]) =>
    Math.hypot(point[0]-clamp(point[0],x,x+w),point[1]-clamp(point[1],y,y+h)))) : null;
  const distances = (scene?.edges || []).filter((e) => e.a && e.b).map((e) => ({ id: e.id, d: pointSegmentDistance(point,e.a,e.b) })).sort((a,b)=>a.d-b.d);
  return { x: scale ? point[0]/scale : point[0], y: scale ? point[1]/scale : point[1], calibrated: !!scale,
    obstacleDistance: scale && nearest !== null && radius != null ? Math.max(0,nearest-radius)/scale : null,
    remaining: goal ? hypot(point,goal)/(scale || 1) : null,
    deviation: distances.length ? distances[0].d/(scale || 1) : null, segment: distances[0]?.id || null, angle };
}

// Trial history contains accepted poses only. Rejected attempts are stored separately.
export function recordAcceptedPose(previous, point, angle, edgeId) {
  const d = hypot(previous.point, point);
  const heading = d > .01 ? ((Math.atan2(point[1]-previous.point[1],point[0]-previous.point[0])*180/Math.PI)%360+360)%360 : previous.heading;
  return { point, angle: ((angle%360)+360)%360, edgeId, distance: previous.distance+d,
    path: d > .01 ? [...previous.path, point] : previous.path, heading };
}

export function recordRejectedAttempt(history, point, status) {
  return [...history.slice(-99), { point, status }];
}

export function validateMovement(scene, from, to, angle, previousAngle = angle, previousEdge = null) {
  const result = (status, reason, action, extra = {}) => ({ status, reason, action, ...extra });
  if (!scene?.px_per_cm || !scene.robot || !scene.robot.radius_px || scene.issues?.length)
    return result('UNKNOWN', scene?.issues?.[0] || 'Calibration or robot geometry is unavailable.', 'Complete calibration and map verification.');
  const r = scene.robot.radius_px;
  const turning = Math.abs((((angle-previousAngle)+540)%360)-180) > .01;
  const corners = footprintCorners(to, angle, scene.robot, scene.px_per_cm);
  if (corners.some(([x,y]) => x<0 || y<0 || x>scene.width || y>scene.height))
    return result('BLOCKED', 'Invalid floor-plan boundary.', 'Return to the mapped area.');
  const hit = scene.obstacles.findIndex((rect) => segmentHitsRect(from,to,rect,r));
  if (hit >= 0) return result('BLOCKED', 'Robot footprint intersects a mapped wall or obstacle.', 'Move around the highlighted obstacle.', { obstacle: hit });

  const checks = [];
  let lastEdge = previousEdge;
  for (const c of scene.constraints || []) {
    if (!segmentHitsRect(from,to,c.rect,r)) continue;
    checks.push(c);
    if (c.status === 'BLOCKER') return result('BLOCKED', `${c.id} · ${c.reason}`, c.corrective_action || 'Choose a compatible route.', { constraint: c.id, checks });
    if (c.status === 'UNKNOWN') return result('UNKNOWN', `${c.id} · ${c.reason}`, 'Verify the feature before continuing.', { constraint: c.id, checks });
    if (c.status === 'PASS' && c.unit === 'cm' && Number.isFinite(c.measured) &&
        ['doorway','corridor','entrance'].includes(c.feature_type) && Number.isFinite(c.heading_deg)) {
      const theta = (angle-c.heading_deg)*Math.PI/180;
      const width = Math.max(scene.robot.width_cm,scene.robot.clearance_cm);
      const projected = turning ? Math.hypot(scene.robot.length_cm,width) :
        Math.abs(Math.sin(theta))*scene.robot.length_cm + Math.abs(Math.cos(theta))*width;
      if (projected > c.measured+1e-6)
        return result('BLOCKED', `${c.id} · Oriented envelope requires ${projected.toFixed(1)} cm; ${c.measured} cm available.`,
          'Align with the passage before entering, or choose another route.', { constraint: c.id, checks });
    }
  }
  if (scene.sample) {
    const box = [Math.min(from[0],to[0])-r,Math.min(from[1],to[1])-r,Math.max(from[0],to[0])+r,Math.max(from[1],to[1])+r];
    if (!covered(box, scene.corridors.map((c) => c.rect)))
      return result('BLOCKED', 'Outside the mapped corridor boundary.', 'Return to a connected corridor.');
  } else {
    // Each short swept section must fit inside a verified, connected corridor.
    const length = hypot(from,to), count = Math.max(1,Math.ceil(length/4));
    let prior = scene.corridors.find((e) => e.id === previousEdge) || null;
    for (let i=0;i<count;i++) {
      const a = from.map((v,k)=>v+(to[k]-v)*i/count), b = from.map((v,k)=>v+(to[k]-v)*(i+1)/count);
      const candidates = scene.corridors.filter((e) => inConnection(a,angle,e,scene.robot,scene.px_per_cm,turning) &&
        inConnection(b,angle,e,scene.robot,scene.px_per_cm,turning));
      const valid = candidates.find((e) => e.status === 'PASS' && (!prior || e.id === prior.id ||
        [e.start,e.end].some((n, index) => n && (n===prior.start || n===prior.end) &&
          hypot(index === 0 ? e.a : e.b,a) <= r+4)));
      if (!valid) {
        const uncertain = candidates.find((e)=>e.status==='UNKNOWN');
        const blocked = candidates.find((e)=>e.status==='BLOCKER');
        return result(uncertain ? 'UNKNOWN' : 'BLOCKED', uncertain?.issues?.[0] || blocked?.issues?.[0] ||
          (turning ? 'Turning space is not verified.' : 'Movement leaves a verified connected corridor.'),
          'Return to a verified connection or map and verify this area.', { constraint: uncertain?.id || blocked?.id });
      }
      prior = valid;
      lastEdge = valid.id;
      if (!checks.some((c) => c.id === valid.id)) checks.push({ id: valid.id, status: 'PASS' });
    }
  }
  return result('VALID', 'All intersected mapped constraints passed.', 'Continue along the verified route.', { checks, edgeId: scene.sample ? null : lastEdge });
}

export function validatePlayback(scene, plan) {
  let heading = null, edge = null;
  for (const action of plan.actions || []) {
    if (action.kind !== 'move') continue;
    const angle = Math.atan2(action.to[1]-action.from[1],action.to[0]-action.from[0])*180/Math.PI;
    // Check turning space as well as the straight swept section.
    const turn = validateMovement(scene,action.from,action.from,angle,heading ?? angle,edge);
    const move = validateMovement(scene,action.from,action.to,angle,angle,turn.edgeId ?? edge);
    if (turn.status !== 'VALID' || move.status !== 'VALID') return turn.status !== 'VALID' ? turn : move;
    heading = angle;
    edge = move.edgeId;
  }
  return { status: 'VALID' };
}
