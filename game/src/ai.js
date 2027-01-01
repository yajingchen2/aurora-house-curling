// The Glacier skip: reads the house, calls a shot (draw, guard, raise or
import { HACK, HOUSE, STONE_RADIUS, clamp } from './config.js?v=20270102-fp2';
import { distanceToButton, expectedCurlDrift, isInHouse, predictPath, speedForDistance, speedOf } from './physics.js?v=20270102-fp2';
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
// stonesLeft counts this delivery; hammerTeam throws the last stone.
// style = { guard, takeout } tendencies of the skip calling the shot:
// so on (see tour.js). Defaults keep the original club behaviour.
export function chooseShot(stones, team, stonesLeft, hammerTeam, rng, style = { guard: 0.55, takeout: 0.72 }) {
  const counting = countingStones(stones);
  const mine = stones.filter((s) => !s.removed && s.team === team);
  const theirs = stones.filter((s) => !s.removed && s.team !== team);
  const guards = theirs.filter((s) => s.x < HOUSE.x - HOUSE.rings[0] && Math.abs(s.y - HOUSE.y) < 120);
  const lastStone = stonesLeft === 1;
  const haveHammer = hammerTeam === team;
  if (counting.team !== -1 && counting.team !== team && counting.shot) {
    const target = counting.shot;
    const blocked = guards.some((g) => Math.abs(g.y - target.y) < STONE_RADIUS * 1.6 && g.x < target.x - 40);
    if (!blocked && (lastStone || rng() < style.takeout)) {
      return { kind: 'takeout', x: target.x, y: target.y, arrival: style.takeout > 0.85 ? 185 : 150, label: 'TAKEOUT' };
    }
    const side = target.y <= HOUSE.y ? 1 : -1;
    return {
      kind: 'draw',
      x: HOUSE.x + 18,
      y: HOUSE.y + side * 52,
      arrival: 0,
      label: 'DRAW',
    };
  }
  if (counting.team === team && counting.count >= 1 && !lastStone) {
    if (rng() < style.guard) {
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
  if (!mine.length && !theirs.length && haveHammer && !lastStone) {
    return { kind: 'guard', x: HOUSE.x - HOUSE.rings[0] - 120, y: HOUSE.y + (rng() < 0.5 ? -64 : 64), arrival: 0, label: 'GUARD' };
  }
  const spot = lastStone
    ? { x: HOUSE.x, y: HOUSE.y }
    : { x: HOUSE.x - 44 + rng() * 60, y: HOUSE.y + (rng() - 0.5) * 110 };
  return { kind: 'draw', x: spot.x, y: spot.y, arrival: 0, label: 'DRAW' };
}
export function planDelivery(shot, difficulty, rng, env = { friction: 1, curl: 1 }, stones = []) {
  const spin = shot.y >= HOUSE.y ? -0.85 : 0.85; // curl back toward the middle
  const distance = Math.hypot(shot.x - HACK.x, shot.y - HACK.y);
  const drift = expectedCurlDrift(spin, distance, env.curl);
  const aimX = shot.x;
  const aimY = shot.y - drift + (rng() - 0.5) * 2 * difficulty.aiAimError;
  const angle = Math.atan2(aimY - HACK.y, aimX - HACK.x);
  let speed = speedForDistance(distance, shot.arrival, env.friction);
  // Calibrate against the real sheet — ribbons, storm and venue included —
  // by simulating the delivery unswept and correcting the weight, the way
  // a skip reads the ice from the stones already thrown. Aim/weight error
  // is applied afterwards, so a club skip still misses sometimes.
  for (let i = 0; i < 3; i++) {
    const sim = predictPath(stones, HACK.x, HACK.y, angle, speed, spin, false, env);
    if (shot.arrival > 0 && sim.hit) {
      speed += (shot.arrival - sim.hit.impact) * 0.9;
    } else {
      const travelled = (sim.stop.x - HACK.x) * Math.cos(angle)
        + (sim.stop.y - HACK.y) * Math.sin(angle);
      if (travelled < 60) break;
      speed *= clamp(Math.sqrt(distance / travelled), 0.82, 1.22);
    }
    speed = clamp(speed, 150, 565);
  }
  speed *= (1 + (rng() - 0.5) * 2 * difficulty.aiWeightError);
  return {
    angle,
    speed: clamp(speed, 150, 565),
    spin,
    broom: { x: aimX, y: aimY },
    label: shot.label,
    kind: shot.kind,
  };
}

// Sweeping is a trim, not a launch: brooms go down only when the unswept
// projection says the stone will finish short of the called spot (or wide
// of the line), and come up again the moment it is back on weight. No
// early/latched sweeping — that carried every draw through the house.
export function shouldSweep(stones, stone, plan, env, skill, rng) {
  if (!plan || speedOf(stone) < 35 || stone.x > HOUSE.x + 40) return false;
  const predicted = predictPath(stones.filter((s) => s !== stone),
    stone.x, stone.y, Math.atan2(stone.vy, stone.vx), speedOf(stone),
    stone.spin, false, env);
  const short = predicted.stop.x < plan.broom.x - 20;
  const wide = Math.abs(predicted.stop.y - plan.broom.y) > 58 && stone.x < HOUSE.x - 80;
  return (short || wide) && rng() < 0.35 + skill * 0.65;
}
