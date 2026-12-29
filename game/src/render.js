// All drawing for Aurora House Curling: a pre-rendered ice sheet with
// pebbled texture, granite stones with coloured handles, animated sweepers
// leaving a frosty brush trail, a scoreboard in the sport's own spirit and
// a magnified house inset so close stones can be read at a glance.

import {
  BACK_LINE_X, CENTER_LINE_Y, HACK, HOG_LINE_X, HOUSE, SHEET, STONE_RADIUS,
  TEAMS, TEE_LINE_X, VIEW, WEIGHT_CALLS, clamp, makeRng,
} from './config.js';
import { countingStones } from './ai.js';
import { distanceToButton, isInHouse } from './physics.js';

const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
const INK = '#eaf6fb';
const DIM = '#9fc3d4';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ice = this.paintIce();
  }

  // ---- static ice, painted once -------------------------------------------
  paintIce() {
    const c = document.createElement('canvas');
    c.width = VIEW.width;
    c.height = VIEW.height;
    const g = c.getContext('2d');
    const rng = makeRng(20261230);

    // Arena darkness around the sheet.
    const arena = g.createRadialGradient(560, 420, 120, 640, 420, 980);
    arena.addColorStop(0, '#16324a');
    arena.addColorStop(0.55, '#0d2236');
    arena.addColorStop(1, '#061422');
    g.fillStyle = arena;
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    // Faint aurora ribbons in the rafters.
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      for (let x = -40; x <= VIEW.width + 40; x += 24) {
        const y = 26 + i * 22 + Math.sin(x / 190 + i * 1.7) * 16;
        x === -40 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.strokeStyle = ['rgba(64,224,178,0.13)', 'rgba(84,160,255,0.11)', 'rgba(190,120,255,0.08)'][i];
      g.lineWidth = 13 - i * 3;
      g.lineCap = 'round';
      g.stroke();
    }

    // Boards around the sheet.
    roundRect(g, SHEET.left - 14, SHEET.top - 14, SHEET.width + 28, SHEET.bottom - SHEET.top + 28, 18);
    const board = g.createLinearGradient(0, SHEET.top - 14, 0, SHEET.bottom + 14);
    board.addColorStop(0, '#274b63');
    board.addColorStop(1, '#17334a');
    g.fillStyle = board;
    g.fill();
    g.strokeStyle = 'rgba(160,220,245,0.35)';
    g.lineWidth = 2;
    g.stroke();

    // The ice itself.
    const iceGrad = g.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
    iceGrad.addColorStop(0, '#dceef5');
    iceGrad.addColorStop(0.45, '#eef7fa');
    iceGrad.addColorStop(1, '#d7e9f2');
    g.fillStyle = iceGrad;
    g.fillRect(SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top);

    // House rings, painted under the pebble so they look frozen in.
    const ringColours = ['#2e6fb7', '#f4fafc', '#d64550', '#f7fbfd'];
    HOUSE.rings.forEach((r, i) => {
      g.beginPath();
      g.arc(HOUSE.x, HOUSE.y, r, 0, Math.PI * 2);
      g.fillStyle = ringColours[i];
      g.fill();
    });
    g.beginPath();
    g.arc(HOUSE.x, HOUSE.y, 7, 0, Math.PI * 2);
    g.fillStyle = '#17334a';
    g.fill();

    // Lines: centre, tee, hog and back lines, hack footholds.
    g.strokeStyle = 'rgba(23,51,74,0.55)';
    g.lineWidth = 2;
    line(g, SHEET.left, CENTER_LINE_Y, SHEET.right, CENTER_LINE_Y);
    line(g, TEE_LINE_X, SHEET.top, TEE_LINE_X, SHEET.bottom);
    g.strokeStyle = 'rgba(214,69,80,0.75)';
    g.lineWidth = 5;
    line(g, HOG_LINE_X, SHEET.top, HOG_LINE_X, SHEET.bottom);
    g.strokeStyle = 'rgba(23,51,74,0.7)';
    g.lineWidth = 3;
    line(g, BACK_LINE_X, SHEET.top, BACK_LINE_X, SHEET.bottom);
    line(g, HACK.x, SHEET.top + 26, HACK.x, SHEET.bottom - 26);
    for (const dy of [-16, 16]) {
      roundRect(g, HACK.x - 22, HACK.y + dy - 5, 30, 10, 5);
      g.fillStyle = '#8a5a33';
      g.fill();
      g.strokeStyle = 'rgba(60,36,16,0.6)';
      g.lineWidth = 1;
      g.stroke();
    }
    label(g, 'HOG LINE', HOG_LINE_X, SHEET.top + 18, 'rgba(160,40,52,0.8)', 11, 'center');
    label(g, 'BACK LINE', BACK_LINE_X - 8, SHEET.top + 18, 'rgba(23,51,74,0.65)', 11, 'right');

    // Delivery lane and the club emblem at centre ice.
    g.strokeStyle = 'rgba(46,111,183,0.16)';
    g.lineWidth = 2;
    line(g, HACK.x, CENTER_LINE_Y - 120, HOUSE.x - 60, CENTER_LINE_Y - 120);
    line(g, HACK.x, CENTER_LINE_Y + 120, HOUSE.x - 60, CENTER_LINE_Y + 120);
    g.save();
    g.translate(392, CENTER_LINE_Y);
    for (const [r, colour] of [[86, 'rgba(46,111,183,0.14)'], [62, 'rgba(214,69,80,0.12)'], [38, 'rgba(31,157,180,0.16)']]) {
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.strokeStyle = colour;
      g.lineWidth = 10;
      g.stroke();
    }
    g.beginPath();
    for (let x = -64; x <= 64; x += 8) {
      const y = -6 + Math.sin(x / 22) * 13;
      x === -64 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.strokeStyle = 'rgba(46,180,150,0.4)';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.stroke();
    label(g, 'AURORA HOUSE', 0, 30, 'rgba(23,70,105,0.42)', 17, 'center', 800);
    label(g, 'EST. ON THE NORTHERN ICE', 0, 50, 'rgba(23,70,105,0.34)', 9.5, 'center', 700);
    g.restore();
    label(g, 'EMBER  ·  GLACIER  ·  AURORA HOUSE CURLING CLUB', 548, SHEET.bottom - 16, 'rgba(23,70,105,0.30)', 12, 'center', 700);

    // Pebbled ice texture and skate scratches.
    for (let i = 0; i < 5200; i++) {
      const x = SHEET.left + rng() * SHEET.width;
      const y = SHEET.top + rng() * (SHEET.bottom - SHEET.top);
      g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.20)' : 'rgba(120,170,200,0.13)';
      g.beginPath();
      g.arc(x, y, 0.8 + rng() * 1.7, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.lineWidth = 1;
    for (let i = 0; i < 130; i++) {
      const x = SHEET.left + rng() * SHEET.width;
      const y = SHEET.top + rng() * (SHEET.bottom - SHEET.top);
      const a = (rng() - 0.5) * 0.5;
      const len = 18 + rng() * 70;
      line(g, x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
    }

    // Rink-side boards with the club's own (invented) sponsors.
    const ads = ['AURORA ICE', 'EMBER & GLACIER', 'NORTHLIGHT BROOMS', 'FROSTLINE GRANITE'];
    g.save();
    g.beginPath();
    g.rect(SHEET.left - 14, SHEET.top - 14, SHEET.width + 28, 14);
    g.clip();
    ads.forEach((ad, i) => {
      label(g, ad, SHEET.left + 130 + i * 262, SHEET.top - 3.5, 'rgba(210,238,250,0.75)', 10.5, 'center', 700);
    });
    g.restore();

    // Soft vignette over the sheet edges.
    const shade = g.createLinearGradient(0, SHEET.top, 0, SHEET.bottom);
    shade.addColorStop(0, 'rgba(10,40,64,0.14)');
    shade.addColorStop(0.12, 'rgba(10,40,64,0)');
    shade.addColorStop(0.88, 'rgba(10,40,64,0)');
    shade.addColorStop(1, 'rgba(10,40,64,0.16)');
    g.fillStyle = shade;
    g.fillRect(SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top);
    return c;
  }

  // ---- frame ---------------------------------------------------------------
  draw(state) {
    const g = this.ctx;
    g.drawImage(this.ice, 0, 0);
    this.drawTrails(g, state);
    if (state.phase === 'aim' || state.phase === 'charge') this.drawAim(g, state);
    if (state.phase === 'aiAim') this.drawBroom(g, state.aiBroom, TEAMS[1], state.time);
    for (const stone of state.stones) {
      if (!stone.removed) this.drawStone(g, stone, state);
    }
    if (state.sliding) this.drawSweepers(g, state);
    this.drawSparks(g, state);
    this.drawScoreboard(g, state);
    this.drawSideRail(g, state);
    this.drawBottomBar(g, state);
    if (state.banner) this.drawBanner(g, state);
    if (state.phase === 'title') this.drawTitle(g, state);
    if (state.phase === 'endSummary') this.drawEndSummary(g, state);
    if (state.phase === 'matchSummary') this.drawMatchSummary(g, state);
    if (state.showHelp) this.drawHelp(g, state);
    if (state.paused && state.phase !== 'title') this.drawPaused(g);
  }

  drawTrails(g, state) {
    for (const t of state.trails) {
      const a = clamp(t.life / 2.6, 0, 1) * (t.brushed ? 0.72 : 0.18);
      g.save();
      g.translate(t.x, t.y);
      g.rotate(t.angle);
      g.fillStyle = t.brushed ? `rgba(255,255,255,${a})` : `rgba(150,195,220,${a})`;
      g.beginPath();
      g.ellipse(0, 0, t.brushed ? 34 : 16, t.brushed ? 16 : 9, 0, 0, Math.PI * 2);
      g.fill();
      if (t.brushed) {
        g.strokeStyle = `rgba(255,255,255,${a * 0.8})`;
        g.lineWidth = 1.4;
        for (let i = -2; i <= 2; i++) line(g, -26, i * 5, 26, i * 5 + (i % 2 ? 3 : -3));
      }
      g.restore();
    }
  }

  drawAim(g, state) {
    const { broom, predicted, spin } = state.aim;
    // The stone waiting in the hack, handle set for the chosen turn.
    this.drawStone(g, {
      id: 999, team: state.turnTeam, x: HACK.x, y: HACK.y,
      angle: spin > 0 ? 0.5 : -0.5, removed: false,
    }, state);
    if (predicted) {
      g.save();
      g.setLineDash([2, 9]);
      g.strokeStyle = 'rgba(23,80,120,0.55)';
      g.lineWidth = 3;
      g.lineCap = 'round';
      g.beginPath();
      predicted.points.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
      g.stroke();
      g.setLineDash([]);
      const stop = predicted.stop;
      g.beginPath();
      g.arc(stop.x, stop.y, STONE_RADIUS, 0, Math.PI * 2);
      g.strokeStyle = predicted.hit ? 'rgba(214,69,80,0.85)' : 'rgba(23,80,120,0.7)';
      g.lineWidth = 2;
      g.stroke();
      g.restore();
    }
    this.drawBroom(g, broom, TEAMS[state.turnTeam], state.time);
    // Curl arrow beside the stone in the hack.
    const dir = spin >= 0 ? 1 : -1;
    g.save();
    g.strokeStyle = TEAMS[state.turnTeam].handle;
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(HACK.x, HACK.y, 30, dir > 0 ? -0.4 : Math.PI + 0.4, dir > 0 ? 1.5 : Math.PI - 1.5, dir < 0);
    g.stroke();
    const endA = dir > 0 ? 1.5 : Math.PI - 1.5;
    const ex = HACK.x + Math.cos(endA) * 30;
    const ey = HACK.y + Math.sin(endA) * 30;
    g.beginPath();
    g.moveTo(ex, ey);
    g.lineTo(ex - 9, ey - dir * 3);
    g.lineTo(ex - 2, ey - dir * 10);
    g.closePath();
    g.fillStyle = TEAMS[state.turnTeam].handle;
    g.fill();
    label(g, spin >= 0 ? 'IN-TURN' : 'OUT-TURN', HACK.x, HACK.y + 52, '#33566e', 11, 'center', 700);
    g.restore();
  }

  drawBroom(g, broom, team, time) {
    if (!broom) return;
    const bob = Math.sin(time * 3) * 2;
    g.save();
    g.translate(broom.x, broom.y + bob);
    g.strokeStyle = 'rgba(90,58,30,0.9)';
    g.lineWidth = 4;
    g.lineCap = 'round';
    line(g, 0, 0, 34, -52);
    roundRect(g, -17, -6, 34, 11, 4);
    g.fillStyle = team.handle;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 1.6;
    g.stroke();
    g.beginPath();
    g.arc(0, 0, 24 + Math.sin(time * 3) * 2, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(23,80,120,0.35)';
    g.stroke();
    g.restore();
  }

  drawStone(g, stone, state) {
    const team = TEAMS[stone.team];
    const counting = countingStones(state.stones);
    const isShot = counting.shot === stone;
    g.save();
    g.translate(stone.x, stone.y);
    // Shadow.
    g.beginPath();
    g.ellipse(3, 6, STONE_RADIUS * 1.02, STONE_RADIUS * 0.82, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(18,48,72,0.30)';
    g.fill();
    if (isShot && state.phase !== 'title') {
      g.beginPath();
      g.arc(0, 0, STONE_RADIUS + 6 + Math.sin(state.time * 4) * 1.6, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(255,196,64,0.95)';
      g.lineWidth = 2.6;
      g.stroke();
    }
    // Granite body.
    const body = g.createRadialGradient(-6, -7, 3, 0, 0, STONE_RADIUS + 2);
    body.addColorStop(0, '#7d8b96');
    body.addColorStop(0.55, '#55636e');
    body.addColorStop(1, '#39454f');
    g.beginPath();
    g.arc(0, 0, STONE_RADIUS, 0, Math.PI * 2);
    g.fillStyle = body;
    g.fill();
    // Speckle, fixed per stone so it rotates with the handle.
    const rng = makeRng(stone.id * 7919);
    g.save();
    g.beginPath();
    g.arc(0, 0, STONE_RADIUS - 1, 0, Math.PI * 2);
    g.clip();
    for (let i = 0; i < 42; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * (STONE_RADIUS - 2);
      g.fillStyle = rng() < 0.5 ? 'rgba(230,240,245,0.5)' : 'rgba(20,30,38,0.45)';
      g.beginPath();
      g.arc(Math.cos(a) * r, Math.sin(a) * r, 0.7 + rng() * 1.3, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    // Striking band and top plate.
    g.beginPath();
    g.arc(0, 0, STONE_RADIUS - 0.8, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(235,245,250,0.55)';
    g.lineWidth = 1.6;
    g.stroke();
    const plate = g.createRadialGradient(-3, -4, 1, 0, 0, 10.5);
    plate.addColorStop(0, '#c8d4dc');
    plate.addColorStop(1, '#8fa0ac');
    g.beginPath();
    g.arc(0, 0, 10.5, 0, Math.PI * 2);
    g.fillStyle = plate;
    g.fill();
    // Coloured handle, rotated by the stone's turn.
    g.rotate(stone.angle);
    g.strokeStyle = team.handleDark;
    g.lineWidth = 6.5;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(0, 0, 7.4, Math.PI * 0.15, Math.PI * 0.85);
    g.stroke();
    roundRect(g, -8.5, -3.4, 17, 6.8, 3.4);
    const grip = g.createLinearGradient(0, -4, 0, 4);
    grip.addColorStop(0, team.accent);
    grip.addColorStop(0.45, team.handle);
    grip.addColorStop(1, team.handleDark);
    g.fillStyle = grip;
    g.fill();
    g.beginPath();
    g.arc(0, 0, 2.4, 0, Math.PI * 2);
    g.fillStyle = '#eef6fa';
    g.fill();
    g.restore();
  }

  drawSweepers(g, state) {
    const { stone, sweeping, team } = state.sliding;
    if (!stone || stone.removed) return;
    const speed = Math.hypot(stone.vx, stone.vy);
    if (speed < 12) return;
    const ux = stone.vx / speed;
    const uy = stone.vy / speed;
    const px = -uy;
    const py = ux;
    for (const side of [-1, 1]) {
      const baseX = stone.x + ux * 46 + px * side * 42;
      const baseY = stone.y + uy * 46 + py * side * 42;
      this.drawSweeper(g, baseX, baseY, stone, side, sweeping, TEAMS[team], state.time, ux, uy, px, py);
    }
    if (sweeping) {
      label(g, 'SWEEP!', stone.x, stone.y - 58, '#0f5d78', 17, 'center', 800);
    }
  }

  drawSweeper(g, x, y, stone, side, sweeping, team, time, ux = 1, uy = 0, px = 0, py = 1) {
    const scrub = sweeping ? Math.sin(time * 26 + side * 2) * 9 : Math.sin(time * 5 + side) * 2;
    const brushX = stone.x + ux * 32 + px * (side * 13 + scrub);
    const brushY = stone.y + uy * 32 + py * (side * 13 + scrub);
    g.save();
    // Shadow and skates.
    g.beginPath();
    g.ellipse(x + 2, y + 16, 15, 6, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(18,48,72,0.25)';
    g.fill();
    // Legs in a skating stride.
    g.strokeStyle = '#22384c';
    g.lineWidth = 6;
    g.lineCap = 'round';
    line(g, x, y + 2, x - 10, y + 17);
    line(g, x, y + 2, x + 11, y + 15);
    // Torso leaning into the brush.
    const lean = sweeping ? 7 : 3;
    g.strokeStyle = team.handle;
    g.lineWidth = 11;
    line(g, x, y + 3, x + lean, y - 17);
    g.strokeStyle = team.accent;
    g.lineWidth = 3;
    line(g, x + 1, y - 3, x + lean, y - 15);
    // Head with a team cap.
    g.beginPath();
    g.arc(x + lean + 2, y - 25, 7.5, 0, Math.PI * 2);
    g.fillStyle = '#f0c8a4';
    g.fill();
    g.beginPath();
    g.arc(x + lean + 2, y - 27, 7.5, Math.PI, Math.PI * 2);
    g.fillStyle = team.handleDark;
    g.fill();
    // Arms down the broom shaft to the brush head on the ice.
    g.strokeStyle = team.handleDark;
    g.lineWidth = 5;
    line(g, x + lean, y - 14, (x + brushX) / 2 + 4, (y + brushY) / 2 - 8);
    g.strokeStyle = '#7a4d24';
    g.lineWidth = 3.4;
    line(g, x + lean + 6, y - 20, brushX, brushY);
    roundRect(g, brushX - 13, brushY - 4, 26, 8, 3);
    g.fillStyle = team.handle;
    g.fill();
    g.restore();
  }

  drawSparks(g, state) {
    for (const s of state.sparks) {
      g.beginPath();
      g.arc(s.x, s.y, 2.2 * s.life, 0, Math.PI * 2);
      g.fillStyle = `rgba(255,255,255,${clamp(s.life, 0, 1) * 0.9})`;
      g.fill();
    }
  }

  // ---- scoreboard, side rail, bottom bar -----------------------------------
  drawScoreboard(g, state) {
    panel(g, 40, 16, 1028, 118);
    label(g, 'AURORA HOUSE', 66, 52, INK, 25, 'left', 800);
    label(g, 'CURLING CLUB', 67, 76, DIM, 13, 'left', 700);
    label(g, `${state.difficultyLabel} · ${state.endsTotal} ENDS`, 67, 102, DIM, 12, 'left', 600);

    // End-by-end table.
    const tableX = 318;
    const colW = 44;
    const ends = state.endsTotal;
    label(g, 'END', tableX, 44, DIM, 11, 'left', 700);
    for (let e = 0; e < ends; e++) {
      const x = tableX + 132 + e * colW;
      const current = e === state.end - 1 && state.phase !== 'matchSummary';
      if (current) {
        roundRect(g, x - 19, 30, 38, 82, 8);
        g.fillStyle = 'rgba(255,196,64,0.16)';
        g.fill();
      }
      label(g, String(e + 1), x, 44, current ? '#ffc440' : DIM, 12, 'center', 700);
    }
    label(g, 'TOT', tableX + 132 + ends * colW + 10, 44, DIM, 11, 'center', 700);
    TEAMS.forEach((team, t) => {
      const y = 74 + t * 34;
      g.beginPath();
      g.arc(tableX + 8, y - 6, 8, 0, Math.PI * 2);
      g.fillStyle = team.handle;
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.7)';
      g.lineWidth = 1.4;
      g.stroke();
      label(g, team.name, tableX + 24, y, INK, 15, 'left', 800);
      for (let e = 0; e < ends; e++) {
        const x = tableX + 132 + e * colW;
        const value = state.scores[e] ? state.scores[e][t] : null;
        label(g, value === null ? '·' : String(value), x, y + 2, value ? INK : DIM, 19, 'center', 800);
      }
      label(g, String(state.totals[t]), tableX + 132 + ends * colW + 10, y + 3, '#ffc440', 24, 'center', 800);
    });

    // End, hammer and stones remaining.
    const rx = 1068 - 190;
    label(g, `END ${Math.min(state.end, state.endsTotal)} / ${state.endsTotal}`, rx, 50, INK, 21, 'left', 800);
    const hammerTeam = TEAMS[state.hammer];
    roundRect(g, rx, 62, 168, 30, 8);
    g.fillStyle = 'rgba(255,196,64,0.15)';
    g.fill();
    g.strokeStyle = 'rgba(255,196,64,0.55)';
    g.stroke();
    drawHammer(g, rx + 18, 77);
    label(g, `${hammerTeam.name} HAMMER`, rx + 34, 82, '#ffd97a', 13, 'left', 800);
    TEAMS.forEach((team, t) => {
      const y = 112 + t * 0; // pips share one row, split by team below
      void y;
      const left = state.stonesPerTeam - state.thrown[t];
      for (let i = 0; i < state.stonesPerTeam; i++) {
        g.beginPath();
        g.arc(rx + 8 + i * 15 + t * 102, 112, 6.4, 0, Math.PI * 2);
        g.fillStyle = i < left ? team.handle : 'rgba(255,255,255,0.14)';
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.45)';
        g.lineWidth = 1;
        g.stroke();
      }
    });
  }

  drawSideRail(g, state) {
    panel(g, 1082, 16, 182, 706);
    label(g, 'THE HOUSE', 1173, 44, INK, 14, 'center', 800);
    this.drawHouseInset(g, state, 1173, 148, 0.56);
    const counting = countingStones(state.stones);
    const text = counting.team === -1
      ? 'House is empty'
      : `${TEAMS[counting.team].name} counting ${counting.count}`;
    label(g, text, 1173, 252, counting.team === -1 ? DIM : TEAMS[counting.team].accent, 13.5, 'center', 700);

    label(g, 'SHOT CALL', 1173, 292, DIM, 11, 'center', 700);
    for (const b of state.buttons.filter((b) => b.group === 'call')) {
      this.drawButton(g, b, state);
    }
    label(g, 'TURN', 1173, 506, DIM, 11, 'center', 700);
    for (const b of state.buttons.filter((b) => b.group === 'turn')) {
      this.drawButton(g, b, state);
    }
    for (const b of state.buttons.filter((b) => b.group === 'rail')) {
      this.drawButton(g, b, state);
    }
  }

  drawHouseInset(g, state, cx, cy, scale) {
    g.save();
    g.translate(cx, cy);
    const colours = ['#2e6fb7', '#f4fafc', '#d64550', '#f7fbfd'];
    HOUSE.rings.forEach((r, i) => {
      g.beginPath();
      g.arc(0, 0, r * scale, 0, Math.PI * 2);
      g.fillStyle = colours[i];
      g.fill();
    });
    g.strokeStyle = 'rgba(23,51,74,0.5)';
    g.lineWidth = 1.4;
    line(g, -HOUSE.rings[0] * scale, 0, HOUSE.rings[0] * scale, 0);
    line(g, 0, -HOUSE.rings[0] * scale, 0, HOUSE.rings[0] * scale);
    g.beginPath();
    g.arc(0, 0, 4, 0, Math.PI * 2);
    g.fillStyle = '#17334a';
    g.fill();
    const counting = countingStones(state.stones);
    for (const stone of state.stones) {
      if (stone.removed || distanceToButton(stone) > HOUSE.rings[0]) continue;
      const x = (stone.x - HOUSE.x) * scale;
      const y = (stone.y - HOUSE.y) * scale;
      g.beginPath();
      g.arc(x, y, STONE_RADIUS * scale, 0, Math.PI * 2);
      g.fillStyle = '#4c5a66';
      g.fill();
      g.beginPath();
      g.arc(x, y, STONE_RADIUS * scale * 0.52, 0, Math.PI * 2);
      g.fillStyle = TEAMS[stone.team].handle;
      g.fill();
      if (counting.shot === stone) {
        g.beginPath();
        g.arc(x, y, STONE_RADIUS * scale + 3.4, 0, Math.PI * 2);
        g.strokeStyle = '#ffc440';
        g.lineWidth = 2.2;
        g.stroke();
      }
    }
    g.restore();
  }

  drawButton(g, b, state) {
    const hover = state.hoverId === b.id;
    roundRect(g, b.x, b.y, b.w, b.h, 9);
    g.fillStyle = b.active
      ? 'rgba(255,196,64,0.92)'
      : hover && !b.disabled ? 'rgba(120,190,225,0.34)' : 'rgba(120,190,225,0.16)';
    g.fill();
    g.strokeStyle = b.active ? '#ffe1a0' : 'rgba(160,220,245,0.4)';
    g.lineWidth = 1.4;
    g.stroke();
    label(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 5, b.active ? '#17334a' : b.disabled ? 'rgba(234,246,251,0.4)' : INK, b.fontSize || 13, 'center', 800);
  }

  drawBottomBar(g, state) {
    panel(g, 40, 734, 1224, 54);
    label(g, state.instruction, 62, 768, INK, 15.5, 'left', 650);
    if (state.phase === 'aim' || state.phase === 'charge') {
      this.drawWeightMeter(g, state);
    } else if (state.phase === 'sliding') {
      const team = TEAMS[state.sliding.team];
      label(g, state.sliding.sweeping ? 'SWEEPING — line held' : `${team.name} stone running…`,
        1244, 768, team.accent, 15, 'right', 750);
    }
  }

  drawWeightMeter(g, state) {
    const x = 700;
    const y = 744;
    const w = 520;
    const h = 17;
    label(g, 'WEIGHT', x, y - 7, DIM, 10.5, 'left', 700);
    // Zones for each named weight.
    const zones = [[0, '#7fb6cc'], [0.285, '#57c785'], [0.40, '#ffc440'], [0.63, '#ff8a5c']];
    zones.forEach(([from, colour], i) => {
      const to = i + 1 < zones.length ? zones[i + 1][0] : 1;
      g.fillStyle = colour;
      g.globalAlpha = 0.34;
      g.fillRect(x + from * w, y, (to - from) * w, h);
      g.globalAlpha = 1;
    });
    roundRect(g, x, y, w, h, 6);
    g.strokeStyle = 'rgba(220,245,255,0.55)';
    g.lineWidth = 1.4;
    g.stroke();
    for (const call of WEIGHT_CALLS) {
      const cx = x + call.at * w;
      line(g, cx, y - 3, cx, y + h + 3);
      g.strokeStyle = 'rgba(234,246,251,0.7)';
      label(g, call.label, cx, y + h + 15, call.id === state.aim.call ? '#ffc440' : DIM, 10, 'center', 700);
    }
    const charge = state.aim.charge;
    if (charge > 0) {
      roundRect(g, x, y, Math.max(10, charge * w), h, 6);
      const grad = g.createLinearGradient(x, 0, x + w, 0);
      grad.addColorStop(0, '#57c785');
      grad.addColorStop(0.55, '#ffc440');
      grad.addColorStop(1, '#e5484d');
      g.fillStyle = grad;
      g.fill();
    }
    const call = WEIGHT_CALLS.find((c) => c.id === state.aim.call);
    if (call) {
      const cx = x + call.at * w;
      g.beginPath();
      g.moveTo(cx - 6, y - 12);
      g.lineTo(cx + 6, y - 12);
      g.lineTo(cx, y - 4);
      g.closePath();
      g.fillStyle = '#ffc440';
      g.fill();
    }
  }

  drawBanner(g, state) {
    const { title, sub, team } = state.banner;
    g.save();
    g.globalAlpha = clamp(state.banner.life, 0, 1);
    roundRect(g, 330, 196, 620, sub ? 92 : 66, 16);
    g.fillStyle = 'rgba(8,28,44,0.88)';
    g.fill();
    g.strokeStyle = team >= 0 ? TEAMS[team].accent : 'rgba(255,196,64,0.8)';
    g.lineWidth = 2;
    g.stroke();
    label(g, title, 640, sub ? 240 : 238, INK, 30, 'center', 800);
    if (sub) label(g, sub, 640, 268, DIM, 15, 'center', 600);
    g.restore();
  }

  drawTitle(g, state) {
    g.fillStyle = 'rgba(5,18,30,0.58)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(g, 330, 150, 620, 500);
    label(g, 'AURORA HOUSE', 640, 232, INK, 54, 'center', 800);
    label(g, 'C U R L I N G', 640, 272, '#7fe3f0', 26, 'center', 800);
    label(g, 'Ember vs Glacier · draw, guard, take out — and sweep!', 640, 306, DIM, 15.5, 'center', 600);
    for (const b of state.buttons.filter((b) => b.group === 'title')) {
      this.drawButton(g, b, state);
    }
    label(g, 'Mouse aims the broom · hold & release sets the weight', 640, 560, DIM, 14, 'center', 600);
    label(g, 'A / D choose the turn · hold mouse or SPACE to sweep', 640, 584, DIM, 14, 'center', 600);
    label(g, 'Closest stone to the button scores the end. Hammer throws last.', 640, 616, 'rgba(159,195,212,0.8)', 13, 'center', 600);
  }

  drawEndSummary(g, state) {
    const s = state.endResult;
    g.fillStyle = 'rgba(5,18,30,0.45)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(g, 400, 238, 480, 300);
    label(g, `END ${s.end} COMPLETE`, 640, 292, DIM, 15, 'center', 700);
    const title = s.team === -1 ? 'BLANK END' : `${TEAMS[s.team].name} +${s.count}`;
    label(g, title, 640, 340, s.team === -1 ? INK : TEAMS[s.team].accent, 42, 'center', 800);
    label(g, s.note, 640, 374, DIM, 15, 'center', 600);
    label(g, `EMBER ${state.totals[0]}  —  ${state.totals[1]} GLACIER`, 640, 420, INK, 21, 'center', 800);
    label(g, s.team === -1
      ? `${TEAMS[state.hammer].name} keeps the hammer`
      : `${TEAMS[state.hammer].name} has the hammer next end`, 640, 450, '#ffd97a', 14.5, 'center', 700);
    for (const b of state.buttons.filter((b) => b.group === 'summary')) {
      this.drawButton(g, b, state);
    }
  }

  drawMatchSummary(g, state) {
    const winner = state.totals[0] === state.totals[1] ? -1 : state.totals[0] > state.totals[1] ? 0 : 1;
    g.fillStyle = 'rgba(5,18,30,0.55)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(g, 360, 218, 560, 340);
    label(g, 'MATCH RESULT', 640, 276, DIM, 15, 'center', 700);
    label(g, winner === -1 ? 'A DRAW' : `${TEAMS[winner].name} WINS`, 640, 330,
      winner === -1 ? INK : TEAMS[winner].accent, 48, 'center', 800);
    label(g, `EMBER ${state.totals[0]}  —  ${state.totals[1]} GLACIER`, 640, 380, INK, 24, 'center', 800);
    label(g, winner === 0 ? 'The club trophy stays with Ember tonight.'
      : winner === 1 ? 'Glacier takes the trophy. Run it back?'
      : 'Honours even on the Aurora ice.', 640, 416, DIM, 15, 'center', 600);
    for (const b of state.buttons.filter((b) => b.group === 'summary')) {
      this.drawButton(g, b, state);
    }
  }

  drawHelp(g, state) {
    g.fillStyle = 'rgba(5,18,30,0.66)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(g, 300, 120, 680, 560);
    label(g, 'HOW TO PLAY', 640, 172, INK, 30, 'center', 800);
    const rows = [
      ['Aim', 'Move the mouse to place the broom. The dotted line previews the curl.'],
      ['Turn', 'A / D or the TURN buttons pick in-turn or out-turn. Stones curl late.'],
      ['Weight', 'Hold mouse or SPACE, release at the weight you called.'],
      ['Sweep', 'While your stone runs, hold mouse or SPACE. Sweeping carries it'],
      ['', 'farther and holds its line — watch the brush trail polish the ice.'],
      ['Scoring', 'Only the team with the closest stone scores, one per stone'],
      ['', 'nearer than the opponent\u2019s best. Blank ends keep the hammer.'],
      ['Hammer', 'The hammer team throws last each end — a real advantage.'],
      ['Keys', '1–4 shot calls · P pause · M mute · R restart · H help'],
    ];
    rows.forEach(([head, text], i) => {
      const y = 222 + i * 40;
      label(g, head, 356, y, '#7fe3f0', 15.5, 'left', 800);
      label(g, text, 470, y, INK, 15.5, 'left', 550);
    });
    for (const b of state.buttons.filter((b) => b.group === 'help')) {
      this.drawButton(g, b, state);
    }
    void state;
  }

  drawPaused(g) {
    g.fillStyle = 'rgba(5,18,30,0.5)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    label(g, 'PAUSED', 640, 410, INK, 44, 'center', 800);
    label(g, 'Press P to resume', 640, 446, DIM, 16, 'center', 600);
  }
}

// ---- small drawing helpers -------------------------------------------------
export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function panel(g, x, y, w, h) {
  roundRect(g, x, y, w, h, 16);
  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, 'rgba(18,48,72,0.94)');
  grad.addColorStop(1, 'rgba(10,32,52,0.94)');
  g.fillStyle = grad;
  g.fill();
  g.strokeStyle = 'rgba(140,205,238,0.35)';
  g.lineWidth = 1.6;
  g.stroke();
}

function line(g, x1, y1, x2, y2) {
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

function label(g, text, x, y, colour, size, align = 'left', weight = 600) {
  g.fillStyle = colour;
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.fillText(text, x, y);
}

function drawHammer(g, x, y) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.6);
  g.fillStyle = '#c98d4b';
  g.fillRect(-2.4, -2, 4.8, 15);
  roundRect(g, -9, -10, 18, 9, 3);
  g.fillStyle = '#d7e6ee';
  g.fill();
  g.strokeStyle = 'rgba(23,51,74,0.6)';
  g.lineWidth = 1;
  g.stroke();
  g.restore();
}
