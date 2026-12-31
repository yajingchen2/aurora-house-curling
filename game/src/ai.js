// The Glacier skip: reads the house, calls a shot (draw, guard, raise or
// takeout), and delivers it with human-sized errors set by the difficulty.

import { HACK, HOUSE, STONE_RADIUS, clamp } from './config.js';
import { distanceToButton, expectedCurlDrift, isInHouse, speedForDistance } from './physics.js';

// Stones of each team currently counting, best first.
export function countingStones(stones) {
  const inHouse = stones.filter((s) => !s.removed && isInHouse(s));
  if (!inHouse.length) return { team: -1, count: 0, shot: null };
  const sorted = [...inHouse].sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const team = sorted[0].team;
  let count = 0;
  for (const s of sorted) {
    if (s.team !== team) break;
    count++;
  }
  return { team, count, shot: sorted[0] };
}

// Choose a target point and arrival pace for the AI's next stone.
// stonesLeft counts this delivery; hammerTeam throws the last stone.
export function chooseShot(stones, team, stonesLeft, hammerTeam, rng) {
  const counting = countingStones(stones);
  const mine = stones.filter((s) => !s.removed && s.team === team);
  const theirs = stones.filter((s) => !s.removed && s.team !== team);
  const guards = theirs.filter((s) => s.x < HOUSE.x - HOUSE.rings[0] && Math.abs(s.y - HOUSE.y) < 120);
  const lastStone = stonesLeft === 1;
  const haveHammer = hammerTeam === team;

  // Lying shot against us: take it out if it is reachable, else draw around.
  if (counting.team !== -1 && counting.team !== team && counting.shot) {
    const target = counting.shot;
    const blocked = guards.some((g) => Math.abs(g.y - target.y) < STONE_RADIUS * 1.6 && g.x < target.x - 40);
    if (!blocked && (lastStone || rng() < 0.72)) {
      return { kind: 'takeout', x: target.x, y: target.y, arrival: 150, label: 'TAKEOUT' };
    }
    // Draw to the other side of the button, using their stone as cover.
    const side = target.y <= HOUSE.y ? 1 : -1;
    return {
      kind: 'draw',
      x: HOUSE.x + 18,
      y: HOUSE.y + side * 52,
      arrival: 0,
      label: 'DRAW',
    };
  }

  // We are counting: protect it with a guard, or add another counter.
  if (counting.team === team && counting.count >= 1 && !lastStone) {
    if (rng() < 0.55) {
      const shot = counting.shot;
      return {
        kind: 'guard',
        x: HOUSE.x - HOUSE.rings[0] - 88,
        y: shot.y + (rng() - 0.5) * 30,
        arrival: 0,
        label: 'GUARD',
      };
    }
    return { kind: 'draw', x: HOUSE.x - 30, y: HOUSE.y + (rng() - 0.5) * 90, arrival: 0, label: 'DRAW' };
  }

  // Empty house or a blank end brewing: with hammer, keep it clean early;
  // without, get one in the rings and make them chase.
  if (!mine.length && !theirs.length && haveHammer && !lastStone) {
    return { kind: 'guard', x: HOUSE.x - HOUSE.rings[0] - 120, y: HOUSE.y + (rng() < 0.5 ? -64 : 64), arrival: 0, label: 'GUARD' };
  }
  const spot = lastStone
    ? { x: HOUSE.x, y: HOUSE.y }
    : { x: HOUSE.x - 44 + rng() * 60, y: HOUSE.y + (rng() - 0.5) * 110 };
  return { kind: 'draw', x: spot.x, y: spot.y, arrival: 0, label: 'DRAW' };
}

// Turn a called shot into a delivery: aim point (the broom), release speed
// and turn, with the difficulty's errors folded in.
export function planDelivery(shot, difficulty, rng, env = { friction: 1, curl: 1 }) {
  const spin = shot.y >= HOUSE.y ? -0.85 : 0.85; // curl back toward the middle
  const distance = Math.hypot(shot.x - HACK.x, shot.y - HACK.y);
  const drift = expectedCurlDrift(spin, distance, env.curl);
  const aimX = shot.x;
  const aimY = shot.y - drift + (rng() - 0.5) * 2 * difficulty.aiAimError;
  const angle = Math.atan2(aimY - HACK.y, aimX - HACK.x);
  const speed = speedForDistance(distance, shot.arrival, env.friction) *
    (1 + (rng() - 0.5) * 2 * difficulty.aiWeightError);
  return {
    angle,
    speed: clamp(speed, 150, 565),
    spin,
    broom: { x: aimX, y: aimY },
    label: shot.label,
    kind: shot.kind,
  };
}
