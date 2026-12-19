import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayback, initialPlaybackState, playbackAt, playbackReducer } from './simulationPlayback.js';

const plan = {
  map: { nodes: { E: [0, 0] } },
  actions: [
    { kind: 'move', from: [0, 0], to: [100, 0] },
    { kind: 'blocked', at: [100, 0], reason: 'Door width' },
    { kind: 'search', at: [100, 0] },
    { kind: 'reroute', at: [100, 0] },
    { kind: 'move', from: [100, 0], to: [100, 100] },
    { kind: 'arrived', at: [100, 100] },
  ],
};

test('pause, resume, restart and arrival preserve deterministic position', () => {
  const playback = createPlayback(plan);
  let state = playbackReducer(initialPlaybackState, { type: 'toggle', playback });
  state = playbackReducer(state, { type: 'tick', playback, delta: 3, speed: 1 });
  const pose = playbackAt(playback, state.time);
  state = playbackReducer(state, { type: 'toggle', playback });
  assert.deepEqual(playbackReducer(state, { type: 'tick', playback, delta: 5, speed: 1 }), state);
  assert.deepEqual(playbackAt(playback, state.time).at, pose.at);
  state = playbackReducer(state, { type: 'toggle', playback });
  state = playbackReducer(state, { type: 'tick', playback, delta: 100, speed: 4 });
  assert.equal(state.playing, false);
  assert.equal(playbackAt(playback, state.time).phase.kind, 'arrived');
  assert.deepEqual(playbackAt(playback, state.time).at, [100, 100]);
  assert.deepEqual(playbackReducer(state, { type: 'reset' }), initialPlaybackState);
});

test('turns and step forward follow actual phases and events', () => {
  const playback = createPlayback(plan);
  assert.ok(playback.phases.some((p) => p.kind === 'turn'));
  let state = initialPlaybackState;
  for (let i = 0; i < 20 && state.time < playback.duration; i++) {
    state = playbackReducer(state, { type: 'step', playback });
    assert.equal(state.playing, false);
  }
  assert.equal(state.time, playback.duration);
  assert.ok(playbackAt(playback, state.time).events.some((e) => e.kind === 'blocked'));
});
