// All drawing for Aurora House Curling: an aurora-lit title menu, a
// pre-rendered pebbled ice sheet with living aurora ribbons painted across
// it, granite stones, detailed sweepers, a tactical HUD (counting, shot
// suggestion, predicted outcome, ice condition) and celebration particles.

import {
  BACK_LINE_X, CENTER_LINE_Y, HACK, HOG_LINE_X, HOUSE, RIBBON_KINDS, RIVAL,
  SHEET, STONE_RADIUS, TEAMS, TEE_LINE_X, VIEW, WEIGHT_CALLS, clamp, makeRng,
} from './config.js';
import { countingStones } from './ai.js';
import { distanceToButton } from './physics.js';

const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
const INK = '#eaf6fb';
const DIM = '#9fc3d4';
const GOLD = '#ffc440';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ice = this.paintIce();
    const rng = makeRng(424242);
    this.stars = Array.from({ length: 220 }, () => ({
      x: rng() * VIEW.width, y: rng() * 470, r: 0.6 + rng() * 1.7,
      tw: rng() * Math.PI * 2,
    }));
  }

  // ---- static ice, painted once -------------------------------------------
  paintIce() {
    const c = document.createElement('canvas');
    c.width = VIEW.width;
    c.height = VIEW.height;
    const g = c.getContext('2d');
    const rng = makeRng(20261230);

    const arena = g.createRadialGradient(560, 420, 120, 640, 420, 980);
    arena.addColorStop(0, '#16324a');
    arena.addColorStop(0.55, '#0d2236');
    arena.addColorStop(1, '#061422');
    g.fillStyle = arena;
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    // Floodlight glows in the rafters.
    for (const fx of [180, 548, 916]) {
      const glow = g.createRadialGradient(fx, 120, 8, fx, 120, 300);
      glow.addColorStop(0, 'rgba(190,230,255,0.20)');
      glow.addColorStop(1, 'rgba(190,230,255,0)');
      g.fillStyle = glow;
      g.fillRect(fx - 300, 0, 600, 420);
    }

    // Boards around the sheet.
    roundRect(g, SHEET.left - 14, SHEET.top - 14, SHEET.width + 28, SHEET.bottom - SHEET.top + 28, 18);
    const board = g.createLinearGradient(0, SHEET.top - 14, 0, SHEET.bottom + 14);
    board.addColorStop(0, '#2b5570');
    board.addColorStop(1, '#17334a');
    g.fillStyle = board;
    g.fill();
    g.strokeStyle = 'rgba(160,220,245,0.4)';
    g.lineWidth = 2;
    g.stroke();

    // The ice itself, with a cold sheen running down its length.
    const iceGrad = g.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
    iceGrad.addColorStop(0, '#d4e9f2');
    iceGrad.addColorStop(0.4, '#f2f9fb');
    iceGrad.addColorStop(0.75, '#e6f2f7');
    iceGrad.addColorStop(1, '#cfe4ef');
    g.fillStyle = iceGrad;
    g.fillRect(SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top);

    // Frost patches and polished reflection streaks frozen into the sheet.
    for (let i = 0; i < 46; i++) {
      const x = SHEET.left + rng() * SHEET.width;
      const y = SHEET.top + rng() * (SHEET.bottom - SHEET.top);
      const r = 26 + rng() * 90;
      const frost = g.createRadialGradient(x, y, 2, x, y, r);
      frost.addColorStop(0, `rgba(255,255,255,${0.10 + rng() * 0.14})`);
      frost.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = frost;
      g.beginPath();
      g.ellipse(x, y, r, r * 0.45, rng() * 0.6 - 0.3, 0, Math.PI * 2);
      g.fill();
    }
    g.save();
    g.beginPath();
    g.rect(SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top);
    g.clip();
    for (let i = 0; i < 9; i++) {
      const x = SHEET.left + i * 128 + rng() * 40;
      const streak = g.createLinearGradient(x, SHEET.top, x + 90, SHEET.bottom);
      streak.addColorStop(0, 'rgba(255,255,255,0)');
      streak.addColorStop(0.5, 'rgba(255,255,255,0.13)');
      streak.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = streak;
      g.beginPath();
      g.moveTo(x, SHEET.top);
      g.lineTo(x + 46, SHEET.top);
      g.lineTo(x + 130, SHEET.bottom);
      g.lineTo(x + 84, SHEET.bottom);
      g.closePath();
      g.fill();
    }
    g.restore();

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
    g.translate(352, CENTER_LINE_Y);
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
    g.strokeStyle = 'rgba(46,180,150,0.45)';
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
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.lineWidth = 1;
    for (let i = 0; i < 170; i++) {
      const x = SHEET.left + rng() * SHEET.width;
      const y = SHEET.top + rng() * (SHEET.bottom - SHEET.top);
      const a = (rng() - 0.5) * 0.5;
      const len = 18 + rng() * 80;
      line(g, x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
    }

    // Rink-side boards with the club's own (invented) sponsors.
    const ads = ['AURORA ICE', 'EMBER & GLACIER', 'NORTHLIGHT BROOMS', 'FROSTLINE GRANITE'];
    g.save();
    g.beginPath();
    g.rect(SHEET.left - 14, SHEET.top - 14, SHEET.width + 28, 14);
    g.clip();
    ads.forEach((ad, i) => {
      label(g, ad, SHEET.left + 130 + i * 262, SHEET.top - 3.5, 'rgba(210,238,250,0.8)', 10.5, 'center', 700);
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
    if (state.phase === 'title') {
      this.drawMenu(g, state);
      if (state.showHelp) this.drawHelp(g, state);
      return;
    }
    g.drawImage(this.ice, 0, 0);
    this.drawAuroraSheen(g, state);

    // World layer under a gentle camera lean toward the action.
    g.save();
    g.beginPath();
    g.rect(SHEET.left - 14, SHEET.top - 14, SHEET.width + 28, SHEET.bottom - SHEET.top + 28);
    g.clip();
    const cam = state.camera || { scale: 1, x: 548, y: SHEET.centerY };
    // Impact shudder: a few pixels on a heavy hit, decaying fast; the HUD
    // outside this layer stays put, so it reads as granite, not seasickness.
    const shake = state.shakeAmp || 0;
    const shakeX = shake * Math.sin(state.time * 91);
    const shakeY = shake * Math.cos(state.time * 113) * 0.7;
    g.translate(cam.x + shakeX, cam.y + shakeY);
    g.scale(cam.scale, cam.scale);
    g.translate(-cam.x, -cam.y);
    g.drawImage(this.ice, 0, 0);
    this.drawRibbons(g, state);
    if (state.mode === 'challenge' && state.challenge?.def.guardZone) {
      this.drawGuardZone(g, state.challenge.def.guardZone);
    }
    this.drawTrails(g, state);
    if (state.phase === 'aim' || state.phase === 'charge') this.drawAim(g, state);
    if (state.phase === 'aiAim') {
      this.drawSkip(g, state.aiBroom, TEAMS[1], state.time);
    }
    const frameStones = state.phase === 'replay' && state.replayFrame
      ? state.replayFrame.stones : state.stones;
    for (const stone of frameStones) {
      if (!stone.removed) this.drawStone(g, stone, state, frameStones);
    }
    if (state.phase === 'replay' && state.replayFrame) {
      this.drawReplaySweepers(g, state);
    } else if (state.sliding) {
      this.drawSweepers(g, state);
    }
    this.drawSparks(g, state);
    this.drawParticles(g, state);
    this.drawImpacts(g, state);
    g.restore();

    this.drawScoreboard(g, state);
    this.drawSideRail(g, state);
    this.drawBottomBar(g, state);
    if (state.phase === 'replay') this.drawReplayBadge(g, state);
    if (state.banner) this.drawBanner(g, state);
    if (state.phase === 'endSummary') this.drawEndSummary(g, state);
    if (state.phase === 'matchSummary') this.drawMatchSummary(g, state);
    if (state.phase === 'challengeResult') this.drawChallengeResult(g, state);
    if (state.phase === 'endSummary' || state.phase === 'matchSummary' || state.phase === 'challengeResult') {
      this.drawParticles(g, state);
    }
    if (state.showHelp) this.drawHelp(g, state);
    if (state.paused) this.drawPaused(g);
  }

  // Animated aurora light washing over the arena and reflecting on the ice.
  drawAuroraSheen(g, state) {
    const t = state.time;
    g.save();
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      for (let x = -40; x <= VIEW.width + 40; x += 24) {
        const y = 18 + i * 20 + Math.sin(x / 210 + t * 0.35 + i * 1.7) * 13;
        x === -40 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.strokeStyle = ['rgba(64,224,178,0.16)', 'rgba(84,160,255,0.13)', 'rgba(190,120,255,0.10)'][i];
      g.lineWidth = 15 - i * 3;
      g.lineCap = 'round';
      g.stroke();
    }
    // Slow reflection bands drifting across the sheet surface.
    g.beginPath();
    g.rect(SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top);
    g.clip();
    for (let i = 0; i < 2; i++) {
      const x = ((t * 26 + i * 520) % 1500) - 260;
      const grad = g.createLinearGradient(x, 0, x + 240, 0);
      const colour = i ? '190,120,255' : '64,224,178';
      grad.addColorStop(0, `rgba(${colour},0)`);
      grad.addColorStop(0.5, `rgba(${colour},0.055)`);
      grad.addColorStop(1, `rgba(${colour},0)`);
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(x, SHEET.top);
      g.lineTo(x + 240, SHEET.top);
      g.lineTo(x + 90, SHEET.bottom);
      g.lineTo(x - 150, SHEET.bottom);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  // The aurora ribbons themselves: slanted bands of charged ice. What you
  // see is what the physics does — cold runs long and curls, warm checks up.
  drawRibbons(g, state) {
    const t = state.time;
    g.save();
    g.beginPath();
    g.rect(SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top);
    g.clip();
    state.ice.ribbons.forEach((ribbon, ribbonIndex) => {
      const kind = RIBBON_KINDS[ribbon.kind];
      g.save();
      g.translate(ribbon.x, ribbon.y);
      g.rotate(ribbon.angle);
      const grad = g.createLinearGradient(-ribbon.w / 2, 0, ribbon.w / 2, 0);
      grad.addColorStop(0, `${kind.colours[0]}0)`);
      grad.addColorStop(0.28, `${kind.colours[0]}0.24)`);
      grad.addColorStop(0.55, `${kind.colours[1]}0.30)`);
      grad.addColorStop(1, `${kind.colours[1]}0)`);
      g.fillStyle = grad;
      g.fillRect(-ribbon.w / 2, -420, ribbon.w, 840);
      // Shimmering curtain strands inside the band.
      for (let i = 0; i < 7; i++) {
        const sx = -ribbon.w / 2 + (i + 0.5) * (ribbon.w / 7)
          + Math.sin(t * 1.6 + i * 1.3 + ribbon.x) * 4;
        g.strokeStyle = `${kind.colours[i % 2]}${0.20 + 0.12 * Math.sin(t * 2.2 + i * 2.1)})`;
        g.lineWidth = 3.2;
        g.beginPath();
        for (let y = -320; y <= 320; y += 32) {
          const xx = sx + Math.sin(y / 90 + t * 1.4 + i) * 5;
          y === -320 ? g.moveTo(xx, y) : g.lineTo(xx, y);
        }
        g.stroke();
      }
      // Bright edges so the boundary reads at a glance.
      g.strokeStyle = `${kind.colours[0]}0.55)`;
      g.lineWidth = 2;
      line(g, -ribbon.w / 2, -330, -ribbon.w / 2, 330);
      line(g, ribbon.w / 2, -330, ribbon.w / 2, 330);
      g.restore();
      // Label riding the band near the top boards.
      const labelY = SHEET.top + 34 + ribbonIndex * 30;
      const labelX = ribbon.x + Math.tan(ribbon.angle) * (ribbon.y - labelY);
      g.save();
      g.translate(labelX, labelY);
      g.rotate(ribbon.angle);
      roundRect(g, -62, -13, 124, 22, 11);
      g.fillStyle = 'rgba(8,30,48,0.72)';
      g.fill();
      g.strokeStyle = `${kind.colours[0]}0.8)`;
      g.lineWidth = 1.2;
      g.stroke();
      label(g, kind.label, 0, 3, '#eafff6', 10.5, 'center', 800);
      g.restore();
    });
    g.restore();
  }

  drawGuardZone(g, zone) {
    g.save();
    g.setLineDash([8, 7]);
    roundRect(g, zone.x - zone.w / 2, zone.y - zone.h / 2, zone.w, zone.h, 12);
    g.fillStyle = 'rgba(255,196,64,0.13)';
    g.fill();
    g.strokeStyle = 'rgba(255,196,64,0.9)';
    g.lineWidth = 2.4;
    g.stroke();
    g.setLineDash([]);
    label(g, 'GUARD ZONE', zone.x, zone.y - zone.h / 2 - 10, '#8a5a00', 12, 'center', 800);
    g.restore();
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
    const team = TEAMS[state.turnTeam];
    // Thrower crouched in the hack behind the stone.
    this.drawThrower(g, HACK.x - 46, HACK.y + 8, team, state.time);
    this.drawStone(g, {
      id: 999, team: state.turnTeam, x: HACK.x, y: HACK.y,
      angle: spin > 0 ? 0.5 : -0.5, removed: false,
    }, state, state.stones);
    if (predicted) {
      g.save();
      // Glowing aurora preview line: the bend through the ribbons is real.
      g.lineCap = 'round';
      g.lineJoin = 'round';
      for (const [width, style] of [
        [11, 'rgba(64,224,178,0.20)'],
        [5.5, 'rgba(64,224,178,0.38)'],
      ]) {
        g.strokeStyle = style;
        g.lineWidth = width;
        g.beginPath();
        predicted.points.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
        g.stroke();
      }
      g.setLineDash([2, 9]);
      g.strokeStyle = 'rgba(16,70,104,0.75)';
      g.lineWidth = 3;
      g.beginPath();
      predicted.points.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
      g.stroke();
      g.setLineDash([]);
      const stop = predicted.stop;
      const pulse = Math.sin(state.time * 4.5) * 2.2;
      g.beginPath();
      g.arc(stop.x, stop.y, STONE_RADIUS + 3 + pulse, 0, Math.PI * 2);
      g.strokeStyle = predicted.hit ? 'rgba(214,69,80,0.95)' : 'rgba(16,110,90,0.9)';
      g.lineWidth = 2.8;
      g.stroke();
      g.beginPath();
      g.arc(stop.x, stop.y, 3.4, 0, Math.PI * 2);
      g.fillStyle = predicted.hit ? '#d64550' : '#106e5a';
      g.fill();
      label(g, 'STOPS HERE', stop.x, stop.y - STONE_RADIUS - 12, '#0d5c4c', 11, 'center', 800);
      if (predicted.hitPoint) {
        const hp = predicted.hitPoint;
        g.strokeStyle = '#d64550';
        g.lineWidth = 3;
        g.lineCap = 'round';
        line(g, hp.x - 8, hp.y - 8, hp.x + 8, hp.y + 8);
        line(g, hp.x - 8, hp.y + 8, hp.x + 8, hp.y - 8);
        label(g, 'CONTACT', hp.x, hp.y - 22, '#a02330', 11, 'center', 800);
      }
      g.restore();
    }
    this.drawSkip(g, broom, team, state.time);
    // Curl arrow beside the stone in the hack.
    const dir = spin >= 0 ? 1 : -1;
    g.save();
    g.strokeStyle = team.handle;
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
    g.fillStyle = team.handle;
    g.fill();
    label(g, spin >= 0 ? 'IN-TURN' : 'OUT-TURN', HACK.x, HACK.y + 54, '#33566e', 11, 'center', 700);
    g.restore();
  }

  // The skip standing at the broom, calling the line.
  drawSkip(g, broom, team, time) {
    if (!broom) return;
    const bob = Math.sin(time * 3) * 2;
    this.drawFigure(g, broom.x + 16, broom.y + 58 + bob, team, {
      lean: -2, armTo: { x: broom.x + 14, y: broom.y - 22 }, stride: 4,
    });
    g.save();
    g.translate(broom.x, broom.y + bob);
    g.strokeStyle = 'rgba(90,58,30,0.95)';
    g.lineWidth = 4;
    g.lineCap = 'round';
    line(g, 0, 0, 26, -46);
    roundRect(g, -17, -6, 34, 11, 4);
    g.fillStyle = team.handle;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 1.6;
    g.stroke();
    g.beginPath();
    g.arc(0, 0, 24 + Math.sin(time * 3) * 2, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(23,80,120,0.4)';
    g.lineWidth = 2;
    g.stroke();
    g.restore();
  }

  drawThrower(g, x, y, team, time) {
    // Crouched delivery pose: low hips, one leg trailing, hand on handle.
    g.save();
    g.translate(x, y);
    g.scale(1.3, 1.3);
    g.translate(-x, -y);
    g.beginPath();
    g.ellipse(x + 6, y + 18, 22, 7, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(18,48,72,0.28)';
    g.fill();
    g.strokeStyle = '#22384c';
    g.lineWidth = 7;
    g.lineCap = 'round';
    line(g, x, y + 4, x + 14, y + 16);        // front leg bent
    line(g, x, y + 4, x - 22, y + 14);        // trailing leg
    g.fillStyle = '#14242f';
    g.beginPath(); g.ellipse(x + 17, y + 17, 7, 3.4, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x - 25, y + 15, 7, 3.4, 0, 0, Math.PI * 2); g.fill();
    // Jacket torso leaning over the stone.
    g.beginPath();
    g.moveTo(x - 8, y + 6);
    g.lineTo(x + 16, y - 8 + Math.sin(time * 2.4) * 1.2);
    g.lineTo(x + 24, y - 2);
    g.lineTo(x + 4, y + 10);
    g.closePath();
    g.fillStyle = team.handle;
    g.fill();
    g.strokeStyle = team.accent;
    g.lineWidth = 3;
    line(g, x - 2, y + 4, x + 18, y - 6);
    // Arm reaching to the handle, head with cap.
    g.strokeStyle = team.handleDark;
    g.lineWidth = 5.5;
    line(g, x + 18, y - 4, x + 32, y + 2);
    g.beginPath();
    g.arc(x + 24, y - 14, 8, 0, Math.PI * 2);
    g.fillStyle = '#f0c8a4';
    g.fill();
    g.beginPath();
    g.arc(x + 24, y - 16, 8, Math.PI * 0.95, Math.PI * 2.05);
    g.fillStyle = team.handleDark;
    g.fill();
    roundRect(g, x + 28, y - 17, 9, 3.4, 1.7);
    g.fillStyle = team.handleDark;
    g.fill();
    g.restore();
  }

  // A proper little curler: jacket, trousers, shoes, cap, arms.
  drawFigure(g, x, y, team, pose = {}) {
    const lean = pose.lean ?? 4;
    const stride = pose.stride ?? 10;
    g.save();
    g.beginPath();
    g.ellipse(x + 2, y + 19, 16, 6, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(18,48,72,0.28)';
    g.fill();
    // Trousers in a skating stride, with shoes.
    g.strokeStyle = '#22384c';
    g.lineWidth = 6.5;
    g.lineCap = 'round';
    line(g, x, y + 2, x - stride, y + 17);
    line(g, x, y + 2, x + stride + 1, y + 15);
    g.fillStyle = '#14242f';
    g.beginPath(); g.ellipse(x - stride - 2, y + 18, 6.5, 3.2, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x + stride + 4, y + 16, 6.5, 3.2, 0, 0, Math.PI * 2); g.fill();
    // Jacket: a tapered torso with a team stripe and zip.
    g.beginPath();
    g.moveTo(x - 8, y + 5);
    g.lineTo(x + lean - 7, y - 17);
    g.lineTo(x + lean + 8, y - 17);
    g.lineTo(x + 8, y + 5);
    g.closePath();
    const jacket = g.createLinearGradient(x - 8, 0, x + 10, 0);
    jacket.addColorStop(0, team.handleDark);
    jacket.addColorStop(0.55, team.handle);
    jacket.addColorStop(1, team.handleDark);
    g.fillStyle = jacket;
    g.fill();
    g.strokeStyle = team.accent;
    g.lineWidth = 2.6;
    line(g, x + lean - 6, y - 9, x + lean + 7, y - 9);
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 1.6;
    line(g, x + lean + 1, y - 16, x + 1, y + 4);
    // Head, hair and cap with brim.
    g.beginPath();
    g.arc(x + lean + 2, y - 25, 7.8, 0, Math.PI * 2);
    g.fillStyle = '#f0c8a4';
    g.fill();
    g.beginPath();
    g.arc(x + lean - 4, y - 21, 3.6, 0, Math.PI * 2);
    g.fillStyle = '#4a3220';
    g.fill();
    g.beginPath();
    g.arc(x + lean + 2, y - 27, 7.8, Math.PI, Math.PI * 2);
    g.fillStyle = team.handleDark;
    g.fill();
    roundRect(g, x + lean + 6, y - 28, 9, 3.4, 1.7);
    g.fillStyle = team.handleDark;
    g.fill();
    // Arms: to a target point if given, else down the broom shaft.
    if (pose.armTo) {
      g.strokeStyle = team.handleDark;
      g.lineWidth = 5;
      line(g, x + lean + 4, y - 13, pose.armTo.x, pose.armTo.y);
      g.beginPath();
      g.arc(pose.armTo.x, pose.armTo.y, 3.4, 0, Math.PI * 2);
      g.fillStyle = '#f0c8a4';
      g.fill();
    }
    g.restore();
  }

  drawStone(g, stone, state, allStones) {
    const team = TEAMS[stone.team];
    const counting = countingStones(allStones || state.stones);
    const isShot = counting.shot === stone;
    g.save();
    g.translate(stone.x, stone.y);
    // Elastic pop in the instant after a collision, scaled by impact.
    if (stone.pop) {
      const age = stone.popAge || 0;
      const s = 1 + 0.15 * stone.pop * Math.exp(-age * 9) * Math.cos(age * 40);
      g.scale(s, s);
    }
    g.beginPath();
    g.ellipse(4, 7, STONE_RADIUS * 1.08, STONE_RADIUS * 0.85, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(18,48,72,0.34)';
    g.fill();
    if (stone.challengeTarget) {
      g.beginPath();
      g.arc(0, 0, STONE_RADIUS + 7 + Math.sin(state.time * 4) * 1.6, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(214,69,80,0.9)';
      g.setLineDash([6, 5]);
      g.lineWidth = 2.6;
      g.stroke();
      g.setLineDash([]);
    } else if (isShot && state.phase !== 'title') {
      g.beginPath();
      g.arc(0, 0, STONE_RADIUS + 6 + Math.sin(state.time * 4) * 1.6, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(255,196,64,0.95)';
      g.lineWidth = 2.6;
      g.stroke();
    }
    const body = g.createRadialGradient(-6, -7, 3, 0, 0, STONE_RADIUS + 2);
    body.addColorStop(0, '#8b99a4');
    body.addColorStop(0.55, '#55636e');
    body.addColorStop(1, '#333f49');
    g.beginPath();
    g.arc(0, 0, STONE_RADIUS, 0, Math.PI * 2);
    g.fillStyle = body;
    g.fill();
    const rng = makeRng((stone.id || 7) * 7919);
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
    // Specular highlight sweeping the granite.
    g.beginPath();
    g.arc(0, 0, STONE_RADIUS - 3.4, Math.PI * 1.05, Math.PI * 1.62);
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.stroke();
    g.beginPath();
    g.arc(0, 0, STONE_RADIUS - 0.8, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(235,245,250,0.55)';
    g.lineWidth = 1.6;
    g.stroke();
    const plate = g.createRadialGradient(-3, -4, 1, 0, 0, 10.5);
    plate.addColorStop(0, '#d3dee6');
    plate.addColorStop(1, '#8fa0ac');
    g.beginPath();
    g.arc(0, 0, 10.5, 0, Math.PI * 2);
    g.fillStyle = plate;
    g.fill();
    g.rotate(stone.angle || 0);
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
    // Contact flash: both stones light up for a beat after a hit.
    if (stone.flash > 0.02) {
      g.beginPath();
      g.arc(0, 0, STONE_RADIUS, 0, Math.PI * 2);
      g.fillStyle = `rgba(255,255,255,${(stone.flash * 0.5).toFixed(3)})`;
      g.fill();
      g.beginPath();
      g.arc(0, 0, STONE_RADIUS + 3 + (1 - stone.flash) * 7, 0, Math.PI * 2);
      g.strokeStyle = team.accent;
      g.globalAlpha = stone.flash * 0.9;
      g.lineWidth = 3;
      g.stroke();
      g.globalAlpha = 1;
    }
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
      const baseX = stone.x + ux * 48 + px * side * 44;
      const baseY = stone.y + uy * 48 + py * side * 44;
      this.drawSweeper(g, baseX, baseY, stone, side, sweeping, TEAMS[team], state.time, ux, uy, px, py);
    }
    if (sweeping) {
      label(g, 'SWEEP!', stone.x, stone.y - 60, '#0f5d78', 17, 'center', 800);
    }
  }

  drawReplaySweepers(g, state) {
    const frame = state.replayFrame;
    const stone = frame.stones[frame.slidingIndex];
    if (!stone || stone.removed) return;
    const speed = Math.hypot(stone.vx || 0, stone.vy || 0);
    if (speed < 12) return;
    const ux = stone.vx / speed;
    const uy = stone.vy / speed;
    for (const side of [-1, 1]) {
      const baseX = stone.x + ux * 48 - uy * side * 44;
      const baseY = stone.y + uy * 48 + ux * side * 44;
      this.drawSweeper(g, baseX, baseY, stone, side, frame.sweeping,
        TEAMS[stone.team], state.time, ux, uy, -uy, ux);
    }
  }

  drawSweeper(g, x, y, stone, side, sweeping, team, time, ux, uy, px, py) {
    const scrub = sweeping ? Math.sin(time * 26 + side * 2) * 9 : Math.sin(time * 5 + side) * 2;
    const brushX = stone.x + ux * 33 + px * (side * 13 + scrub);
    const brushY = stone.y + uy * 33 + py * (side * 13 + scrub);
    this.drawFigure(g, x, y, team, {
      lean: sweeping ? 8 : 4,
      stride: sweeping ? 12 : 9,
      armTo: { x: (x + brushX) / 2 + 4, y: (y + brushY) / 2 - 6 },
    });
    g.save();
    g.strokeStyle = '#7a4d24';
    g.lineWidth = 3.6;
    g.lineCap = 'round';
    line(g, x + 12, y - 22, brushX, brushY);
    roundRect(g, brushX - 14, brushY - 4.5, 28, 9, 3.5);
    g.fillStyle = team.handle;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = 1.2;
    g.stroke();
    if (sweeping) {
      g.strokeStyle = 'rgba(255,255,255,0.65)';
      g.lineWidth = 1.4;
      for (let i = -2; i <= 2; i++) {
        line(g, brushX - 12, brushY + 6, brushX - 12 + i * 6, brushY + 12);
      }
    }
    g.restore();
  }

  drawSparks(g, state) {
    g.save();
    g.lineCap = 'round';
    for (const s of state.sparks) {
      const a = clamp(s.life, 0, 1);
      // Motion streak behind each spark, then a bright head.
      g.globalAlpha = a * 0.75;
      g.strokeStyle = s.colour || '#ffffff';
      g.lineWidth = Math.max(1, (s.size || 2.2) * 0.65);
      line(g, s.x - (s.vx || 0) * 0.035, s.y - (s.vy || 0) * 0.035, s.x, s.y);
      g.globalAlpha = a * 0.95;
      g.beginPath();
      g.arc(s.x, s.y, (s.size || 2.2) * a, 0, Math.PI * 2);
      g.fillStyle = s.colour || '#ffffff';
      g.fill();
    }
    g.restore();
  }

  // Collision shockwaves: an expanding ring, a white-hot contact flash and,
  // on heavy hits, a starburst — all scaled by impact strength so a light
  // tap and a firm takeout read completely differently.
  drawImpacts(g, state) {
    for (const im of state.impacts || []) {
      const t = clamp(im.age / im.life, 0, 1);
      const strength = im.strength;
      g.save();
      // Contact flash.
      const flashR = 24 + 52 * strength;
      const grad = g.createRadialGradient(im.x, im.y, 1, im.x, im.y, flashR);
      grad.addColorStop(0, `rgba(255,255,255,${(0.9 * (1 - t) * (1 - t)).toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(255,217,122,${(0.45 * (1 - t)).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255,217,122,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(im.x, im.y, flashR, 0, Math.PI * 2);
      g.fill();
      // Shockwave rings.
      for (const [delay, width, alpha] of [[0, 5, 0.85], [0.18, 3, 0.5]]) {
        const rt = clamp((t - delay) / (1 - delay), 0, 1);
        if (rt <= 0) continue;
        const r = 12 + (1 - (1 - rt) * (1 - rt)) * (44 + 92 * strength);
        g.beginPath();
        g.arc(im.x, im.y, r, 0, Math.PI * 2);
        g.strokeStyle = im.colour || '#ffd97a';
        g.globalAlpha = (1 - rt) * alpha * (0.45 + 0.55 * strength);
        g.lineWidth = Math.max(1, width * (1 - rt * 0.7) * (0.6 + strength));
        g.stroke();
      }
      g.globalAlpha = 1;
      // Starburst spikes on heavy hits.
      if (strength > 0.42) {
        const len = (30 + 74 * strength) * (1 - t * 0.45);
        g.strokeStyle = '#ffffff';
        g.lineCap = 'round';
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + im.age * 1.5;
          g.globalAlpha = (1 - t) * 0.8;
          g.lineWidth = 2.6 - t * 1.6;
          line(g,
            im.x + Math.cos(a) * 14, im.y + Math.sin(a) * 14,
            im.x + Math.cos(a) * len, im.y + Math.sin(a) * len);
        }
        g.globalAlpha = 1;
      }
      g.restore();
    }
  }

  drawParticles(g, state) {
    for (const p of state.particles) {
      const a = clamp(p.life / (p.maxLife || 1), 0, 1);
      g.save();
      g.globalAlpha = a;
      g.translate(p.x, p.y);
      g.rotate(p.x * 0.05 + p.y * 0.03);
      g.fillStyle = p.colour;
      g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      g.restore();
    }
  }

  // ---- title menu -------------------------------------------------------------
  drawMenu(g, state) {
    const t = state.time;
    const sky = g.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, '#04101f');
    sky.addColorStop(0.45, '#0a2438');
    sky.addColorStop(0.78, '#10334a');
    sky.addColorStop(1, '#0a2438');
    g.fillStyle = sky;
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    for (const s of this.stars) {
      g.globalAlpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.7 + s.tw));
      g.beginPath();
      g.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      g.fillStyle = '#dff2ff';
      g.fill();
    }
    g.globalAlpha = 1;

    // Aurora curtains over the northern ice.
    for (let i = 0; i < 4; i++) {
      const colours = ['64,224,178', '84,200,255', '190,120,255', '64,224,178'][i];
      g.beginPath();
      for (let x = -40; x <= VIEW.width + 40; x += 20) {
        const y = 44 + i * 34 + Math.sin(x / 260 + t * 0.4 + i * 1.6) * 26
          + Math.sin(x / 97 - t * 0.7 + i) * 8;
        x === -40 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      for (let x = VIEW.width + 40; x >= -40; x -= 20) {
        const y = 118 + i * 34 + Math.sin(x / 260 + t * 0.4 + i * 1.6) * 26;
        g.lineTo(x, y);
      }
      g.closePath();
      const grad = g.createLinearGradient(0, 20 + i * 30, 0, 190 + i * 30);
      grad.addColorStop(0, `rgba(${colours},${0.30 - i * 0.045})`);
      grad.addColorStop(1, `rgba(${colours},0)`);
      g.fillStyle = grad;
      g.fill();
    }

    // Snowy mountain silhouettes and the frozen lake below.
    this.drawMountains(g, 560, '#173c56', 90, 7);
    this.drawMountains(g, 610, '#102f47', 64, 13);
    const lake = g.createLinearGradient(0, 612, 0, 800);
    lake.addColorStop(0, '#123a52');
    lake.addColorStop(1, '#071a29');
    g.fillStyle = lake;
    g.fillRect(0, 612, VIEW.width, 188);
    for (let i = 0; i < 26; i++) {
      const x = (i * 173 + 60) % VIEW.width;
      const w = 40 + (i * 37) % 110;
      g.fillStyle = `rgba(${i % 3 ? '64,224,178' : '190,120,255'},${0.05 + 0.04 * Math.sin(t * 1.3 + i)})`;
      g.fillRect(x, 626 + (i * 29) % 150, w, 3);
    }
    // A house painted on the lake ice, bottom centre.
    g.save();
    g.translate(640, 754);
    g.scale(0.85, 0.34);
    ['rgba(46,111,183,0.5)', 'rgba(244,250,252,0.45)', 'rgba(214,69,80,0.5)', 'rgba(247,251,253,0.5)']
      .forEach((colour, i) => {
        g.beginPath();
        g.arc(0, 0, [150, 104, 60, 25][i], 0, Math.PI * 2);
        g.fillStyle = colour;
        g.fill();
      });
    g.restore();

    // Title block.
    label(g, 'AURORA HOUSE', 640, 118, INK, 76, 'center', 800);
    label(g, 'C U R L I N G', 640, 160, '#7fe3f0', 30, 'center', 800);
    label(g, 'Ride the aurora ribbons — living northern ice bends every stone',
      640, 196, '#cfeaf5', 19, 'center', 650);
    label(g, '3 modes · 6 shot challenges · 18 stars · coin-toss hammer · fresh ice every restart',
      640, 224, DIM, 15, 'center', 600);

    // Mode cards.
    for (const b of state.buttons.filter((b) => b.group === 'mode')) {
      this.drawModeCard(g, b, state);
    }
    // Options row / challenge grid.
    for (const b of state.buttons.filter((b) => b.group === 'challenge')) {
      this.drawChallengeButton(g, b, state);
    }
    for (const b of state.buttons.filter((b) => b.group === 'title' && b.id !== 'play' && b.id !== 'help')) {
      this.drawButton(g, b, state);
    }
    if (state.menuMode !== 'challenge') {
      label(g, 'ENDS', 70, 408, DIM, 12, 'left', 800);
      label(g, state.menuMode === 'match' ? 'DIFFICULTY — SIGRID FROST' : 'PLAYERS', 540, 408, DIM, 12, 'left', 800);
      label(g, `${RIVAL.name}, ${RIVAL.title}: ${RIVAL.style}`, 70, 512, '#cfeaf5', 14.5, 'left', 600);
    }

    // Career strip and play button.
    const career = state.career;
    const totalStars = Object.values(career.stars).reduce((a, b) => a + b, 0);
    panel(g, 290, 566, 560, 62);
    label(g, 'CAREER', 316, 592, DIM, 11, 'left', 800);
    label(g, career.matches
      ? `${career.wins}W – ${career.losses}L – ${career.draws}D · ${career.takeouts} takeouts`
      : 'No matches yet — Sigrid is waiting.',
    316, 616, INK, 16, 'left', 700);
    label(g, `★ ${totalStars} / 18`, 824, 610, GOLD, 22, 'right', 800);
    for (const b of state.buttons.filter((b) => b.id === 'play' || b.id === 'help')) {
      this.drawButton(g, b, state);
    }
    label(g, 'Mouse aims the broom · hold & release sets weight · A/D turn · hold to sweep · V replay · Esc menu',
      640, 672, 'rgba(207,234,245,0.85)', 14, 'center', 600);
    label(g, 'Impact shockwaves and ice spray on every hit · cold ribbons run long, warm ones check stones up',
      640, 696, 'rgba(159,195,212,0.9)', 13.5, 'center', 600);
  }

  drawMountains(g, baseY, colour, height, seedN) {
    const rng = makeRng(seedN * 131);
    g.beginPath();
    g.moveTo(-20, baseY);
    let x = -20;
    const peaks = [];
    while (x < VIEW.width + 40) {
      const w = 90 + rng() * 150;
      const peakY = baseY - height * (0.45 + rng() * 0.75);
      peaks.push([x + w / 2, peakY]);
      g.lineTo(x + w / 2, peakY);
      g.lineTo(x + w, baseY - rng() * 18);
      x += w;
    }
    g.lineTo(VIEW.width + 20, baseY + 60);
    g.lineTo(-20, baseY + 60);
    g.closePath();
    g.fillStyle = colour;
    g.fill();
    // Snow caps.
    g.fillStyle = 'rgba(230,244,250,0.55)';
    for (const [px, py] of peaks) {
      g.beginPath();
      g.moveTo(px - 15, py + 17);
      g.lineTo(px, py);
      g.lineTo(px + 15, py + 17);
      g.lineTo(px + 6, py + 12);
      g.lineTo(px, py + 18);
      g.lineTo(px - 6, py + 12);
      g.closePath();
      g.fill();
    }
  }

  drawModeCard(g, b, state) {
    const hover = state.hoverId === b.id;
    roundRect(g, b.x, b.y, b.w, b.h, 16);
    const grad = g.createLinearGradient(0, b.y, 0, b.y + b.h);
    grad.addColorStop(0, b.active ? 'rgba(24,72,96,0.96)' : 'rgba(13,38,58,0.92)');
    grad.addColorStop(1, b.active ? 'rgba(13,48,70,0.96)' : 'rgba(8,26,42,0.92)');
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = b.active ? GOLD : hover ? 'rgba(160,220,245,0.8)' : 'rgba(140,205,238,0.35)';
    g.lineWidth = b.active ? 3 : 1.6;
    g.stroke();
    const icons = { match: 'VS', challenge: '★', '2p': '2P' };
    g.beginPath();
    g.arc(b.x + 44, b.y + 44, 27, 0, Math.PI * 2);
    g.fillStyle = b.active ? 'rgba(255,196,64,0.92)' : 'rgba(120,190,225,0.22)';
    g.fill();
    label(g, icons[b.mode], b.x + 44, b.y + 52, b.active ? '#17334a' : INK, 19, 'center', 800);
    label(g, b.title, b.x + 86, b.y + 42, INK, 27, 'left', 800);
    label(g, b.sub, b.x + 86, b.y + 68, '#7fe3f0', 15, 'left', 700);
    wrapText(g, b.detail, b.x + 24, b.y + 100, b.w - 44, 19, DIM, 13.5, 600);
    if (b.active) label(g, 'SELECTED', b.x + b.w - 20, b.y + 30, GOLD, 11, 'right', 800);
  }

  drawChallengeButton(g, b, state) {
    const hover = state.hoverId === b.id;
    roundRect(g, b.x, b.y, b.w, b.h, 12);
    g.fillStyle = b.active ? 'rgba(24,72,96,0.95)' : hover ? 'rgba(18,54,78,0.94)' : 'rgba(10,32,52,0.92)';
    g.fill();
    g.strokeStyle = b.active ? GOLD : 'rgba(140,205,238,0.35)';
    g.lineWidth = b.active ? 2.6 : 1.4;
    g.stroke();
    label(g, b.label, b.x + 18, b.y + 26, INK, 16.5, 'left', 800);
    label(g, b.sub, b.x + 18, b.y + 48, DIM, 12, 'left', 600);
    label(g, '★'.repeat(b.stars) + '☆'.repeat(3 - b.stars), b.x + b.w - 16, b.y + 30,
      b.stars ? GOLD : 'rgba(159,195,212,0.6)', 17, 'right', 800);
  }

  // ---- scoreboard, side rail, bottom bar -----------------------------------
  drawScoreboard(g, state) {
    panel(g, 40, 16, 1028, 118);
    if (state.mode === 'challenge' && state.challenge) {
      const { def, shotsUsed } = state.challenge;
      label(g, 'CHALLENGE', 66, 48, '#7fe3f0', 13, 'left', 800);
      label(g, def.name, 66, 82, INK, 30, 'left', 800);
      label(g, def.goal, 66, 110, DIM, 15, 'left', 600);
      const best = state.career.stars[def.id] || 0;
      label(g, `BEST ${'★'.repeat(best)}${'☆'.repeat(3 - best)}`, 700, 64, best ? GOLD : DIM, 24, 'left', 800);
      label(g, `STONE ${Math.min(shotsUsed + 1, def.shots)} OF ${def.shots}`, 700, 92, INK, 16, 'left', 800);
      label(g, state.iceSummary, 700, 116, DIM, 13, 'left', 700);
      return;
    }
    // Compact title block on the left; the big score owns the centre so the
    // match score reads at a glance, even on a phone preview.
    label(g, 'AURORA HOUSE', 66, 46, INK, 20, 'left', 800);
    label(g, state.mode === '2p' ? '2P LOCAL DUEL' : `vs ${RIVAL.name}`, 67, 68, '#7fe3f0', 12, 'left', 700);
    label(g, `${state.difficultyLabel} · ${state.endsTotal} ENDS`, 67, 88, DIM, 11.5, 'left', 600);

    const [nameA, nameB] = state.teamNames;
    const [totalA, totalB] = state.totals;
    const leader = totalA === totalB ? -1 : (totalA > totalB ? 0 : 1);
    const cx = 566;
    if (leader !== -1) {
      roundRect(g, leader === 0 ? cx - 252 : cx + 62, 28, 190, 62, 16);
      g.fillStyle = leader === 0 ? 'rgba(255,180,84,0.16)' : 'rgba(127,227,240,0.15)';
      g.fill();
      g.strokeStyle = leader === 0 ? 'rgba(255,180,84,0.65)' : 'rgba(127,227,240,0.6)';
      g.lineWidth = 1.6;
      g.stroke();
    }
    label(g, nameA, cx - 70, 66, leader === 0 ? GOLD : TEAMS[0].accent, 23, 'right', 800);
    label(g, `${totalA} : ${totalB}`, cx, 74, INK, 48, 'center', 800);
    label(g, nameB, cx + 70, 66, leader === 1 ? GOLD : TEAMS[1].accent, 23, 'left', 800);
    label(g, leader === -1 ? 'TIED' : `${state.teamNames[leader]} LEADS`, cx, 98,
      leader === -1 ? DIM : GOLD, 11, 'center', 800);

    // Per-end mini table on one line under the big score.
    const ends = state.endsTotal;
    const lineFor = (t) => Array.from({ length: ends }, (_, e) =>
      state.scores[e] ? String(state.scores[e][t]) : '·').join('  ');
    label(g, 'ENDS', 318, 122, DIM, 10.5, 'left', 700);
    label(g, `${TEAMS[0].short}  ${lineFor(0)}`, 372, 122, TEAMS[0].accent, 13, 'left', 750);
    label(g, `${TEAMS[1].short}  ${lineFor(1)}`, 372 + 150 + ends * 22, 122, TEAMS[1].accent, 13, 'left', 750);

    const rx = 878;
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
      const left = state.stonesPerTeam - state.thrown[t];
      for (let i = 0; i < state.stonesPerTeam; i++) {
        g.beginPath();
        g.arc(rx + 8 + i * 13 + t * 92, 112, 6, 0, Math.PI * 2);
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
    label(g, 'THE HOUSE', 1173, 38, INK, 13.5, 'center', 800);
    this.drawHouseInset(g, state, 1173, 112, 0.44);
    const counting = countingStones(state.stones);
    const text = counting.team === -1
      ? 'House is empty'
      : `${TEAMS[counting.team].name} counting ${counting.count}`;
    label(g, text, 1173, 192, counting.team === -1 ? DIM : TEAMS[counting.team].accent, 13.5, 'center', 800);

    // Ice condition + aurora ribbons: the living-ice readout.
    roundRect(g, 1094, 202, 158, 56, 10);
    g.fillStyle = 'rgba(64,224,178,0.10)';
    g.fill();
    g.strokeStyle = 'rgba(64,224,178,0.45)';
    g.lineWidth = 1.3;
    g.stroke();
    label(g, state.ice.condition.label, 1173, 222, '#8ff5d2', 13.5, 'center', 800);
    label(g, `friction ×${state.ice.condition.friction.toFixed(2)} · curl ×${state.ice.condition.curl.toFixed(2)}`,
      1173, 240, DIM, 11, 'center', 650);
    label(g, state.ice.ribbons.map((r) => RIBBON_KINDS[r.kind].label.replace(' RIBBON', '')).join(' + ') + ' RIBBON' + (state.ice.ribbons.length > 1 ? 'S' : ''),
      1173, 254, '#cfeaf5', 10.5, 'center', 700);

    // Tactical panel: skip's suggestion and predicted counting.
    label(g, 'TACTICS', 1098, 276, DIM, 10.5, 'left', 800);
    if (state.suggestion && (state.phase === 'aim' || state.phase === 'charge')) {
      const lines = wrapText(g, state.suggestion.text, 1098, 293, 152, 15, '#ffe1a0', 11.5, 650);
      const pc = state.predictedCounting;
      if (pc) {
        const pred = pc.team === -1
          ? 'Preview: house empty'
          : `Preview: ${TEAMS[pc.team].name} counts ${pc.count}`;
        label(g, pred, 1098, 293 + lines * 15 + 3, pc.team === state.turnTeam ? '#8ff5d2' : '#ffb0a0', 11.5, 'left', 750);
      }
    } else if (state.mode === 'challenge' && state.challenge) {
      wrapText(g, state.challenge.def.hint, 1098, 293, 152, 15, '#ffe1a0', 11.5, 650);
    } else {
      wrapText(g, state.ice.condition.note, 1098, 294, 152, 16, DIM, 12, 600);
    }

    for (const b of state.buttons.filter((b) => b.group === 'call')) {
      const suggested = state.suggestion && state.suggestion.call === b.id.slice(5)
        && (state.phase === 'aim' || state.phase === 'charge');
      this.drawButton(g, b, state);
      if (suggested) label(g, 'SKIP’S CALL', b.x + b.w - 8, b.y + 12, b.active ? '#17334a' : GOLD, 8.5, 'right', 800);
    }
    label(g, 'TURN', 1173, 524, DIM, 10.5, 'center', 700);
    for (const b of state.buttons.filter((b) => b.group === 'turn' || b.group === 'rail')) {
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
        g.strokeStyle = GOLD;
        g.lineWidth = 2.2;
        g.stroke();
      }
    }
    g.restore();
  }

  drawButton(g, b, state) {
    const hover = state.hoverId === b.id;
    roundRect(g, b.x, b.y, b.w, b.h, 9);
    const active = b.active && !b.disabled;
    g.fillStyle = active
      ? 'rgba(255,196,64,0.92)'
      : hover && !b.disabled ? 'rgba(120,190,225,0.34)' : 'rgba(120,190,225,0.16)';
    g.fill();
    g.strokeStyle = active ? '#ffe1a0' : 'rgba(160,220,245,0.4)';
    g.lineWidth = 1.4;
    g.stroke();
    label(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 5,
      active ? '#17334a' : b.disabled ? 'rgba(234,246,251,0.4)' : INK,
      b.fontSize || 13, 'center', 800);
  }

  drawBottomBar(g, state) {
    panel(g, 40, 734, 1224, 54);
    label(g, state.instruction, 62, 768, INK, 15.5, 'left', 650);
    if (state.phase === 'aim' || state.phase === 'charge') {
      this.drawWeightMeter(g, state);
    } else if (state.phase === 'replay' && state.replay) {
      const w = 420;
      const x = 800;
      label(g, 'REPLAY', x, 756, '#7fe3f0', 11, 'left', 800);
      roundRect(g, x, 762, w, 9, 4.5);
      g.fillStyle = 'rgba(120,190,225,0.25)';
      g.fill();
      roundRect(g, x, 762, Math.max(9, w * clamp(state.replay.time / state.replay.duration, 0, 1)), 9, 4.5);
      g.fillStyle = '#64e0b2';
      g.fill();
    } else if (state.phase === 'sliding' && state.sliding) {
      const team = TEAMS[state.sliding.team];
      const pace = Math.round(Math.hypot(state.sliding.stone.vx, state.sliding.stone.vy));
      label(g, state.sliding.sweeping ? 'SWEEPING — line held' : `PACE ${pace}`,
        1244, 768, team.accent, 15, 'right', 750);
    } else if (state.rivalLine && state.mode === 'match' && state.phase === 'aiAim') {
      label(g, state.rivalLine, 1244, 768, '#9fc3d4', 13.5, 'right', 600);
    }
  }

  drawWeightMeter(g, state) {
    const x = 700;
    const y = 744;
    const w = 520;
    const h = 17;
    label(g, 'WEIGHT', x, y - 7, DIM, 10.5, 'left', 700);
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
      g.strokeStyle = 'rgba(234,246,251,0.7)';
      line(g, cx, y - 3, cx, y + h + 3);
      label(g, call.label, cx, y + h + 15, call.id === state.aim.call ? GOLD : DIM, 10, 'center', 700);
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
      g.fillStyle = GOLD;
      g.fill();
    }
  }

  drawReplayBadge(g, state) {
    roundRect(g, 52, 146, 150, 34, 9);
    g.fillStyle = 'rgba(8,28,44,0.88)';
    g.fill();
    g.strokeStyle = 'rgba(100,224,178,0.8)';
    g.lineWidth = 1.6;
    g.stroke();
    g.beginPath();
    g.arc(74, 163, 6, 0, Math.PI * 2);
    g.fillStyle = Math.sin(state.time * 5) > 0 ? '#e5484d' : 'rgba(229,72,77,0.35)';
    g.fill();
    label(g, 'REPLAY', 90, 169, INK, 15, 'left', 800);
  }

  drawBanner(g, state) {
    const { title, sub, team } = state.banner;
    g.save();
    g.globalAlpha = clamp(state.banner.life, 0, 1);
    roundRect(g, 310, 196, 660, sub ? 92 : 66, 16);
    g.fillStyle = 'rgba(8,28,44,0.88)';
    g.fill();
    g.strokeStyle = team >= 0 ? TEAMS[team].accent : 'rgba(255,196,64,0.8)';
    g.lineWidth = 2;
    g.stroke();
    label(g, title, 640, sub ? 240 : 238, INK, 30, 'center', 800);
    if (sub) label(g, sub, 640, 268, DIM, 15, 'center', 600);
    g.restore();
  }

  careerLine(state) {
    const c = state.career;
    const stars = Object.values(c.stars).reduce((a, b) => a + b, 0);
    return `Career ${c.wins}W–${c.losses}L–${c.draws}D · ★ ${stars}/18 · ${c.takeouts} takeouts`;
  }

  achievements(state) {
    const c = state.career;
    const stars = Object.values(c.stars).reduce((a, b) => a + b, 0);
    return [
      ['First Win', c.wins >= 1],
      ['Sharpshooter ★★★', Object.values(c.stars).some((s) => s >= 3)],
      ['Aurora Regular', c.matches >= 5],
      ['Takeout Artist', c.takeouts >= 10],
      ['Challenge Star', stars >= 9],
    ];
  }

  drawEndSummary(g, state) {
    const s = state.endResult;
    g.fillStyle = 'rgba(5,18,30,0.45)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(g, 390, 222, 500, 330);
    label(g, `END ${s.end} COMPLETE`, 640, 272, DIM, 15, 'center', 700);
    const title = s.team === -1 ? 'BLANK END' : `${TEAMS[s.team].name} +${s.count}`;
    label(g, title, 640, 322, s.team === -1 ? INK : TEAMS[s.team].accent, 44, 'center', 800);
    label(g, s.note, 640, 354, DIM, 15, 'center', 600);
    label(g, `EMBER ${state.totals[0]}  —  ${state.totals[1]} GLACIER`, 640, 398, INK, 22, 'center', 800);
    label(g, s.team === -1
      ? `${TEAMS[state.hammer].name} keeps the hammer`
      : `${TEAMS[state.hammer].name} has the hammer next end`, 640, 428, '#ffd97a', 14.5, 'center', 700);
    if (state.mode === 'match' && state.rivalLine) {
      label(g, state.rivalLine, 640, 458, '#9fc3d4', 13.5, 'center', 600);
    }
    label(g, this.careerLine(state), 640, 486, DIM, 13, 'center', 650);
    for (const b of state.buttons.filter((b) => b.group === 'summary')) {
      this.drawButton(g, b, state);
    }
  }

  drawMatchSummary(g, state) {
    const winner = state.totals[0] === state.totals[1] ? -1 : state.totals[0] > state.totals[1] ? 0 : 1;
    g.fillStyle = 'rgba(5,18,30,0.55)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(g, 360, 196, 560, 380);
    label(g, 'MATCH RESULT', 640, 248, DIM, 15, 'center', 700);
    label(g, winner === -1 ? 'A DRAW' : `${state.teamNames[winner].split(' ·')[0]} WINS`, 640, 300,
      winner === -1 ? INK : TEAMS[winner].accent, 46, 'center', 800);
    label(g, `EMBER ${state.totals[0]}  —  ${state.totals[1]} GLACIER`, 640, 346, INK, 24, 'center', 800);
    label(g, winner === 0 ? 'The club trophy stays with Ember tonight.'
      : winner === 1 ? 'Sigrid takes the trophy. Run it back?'
        : 'Honours even on the Aurora ice.', 640, 380, DIM, 15, 'center', 600);
    label(g, this.careerLine(state), 640, 418, '#cfeaf5', 14.5, 'center', 700);
    const badges = this.achievements(state);
    badges.forEach(([name, earned], i) => {
      const x = 640 + (i - (badges.length - 1) / 2) * 104;
      g.beginPath();
      g.arc(x, 452, 17, 0, Math.PI * 2);
      g.fillStyle = earned ? 'rgba(255,196,64,0.92)' : 'rgba(120,190,225,0.16)';
      g.fill();
      label(g, earned ? '★' : '☆', x, 459, earned ? '#17334a' : DIM, 17, 'center', 800);
      label(g, name, x, 486, earned ? INK : DIM, 10, 'center', 700);
    });
    for (const b of state.buttons.filter((b) => b.group === 'summary')) {
      this.drawButton(g, b, state);
    }
  }

  drawChallengeResult(g, state) {
    const { def, result } = state.challenge;
    g.fillStyle = 'rgba(5,18,30,0.45)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(g, 380, 222, 520, 330);
    label(g, def.name.toUpperCase(), 640, 272, DIM, 15, 'center', 700);
    label(g, result.success ? 'CHALLENGE COMPLETE' : 'NOT THIS TIME', 640, 320,
      result.success ? '#8ff5d2' : '#ffb0a0', 36, 'center', 800);
    label(g, '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars), 640, 376,
      result.stars ? GOLD : DIM, 44, 'center', 800);
    wrapText(g, result.detail, 640, 412, 440, 21, INK, 15.5, 600, 'center');
    const best = state.career.stars[def.id] || 0;
    label(g, `Best on this challenge: ${'★'.repeat(best)}${'☆'.repeat(3 - best)}   ·   ${this.careerLine(state)}`,
      640, 486, DIM, 13, 'center', 650);
    for (const b of state.buttons.filter((b) => b.group === 'summary')) {
      this.drawButton(g, b, state);
    }
  }

  drawHelp(g, state) {
    g.fillStyle = 'rgba(5,18,30,0.72)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(g, 270, 92, 740, 620);
    label(g, 'HOW TO PLAY', 640, 146, INK, 30, 'center', 800);
    const rows = [
      ['Modes', 'MATCH vs Sigrid Frost (CLUB/PRO) · CHALLENGE: 6 star-graded'],
      ['', 'shot puzzles · 2P LOCAL hot-seat. 2, 4 or 6 ends, 6 stones a side.'],
      ['Hammer', 'A coin toss opens every match: the winner holds the hammer'],
      ['', 'and throws last, so the other side throws first. Scoring hands'],
      ['', 'the hammer over; blank ends keep it. Fresh toss every restart.'],
      ['Aim', 'Move the mouse to place the broom. The glowing line previews'],
      ['', 'the real path — including the bend through aurora ribbons.'],
      ['Ribbons', 'Cold ribbons: less friction, more curl — stones run long.'],
      ['', 'Warm ribbons: grippy ice — stones check up and straighten.'],
      ['Ice', 'KEEN / TRUE / HEAVY / SWINGY, re-rolled each end and restart;'],
      ['', 'the HUD shows friction and curl multipliers. Read before throwing.'],
      ['Weight', 'Hold mouse or SPACE, release at the weight you called.'],
      ['Sweep', 'Hold while your stone runs: it carries farther, holds its line,'],
      ['', 'and kicks up ice chips. A/D picks in-turn or out-turn.'],
      ['Impact', 'Hard hits throw shockwaves, ice spray and a camera shudder;'],
      ['', 'light taps just kiss. The clack tells you how firm it was.'],
      ['Scoring', 'Only the closest stone’s team scores, one per stone nearer'],
      ['', 'than the opponent’s best.'],
      ['Keys', '1–4 shot calls · V replay · P pause · M mute · R restart · H help'],
    ];
    rows.forEach(([head, text], i) => {
      const y = 186 + i * 24;
      label(g, head, 326, y, '#7fe3f0', 15, 'left', 800);
      label(g, text, 440, y, INK, 15, 'left', 550);
    });
    for (const b of state.buttons.filter((b) => b.group === 'help')) {
      this.drawButton(g, b, state);
    }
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

function wrapText(g, text, x, y, maxWidth, lineHeight, colour, size, weight = 600, align = 'left') {
  g.font = `${weight} ${size}px ${FONT}`;
  const words = text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (g.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  lines.forEach((ln, i) => label(g, ln, x, y + i * lineHeight, colour, size, align, weight));
  return lines.length;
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
