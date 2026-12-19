// Playback uses only the actions returned by the route planner.
const angle = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
const turn = (a, b) => ((b - a + 540) % 360) - 180;

export function createPlayback(plan) {
  const phases = [];
  let time = 0;
  let heading = 0;
  let position = plan.map.nodes.E;
  const add = (kind, duration, data = {}) => {
    phases.push({ kind, start: time, end: time + duration, ...data });
    time += duration;
  };
  add('scan', 1.6, { message: 'Map-based environment analysis started.', at: position });
  add('plan', 0.8, { message: 'Primary route evaluated against mapped constraints.', at: position });
  for (const action of plan.actions) {
    if (action.kind === 'move') {
      const a = action.from, b = action.to;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!length) continue;
      const next = angle(a, b), delta = turn(heading, next);
      if (Math.abs(delta) > 0.1) add('turn', Math.abs(delta) / 120, { at: a, heading, delta });
      add('move', length / 105, { from: a, to: b, heading: next, message: action.message || 'Robot moving along the mapped route.' });
      heading = next;
      position = b;
      const junction = ['J', 'K', 'L', 'S', 'T'].find((n) => {
        const p = plan.map.nodes[n];
        return p && p[0] === b[0] && p[1] === b[1];
      });
      if (junction) add('junction', 0.35, { at: b, message: `Stopped at junction ${junction} to align with the next segment.` });
    } else {
      const messages = {
        blocked: `${action.status === 'UNKNOWN' ? 'UNKNOWN' : 'BLOCKED'} — ${action.code || 'Route'}. ${action.reason || ''}`,
        search: 'Searching connected, verified edges with Dijkstra.',
        reroute: 'Verified alternate selected. Returning to the junction.',
        arrived: 'Destination reached.',
        no_route: 'No verified feasible route. Simulation stopped.',
      };
      add(action.kind, action.kind === 'blocked' ? 1.5 : action.kind === 'search' || action.kind === 'reroute' ? 1 : 0,
        { at: action.at || position, message: messages[action.kind] });
    }
  }
  return { phases, duration: time };
}

export function playbackAt(playback, seconds) {
  const { phases, duration } = playback;
  const time = Math.max(0, Math.min(duration, seconds));
  const index = phases.findIndex((p) => time < p.end);
  const i = index < 0 ? phases.length - 1 : index;
  const phase = phases[i];
  if (!phase) return null;
  const t = phase.end > phase.start ? Math.min(1, (time - phase.start) / (phase.end - phase.start)) : 1;
  const at = phase.kind === 'move'
    ? phase.from.map((v, n) => v + (phase.to[n] - v) * t) : phase.at;
  const heading = phase.kind === 'turn' ? phase.heading + phase.delta * t : phase.heading;
  // Retain the previous heading during stops.
  const previous = phases.slice(0, i).reverse().find((p) => p.heading !== undefined);
  return { phase, index: i, at, heading: heading ?? previous?.heading ?? 0,
    events: phases.slice(0, i + 1).filter((p) => p.message), finished: time >= duration };
}

export function nextPlaybackStep(playback, seconds) {
  return playback.phases.find((p) => p.end > seconds + 0.001)?.end ?? playback.duration;
}

export const initialPlaybackState = { time: 0, playing: false };

export function playbackReducer(state, action) {
  switch (action.type) {
    case 'reset': return initialPlaybackState;
    case 'toggle':
      return { time: state.time >= action.playback.duration ? 0 : state.time, playing: !state.playing };
    case 'tick': {
      if (!state.playing) return state;
      const time = Math.min(action.playback.duration, state.time + Math.max(0, action.delta) * action.speed);
      return { time, playing: time < action.playback.duration };
    }
    case 'step': return { time: nextPlaybackStep(action.playback, state.time), playing: false };
    default: return state;
  }
}
