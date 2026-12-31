// Aurora House Curling — match flow and input.
// Three modes share one sheet: Match (Ember vs Sigrid Frost's Glacier AI),
// Challenge (six preset shot puzzles, star-graded) and 2P local hot-seat.
// Every end the northern ice changes: a rolled ice condition plus 1–2
// aurora ribbons — visible bands that really change friction and curl for
// any stone crossing them. The aim preview simulates the same ice.
// A coin toss decides the hammer at match start (the hammer throws last,
// so the other side opens), and every restart re-rolls the ice, the toss
// and the challenge layout — fresh ice, never the same sheet twice.

import {
  DIFFICULTIES, HACK, HOUSE, ICE, ICE_CONDITIONS, RIBBON_KINDS, RIVAL, SHEET,
  STONES_PER_TEAM, TEAMS, VIEW, WEIGHT_CALLS, clamp, makeRng,
} from './config.js';
import { makeStone, predictPath, speedOf, stepStones } from './physics.js';
import { chooseShot, countingStones, planDelivery } from './ai.js';
import { CHALLENGES, challengeById, rollChallengeLayout } from './challenges.js';
import { Renderer } from './render.js';
import { RinkAudio } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const renderer = new Renderer(canvas);
const audio = new RinkAudio();
const statusLine = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shotScene = params.get('shot');
// Without ?seed= every restart draws a fresh random seed, so the ice, the
// aurora ribbons, the coin toss and the AI's choices all change. With
// ?seed= the sequence is deterministic (seed + restart serial), so staged
// scenes and bug reports stay reproducible while restarts still vary.
const seedParam = params.get('seed');
const hasSeed = seedParam !== null && seedParam !== '';
const seed = Number(seedParam || 7);
const freshSeed = () => (Math.floor(Math.random() * 4294967296) >>> 0) || 1;

// ---- career record, kept locally; every access is failure-tolerant --------
const CAREER_KEY = 'aurora-house-career-v1';
function loadCareer() {
  const blank = { matches: 0, wins: 0, losses: 0, draws: 0, stars: {}, takeouts: 0 };
  try {
    const raw = window.localStorage.getItem(CAREER_KEY);
    if (!raw) return blank;
    return { ...blank, ...JSON.parse(raw) };
  } catch {
    return blank;
  }
}
function saveCareer(career) {
  try {
    window.localStorage.setItem(CAREER_KEY, JSON.stringify(career));
  } catch { /* private mode / file:// — career simply does not persist */ }
}

class Game {
  constructor() {
    this.restartSerial = 0;
    this.rng = makeRng(hasSeed ? seed * 1000 + 17 : freshSeed());
    this.phase = 'title';
    this.time = 0;
    this.mode = 'match';
    this.menuMode = 'match';
    this.endsTotal = 4;
    this.difficultyKey = 'club';
    this.selectedChallenge = CHALLENGES[0].id;
    this.challenge = null;
    this.career = loadCareer();
    this.muted = false;
    this.paused = false;
    this.showHelp = false;
    this.hoverId = null;
    this.mouse = { x: HOUSE.x, y: HOUSE.y, down: false };
    this.spaceDown = false;
    this.camera = { scale: 1, x: 548, y: SHEET.centerY };
    this.resetMatch();
    this.rollIce();
    if (shotScene) this.stageShot(shotScene);
  }

  isHuman(team) {
    return this.mode !== 'match' || team === 0;
  }

  teamNames() {
    if (this.mode === '2p') return ['EMBER · P1', 'GLACIER · P2'];
    return [TEAMS[0].name, TEAMS[1].name];
  }

  // Title-case name for banners: "Ember", or "Ember · P1" in 2P.
  displayName(team) {
    if (this.mode === '2p') return ['Ember · P1', 'Glacier · P2'][team];
    return ['Ember', 'Glacier'][team];
  }

  // Re-seed before every fresh start so a restart is never a replay of the
  // same sheet: new ice, new ribbons, new coin toss, new AI choices.
  reseed() {
    this.restartSerial++;
    this.rng = hasSeed
      ? makeRng(seed * 1000 + 17 + this.restartSerial * 7919)
      : makeRng(freshSeed());
  }

  resetMatch() {
    this.end = 1;
    this.scores = [];
    this.totals = [0, 0];
    this.hammer = 0;
    this.stones = [];
    this.thrown = [0, 0];
    this.turnTeam = 1;
    this.coinToss = null;
    this.trails = [];
    this.sparks = [];
    this.particles = [];
    this.impacts = [];
    this.shakeAmp = 0;
    this.banner = null;
    this.sliding = null;
    this.endResult = null;
    this.careerRecorded = false;
    this.lastReplay = null;
    this.replay = null;
    this.recording = null;
    this.rivalLine = '';
    this.aim = { broom: { x: HOUSE.x, y: HOUSE.y }, spin: 0.85, call: 'draw', charge: 0, charging: false, predicted: null };
    this.aiBroom = null;
    this.aiTimer = 0;
    this.aiPlan = null;
    this.settleTimer = 0;
    this.instruction = 'Welcome to Aurora House.';
  }

  // ---- living ice ---------------------------------------------------------
  rollIce() {
    const r = this.rng;
    const condition = ICE_CONDITIONS[Math.floor(r() * ICE_CONDITIONS.length)];
    const count = r() < 0.42 ? 1 : 2;
    const kinds = r() < 0.5 ? ['cold', 'warm'] : ['warm', 'cold'];
    const ribbons = [];
    for (let i = 0; i < count; i++) {
      ribbons.push({
        kind: kinds[i],
        x: count === 1 ? 470 + r() * 220 : (i === 0 ? 400 + r() * 110 : 620 + r() * 120),
        y: SHEET.centerY,
        w: 68 + r() * 40,
        angle: (r() - 0.5) * 0.55,
      });
    }
    this.setIce(condition, ribbons);
  }

  setIce(condition, ribbons) {
    this.ice = {
      condition,
      ribbons,
      env: { friction: condition.friction, curl: condition.curl, ribbons },
    };
  }

  iceSummary() {
    const names = this.ice.ribbons.map((r) => RIBBON_KINDS[r.kind].label).join(' + ');
    return `${this.ice.condition.label}${names ? ` · ${names}` : ''}`;
  }

  // ---- starting games -------------------------------------------------------
  toTitle() {
    this.phase = 'title';
    this.challenge = null;
    this.replay = null;
    this.paused = false;
    this.resetMatch();
    this.rollIce();
    this.instruction = 'Welcome to Aurora House.';
  }

  startSelected() {
    this.mode = this.menuMode;
    if (this.mode === 'challenge') this.startChallenge(this.selectedChallenge);
    else this.startMatch();
  }

  startMatch() {
    const ends = this.endsTotal;
    const difficulty = this.difficultyKey;
    const mode = this.mode === 'challenge' ? 'match' : this.mode;
    this.reseed();
    this.resetMatch();
    this.endsTotal = ends;
    this.difficultyKey = difficulty;
    this.mode = mode;
    this.challenge = null;
    // Coin toss for the hammer: the winner throws the last stone of each
    // end, so the other side throws first. It is a fair 50/50 every match
    // (and every restart) — never fixed to one side.
    this.hammer = this.rng() < 0.5 ? 0 : 1;
    this.coinToss = { hammer: this.hammer, first: 1 - this.hammer };
    this.startEnd();
  }

  startEnd() {
    this.stones = [];
    this.thrown = [0, 0];
    this.trails = [];
    this.sparks = [];
    this.impacts = [];
    this.shakeAmp = 0;
    this.sliding = null;
    this.lastReplay = null;
    this.rollIce();
    this.rivalLine = this.mode === 'match'
      ? RIVAL.lines.start[(this.end - 1) % RIVAL.lines.start.length]
      : '';
    if (this.end === 1 && this.coinToss) {
      const sub = `${this.displayName(this.hammer)} wins hammer — ${this.displayName(1 - this.hammer)} throws first`;
      this.showBanner('COIN TOSS', sub, this.hammer);
      this.banner.life = 3.6;
      announce(`Coin toss: ${sub}. ${this.iceSummary()}.`);
    } else {
      this.showBanner(`END ${this.end}`,
        `${this.iceSummary()} — ${this.displayName(this.hammer)} has the hammer`, this.hammer);
    }
    this.nextTurn();
  }

  startChallenge(id) {
    const def = challengeById(id);
    this.mode = 'challenge';
    this.menuMode = 'challenge';
    this.selectedChallenge = def.id;
    this.reseed();
    this.resetMatch();
    this.challenge = { def, shotsUsed: 0, result: null, mine: [] };
    // Fresh layout on every attempt: preset stones jitter a few pixels and
    // the ice/ribbons re-roll, so a retry is a new read, not a memorised
    // throw. (Draw to the Button has no preset stones — there the fresh
    // ice and ribbons are the change.)
    const layout = rollChallengeLayout(def, this.rng);
    this.stones = layout.offsets.map(([team, dx, dy]) => {
      const s = placed(team, HOUSE.x + dx, HOUSE.y + dy);
      if (team === 1 && ['takeout-shot', 'double-takeout', 'freeze'].includes(def.id)) {
        s.challengeTarget = true;
      }
      return s;
    });
    this.thrown = [0, 0];
    this.hammer = 1;
    this.setIce(layout.condition, layout.ribbons);
    this.turnTeam = 0;
    this.aim.call = def.call;
    this.beginAim();
    this.showBanner(def.name.toUpperCase(), def.goal, 0);
    this.banner.life = 3.2;
  }

  beginAim() {
    this.phase = 'aim';
    this.aim.charge = 0;
    this.aim.charging = false;
    this.aim.broom = { x: HOUSE.x - 10, y: HOUSE.y };
    if (this.mode === 'challenge') {
      const { def, shotsUsed } = this.challenge;
      this.instruction = `${def.goal}  (stone ${shotsUsed + 1} of ${def.shots})`;
    } else if (this.mode === '2p') {
      this.instruction = `${this.teamNames()[this.turnTeam]} to throw — place the broom, hold and release.`;
    } else {
      this.instruction = 'Place the broom, then hold and release to deliver.';
    }
    this.updatePrediction();
  }

  nextTurn() {
    const thrownTotal = this.thrown[0] + this.thrown[1];
    if (thrownTotal >= STONES_PER_TEAM * 2) return this.scoreEnd();
    const first = 1 - this.hammer;
    this.turnTeam = thrownTotal % 2 === 0 ? first : this.hammer;
    if (this.isHuman(this.turnTeam)) {
      this.beginAim();
    } else {
      const difficulty = DIFFICULTIES[this.difficultyKey];
      const stonesLeft = STONES_PER_TEAM - this.thrown[1];
      const shot = chooseShot(this.stones, 1, stonesLeft, this.hammer, this.rng);
      this.aiPlan = planDelivery(shot, difficulty, this.rng, this.ice.env);
      this.aiBroom = this.aiPlan.broom;
      this.aiTimer = 1.5;
      this.phase = 'aiAim';
      this.instruction = `Sigrid Frost calls ${this.aiPlan.label.toLowerCase()}…`;
    }
  }

  suggestion() {
    if (this.mode === 'challenge' && this.challenge) {
      return { call: this.challenge.def.call, text: this.challenge.def.hint };
    }
    if (this.phase !== 'aim' && this.phase !== 'charge') return null;
    const stonesLeft = STONES_PER_TEAM - this.thrown[this.turnTeam];
    const shot = chooseShot(this.stones, this.turnTeam, stonesLeft, this.hammer,
      makeRng(991 + this.stones.length * 37 + this.end * 131));
    const why = {
      takeout: 'their shot stone is open — remove it',
      guard: 'protect the counting stone',
      draw: 'draw into the rings and count',
      raise: 'tap a stone deeper',
    }[shot.kind] || 'play the percentages';
    return { call: shot.kind, text: `${shot.label} — ${why}` };
  }

  deliver(team, angle, speed, spin) {
    const stone = makeStone(team, HACK.x, HACK.y);
    stone.vx = Math.cos(angle) * speed;
    stone.vy = Math.sin(angle) * speed;
    stone.spin = spin;
    stone.moving = true;
    stone.angle = angle;
    this.stones.push(stone);
    this.thrown[team]++;
    if (this.mode === 'challenge' && team === 0) this.challenge.mine.push(stone);
    this.sliding = { stone, team, sweeping: false, trailClock: 0, aiSweepClock: 0, chipClock: 0 };
    this.phase = 'sliding';
    this.settleTimer = 0;
    this.recording = { team, clock: 0, frames: [this.snapshot(0, false)] };
    this.instruction = this.isHuman(team)
      ? 'Hold mouse or SPACE to sweep — carry it farther, hold the line.'
      : 'Glacier stone running…';
    audio.ensure();
    audio.release();
  }

  snapshot(t, sweeping) {
    return {
      t,
      sweeping,
      stones: this.stones.map((s) => ({
        team: s.team, x: s.x, y: s.y, angle: s.angle, removed: s.removed,
        moving: s.moving, vx: s.vx, vy: s.vy,
      })),
      slidingIndex: this.sliding ? this.stones.indexOf(this.sliding.stone) : -1,
    };
  }

  deliverPlayer() {
    const { broom, spin, charge } = this.aim;
    const angle = Math.atan2(broom.y - HACK.y, broom.x - HACK.x);
    const speed = ICE.minDelivery + charge * (ICE.maxDelivery - ICE.minDelivery);
    this.aim.charging = false;
    this.deliver(this.turnTeam, angle, speed, spin);
  }

  updatePrediction() {
    const call = WEIGHT_CALLS.find((c) => c.id === this.aim.call);
    const weight = this.aim.charging ? this.aim.charge : call.at;
    const speed = ICE.minDelivery + weight * (ICE.maxDelivery - ICE.minDelivery);
    const angle = Math.atan2(this.aim.broom.y - HACK.y, this.aim.broom.x - HACK.x);
    this.aim.predicted = predictPath(this.stones, HACK.x, HACK.y, angle, speed,
      this.aim.spin, false, this.ice.env);
    const finals = this.aim.predicted.finalStones.map((s, i) => ({
      ...s, team: i === 0 ? this.turnTeam : s.team,
    }));
    this.predictedCounting = countingStones(finals);
  }

  finishStone() {
    const { stone, team } = this.sliding;
    audio.hush();
    this.sliding = null;
    if (this.recording) {
      this.recording.frames.push(this.snapshot(this.recording.clock, false));
      this.lastReplay = this.recording;
      this.recording = null;
    }
    if (!stone.removed && !stone.delivered) {
      stone.removed = true;
      this.showBanner('HOGGED', 'The stone never crossed the hog line — removed.', team);
    } else {
      const counting = countingStones(this.stones);
      if (counting.team !== -1 && this.mode !== 'challenge') {
        this.instruction = `${TEAMS[counting.team].name} counting ${counting.count}.`;
      }
    }
    if (this.mode === 'challenge') return this.finishChallengeStone();
    this.nextTurn();
  }

  finishChallengeStone() {
    const ch = this.challenge;
    ch.shotsUsed++;
    if (ch.shotsUsed < ch.def.shots) {
      this.turnTeam = 0;
      this.beginAim();
      return;
    }
    const result = ch.def.evaluate(this.stones, ch.mine);
    ch.result = result;
    this.phase = 'challengeResult';
    const prev = this.career.stars[ch.def.id] || 0;
    if (result.stars > prev) {
      this.career.stars[ch.def.id] = result.stars;
      saveCareer(this.career);
    }
    if (result.success) this.celebrate(HOUSE.x, HOUSE.y, 0);
    audio.chime(result.success);
    this.instruction = result.detail;
    announce(`${ch.def.name}: ${result.success ? `complete, ${result.stars} stars` : 'not this time'}. ${result.detail}`);
  }

  scoreEnd() {
    const counting = countingStones(this.stones);
    const row = [0, 0];
    if (counting.team !== -1) row[counting.team] = counting.count;
    this.scores[this.end - 1] = row;
    this.totals[0] += row[0];
    this.totals[1] += row[1];
    const note = counting.team === -1
      ? 'No stones in the house. The hammer stays put.'
      : counting.count >= 3
        ? 'A big end — the house was read beautifully.'
        : counting.team === 0
          ? 'Ember steals the end. The crowd approves.'
          : 'Glacier edges it. Answer back next end.';
    this.endResult = { end: this.end, team: counting.team, count: counting.count, note };
    if (counting.team !== -1) this.hammer = 1 - counting.team;
    this.phase = 'endSummary';
    this.instruction = 'End complete.';
    if (this.mode === 'match') {
      const lines = counting.team === -1 ? RIVAL.lines.blank
        : counting.team === 1 ? RIVAL.lines.glacierScores : RIVAL.lines.emberScores;
      this.rivalLine = lines[(this.end - 1) % lines.length];
    }
    if (counting.team !== -1) this.celebrate(HOUSE.x, HOUSE.y, counting.team);
    audio.chime(counting.team === 0);
    announce(`End ${this.end}: ${counting.team === -1 ? 'blank' : `${TEAMS[counting.team].name} scores ${counting.count}`}. Ember ${this.totals[0]}, Glacier ${this.totals[1]}.`);
  }

  advanceFromSummary() {
    if (this.end >= this.endsTotal) {
      if (this.totals[0] === this.totals[1]) {
        this.endsTotal++;
        this.end++;
        this.startEnd();
      } else {
        this.phase = 'matchSummary';
        this.instruction = 'Match complete.';
        this.recordCareer();
        const winner = this.totals[0] > this.totals[1] ? 0 : 1;
        this.celebrate(HOUSE.x, HOUSE.y, winner);
      }
    } else {
      this.end++;
      this.startEnd();
    }
  }

  recordCareer() {
    if (this.careerRecorded || this.mode !== 'match') return;
    this.careerRecorded = true;
    this.career.matches++;
    if (this.totals[0] > this.totals[1]) this.career.wins++;
    else if (this.totals[0] < this.totals[1]) this.career.losses++;
    else this.career.draws++;
    saveCareer(this.career);
  }

  showBanner(title, sub, team) {
    this.banner = { title, sub, team, life: 2.6 };
  }

  celebrate(x, y, team) {
    const colours = team === 0
      ? ['#ffb454', '#e5484d', '#ffe1a0', '#64e0b2']
      : ['#7fe3f0', '#1f9db4', '#bfefff', '#be78ff'];
    for (let i = 0; i < 90; i++) {
      const a = this.rng() * Math.PI * 2;
      const v = 40 + this.rng() * 190;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
        life: 1.4 + this.rng() * 1.4, maxLife: 2.8,
        colour: colours[i % colours.length],
        size: 2.6 + this.rng() * 4.2, gravity: 130,
      });
    }
  }

  // Granite on granite, scaled by closing speed: a light tap is a small
  // kiss of sparks, a firm takeout throws a shockwave ring, a contact
  // flash, a spray of ice chips and a short camera shudder. Both stones
  // flash and pop elastically so the eye catches who hit whom.
  registerImpact(e, team) {
    const strength = clamp(e.impact / 280, 0, 1);
    const x = (e.a.x + e.b.x) / 2;
    const y = (e.a.y + e.b.y) / 2;
    this.impacts.push({
      x, y, age: 0, life: 0.5 + 0.4 * strength, strength,
      colour: TEAMS[team].accent,
    });
    if (this.impacts.length > 6) this.impacts.splice(0, this.impacts.length - 6);
    for (const s of [e.a, e.b]) {
      s.flash = Math.max(s.flash || 0, 0.3 + 0.7 * strength);
      s.pop = Math.max(s.pop || 0, strength);
      s.popAge = 0;
    }
    // Heavy hits shudder the camera a few pixels; light taps barely stir it.
    this.shakeAmp = Math.max(this.shakeAmp, Math.pow(strength, 1.5) * 7);
    const sparks = Math.round(7 + strength * 48);
    for (let i = 0; i < sparks; i++) {
      const a = this.rng() * Math.PI * 2;
      const v = 35 + this.rng() * (70 + e.impact * 1.15);
      this.sparks.push({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.45 + this.rng() * (0.4 + 0.5 * strength),
        colour: i % 4 === 0 ? '#ffd97a' : i % 4 === 1 ? TEAMS[team].accent : '#ffffff',
        size: 1.5 + this.rng() * (1.6 + 1.8 * strength),
      });
    }
    if (this.sparks.length > 280) this.sparks.splice(0, this.sparks.length - 280);
    const chips = Math.round(strength * 16);
    for (let i = 0; i < chips; i++) {
      const a = this.rng() * Math.PI * 2;
      const v = 30 + this.rng() * (50 + e.impact * 0.55);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
        life: 0.5 + this.rng() * 0.6, maxLife: 1.1,
        colour: i % 3 ? '#eaf7ff' : '#bfe6f5',
        size: 2 + this.rng() * 3, gravity: 170,
      });
    }
    if (this.particles.length > 340) this.particles.splice(0, this.particles.length - 340);
  }

  // ---- replay ---------------------------------------------------------------
  startReplay() {
    if (!this.lastReplay || this.phase === 'sliding' || this.phase === 'replay') return;
    const frames = this.lastReplay.frames;
    this.replay = {
      frames,
      team: this.lastReplay.team,
      time: 0,
      duration: Math.max(0.1, frames[frames.length - 1].t),
      returnPhase: this.phase,
    };
    this.phase = 'replay';
    this.instruction = 'Replay — click or press V / Esc to return.';
  }

  endReplay() {
    if (!this.replay) return;
    this.phase = this.replay.returnPhase;
    this.replay = null;
    if (this.phase === 'aim') this.updatePrediction();
  }

  replayFrame() {
    if (!this.replay) return null;
    const { frames, time } = this.replay;
    let i = 0;
    while (i < frames.length - 2 && frames[i + 1].t < time) i++;
    const a = frames[i];
    const b = frames[Math.min(i + 1, frames.length - 1)];
    const span = Math.max(0.001, b.t - a.t);
    const t = clamp((time - a.t) / span, 0, 1);
    return {
      sweeping: a.sweeping,
      slidingIndex: a.slidingIndex,
      stones: a.stones.map((s, j) => {
        const o = b.stones[j] || s;
        return {
          ...s,
          x: s.x + (o.x - s.x) * t,
          y: s.y + (o.y - s.y) * t,
          angle: s.angle + (o.angle - s.angle) * t,
          removed: t > 0.5 ? o.removed : s.removed,
        };
      }),
    };
  }

  // ---- per-frame update -------------------------------------------------------
  update(dt) {
    if (this.paused || this.showHelp) return;
    this.time += dt;
    if (this.banner) {
      this.banner.life -= dt;
      if (this.banner.life <= 0) this.banner = null;
    }
    for (const t of this.trails) t.life -= dt;
    this.trails = this.trails.filter((t) => t.life > 0);
    for (const s of this.sparks) {
      s.life -= dt * 1.6;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.90; s.vy *= 0.90;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    for (const im of this.impacts) im.age += dt;
    this.impacts = this.impacts.filter((im) => im.age < im.life);
    this.shakeAmp *= Math.exp(-dt * 6.5);
    if (this.shakeAmp < 0.02) this.shakeAmp = 0;
    for (const s of this.stones) {
      if (s.flash) s.flash = Math.max(0, s.flash - dt * 2.6);
      if (s.pop) {
        s.popAge = (s.popAge || 0) + dt;
        if (s.popAge > 0.45) s.pop = 0;
      }
    }
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity || 0) * dt;
      p.vx *= 0.985;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    let target = { scale: 1, x: 548, y: SHEET.centerY };
    if (this.phase === 'sliding' && this.sliding) {
      target = {
        scale: 1.045,
        x: clamp(this.sliding.stone.x, 430, 880),
        y: clamp(this.sliding.stone.y, 330, 550),
      };
    } else if (this.phase === 'endSummary' || this.phase === 'challengeResult') {
      target = { scale: 1.03, x: 760, y: SHEET.centerY };
    }
    const k = Math.min(1, dt * 2.4);
    this.camera.scale += (target.scale - this.camera.scale) * k;
    this.camera.x += (target.x - this.camera.x) * k;
    this.camera.y += (target.y - this.camera.y) * k;

    if (this.phase === 'replay' && this.replay) {
      this.replay.time += dt;
      if (this.replay.time >= this.replay.duration + 0.7) this.endReplay();
      return;
    }

    if (this.phase === 'charge' && this.aim.charging) {
      this.aim.charge += dt * 0.62 * (this.aim.chargeDir || 1);
      if (this.aim.charge >= 1) { this.aim.charge = 1; this.aim.chargeDir = -1; }
      if (this.aim.charge <= 0) { this.aim.charge = 0; this.aim.chargeDir = 1; }
      this.updatePrediction();
    }

    if (this.phase === 'aiAim') {
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) {
        this.deliver(1, this.aiPlan.angle, this.aiPlan.speed, this.aiPlan.spin);
      }
    }

    if (this.phase === 'sliding' && this.sliding) {
      const { stone, team } = this.sliding;
      if (this.isHuman(team)) {
        this.sliding.sweeping = (this.mouse.down || this.spaceDown) && speedOf(stone) > 30;
      } else {
        this.sliding.aiSweepClock -= dt;
        if (this.sliding.aiSweepClock <= 0) {
          this.sliding.aiSweepClock = 0.45;
          const skill = DIFFICULTIES[this.difficultyKey].aiSweepSkill;
          const predicted = predictPath(this.stones.filter((s) => s !== stone),
            stone.x, stone.y, Math.atan2(stone.vy, stone.vx), speedOf(stone), stone.spin,
            false, this.ice.env);
          const short = predicted.stop.x < this.aiPlan.broom.x - 26 && stone.x < HOUSE.x;
          this.sliding.sweeping = short && this.rng() < skill + 0.25;
        }
      }
      const events = stepStones(this.stones, dt, this.sliding.sweeping, stone, this.ice.env);
      for (const e of events) {
        audio.clack(e.impact);
        this.registerImpact(e, team);
        if (e.impact > 46) {
          this.showBanner('TAKEOUT!', 'Granite on granite — that stone is gone.', team);
          this.banner.life = 1.5;
          if (team === 0 && this.mode === 'match') {
            this.career.takeouts++;
            saveCareer(this.career);
          }
        }
      }
      this.sliding.trailClock -= dt;
      if (this.sliding.trailClock <= 0 && speedOf(stone) > 24) {
        this.sliding.trailClock = 0.035;
        const angle = Math.atan2(stone.vy, stone.vx);
        this.trails.push({ x: stone.x, y: stone.y, angle, life: 1.7, brushed: false });
        if (this.sliding.sweeping) {
          this.trails.push({
            x: stone.x + Math.cos(angle) * 30, y: stone.y + Math.sin(angle) * 30,
            angle, life: 2.6, brushed: true,
          });
        }
      }
      if (this.sliding.sweeping && speedOf(stone) > 30) {
        this.sliding.chipClock -= dt;
        if (this.sliding.chipClock <= 0) {
          this.sliding.chipClock = 0.03;
          const angle = Math.atan2(stone.vy, stone.vx);
          for (const side of [-1, 1]) {
            this.particles.push({
              x: stone.x + Math.cos(angle) * 34 - Math.sin(angle) * side * 14,
              y: stone.y + Math.sin(angle) * 34 + Math.cos(angle) * side * 14,
              vx: -Math.cos(angle) * 40 + (this.rng() - 0.5) * 90,
              vy: -Math.sin(angle) * 40 + (this.rng() - 0.5) * 90,
              life: 0.45 + this.rng() * 0.4, maxLife: 0.85,
              colour: '#eaf7ff', size: 1.4 + this.rng() * 2, gravity: 60,
            });
          }
        }
      }
      if (this.recording) {
        this.recording.clock += dt;
        const frames = this.recording.frames;
        if (this.recording.clock - frames[frames.length - 1].t >= 1 / 30) {
          frames.push(this.snapshot(this.recording.clock, this.sliding.sweeping));
        }
      }
      audio.slide(speedOf(stone), this.sliding.sweeping);
      const anyMoving = this.stones.some((s) => !s.removed && s.moving);
      if (!anyMoving) {
        this.settleTimer += dt;
        if (this.settleTimer > 0.55) this.finishStone();
      } else {
        this.settleTimer = 0;
      }
    }
  }

  // ---- buttons --------------------------------------------------------------
  buttons() {
    const list = [];
    if (this.phase === 'title') {
      const cards = [
        { id: 'mode-match', mode: 'match', title: 'MATCH', sub: 'Ember vs Sigrid Frost', detail: 'Coin toss for hammer · guards, takeouts · fresh ice every restart' },
        { id: 'mode-challenge', mode: 'challenge', title: 'CHALLENGE', sub: '6 shot puzzles', detail: 'Draw, freeze, double takeout, steal — fresh layout on every retry' },
        { id: 'mode-2p', mode: '2p', title: '2P LOCAL', sub: 'Two players, one sheet', detail: 'Hot-seat duel · coin-toss hammer · full scoring rules' },
      ];
      cards.forEach((c, i) => {
        list.push({
          ...c, group: 'mode', label: c.title,
          x: 70 + i * 396, y: 252, w: 368, h: 132,
          active: this.menuMode === c.mode,
        });
      });
      if (this.menuMode === 'challenge') {
        CHALLENGES.forEach((def, i) => {
          list.push({
            id: `challenge-${def.id}`, group: 'challenge', label: def.name,
            sub: `${def.shots} stone${def.shots > 1 ? 's' : ''} · ${def.goal}`,
            stars: this.career.stars[def.id] || 0,
            x: 70 + (i % 3) * 396, y: 404 + Math.floor(i / 3) * 72, w: 368, h: 62,
            active: this.selectedChallenge === def.id,
          });
        });
      } else {
        [2, 4, 6].forEach((n, i) => {
          list.push({
            id: `ends-${n}`, group: 'title', label: `${n} ENDS`,
            x: 70 + i * 150, y: 420, w: 140, h: 48, active: this.endsTotal === n,
          });
        });
        if (this.menuMode === 'match') {
          ['club', 'pro'].forEach((key, i) => {
            list.push({
              id: `diff-${key}`, group: 'title',
              label: key === 'club' ? 'CLUB · friendly' : 'PRO · Sigrid sharp',
              x: 540 + i * 230, y: 420, w: 220, h: 48, active: this.difficultyKey === key,
            });
          });
        } else {
          list.push({
            id: 'diff-none', group: 'title', label: 'NO AI — HUMAN vs HUMAN',
            x: 540, y: 420, w: 450, h: 48, disabled: true,
          });
        }
      }
      list.push({
        id: 'play', group: 'title', label: this.menuMode === 'challenge' ? 'PLAY CHALLENGE' : 'PLAY',
        x: 880, y: 566, w: 330, h: 62, fontSize: 21, active: true,
      });
      list.push({ id: 'help', group: 'title', label: 'HOW TO PLAY', x: 70, y: 566, w: 200, h: 62, fontSize: 15 });
      if (this.showHelp) {
        list.push({ id: 'help-close', group: 'help', label: 'CLOSE', x: 570, y: 648, w: 140, h: 44, active: true });
      }
      return list;
    }

    WEIGHT_CALLS.forEach((call, i) => {
      list.push({
        id: `call-${call.id}`, group: 'call', label: call.label,
        x: 1098, y: 344 + i * 42, w: 150, h: 35,
        active: this.aim.call === call.id,
        disabled: this.phase !== 'aim' && this.phase !== 'charge',
      });
    });
    list.push(
      { id: 'turn-in', group: 'turn', label: 'IN-TURN', x: 1098, y: 530, w: 72, h: 36, fontSize: 11, active: this.aim.spin > 0 },
      { id: 'turn-out', group: 'turn', label: 'OUT-TURN', x: 1178, y: 530, w: 72, h: 36, fontSize: 11, active: this.aim.spin < 0 },
      {
        id: 'replay', group: 'rail', label: this.phase === 'replay' ? 'EXIT REPLAY' : 'REPLAY',
        x: 1098, y: 574, w: 72, h: 34, fontSize: 10.5,
        disabled: !this.lastReplay || this.phase === 'sliding',
      },
      { id: 'menu', group: 'rail', label: 'MENU', x: 1178, y: 574, w: 72, h: 34, fontSize: 11 },
      { id: 'pause', group: 'rail', label: this.paused ? 'RESUME' : 'PAUSE', x: 1098, y: 614, w: 72, h: 34, fontSize: 11 },
      { id: 'mute', group: 'rail', label: this.muted ? 'UNMUTE' : 'MUTE', x: 1178, y: 614, w: 72, h: 34, fontSize: 11 },
      { id: 'help', group: 'rail', label: 'HELP', x: 1098, y: 654, w: 72, h: 34, fontSize: 11 },
      { id: 'restart', group: 'rail', label: 'RESTART', x: 1178, y: 654, w: 72, h: 34, fontSize: 11 },
    );
    if (this.phase === 'endSummary' || this.phase === 'matchSummary') {
      list.push({
        id: 'summary-next', group: 'summary',
        label: this.phase === 'matchSummary' ? 'PLAY AGAIN' : this.end >= this.endsTotal ? 'FINAL RESULT' : 'NEXT END',
        x: 470, y: 520, w: 230, h: 48, fontSize: 16, active: true,
      });
      list.push({
        id: 'summary-menu', group: 'summary', label: 'MAIN MENU',
        x: 714, y: 520, w: 170, h: 48, fontSize: 15,
      });
    }
    if (this.phase === 'challengeResult') {
      const idx = CHALLENGES.indexOf(this.challenge.def);
      list.push({ id: 'challenge-retry', group: 'summary', label: 'RETRY', x: 400, y: 520, w: 150, h: 48, fontSize: 16, active: true });
      if (idx < CHALLENGES.length - 1) {
        list.push({ id: 'challenge-next', group: 'summary', label: 'NEXT CHALLENGE', x: 564, y: 520, w: 220, h: 48, fontSize: 15 });
      }
      list.push({ id: 'summary-menu', group: 'summary', label: 'MAIN MENU', x: 798, y: 520, w: 150, h: 48, fontSize: 15 });
    }
    if (this.showHelp) {
      list.push({ id: 'help-close', group: 'help', label: 'CLOSE', x: 570, y: 648, w: 140, h: 44, active: true });
    }
    return list;
  }

  pressButton(id) {
    audio.ensure();
    if (id.startsWith('call-')) {
      this.aim.call = id.slice(5);
      const call = WEIGHT_CALLS.find((c) => c.id === this.aim.call);
      this.instruction = `${call.label}: ${call.hint}. Hold and release at the marker.`;
      this.updatePrediction();
    } else if (id === 'turn-in') { this.aim.spin = 0.85; this.updatePrediction(); }
    else if (id === 'turn-out') { this.aim.spin = -0.85; this.updatePrediction(); }
    else if (id === 'pause') this.paused = !this.paused;
    else if (id === 'mute') { this.muted = !this.muted; audio.ensure(); audio.setMuted(this.muted); }
    else if (id === 'help' || id === 'help-close') this.showHelp = !this.showHelp;
    else if (id === 'restart') {
      if (this.mode === 'challenge' && this.challenge) this.startChallenge(this.challenge.def.id);
      else this.startMatch();
    } else if (id === 'menu' || id === 'summary-menu') this.toTitle();
    else if (id === 'replay') {
      if (this.phase === 'replay') this.endReplay();
      else this.startReplay();
    } else if (id === 'play') this.startSelected();
    else if (id.startsWith('mode-')) this.menuMode = id.slice(5);
    else if (id === 'challenge-retry') this.startChallenge(this.challenge.def.id);
    else if (id === 'challenge-next') {
      const idx = CHALLENGES.indexOf(this.challenge.def);
      this.startChallenge(CHALLENGES[Math.min(idx + 1, CHALLENGES.length - 1)].id);
    } else if (id.startsWith('challenge-')) {
      this.selectedChallenge = id.slice(10);
    } else if (id.startsWith('ends-')) this.endsTotal = Number(id.slice(5));
    else if (id.startsWith('diff-') && id !== 'diff-none') this.difficultyKey = id.slice(5);
    else if (id === 'summary-next') {
      if (this.phase === 'matchSummary') this.startMatch();
      else this.advanceFromSummary();
    }
  }

  viewState() {
    return {
      phase: this.phase,
      time: this.time,
      mode: this.mode,
      menuMode: this.menuMode,
      teamNames: this.teamNames(),
      stones: this.stones,
      end: this.end,
      endsTotal: this.endsTotal,
      scores: this.scores,
      totals: this.totals,
      hammer: this.hammer,
      thrown: this.thrown,
      stonesPerTeam: STONES_PER_TEAM,
      turnTeam: this.turnTeam,
      aim: this.aim,
      aiBroom: this.aiBroom,
      sliding: this.sliding,
      trails: this.trails,
      sparks: this.sparks,
      particles: this.particles,
      impacts: this.impacts,
      shakeAmp: this.shakeAmp,
      coinToss: this.coinToss,
      banner: this.banner,
      endResult: this.endResult,
      instruction: this.instruction,
      difficultyLabel: this.mode === '2p' ? '2P LOCAL'
        : this.mode === 'challenge' ? 'CHALLENGE'
          : DIFFICULTIES[this.difficultyKey].label,
      paused: this.paused,
      showHelp: this.showHelp,
      hoverId: this.hoverId,
      buttons: this.buttons(),
      ice: this.ice,
      iceSummary: this.iceSummary(),
      challenge: this.challenge,
      selectedChallenge: this.selectedChallenge,
      career: this.career,
      rivalLine: this.rivalLine,
      suggestion: this.suggestion(),
      predictedCounting: this.predictedCounting,
      camera: this.camera,
      replay: this.replay,
      replayFrame: this.replayFrame(),
      hasReplay: !!this.lastReplay,
    };
  }

  // ---- staged scenes for screenshots: real renders, consistent state ------
  stageShot(scene) {
    this.frozen = true;
    this.time = 3.2;
    const stagedCareer = {
      matches: 14, wins: 9, losses: 4, draws: 1, takeouts: 23,
      stars: { 'draw-button': 3, 'takeout-shot': 2, 'guard-house': 3, 'double-takeout': 1, 'freeze': 2 },
    };
    const keenWithRibbons = () => this.setIce(ICE_CONDITIONS[0], [
      { kind: 'cold', x: 520, y: SHEET.centerY, w: 96, angle: 0.2 },
      { kind: 'warm', x: 700, y: SHEET.centerY, w: 62, angle: -0.15 },
    ]);

    if (scene === 'cover') {
      this.phase = 'title';
      this.menuMode = 'match';
      this.career = stagedCareer;
      keenWithRibbons();
      return;
    }

    if (scene === 'challenge') {
      this.career = stagedCareer;
      this.startChallenge('double-takeout');
      // Deterministic with ?seed=: skip a heavy-ice layout, where the
      // staged double's shooter always deflects off the sheet.
      for (let i = 0; i < 8 && this.ice.condition.id === 'heavy'; i++) {
        this.startChallenge('double-takeout');
      }
      this.banner = null;
      let best = null;
      for (const bx of [HOUSE.x - 150, HOUSE.x - 100, HOUSE.x - 34]) {
        for (let by = 330; by <= 470; by += 4) {
          for (let charge = 0.66; charge <= 0.95; charge += 0.02) {
            this.aim.broom = { x: bx, y: by };
            this.aim.spin = by < HOUSE.y ? 0.85 : -0.85;
            this.aim.charge = charge;
            this.aim.charging = true;
            this.updatePrediction();
            const finals = this.aim.predicted.finalStones;
            const targetsOut = this.stones
              .map((st, i) => ({ st, f: finals[i + 1] }))
              .filter(({ st }) => st.challengeTarget)
              .filter(({ f }) => f.removed || Math.hypot(f.x - HOUSE.x, f.y - HOUSE.y) > HOUSE.rings[0] + 17)
              .length;
            const stop = this.aim.predicted.stop;
            const shooterHome = Math.hypot(stop.x - HOUSE.x, stop.y - HOUSE.y) <= HOUSE.rings[0];
            const pc = this.predictedCounting;
            const score = targetsOut * 100
              + (pc.team === 0 ? pc.count * 25 : 0)
              + (shooterHome ? 18 : 0)
              - Math.hypot(stop.x - HOUSE.x, stop.y - HOUSE.y) * 0.08
              - Math.abs(charge - 0.79) * 14
              - Math.abs(by - HOUSE.y) * 0.02;
            if (!best || score > best.score) best = { score, bx, by, charge, spin: this.aim.spin };
          }
        }
      }
      this.aim.broom = { x: best.bx, y: best.by };
      this.aim.spin = best.spin;
      this.aim.charge = best.charge;
      this.aim.charging = true;
      this.aim.call = 'takeout';
      this.phase = 'charge';
      this.instruction = 'Double Takeout — strike the front stone into the back one.';
      this.updatePrediction();
      return;
    }

    this.mode = 'match';
    this.end = 3;
    this.scores = [[2, 0], [0, 1]];
    this.totals = [2, 1];
    this.hammer = 0;
    this.career = stagedCareer;
    keenWithRibbons();
    this.rivalLine = RIVAL.lines.start[0];

    if (scene === 'aim') {
      this.stones = [
        placed(1, HOUSE.x - 18, HOUSE.y - 28),   // Glacier shot stone
        placed(0, HOUSE.x + 34, HOUSE.y + 52),
        placed(1, HOUSE.x + 72, HOUSE.y + 30),
        placed(1, HOUSE.x - 184, HOUSE.y - 40),  // guard blocking the takeout
        placed(0, HOUSE.x - 128, HOUSE.y + 104),
      ];
      this.thrown = [2, 3];
      this.turnTeam = 0;
      let best = null;
      for (let by = HOUSE.y - 130; by <= HOUSE.y + 130; by += 5) {
        for (let charge = 0.22; charge <= 0.44; charge += 0.01) {
          this.aim.broom = { x: HOUSE.x - 40, y: by };
          this.aim.spin = by < HOUSE.y ? 0.85 : -0.85;
          this.aim.charge = charge;
          this.aim.charging = true;
          this.updatePrediction();
          if (this.aim.predicted.hit) continue;
          const stop = this.aim.predicted.stop;
          const d = Math.hypot(stop.x - (HOUSE.x - 4), stop.y - (HOUSE.y + 10));
          const counting = this.predictedCounting;
          const score = (counting.team === 0 ? counting.count * 60 : 0) - d
            - Math.abs(charge - 0.33) * 30;
          if (!best || score > best.score) best = { score, by, charge, spin: this.aim.spin };
        }
      }
      this.aim.broom = { x: HOUSE.x - 40, y: best.by };
      this.aim.spin = best.spin;
      this.aim.charge = best.charge;
      this.aim.charging = true;
      this.aim.call = 'draw';
      this.phase = 'charge';
      this.instruction = 'Ride the cold ribbon — release at draw weight.';
      this.updatePrediction();
    } else if (scene === 'takeout') {
      this.stones = [
        placed(1, HOUSE.x - 18, HOUSE.y - 22),
        placed(0, HOUSE.x + 58, HOUSE.y + 48),
        placed(1, HOUSE.x - 190, HOUSE.y + 70),
        placed(0, HOUSE.x + 96, HOUSE.y - 64),
      ];
      this.thrown = [4, 4];
      this.turnTeam = 0;
      this.aim.call = 'takeout';
      const runner = placed(0, HOUSE.x - 158, HOUSE.y - 52);
      runner.vx = 340; runner.vy = 62; runner.moving = true; runner.spin = 0.4;
      this.stones.push(runner);
      this.phase = 'sliding';
      this.sliding = { stone: runner, team: 0, sweeping: false };
      this.trails = trailBehind(runner, 16, false);
      this.sparks = sparksAt(HOUSE.x - 120, HOUSE.y - 44, this.rng);
      // Frozen mid-impact: shockwave, contact flash and stone pop on show.
      this.impacts = [{
        x: HOUSE.x - 120, y: HOUSE.y - 44, age: 0.14, life: 0.9,
        strength: 0.92, colour: TEAMS[0].accent,
      }];
      runner.flash = 0.85; runner.pop = 0.9; runner.popAge = 0.05;
      this.stones[0].flash = 0.7; this.stones[0].pop = 0.75; this.stones[0].popAge = 0.05;
      this.shakeAmp = 3.5;
      this.banner = { title: 'TAKEOUT!', sub: 'Granite on granite — that stone is gone.', team: 0, life: 2 };
      this.instruction = 'Ember stone running…';
      this.camera = { scale: 1.045, x: 820, y: 420 };
    } else if (scene === 'score') {
      this.stones = [
        placed(0, HOUSE.x - 24, HOUSE.y - 30),
        placed(0, HOUSE.x + 20, HOUSE.y + 38),
        placed(1, HOUSE.x + 78, HOUSE.y - 52),
        placed(1, HOUSE.x - 150, HOUSE.y + 92),
        placed(0, HOUSE.x - 196, HOUSE.y - 60),
        placed(1, HOUSE.x + 118, HOUSE.y + 66),
      ];
      this.thrown = [6, 6];
      this.phase = 'endSummary';
      this.end = 3;
      this.scores = [[2, 0], [0, 1], [2, 0]];
      this.totals = [4, 1];
      this.hammer = 1;
      this.endResult = {
        end: 3, team: 0, count: 2,
        note: 'Ember steals the end. The crowd approves.',
      };
      this.rivalLine = RIVAL.lines.emberScores[0];
      this.instruction = 'End complete.';
      this.camera = { scale: 1.03, x: 760, y: SHEET.centerY };
      this.celebrate(HOUSE.x, HOUSE.y, 0);
      for (const p of this.particles) {
        p.x += p.vx * 0.55;
        p.y += p.vy * 0.55 + 20;
        p.life = 1.6;
      }
    } else {
      this.phase = 'title';
      this.menuMode = 'match';
    }
  }
}

function placed(team, x, y) {
  const stone = makeStone(team, x, y);
  stone.delivered = true;
  stone.touched = true;
  stone.angle = (stone.id * 1.37) % (Math.PI * 2);
  return stone;
}

function trailBehind(stone, count, brushed) {
  const angle = Math.atan2(stone.vy, stone.vx);
  return Array.from({ length: count }, (_, i) => ({
    x: stone.x - Math.cos(angle) * (i + 1) * 17,
    y: stone.y - Math.sin(angle) * (i + 1) * 17 + Math.sin(i / 3) * 4,
    angle,
    life: 2.4 - i * 0.07,
    brushed,
  }));
}

function sparksAt(x, y, rng) {
  return Array.from({ length: 52 }, (_, i) => {
    const a = rng() * Math.PI * 2;
    const v = 40 + rng() * 300;
    return {
      x: x + Math.cos(a) * v * 0.09, y: y + Math.sin(a) * v * 0.09,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.5 + rng() * 0.7,
      colour: i % 4 === 0 ? '#ffd97a' : i % 4 === 1 ? '#ffb454' : '#ffffff',
      size: 1.8 + rng() * 2.6,
    };
  });
}

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

const game = new Game();
window.__curling = game;

function toLogical(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * VIEW.width,
    y: (event.clientY - rect.top) / rect.height * VIEW.height,
  };
}

function buttonAt(x, y) {
  return game.buttons().find((b) => !b.disabled && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
}

canvas.addEventListener('pointermove', (event) => {
  const p = toLogical(event);
  game.mouse.x = p.x;
  game.mouse.y = p.y;
  const b = buttonAt(p.x, p.y);
  game.hoverId = b ? b.id : null;
  canvas.style.cursor = b ? 'pointer' : 'crosshair';
  if (game.phase === 'aim' || game.phase === 'charge') {
    game.aim.broom = {
      x: clamp(p.x, 300, SHEET.right - 8),
      y: clamp(p.y, SHEET.top + 24, SHEET.bottom - 24),
    };
    game.updatePrediction();
  }
});

canvas.addEventListener('pointerdown', (event) => {
  audio.ensure();
  const p = toLogical(event);
  game.mouse.down = true;
  const b = buttonAt(p.x, p.y);
  if (b) {
    game.pressButton(b.id);
    game.mouse.down = false;
    return;
  }
  if (game.phase === 'replay') {
    game.endReplay();
    game.mouse.down = false;
    return;
  }
  if (game.phase === 'aim' && !game.paused && !game.showHelp) {
    game.phase = 'charge';
    game.aim.charging = true;
    game.aim.charge = 0;
    game.aim.chargeDir = 1;
    game.instruction = 'Release at the weight you called…';
  }
});

window.addEventListener('pointerup', () => {
  const wasDown = game.mouse.down;
  game.mouse.down = false;
  if (wasDown && game.phase === 'charge' && game.aim.charging) {
    if (game.aim.charge < 0.04) {
      game.phase = 'aim';
      game.aim.charging = false;
      game.instruction = 'Place the broom, then hold and release to deliver.';
    } else {
      game.deliverPlayer();
    }
  }
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ') {
    event.preventDefault();
    audio.ensure();
    if (!game.spaceDown && game.phase === 'aim' && !game.paused && !game.showHelp) {
      game.phase = 'charge';
      game.aim.charging = true;
      game.aim.charge = 0;
      game.aim.chargeDir = 1;
    }
    game.spaceDown = true;
  } else if (key === 'a' || key === 'arrowleft') { game.aim.spin = 0.85; game.updatePrediction(); }
  else if (key === 'd' || key === 'arrowright') { game.aim.spin = -0.85; game.updatePrediction(); }
  else if (key >= '1' && key <= '4') game.pressButton(`call-${WEIGHT_CALLS[Number(key) - 1].id}`);
  else if (key === 'p') game.paused = !game.paused;
  else if (key === 'm') game.pressButton('mute');
  else if (key === 'h') game.showHelp = !game.showHelp;
  else if (key === 'r') game.pressButton('restart');
  else if (key === 'v') game.pressButton('replay');
  else if (key === 'escape') {
    if (game.phase === 'replay') game.endReplay();
    else if (game.showHelp) game.showHelp = false;
    else if (game.phase !== 'title') game.toTitle();
  } else if (key === 'enter') {
    if (game.phase === 'title') game.startSelected();
    else if (game.phase === 'endSummary' || game.phase === 'matchSummary') game.pressButton('summary-next');
    else if (game.phase === 'challengeResult') {
      game.pressButton(game.challenge.result.success ? 'challenge-next' : 'challenge-retry');
    }
  }
});

window.addEventListener('keyup', (event) => {
  if (event.key === ' ') {
    game.spaceDown = false;
    if (game.phase === 'charge' && game.aim.charging) {
      if (game.aim.charge < 0.04) {
        game.phase = 'aim';
        game.aim.charging = false;
      } else {
        game.deliverPlayer();
      }
    }
  }
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.frozen) game.update(dt);
  renderer.draw(game.viewState());
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
announce('Aurora House Curling. Choose a mode and press Play.');
