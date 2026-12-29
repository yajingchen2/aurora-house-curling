// Aurora House Curling — match flow and input.
// You skip the Ember stones against the Glacier AI: place the broom with
// the mouse, pick a turn, hold and release to set the weight, then sweep
// your stone home. Four ends, hammer to the team that did not score.

import {
  DIFFICULTIES, HACK, HOUSE, ICE, SHEET, STONES_PER_TEAM, TEAMS, VIEW,
  WEIGHT_CALLS, clamp, makeRng,
} from './config.js';
import { makeStone, predictPath, speedOf, stepStones } from './physics.js';
import { chooseShot, countingStones, planDelivery } from './ai.js';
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
const seed = Number(params.get('seed') || 7);

class Game {
  constructor() {
    this.rng = makeRng(seed * 1000 + 17);
    this.phase = 'title';
    this.time = 0;
    this.endsTotal = 4;
    this.difficultyKey = 'club';
    this.muted = false;
    this.paused = false;
    this.showHelp = false;
    this.hoverId = null;
    this.mouse = { x: HOUSE.x, y: HOUSE.y, down: false };
    this.spaceDown = false;
    this.resetMatch();
    this.stageTitleSheet();
    if (shotScene) this.stageShot(shotScene);
  }

  resetMatch() {
    this.end = 1;
    this.scores = [];
    this.totals = [0, 0];
    this.hammer = 0; // Ember throws last in the first end
    this.stones = [];
    this.thrown = [0, 0];
    this.turnTeam = 1;
    this.trails = [];
    this.sparks = [];
    this.banner = null;
    this.sliding = null;
    this.endResult = null;
    this.aim = { broom: { x: HOUSE.x, y: HOUSE.y }, spin: 0.85, call: 'draw', charge: 0, charging: false, predicted: null };
    this.aiBroom = null;
    this.aiTimer = 0;
    this.aiPlan = null;
    this.settleTimer = 0;
    this.instruction = 'Welcome to Aurora House.';
  }

  // A lived-in sheet behind the title, so the club feels real at once.
  stageTitleSheet() {
    this.stones = [
      placed(0, HOUSE.x - 26, HOUSE.y - 34),
      placed(1, HOUSE.x + 44, HOUSE.y + 26),
      placed(0, HOUSE.x + 8, HOUSE.y + 62),
      placed(1, HOUSE.x - 178, HOUSE.y - 58),
      placed(0, HOUSE.x - 96, HOUSE.y + 96),
      placed(1, HOUSE.x + 96, HOUSE.y - 72),
    ];
    this.thrown = [3, 3];
  }

  startMatch() {
    const ends = this.endsTotal;
    const difficulty = this.difficultyKey;
    this.resetMatch();
    this.endsTotal = ends;
    this.difficultyKey = difficulty;
    this.startEnd();
  }

  startEnd() {
    this.stones = [];
    this.thrown = [0, 0];
    this.trails = [];
    this.sparks = [];
    this.sliding = null;
    this.showBanner(`END ${this.end}`, `${TEAMS[this.hammer].name} has the hammer — last stone`, this.hammer);
    this.nextTurn();
  }

  nextTurn() {
    const thrownTotal = this.thrown[0] + this.thrown[1];
    if (thrownTotal >= STONES_PER_TEAM * 2) return this.scoreEnd();
    const first = 1 - this.hammer;
    this.turnTeam = thrownTotal % 2 === 0 ? first : this.hammer;
    if (TEAMS[this.turnTeam].human) {
      this.phase = 'aim';
      this.aim.charge = 0;
      this.aim.charging = false;
      this.aim.broom = { x: HOUSE.x - 10, y: HOUSE.y };
      this.instruction = 'Place the broom, then hold and release to deliver.';
      this.updatePrediction();
    } else {
      const difficulty = DIFFICULTIES[this.difficultyKey];
      const stonesLeft = STONES_PER_TEAM - this.thrown[1];
      const shot = chooseShot(this.stones, 1, stonesLeft, this.hammer, this.rng);
      this.aiPlan = planDelivery(shot, difficulty, this.rng);
      this.aiBroom = this.aiPlan.broom;
      this.aiTimer = 1.5;
      this.phase = 'aiAim';
      this.instruction = `Glacier skip calls ${this.aiPlan.label.toLowerCase()}…`;
    }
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
    this.sliding = { stone, team, sweeping: false, trailClock: 0, aiSweepClock: 0 };
    this.phase = 'sliding';
    this.settleTimer = 0;
    this.instruction = TEAMS[team].human
      ? 'Hold mouse or SPACE to sweep — carry it farther, hold the line.'
      : 'Glacier stone running…';
    audio.ensure();
    audio.release();
  }

  deliverPlayer() {
    const { broom, spin, charge } = this.aim;
    const angle = Math.atan2(broom.y - HACK.y, broom.x - HACK.x);
    const speed = ICE.minDelivery + charge * (ICE.maxDelivery - ICE.minDelivery);
    this.aim.charging = false;
    this.deliver(0, angle, speed, spin);
  }

  updatePrediction() {
    const call = WEIGHT_CALLS.find((c) => c.id === this.aim.call);
    const weight = this.aim.charging ? this.aim.charge : call.at;
    const speed = ICE.minDelivery + weight * (ICE.maxDelivery - ICE.minDelivery);
    const angle = Math.atan2(this.aim.broom.y - HACK.y, this.aim.broom.x - HACK.x);
    this.aim.predicted = predictPath(this.stones, HACK.x, HACK.y, angle, speed, this.aim.spin);
  }

  finishStone() {
    const { stone, team } = this.sliding;
    audio.hush();
    this.sliding = null;
    if (!stone.removed && !stone.delivered) {
      stone.removed = true;
      this.showBanner('HOGGED', 'The stone never crossed the hog line — removed.', team);
    } else {
      const counting = countingStones(this.stones);
      if (counting.team !== -1) {
        this.instruction = `${TEAMS[counting.team].name} counting ${counting.count}.`;
      }
    }
    this.nextTurn();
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
    audio.chime(counting.team === 0);
    announce(`End ${this.end}: ${counting.team === -1 ? 'blank' : `${TEAMS[counting.team].name} scores ${counting.count}`}. Ember ${this.totals[0]}, Glacier ${this.totals[1]}.`);
  }

  advanceFromSummary() {
    if (this.end >= this.endsTotal) {
      if (this.totals[0] === this.totals[1]) {
        this.endsTotal++; // extra end to break the tie
        this.end++;
        this.startEnd();
      } else {
        this.phase = 'matchSummary';
        this.instruction = 'Match complete.';
      }
    } else {
      this.end++;
      this.startEnd();
    }
  }

  showBanner(title, sub, team) {
    this.banner = { title, sub, team, life: 2.6 };
  }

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
      s.life -= dt * 2.4;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);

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
      if (TEAMS[team].human) {
        this.sliding.sweeping = (this.mouse.down || this.spaceDown) && speedOf(stone) > 30;
      } else {
        this.sliding.aiSweepClock -= dt;
        if (this.sliding.aiSweepClock <= 0) {
          this.sliding.aiSweepClock = 0.45;
          const skill = DIFFICULTIES[this.difficultyKey].aiSweepSkill;
          const predicted = predictPath(this.stones.filter((s) => s !== stone),
            stone.x, stone.y, Math.atan2(stone.vy, stone.vx), speedOf(stone), stone.spin);
          const short = predicted.stop.x < this.aiPlan.broom.x - 26 && stone.x < HOUSE.x;
          this.sliding.sweeping = short && this.rng() < skill + 0.25;
        }
      }
      const events = stepStones(this.stones, dt, this.sliding.sweeping, stone);
      for (const e of events) {
        audio.clack(e.impact);
        if (e.impact > 46) {
          this.showBanner('TAKEOUT!', 'Granite on granite — that stone is gone.', team);
          this.banner.life = 1.5;
        }
        for (let i = 0; i < 10; i++) {
          const a = this.rng() * Math.PI * 2;
          const v = 30 + this.rng() * 90;
          this.sparks.push({
            x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2,
            vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + this.rng() * 0.5,
          });
        }
      }
      // Frost wake behind the running stone, polished trail where brushed.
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
    WEIGHT_CALLS.forEach((call, i) => {
      list.push({
        id: `call-${call.id}`, group: 'call', label: call.label,
        x: 1098, y: 306 + i * 48, w: 150, h: 40,
        active: this.aim.call === call.id,
        disabled: this.phase !== 'aim' && this.phase !== 'charge',
      });
    });
    list.push(
      { id: 'turn-in', group: 'turn', label: 'IN-TURN', x: 1098, y: 518, w: 72, h: 38, fontSize: 11, active: this.aim.spin > 0 },
      { id: 'turn-out', group: 'turn', label: 'OUT-TURN', x: 1178, y: 518, w: 72, h: 38, fontSize: 11, active: this.aim.spin < 0 },
      { id: 'pause', group: 'rail', label: this.paused ? 'RESUME' : 'PAUSE', x: 1098, y: 572, w: 72, h: 36, fontSize: 11 },
      { id: 'mute', group: 'rail', label: this.muted ? 'UNMUTE' : 'MUTE', x: 1178, y: 572, w: 72, h: 36, fontSize: 11 },
      { id: 'help', group: 'rail', label: 'HELP', x: 1098, y: 616, w: 72, h: 36, fontSize: 11 },
      { id: 'restart', group: 'rail', label: 'RESTART', x: 1178, y: 616, w: 72, h: 36, fontSize: 11 },
    );
    if (this.phase === 'title') {
      list.push({ id: 'play', group: 'title', label: 'PLAY MATCH', x: 490, y: 336, w: 300, h: 56, fontSize: 20, active: true });
      [2, 4, 6].forEach((n, i) => {
        list.push({
          id: `ends-${n}`, group: 'title', label: `${n} ENDS`,
          x: 490 + i * 102, y: 412, w: 96, h: 40, active: this.endsTotal === n,
        });
      });
      ['club', 'pro'].forEach((key, i) => {
        list.push({
          id: `diff-${key}`, group: 'title', label: DIFFICULTIES[key].label,
          x: 490 + i * 154, y: 468, w: 146, h: 40, active: this.difficultyKey === key,
        });
      });
    }
    if (this.phase === 'endSummary' || this.phase === 'matchSummary') {
      list.push({
        id: 'summary-next', group: 'summary',
        label: this.phase === 'matchSummary' ? 'PLAY AGAIN' : this.end >= this.endsTotal ? 'FINAL RESULT' : 'NEXT END',
        x: 520, y: 466, w: 240, h: 48, fontSize: 17, active: true,
      });
    }
    if (this.showHelp) {
      list.push({ id: 'help-close', group: 'help', label: 'CLOSE', x: 570, y: 592, w: 140, h: 44, active: true });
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
    else if (id === 'restart') { this.phase = 'title'; this.resetMatch(); this.stageTitleSheet(); }
    else if (id === 'play') this.startMatch();
    else if (id.startsWith('ends-')) this.endsTotal = Number(id.slice(5));
    else if (id.startsWith('diff-')) this.difficultyKey = id.slice(5);
    else if (id === 'summary-next') {
      if (this.phase === 'matchSummary') this.startMatch();
      else this.advanceFromSummary();
    }
  }

  viewState() {
    return {
      phase: this.phase,
      time: this.time,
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
      banner: this.banner,
      endResult: this.endResult,
      instruction: this.instruction,
      difficultyLabel: DIFFICULTIES[this.difficultyKey].label,
      paused: this.paused,
      showHelp: this.showHelp,
      hoverId: this.hoverId,
      buttons: this.buttons(),
    };
  }

  // ---- staged scenes for screenshots: real renders of the game's own
  // drawing code, with the sheet set up mid-match. --------------------------
  stageShot(scene) {
    this.frozen = true;
    this.time = 3.2;
    this.end = 3;
    this.scores = [[2, 0], [0, 1]];
    this.totals = [2, 1];
    this.hammer = 0;
    const house = [
      placed(0, HOUSE.x - 24, HOUSE.y - 30),
      placed(1, HOUSE.x + 52, HOUSE.y + 34),
      placed(0, HOUSE.x + 16, HOUSE.y + 74),
      placed(1, HOUSE.x - 190, HOUSE.y - 66), // guard
      placed(1, HOUSE.x + 104, HOUSE.y - 58),
      placed(0, HOUSE.x - 120, HOUSE.y + 108),
    ];
    if (scene === 'aim') {
      this.stones = house;
      this.thrown = [3, 3];
      this.phase = 'aim';
      this.turnTeam = 0;
      this.aim.broom = { x: HOUSE.x - 66, y: HOUSE.y + 84 };
      this.aim.spin = -0.85;
      this.aim.call = 'draw';
      this.instruction = 'Place the broom, then hold and release to deliver.';
      this.updatePrediction();
    } else if (scene === 'takeout') {
      this.stones = house;
      this.thrown = [4, 4];
      const runner = placed(0, HOUSE.x - 74, HOUSE.y - 44);
      runner.vx = 330; runner.vy = 60; runner.moving = true; runner.spin = 0.4;
      this.stones.push(runner);
      this.phase = 'sliding';
      this.sliding = { stone: runner, team: 0, sweeping: false };
      this.trails = trailBehind(runner, 16, false);
      this.sparks = sparksAt(HOUSE.x - 44, HOUSE.y - 38, this.rng);
      this.banner = { title: 'TAKEOUT!', sub: 'Granite on granite — that stone is gone.', team: 0, life: 2 };
      this.instruction = 'Ember stone running…';
    } else if (scene === 'score') {
      this.stones = house;
      this.thrown = [6, 6];
      this.phase = 'endSummary';
      this.endResult = {
        end: 2, team: 0, count: 2,
        note: 'Ember steals the end. The crowd approves.',
      };
      this.scores = [[2, 0], [2, 0]];
      this.totals = [4, 0];
      this.end = 2;
      this.hammer = 1;
      this.instruction = 'End complete.';
    } else { // cover: sweeping a draw home, brush trail polished behind
      this.stones = house;
      this.thrown = [4, 3];
      const runner = placed(0, 642, HOUSE.y + 66);
      runner.vx = 196; runner.vy = -22; runner.moving = true; runner.spin = -0.85;
      runner.angle = 0.7;
      this.stones.push(runner);
      this.phase = 'sliding';
      this.sliding = { stone: runner, team: 0, sweeping: true };
      this.trails = [
        ...trailBehind(runner, 22, false),
        ...trailAhead(runner, 9),
      ];
      this.instruction = 'Hold mouse or SPACE to sweep — carry it farther, hold the line.';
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

function trailAhead(stone, count) {
  const angle = Math.atan2(stone.vy, stone.vx);
  return Array.from({ length: count }, (_, i) => ({
    x: stone.x + Math.cos(angle) * (30 - i * 13),
    y: stone.y + Math.sin(angle) * (30 - i * 13),
    angle,
    life: 2.6 - i * 0.16,
    brushed: true,
  }));
}

function sparksAt(x, y, rng) {
  return Array.from({ length: 26 }, () => {
    const a = rng() * Math.PI * 2;
    const v = 26 + rng() * 110;
    return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + rng() * 0.6 };
  });
}

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

const game = new Game();
window.__curling = game; // for play-testing and screenshot staging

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
  else if (key === 'enter') {
    if (game.phase === 'title') game.startMatch();
    else if (game.phase === 'endSummary' || game.phase === 'matchSummary') game.pressButton('summary-next');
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
announce('Aurora House Curling. Press Enter or click Play Match to start.');
