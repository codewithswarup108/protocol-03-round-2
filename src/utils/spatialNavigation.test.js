import test from 'node:test';
import assert from 'node:assert/strict';
import { footprintCorners, footprintObstacleDistance, navigationGuidance, navigationMetrics, obstacleMeasurements, recordAcceptedPose, recordRejectedAttempt, segmentHitsRect, validateMovement, validatePlayback } from './spatialNavigation.js';

const robot = { width_cm: 78, length_cm: 112, clearance_cm: 95, radius_px: 34.1 };
const sample = {
  width: 1000, height: 560, px_per_cm: .5, sample: true, robot,
  corridors: [{ rect: [60,220,880,120] }, { rect: [280,280,120,240] }, { rect: [340,410,420,120] }, { rect: [700,280,120,240] }],
  obstacles: [[440,330,38,10]],
  constraints: [
    { id: 'D2', rect: [548,220,4,120], status: 'BLOCKER', reason: '80 cm < 95 cm (15 cm deficit)' },
    { id: 'C3', rect: [400,410,300,120], status: 'PASS' },
    { id: 'W1', rect: [800,60,120,100], status: 'UNKNOWN', reason: 'Unverified Wi-Fi' },
  ],
  edges: [{ id: 'EJ', a: [110,280], b: [340,280], status: 'PASS' }],
};
const uploaded = {
  width: 1000, height: 600, px_per_cm: 1, sample: false, robot: { ...robot, radius_px: 68.25 },
  obstacles: [], constraints: [], issues: [],
  corridors: [{ id: 'ab', start: 'a', end: 'b', a: [200,300], b: [800,300], width_cm: 110, status: 'PASS' }],
  edges: [{ id: 'ab', a: [200,300], b: [800,300], status: 'PASS' }],
};

test('valid movement and wall boundary rejection', () => {
  assert.equal(validateMovement(sample,[110,280],[300,280],0).status,'VALID');
  assert.equal(validateMovement(sample,[110,280],[110,100],0).status,'BLOCKED');
});
test('swept footprint rejects a wall or obstacle between valid endpoints', () => {
  assert.ok(segmentHitsRect([100,100],[900,100],[480,90,5,20],10));
  assert.equal(validateMovement(sample,[400,310],[500,310],0).status,'BLOCKED');
  assert.equal(validateMovement(sample,[400,310],[500,310],0).obstacle,0);
});
test('doorway failure, success and unknown remain distinct', () => {
  const blocked = validateMovement(sample,[480,280],[550,280],0);
  assert.equal(blocked.status,'BLOCKED'); assert.equal(blocked.constraint,'D2');
  assert.match(blocked.reason,/15 cm/);
  const pass = { ...sample, constraints: sample.constraints.map((c)=>c.id==='D2'?{...c,status:'PASS'}:c) };
  assert.equal(validateMovement(pass,[480,280],[600,280],0).status,'VALID');
  const unknown = { ...pass, constraints: pass.constraints.map((c)=>c.id==='D2'?{...c,status:'UNKNOWN'}:c) };
  assert.equal(validateMovement(unknown,[480,280],[550,280],0).status,'UNKNOWN');
});
test('orientation changes footprint and turning needs space', () => {
  assert.notDeepEqual(footprintCorners([500,300],0,robot,1),footprintCorners([500,300],90,robot,1));
  assert.equal(validateMovement(uploaded,[500,300],[500,300],0).status,'VALID');
  assert.notEqual(validateMovement(uploaded,[500,300],[500,300],90,0).status,'VALID');
  assert.notEqual(validateMovement(uploaded,[500,300],[500,300],90).status,'VALID');
  const door = { ...sample, constraints: [{ id:'D2', rect:[548,220,4,120], status:'PASS',
    feature_type:'doorway', heading_deg:0, measured:100, unit:'cm' }] };
  assert.equal(validateMovement(door,[500,280],[590,280],0).status,'VALID');
  assert.equal(validateMovement(door,[500,280],[590,280],90).status,'BLOCKED');
});
test('calibration and telemetry use real scale or pixels', () => {
  assert.equal(validateMovement({...uploaded,px_per_cm:null},[200,300],[300,300],0).status,'UNKNOWN');
  const m = navigationMetrics({...uploaded,px_per_cm:2},[400,300],0,[800,300]);
  assert.equal(m.x,200); assert.equal(m.remaining,200); assert.equal(m.deviation,0);
  assert.equal(navigationMetrics({...uploaded,px_per_cm:null},[400,300],0,[800,300]).calibrated,false);
});
test('unverified connections and disconnected crossings cannot be traversed', () => {
  const unknown = {...uploaded,corridors:uploaded.corridors.map((e)=>({...e,status:'UNKNOWN',issues:['Verify slope']}))};
  assert.equal(validateMovement(unknown,[300,300],[400,300],0).status,'UNKNOWN');
  const crossing = {...uploaded,corridors:[...uploaded.corridors,{id:'cd',start:'c',end:'d',a:[500,100],b:[500,500],width_cm:300,status:'PASS'}]};
  assert.notEqual(validateMovement(crossing,[500,300],[500,400],90,90,'ab').status,'VALID');
});
test('autonomous playback uses the same swept validator', () => {
  const good = { actions:[{kind:'move',from:[110,280],to:[300,280]}] };
  const bad = { actions:[{kind:'move',from:[480,280],to:[600,280]}] };
  assert.equal(validatePlayback(sample,good).status,'VALID');
  assert.equal(validatePlayback(sample,bad).status,'BLOCKED');
});

test('accepted path and rejected attempts remain separate', () => {
  const start = { point:[0,0], angle:0, heading:0, distance:0, path:[[0,0]] };
  const moved = recordAcceptedPose(start,[3,4],45,'ab');
  const rejected = recordRejectedAttempt([], [9,9], 'BLOCKED');
  assert.deepEqual(moved.path,[[0,0],[3,4]]);
  assert.equal(moved.distance,5);
  assert.deepEqual(rejected,[{point:[9,9],status:'BLOCKED'}]);
  assert.deepEqual(start.path,[[0,0]]);
  assert.deepEqual(recordAcceptedPose(moved,[3,4],90,'ab').path,moved.path);
});

test('obstacle measurements use the oriented body and operating envelope', () => {
  const scene={...uploaded,obstacles:[[600,290,10,20]]};
  const m=obstacleMeasurements(scene,[500,300],0)[0];
  assert.equal(m.bodyCm,44);
  assert.equal(m.envelopeCm,44);
  assert.equal(m.centerCm,100);
  assert.equal(obstacleMeasurements(scene,[500,300],90)[0].bodyCm,61);
  assert.equal(footprintObstacleDistance(footprintCorners([500,300],0,robot,1),[490,290,20,20]).distance,0);
  assert.deepEqual(obstacleMeasurements({...scene,px_per_cm:null},[500,300],0),[]);
});

test('guide follows verified connections to the destination', () => {
  const edges=uploaded.corridors.map(e=>({...e,width_cm:200}));
  const scene={...uploaded,corridors:edges,edges, nodes:[{id:'a',point:[200,300],label:'Start'},{id:'b',point:[800,300],label:'Goal'}]};
  const route=navigationGuidance(scene,{point:[200,300],angle:0},'b');
  assert.equal(route.distanceCm,600);
  assert.equal(route.steps[0].label,'Goal');
  assert.equal(navigationGuidance({...scene,edges:scene.edges.map(e=>({...e,status:'UNKNOWN'}))},{point:[200,300],angle:0},'b'),null);
});
