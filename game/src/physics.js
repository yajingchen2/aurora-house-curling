// Stone physics: sliding with friction, late curl from the turn put on the
// stone, sweeping that eases both, and elastic stone-on-stone collisions.

import { HOUSE, ICE, RIBBON_KINDS, SHEET, STONE_RADIUS, clamp } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x, y,
    vx: 0, vy: 0,
    spin: 0,          // -1 (in-turn one way) .. 1 (the other), set at delivery
    angle: Math.random() * Math.PI * 2, // handle orientation, purely visual
    moving: false,
    delivered: false, // has crossed the hog line or touched another stone
    touched: false,
    removed: false,
    trail: [],        // recent positions, for the frost wake
  };
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function isInHouse(stone) {
  return Math.hypot(stone.x - HOUSE.x, stone.y - HOUSE.y) <= HOUSE.rings[0] + STONE_RADIUS;
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - HOUSE.x, stone.y - HOUSE.y);
}

// The ice environment for an end: a base condition plus aurora ribbons.
// env = { friction, curl, ribbons: [{x, y, w, angle, kind}] } where a ribbon
// is a slanted band (centre x/y, width w across the direction of travel).
export const STANDARD_ENV = { friction: 1, curl: 1, ribbons: [] };

export function ribbonAt(env, x, y) {
  if (!env || !env.ribbons) return null;
  for (const r of env.ribbons) {
    const dx = x - r.x;
    const dy = y - r.y;
    const across = dx * Math.cos(r.angle) + dy * Math.sin(r.angle);
    if (Math.abs(across) <= r.w / 2 && y > SHEET.top - 4 && y < SHEET.bottom + 4) return r;
  }
  return null;
}

// Friction/curl multipliers a stone feels at a point on the sheet.
export function iceAt(env, x, y) {
  const e = env || STANDARD_ENV;
  let friction = e.friction;
  let curl = e.curl;
  const ribbon = ribbonAt(e, x, y);
  if (ribbon) {
    const kind = RIBBON_KINDS[ribbon.kind];
    friction *= kind.friction;
    curl *= kind.curl;
  }
  return { friction, curl, ribbon };
}

// Advance every moving stone by dt seconds. `sweeping` is true while the
// delivering team's sweepers are working on `sweepTarget`.
// Returns a list of collision events {a, b, impact} for sound and sparks.
export function stepStones(stones, dt, sweeping, sweepTarget, env = STANDARD_ENV) {
  const events = [];
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  for (let s = 0; s < sub; s++) {
    for (const stone of stones) {
      if (stone.removed || !stone.moving) continue;
      integrate(stone, h, sweeping && stone === sweepTarget, env);
    }
    collide(stones, events);
  }
  for (const stone of stones) {
    if (stone.removed) continue;
    if (stone.moving && speedOf(stone) < ICE.stopSpeed) {
      stone.vx = 0; stone.vy = 0; stone.moving = false;
    }
    // Out of play: past the back line, or off either side of the sheet.
    if (stone.x - STONE_RADIUS > SHEET.right + 26 ||
        stone.y + STONE_RADIUS < SHEET.top - 6 ||
        stone.y - STONE_RADIUS > SHEET.bottom + 6) {
      stone.removed = true;
      stone.moving = false;
    }
  }
  return events;
}

function integrate(stone, h, swept, env) {
  const speed = speedOf(stone);
  if (speed === 0) return;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;

  // Curl: a turning stone drifts sideways, more as it slows down.
  const ice = iceAt(env, stone.x, stone.y);
  const slowFactor = clamp(1 - speed / 420, 0, 1);
  let curlAccel = stone.spin * (ICE.curlBase + ICE.curlLate * slowFactor * slowFactor) * ice.curl;
  if (swept) curlAccel *= ICE.sweptCurl;
  // Perpendicular to travel; spin sign picks the side.
  stone.vx += -uy * curlAccel * h;
  stone.vy += ux * curlAccel * h;

  // Friction opposes travel; sweeping polishes the ice ahead of the stone.
  const friction = ICE.friction * ice.friction * (swept ? ICE.sweptFriction : 1);
  const newSpeed = Math.max(0, speedOf(stone) - friction * h);
  const scale = speedOf(stone) > 0 ? newSpeed / speedOf(stone) : 0;
  stone.vx *= scale;
  stone.vy *= scale;

  stone.x += stone.vx * h;
  stone.y += stone.vy * h;
  stone.angle += stone.spin * h * 0.9;

  if (!stone.delivered && stone.x > 646) stone.delivered = true; // hog line
}

function collide(stones, events) {
  const live = stones.filter((s) => !s.removed);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = STONE_RADIUS * 2;
      if (d === 0 || d >= min) continue;
      const nx = dx / d;
      const ny = dy / d;
      // Separate the overlap evenly.
      const push = (min - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      // Equal-mass elastic exchange along the line of centres.
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = -(1 + ICE.restitution) / 2 * rel;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        // A struck stone picks up a whisper of turn from the hit.
        b.spin = clamp(b.spin + (a.spin - b.spin) * 0.25, -1, 1);
        a.moving = speedOf(a) >= ICE.stopSpeed;
        b.moving = true;
        a.touched = true;
        b.touched = true;
        a.delivered = true;
        b.delivered = true;
        events.push({ a, b, impact: -rel });
      }
    }
  }
}

// Simulate a delivery without touching the real stones, for the aim preview
// and the AI's judgement. Returns the path points and where it would stop.
export function predictPath(stones, startX, startY, angle, speed, spin, swept = false, env = STANDARD_ENV) {
  const ghost = makeStone(-1, startX, startY);
  ghost.vx = Math.cos(angle) * speed;
  ghost.vy = Math.sin(angle) * speed;
  ghost.spin = spin;
  ghost.moving = true;
  const others = stones
    .filter((s) => !s.removed)
    .map((s) => ({ ...s, vx: 0, vy: 0, moving: false, trail: [] }));
  const world = [ghost, ...others];
  const points = [{ x: startX, y: startY }];
  let hit = null;
  let hitPoint = null;
  for (let t = 0; t < 14 && ghost.moving && !ghost.removed; t += 1 / 60) {
    const events = stepStones(world, 1 / 60, swept, ghost, env);
    if (!hit && events.length) { hit = events[0]; hitPoint = { x: (hit.a.x + hit.b.x) / 2, y: (hit.a.y + hit.b.y) / 2 }; }
    if (points.length === 0 || Math.hypot(ghost.x - points[points.length - 1].x, ghost.y - points[points.length - 1].y) > 26) {
      points.push({ x: ghost.x, y: ghost.y });
    }
  }
  return {
    points,
    stop: { x: ghost.x, y: ghost.y },
    hit,
    hitPoint,
    removed: ghost.removed,
    // Where every stone would end up, so the HUD can preview the counting.
    finalStones: world.map((s) => ({ team: s.team, x: s.x, y: s.y, removed: s.removed })),
  };
}

// Speed needed to slide `distance` px and arrive with `arrivalSpeed` left.
export function speedForDistance(distance, arrivalSpeed = 0, frictionMul = 1) {
  return Math.sqrt(Math.max(0, 2 * ICE.friction * frictionMul * distance + arrivalSpeed * arrivalSpeed));
}

// Rough sideways drift a turning stone accumulates over a full draw, used
// to aim off for the curl.
export function expectedCurlDrift(spin, distance, curlMul = 1) {
  const t = clamp(distance / 740, 0, 1.15);
  return spin * 58 * t * t * curlMul;
}
