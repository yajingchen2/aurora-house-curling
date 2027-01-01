// All drawing for Aurora House Curling — Championship Tour: an aurora-lit
// title menu and tour map (4 rival skips, 4 venues), a pre-rendered pebbled
// ice sheet with living aurora ribbons and storm ends painted across it,
// venue scenery in the stands strip, granite stones, detailed sweepers, a
// tactical HUD, a live commentary ticker and celebration particles.
import {
  BACK_LINE_X, CENTER_LINE_Y, HACK, HOG_LINE_X, HOUSE, RIBBON_KINDS, RIVAL,
  SHEET, STONE_RADIUS, TEAMS, TEE_LINE_X, VIEW, WEIGHT_CALLS, clamp, makeRng,
} from './config.js?v=20270102-fp3';
import { countingStones } from './ai.js?v=20270102-fp3';
import { t as t_, dataText } from './i18n.js?v=20270102-fp3';
import { SKIPS, STORM, VENUES } from './tour.js?v=20270102-fp3';
import { distanceToButton } from './physics.js?v=20270102-fp3';
const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
const INK = '#eef7ff';
const DIM = '#a8cdea';
const ACCENT = '#ff8a2a';
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.iceLang = 'en';
    this.ice = this.paintIce('en');
    const rng = makeRng(424242);
    this.stars = Array.from({ length: 220 }, () => ({
      x: rng() * VIEW.width, y: rng() * 470, r: 0.6 + rng() * 1.7,
      tw: rng() * Math.PI * 2,
    }));
    // Wind field: layered streaks + snow that stream across the whole
    // scene (stands, sheet and boards), not a single diagonal slash.
    this.wind = Array.from({ length: 240 }, (_, i) => ({
      x: rng(), y: rng(), layer: i % 3,
      speed: 0.55 + rng() * 0.9, len: 26 + rng() * 90,
      sway: rng() * Math.PI * 2, r: 0.8 + rng() * 2.2,
    }));
  }
  paintIce(lang = 'en') {
    const L = (k) => t_(lang, k);
    const c = document.createElement('canvas');
    c.width = VIEW.width;
    c.height = VIEW.height;
    const g = c.getContext('2d');
    const rng = makeRng(20261230);
    const arena = g.createRadialGradient(560, 420, 120, 640, 420, 980);
    arena.addColorStop(0, '#14406e');
    arena.addColorStop(0.55, '#0c2650');
    arena.addColorStop(1, '#081c3d');
    g.fillStyle = arena;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const fx of [180, 548, 916]) {
      const glow = g.createRadialGradient(fx, 120, 8, fx, 120, 300);
      glow.addColorStop(0, 'rgba(190,225,255,0.20)');
      glow.addColorStop(1, 'rgba(190,225,255,0)');
      g.fillStyle = glow;
      g.fillRect(fx - 300, 0, 600, 420);
    }
    roundRect(g, SHEET.left - 14, SHEET.top - 14, SHEET.width + 28, SHEET.bottom - SHEET.top + 28, 18);
    const board = g.createLinearGradient(0, SHEET.top - 14, 0, SHEET.bottom + 14);
    board.addColorStop(0, '#1450a0');
    board.addColorStop(1, '#123763');
    g.fillStyle = board;
    g.fill();
    g.strokeStyle = 'rgba(160,212,250,0.4)';
    g.lineWidth = 2;
    g.stroke();
    const iceGrad = g.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
    iceGrad.addColorStop(0, '#d6ebff');
    iceGrad.addColorStop(0.4, '#f4faff');
    iceGrad.addColorStop(0.75, '#eaf6ff');
    iceGrad.addColorStop(1, '#c9e4fa');
    g.fillStyle = iceGrad;
    g.fillRect(SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top);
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
    const ringColours = ['#1450a0', '#f6fbff', '#e23b3b', '#f8fcff'];
    HOUSE.rings.forEach((r, i) => {
      g.beginPath();
      g.arc(HOUSE.x, HOUSE.y, r, 0, Math.PI * 2);
      g.fillStyle = ringColours[i];
      g.fill();
    });
    g.beginPath();
    g.arc(HOUSE.x, HOUSE.y, 7, 0, Math.PI * 2);
    g.fillStyle = '#123763';
    g.fill();
    g.strokeStyle = 'rgba(14,42,82,0.55)';
    g.lineWidth = 2;
    line(g, SHEET.left, CENTER_LINE_Y, SHEET.right, CENTER_LINE_Y);
    line(g, TEE_LINE_X, SHEET.top, TEE_LINE_X, SHEET.bottom);
    g.strokeStyle = 'rgba(226,59,59,0.75)';
    g.lineWidth = 5;
    line(g, HOG_LINE_X, SHEET.top, HOG_LINE_X, SHEET.bottom);
    g.strokeStyle = 'rgba(14,42,82,0.7)';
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
    label(g, L('hogLine'), HOG_LINE_X, SHEET.top + 18, 'rgba(168,38,44,0.8)', 11, 'center');
    label(g, L('backLine'), BACK_LINE_X - 8, SHEET.top + 18, 'rgba(14,42,82,0.65)', 11, 'right');
    g.strokeStyle = 'rgba(20,80,160,0.16)';
    g.lineWidth = 2;
    line(g, HACK.x, CENTER_LINE_Y - 120, HOUSE.x - 60, CENTER_LINE_Y - 120);
    line(g, HACK.x, CENTER_LINE_Y + 120, HOUSE.x - 60, CENTER_LINE_Y + 120);
    g.save();
    g.translate(352, CENTER_LINE_Y);
    for (const [r, colour] of [[86, 'rgba(20,80,160,0.14)'], [62, 'rgba(226,59,59,0.12)'], [38, 'rgba(30,127,217,0.16)']]) {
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
    g.strokeStyle = 'rgba(46,140,230,0.45)';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.stroke();
    label(g, 'AURORA HOUSE', 0, 30, 'rgba(22,74,128,0.42)', 17, 'center', 800);
    label(g, L('estLine'), 0, 50, 'rgba(22,74,128,0.34)', 9.5, 'center', 700);
    g.restore();
    label(g, L('clubLine'), 548, SHEET.bottom - 16, 'rgba(22,74,128,0.30)', 12, 'center', 700);
    for (let i = 0; i < 5200; i++) {
      const x = SHEET.left + rng() * SHEET.width;
      const y = SHEET.top + rng() * (SHEET.bottom - SHEET.top);
      g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.20)' : 'rgba(120,180,225,0.13)';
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
    const ads = L('ads');
    g.save();
    g.beginPath();
    g.rect(SHEET.left - 14, SHEET.top - 14, SHEET.width + 28, 14);
    g.clip();
    ads.forEach((ad, i) => {
      label(g, ad, SHEET.left + 130 + i * 262, SHEET.top - 3.5, 'rgba(216,239,255,0.8)', 10.5, 'center', 700);
    });
    g.restore();
    const shade = g.createLinearGradient(0, SHEET.top, 0, SHEET.bottom);
    shade.addColorStop(0, 'rgba(10,32,68,0.14)');
    shade.addColorStop(0.12, 'rgba(10,32,68,0)');
    shade.addColorStop(0.88, 'rgba(10,32,68,0)');
    shade.addColorStop(1, 'rgba(10,32,68,0.16)');
    g.fillStyle = shade;
    g.fillRect(SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top);
    return c;
  }
  draw(state) {
    const g = this.ctx;
    if (state.lang !== this.iceLang) {
      this.iceLang = state.lang;
      this.ice = this.paintIce(state.lang);
    }
    if (state.phase === 'splash') {
      this.drawSplash(g, state);
      if (state.showIntro) this.drawHelp(g, state);
      return;
    }
    if (state.phase === 'title') {
      this.drawMenu(g, state);
      if (state.showHelp) this.drawHelp(g, state);
      if (state.namePrompt) this.drawNamePrompt(g, state);
      return;
    }
    if (state.phase === 'tourMap') {
      this.drawTourMap(g, state);
      if (state.showHelp) this.drawHelp(g, state);
      if (state.namePrompt) this.drawNamePrompt(g, state);
      return;
    }
    if (state.viewMode === 'first') {
      g.drawImage(this.ice, 0, 0);
      this.drawFirstPerson(g, state);
      this.drawWind(g, state);
      this.drawScoreboard(g, state);
      this.drawSideRail(g, state);
      this.drawHintBar(g, state);
      this.drawBottomBar(g, state);
      for (const b of state.buttons.filter((b) => b.group === 'view')) {
        this.drawButton(g, b, state);
      }
      if (state.storm) this.drawStormBadge(g, state);
      if (state.phase === 'replay') this.drawReplayBadge(g, state);
      if (state.banner && !state.guide) this.drawBanner(g, state);
      if (state.guide) this.drawGuide(g, state);
      if (state.phase === 'endSummary') this.drawEndSummary(g, state);
      if (state.phase === 'matchSummary') this.drawMatchSummary(g, state);
      if (state.phase === 'challengeResult') this.drawChallengeResult(g, state);
      if (state.phase === 'endSummary' || state.phase === 'matchSummary' || state.phase === 'challengeResult') {
        this.drawParticles(g, state);
      }
      if (state.showHelp) this.drawHelp(g, state);
      if (state.paused) this.drawPaused(g, state);
      if (state.namePrompt) this.drawNamePrompt(g, state);
      return;
    }
    g.drawImage(this.ice, 0, 0);
    this.drawAuroraSheen(g, state);
    g.save();
    g.beginPath();
    g.rect(SHEET.left - 14, SHEET.top - 14, SHEET.width + 28, SHEET.bottom - SHEET.top + 28);
    g.clip();
    const cam = state.camera || { scale: 1, x: 548, y: SHEET.centerY };
    const shake = state.shakeAmp || 0;
    const shakeX = shake * Math.sin(state.time * 91);
    const shakeY = shake * Math.cos(state.time * 113) * 0.7;
    g.translate(cam.x + shakeX, cam.y + shakeY);
    g.scale(cam.scale, cam.scale);
    g.translate(-cam.x, -cam.y);
    g.drawImage(this.ice, 0, 0);
    // Venue tint wash over the ice: each tour stop has its own light.
    if (state.mode === 'tour' && state.venue) {
      g.fillStyle = state.venue.tint;
      g.fillRect(SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top);
    }
    this.drawRibbons(g, state);
    if (state.mode === 'challenge' && state.challenge?.def.guardZone) {
      this.drawGuardZone(g, state.challenge.def.guardZone, state.lang);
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
    this.drawVenueStands(g, state);
    this.drawWind(g, state);
    this.drawScoreboard(g, state);
    this.drawSideRail(g, state);
    this.drawHintBar(g, state);
    this.drawBottomBar(g, state);
    for (const b of state.buttons.filter((b) => b.group === 'view')) {
      this.drawButton(g, b, state);
    }
    if (state.storm) this.drawStormBadge(g, state);
    if (state.coverOverlay) this.drawCoverOverlay(g, state);
    if (state.phase === 'replay') this.drawReplayBadge(g, state);
    if (state.banner && !state.guide) this.drawBanner(g, state);
    if (state.guide) this.drawGuide(g, state);
    if (state.phase === 'endSummary') this.drawEndSummary(g, state);
    if (state.phase === 'matchSummary') this.drawMatchSummary(g, state);
    if (state.phase === 'challengeResult') this.drawChallengeResult(g, state);
    if (state.phase === 'endSummary' || state.phase === 'matchSummary' || state.phase === 'challengeResult') {
      this.drawParticles(g, state);
    }
    if (state.showHelp) this.drawHelp(g, state);
    if (state.paused) this.drawPaused(g, state);
    if (state.namePrompt) this.drawNamePrompt(g, state);
  }
  // ---- first-person view -------------------------------------------------
  // Full-screen eyes-on-ice rendering of the same sheet: a pinhole
  // projection down the lane (world x = down-sheet, world y = lateral).
  // Aim/charge sits behind the hack with the hand on the handle; sliding
  // becomes the sweeper's follow-cam with brooms scrubbing in the
  // foreground. Physics, HUD and input semantics are unchanged.
  fpCamera(state) {
    let target;
    const slideStone = state.phase === 'sliding' && state.sliding
      ? state.sliding.stone
      : state.phase === 'replay' && state.replayFrame && state.replayFrame.slidingIndex >= 0
        ? state.replayFrame.stones[state.replayFrame.slidingIndex] : null;
    if (slideStone) {
      target = {
        x: Math.min(slideStone.x - 165, HOUSE.x - 380),
        y: SHEET.centerY + (slideStone.y - SHEET.centerY) * 0.65,
        horizon: 322, h: 96,
      };
    } else if (['endSummary', 'matchSummary', 'challengeResult'].includes(state.phase)) {
      target = { x: HOUSE.x - 430, y: SHEET.centerY, horizon: 322, h: 98 };
    } else {
      const broom = state.phase === 'aiAim' && state.aiBroom ? state.aiBroom : state.aim.broom;
      target = {
        x: 42,
        y: SHEET.centerY + (broom.y - SHEET.centerY) * 0.45,
        horizon: 306, h: 108,
      };
    }
    if (!this.fpCam || state.frozen) {
      this.fpCam = { ...target };
    } else {
      const k = 0.09;
      for (const key of ['x', 'y', 'horizon', 'h']) {
        this.fpCam[key] += (target[key] - this.fpCam[key]) * k;
      }
    }
    return this.fpCam;
  }
  fpProject(cam, x, y) {
    const depth = Math.max(24, x - cam.x);
    const f = 640;
    return {
      x: 548 + ((y - cam.y) / depth) * f,
      y: cam.horizon + (cam.h / depth) * f,
      s: f / depth,
      depth,
    };
  }
  drawFirstPerson(g, state) {
    const cam = this.fpCamera(state);
    const P = (x, y) => this.fpProject(cam, x, y);
    const t = state.time;
    const venue = state.mode === 'tour' ? state.venue : VENUES[0];
    g.save();
    g.beginPath();
    g.rect(SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top);
    g.clip();
    // Night sky, stars and aurora over the far stands.
    const sky = g.createLinearGradient(0, SHEET.top, 0, cam.horizon + 30);
    sky.addColorStop(0, '#050f24');
    sky.addColorStop(0.7, '#0e2a52');
    sky.addColorStop(1, '#14406e');
    g.fillStyle = sky;
    g.fillRect(SHEET.left, SHEET.top, SHEET.width, cam.horizon + 30 - SHEET.top);
    for (const s of this.stars) {
      if (s.y > 300) continue;
      g.globalAlpha = 0.3 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.7 + s.tw));
      g.beginPath();
      g.arc(SHEET.left + (s.x / VIEW.width) * SHEET.width, SHEET.top + s.y * 0.42, s.r, 0, Math.PI * 2);
      g.fillStyle = '#dff1ff';
      g.fill();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      const colours = ['64,170,255', '84,200,255', '255,138,42'][i];
      g.beginPath();
      for (let x = SHEET.left - 20; x <= SHEET.right + 20; x += 24) {
        const y = SHEET.top + 16 + i * 26 + Math.sin(x / 230 + t * 0.4 + i * 1.6) * 15;
        x === SHEET.left - 20 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      for (let x = SHEET.right + 20; x >= SHEET.left - 20; x -= 24) {
        const y = SHEET.top + 66 + i * 26 + Math.sin(x / 230 + t * 0.4 + i * 1.6) * 15;
        g.lineTo(x, y);
      }
      g.closePath();
      const grad = g.createLinearGradient(0, SHEET.top, 0, SHEET.top + 130);
      grad.addColorStop(0, `rgba(${colours},${state.storm ? 0.42 : 0.28})`);
      grad.addColorStop(1, `rgba(${colours},0)`);
      g.fillStyle = grad;
      g.fill();
    }
    // Far stands: crowd band + venue sign above the house.
    const standY = cam.horizon - 52;
    g.fillStyle = 'rgba(10,34,72,0.95)';
    g.fillRect(SHEET.left, standY, SHEET.width, 52);
    const crowdRng = makeRng(777);
    for (let i = 0; i < 420; i++) {
      const cx = SHEET.left + crowdRng() * SHEET.width;
      const cy = standY + 8 + crowdRng() * 36;
      g.fillStyle = `rgba(${140 + crowdRng() * 90 | 0},${180 + crowdRng() * 60 | 0},255,${0.25 + crowdRng() * 0.5})`;
      g.beginPath();
      g.arc(cx, cy, 1.6 + crowdRng() * 1.6, 0, Math.PI * 2);
      g.fill();
    }
    for (const fx of [190, 548, 906]) {
      const glow = g.createRadialGradient(fx, standY - 6, 4, fx, standY - 6, 150);
      glow.addColorStop(0, 'rgba(200,230,255,0.35)');
      glow.addColorStop(1, 'rgba(200,230,255,0)');
      g.fillStyle = glow;
      g.fillRect(fx - 150, standY - 90, 300, 160);
      g.fillStyle = '#eaf6ff';
      g.beginPath();
      g.arc(fx, standY - 6, 4, 0, Math.PI * 2);
      g.fill();
    }
    const sign = state.mode === 'tour'
      ? `🏆 ${dataText(state.lang, 'venues', venue.id, 'name', venue.name)} · ${t_(state.lang, 'vs')} ${state.skip.name}`
      : state.mode === '2p' ? t_(state.lang, 'venueSign2p') : t_(state.lang, 'venueSignDefault');
    g.font = `800 14px ${FONT}`;
    const signW = g.measureText(sign).width + 36;
    roundRect(g, 548 - signW / 2, standY - 30, signW, 22, 11);
    g.fillStyle = 'rgba(10,32,68,0.9)';
    g.fill();
    g.strokeStyle = venue.accent;
    g.lineWidth = 1.4;
    g.stroke();
    label(g, sign, 548, standY - 15, INK, 14, 'center', 800);
    // Ice plane from the horizon to the bottom of the sheet.
    const ice = g.createLinearGradient(0, cam.horizon, 0, SHEET.bottom);
    ice.addColorStop(0, '#c9e4fa');
    ice.addColorStop(0.35, '#eaf6ff');
    ice.addColorStop(1, '#f4faff');
    g.fillStyle = ice;
    g.fillRect(SHEET.left, cam.horizon, SHEET.width, SHEET.bottom - cam.horizon);
    if (state.mode === 'tour' && state.venue) {
      g.fillStyle = state.venue.tint;
      g.fillRect(SHEET.left, cam.horizon, SHEET.width, SHEET.bottom - cam.horizon);
    }
    // Aurora ribbons crossing the lane, feathered transverse bands.
    for (const ribbon of state.ice.ribbons) {
      const kind = RIBBON_KINDS[ribbon.kind];
      const boost = state.storm ? 1.5 : 1;
      const band = (halfW, alpha) => {
        g.beginPath();
        for (const side of [-1, 1]) {
          for (let ly = -300; ly <= 300; ly += 60) {
            const cxw = ribbon.x + Math.tan(ribbon.angle) * (ribbon.y - (SHEET.centerY + ly));
            const p = P(cxw + side * halfW, SHEET.centerY + ly);
            const yy = Math.min(p.y, SHEET.bottom + 40);
            if (side === -1 && ly === -300) g.moveTo(p.x, yy);
            else g.lineTo(p.x, yy);
          }
        }
        g.closePath();
        g.fillStyle = `${kind.colours[0]}${alpha})`;
        g.fill();
      };
      band(ribbon.w * 1.05, 0.16 * boost);
      band(ribbon.w * 0.55, 0.22 * boost);
      const lp = P(ribbon.x, SHEET.top + 66);
      if (lp.depth > 180 && lp.y > cam.horizon - 6) {
        g.save();
        g.translate(clamp(lp.x, SHEET.left + 66, SHEET.right - 66), lp.y);
        roundRect(g, -60, -12, 120, 21, 10);
        g.fillStyle = 'rgba(10,32,68,0.72)';
        g.fill();
        g.strokeStyle = `${kind.colours[0]}0.8)`;
        g.lineWidth = 1.2;
        g.stroke();
        label(g, dataText(state.lang, 'ribbons', ribbon.kind, 'label', kind.label), 0, 3, '#eaf6ff', 10.5, 'center', 800);
        g.restore();
      }
    }
    // House rings as ground ellipses, far ring first.
    const houseP = P(HOUSE.x, HOUSE.y);
    const ringColours = ['#1450a0', '#f6fbff', '#e23b3b', '#f8fcff'];
    HOUSE.rings.forEach((r, i) => {
      g.beginPath();
      g.ellipse(houseP.x, houseP.y, r * houseP.s, r * houseP.s * 0.47, 0, 0, Math.PI * 2);
      g.fillStyle = ringColours[i];
      g.fill();
    });
    g.beginPath();
    g.ellipse(houseP.x, houseP.y, Math.max(2.4, 7 * houseP.s), Math.max(1.2, 7 * houseP.s * 0.4), 0, 0, Math.PI * 2);
    g.fillStyle = '#123763';
    g.fill();
    // Lane lines: longitudinals converge, transverses cross the sheet.
    g.lineCap = 'round';
    for (const off of [-282, -180, -90, 0, 90, 180, 282]) {
      const near = P(cam.x + 60, SHEET.centerY + off);
      const far = P(1060, SHEET.centerY + off);
      g.strokeStyle = off === 0 ? 'rgba(14,42,82,0.5)' : Math.abs(off) === 282 ? 'rgba(20,80,160,0.65)' : 'rgba(20,80,160,0.16)';
      g.lineWidth = Math.abs(off) === 282 ? 3 : 1.6;
      line(g, near.x, Math.min(near.y, SHEET.bottom + 30), far.x, far.y);
    }
    for (const [wx, colour, w] of [
      [HACK.x, 'rgba(14,42,82,0.55)', 2.4],
      [HOG_LINE_X, 'rgba(226,59,59,0.8)', 3.4],
      [TEE_LINE_X, 'rgba(14,42,82,0.45)', 2],
      [BACK_LINE_X, 'rgba(14,42,82,0.65)', 2.6],
    ]) {
      const a = P(wx, SHEET.top + 6);
      const b = P(wx, SHEET.bottom - 6);
      if (a.depth < 40) continue;
      g.strokeStyle = colour;
      g.lineWidth = w;
      line(g, a.x, a.y, b.x, b.y);
    }
    for (let wx = 240; wx <= 1020; wx += 130) {
      const a = P(wx, SHEET.top + 10);
      const b = P(wx, SHEET.bottom - 10);
      if (a.depth < 60) continue;
      g.strokeStyle = 'rgba(120,180,225,0.13)';
      g.lineWidth = 5;
      line(g, a.x, a.y, b.x, b.y);
    }
    for (const side of [-1, 1]) {
      const near = P(cam.x + 55, SHEET.centerY + side * 292);
      const far = P(1060, SHEET.centerY + side * 292);
      g.strokeStyle = 'rgba(20,80,160,0.8)';
      g.lineWidth = 7;
      line(g, near.x, Math.min(near.y, SHEET.bottom + 26), far.x, far.y);
      g.strokeStyle = 'rgba(255,138,42,0.55)';
      g.lineWidth = 2;
      line(g, near.x, Math.min(near.y, SHEET.bottom + 26) - 5, far.x, far.y - 3);
    }
    const hogP = P(HOG_LINE_X, SHEET.top + 30);
    if (hogP.depth > 200) {
      label(g, t_(state.lang, 'hogLine'), hogP.x, hogP.y - 6, 'rgba(168,38,44,0.85)', 11, 'center', 800);
    }
    // Challenge guard zone projected onto the ice.
    if (state.mode === 'challenge' && state.challenge?.def.guardZone) {
      const z = state.challenge.def.guardZone;
      const corners = [
        P(z.x - z.w / 2, z.y - z.h / 2), P(z.x + z.w / 2, z.y - z.h / 2),
        P(z.x + z.w / 2, z.y + z.h / 2), P(z.x - z.w / 2, z.y + z.h / 2),
      ];
      g.save();
      g.setLineDash([8, 7]);
      g.beginPath();
      corners.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
      g.closePath();
      g.fillStyle = 'rgba(255,138,42,0.14)';
      g.fill();
      g.strokeStyle = 'rgba(255,138,42,0.9)';
      g.lineWidth = 2.4;
      g.stroke();
      g.setLineDash([]);
      label(g, t_(state.lang, 'guardZone'), corners[0].x, corners[0].y - 8, '#5c2e00', 12, 'left', 800);
      g.restore();
    }
    // Brushed trails on the ice.
    for (const tr of state.trails) {
      const p = P(tr.x, tr.y);
      if (p.depth < 36) continue;
      const a = clamp(tr.life / 2.6, 0, 1) * (tr.brushed ? 0.6 : 0.16);
      g.beginPath();
      g.ellipse(p.x, p.y, (tr.brushed ? 40 : 16) * p.s, (tr.brushed ? 18 : 8) * p.s * 0.45, 0, 0, Math.PI * 2);
      g.fillStyle = tr.brushed ? `rgba(255,255,255,${a})` : `rgba(150,200,235,${a})`;
      g.fill();
    }
    // Aim preview: the real predicted path, stop ring and broom marker.
    if ((state.phase === 'aim' || state.phase === 'charge') && state.aim.predicted) {
      const predicted = state.aim.predicted;
      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';
      for (const [width, style] of [[9, 'rgba(64,170,255,0.22)'], [4.5, 'rgba(64,170,255,0.45)']]) {
        g.strokeStyle = style;
        g.lineWidth = width;
        g.beginPath();
        predicted.points.forEach((pt, i) => {
          const p = P(pt.x, pt.y);
          i === 0 ? g.moveTo(p.x, Math.min(p.y, SHEET.bottom + 20)) : g.lineTo(p.x, Math.min(p.y, SHEET.bottom + 20));
        });
        g.stroke();
      }
      g.setLineDash([2, 8]);
      g.strokeStyle = 'rgba(18,72,128,0.8)';
      g.lineWidth = 2.6;
      g.beginPath();
      predicted.points.forEach((pt, i) => {
        const p = P(pt.x, pt.y);
        i === 0 ? g.moveTo(p.x, Math.min(p.y, SHEET.bottom + 20)) : g.lineTo(p.x, Math.min(p.y, SHEET.bottom + 20));
      });
      g.stroke();
      g.setLineDash([]);
      const stopP = P(predicted.stop.x, predicted.stop.y);
      const pulse = Math.sin(t * 4.5) * 1.6;
      g.beginPath();
      g.ellipse(stopP.x, stopP.y, (STONE_RADIUS + 3) * stopP.s + pulse, ((STONE_RADIUS + 3) * stopP.s + pulse) * 0.42, 0, 0, Math.PI * 2);
      g.strokeStyle = predicted.hit ? 'rgba(226,59,59,0.95)' : 'rgba(20,80,160,0.95)';
      g.lineWidth = 3;
      g.stroke();
      g.beginPath();
      g.arc(stopP.x, stopP.y, 3.4, 0, Math.PI * 2);
      g.fillStyle = predicted.hit ? '#e23b3b' : '#1450a0';
      g.fill();
      label(g, t_(state.lang, 'stopsHere'), stopP.x, stopP.y - (STONE_RADIUS * stopP.s * 0.47) - 52, '#0f4c8c', 12.5, 'center', 800);
      const swept = state.aim.predictedSwept && state.aim.predictedSwept.stop;
      if (swept && Math.hypot(swept.x - predicted.stop.x, swept.y - predicted.stop.y) > 24) {
        const sp = P(swept.x, swept.y);
        g.beginPath();
        g.ellipse(sp.x, sp.y, (STONE_RADIUS + 1) * sp.s, (STONE_RADIUS + 1) * sp.s * 0.42, 0, 0, Math.PI * 2);
        g.setLineDash([5, 5]);
        g.strokeStyle = 'rgba(240,125,26,0.95)';
        g.lineWidth = 2.6;
        g.stroke();
        g.setLineDash([]);
        label(g, t_(state.lang, 'ifSwept'), sp.x, sp.y + STONE_RADIUS * sp.s * 0.47 + 26, '#6b3600', 11.5, 'center', 800);
      }
      if (predicted.hitPoint) {
        const hp = P(predicted.hitPoint.x, predicted.hitPoint.y);
        g.strokeStyle = '#e23b3b';
        g.lineWidth = 3;
        line(g, hp.x - 8, hp.y - 8, hp.x + 8, hp.y + 8);
        line(g, hp.x - 8, hp.y + 8, hp.x + 8, hp.y - 8);
        label(g, t_(state.lang, 'contact'), hp.x, hp.y - 22, '#a02330', 11.5, 'center', 800);
      }
      g.restore();
      this.drawFpBroomMarker(g, state, P, state.aim.broom, TEAMS[state.turnTeam]);
    }
    if (state.phase === 'aiAim' && state.aiBroom) {
      this.drawFpBroomMarker(g, state, P, state.aiBroom, TEAMS[1]);
    }
    // Stones far-to-near so nearer granite overlaps correctly.
    const frameStones = state.phase === 'replay' && state.replayFrame
      ? state.replayFrame.stones : state.stones;
    const counting = countingStones(frameStones);
    [...frameStones]
      .filter((s) => !s.removed)
      .sort((a, b) => b.x - a.x)
      .forEach((stone) => this.drawFpStone(g, P, stone, counting.shot === stone));
    // Sparks, ice chips and impact rings in perspective.
    for (const s of state.sparks) {
      const p = P(s.x, s.y);
      if (p.depth < 36) continue;
      g.globalAlpha = clamp(s.life, 0, 1);
      g.strokeStyle = s.colour;
      g.lineWidth = Math.max(1, s.size * p.s * 0.7);
      line(g, p.x - (s.vx || 0) * 0.03 * p.s, p.y - 4, p.x, p.y - 2);
    }
    g.globalAlpha = 1;
    for (const p0 of state.particles) {
      const p = P(p0.x, p0.y);
      if (p.depth < 36) continue;
      g.globalAlpha = clamp(p0.life / (p0.maxLife || 1), 0, 1);
      g.beginPath();
      g.arc(p.x, p.y - 6 * p.s, Math.max(0.8, p0.size * p.s * 0.8), 0, Math.PI * 2);
      g.fillStyle = p0.colour;
      g.fill();
    }
    g.globalAlpha = 1;
    for (const im of state.impacts) {
      const p = P(im.x, im.y);
      if (p.depth < 36) continue;
      const k = im.age / im.life;
      g.beginPath();
      g.ellipse(p.x, p.y, (20 + k * 90) * p.s, (20 + k * 90) * p.s * 0.42, 0, 0, Math.PI * 2);
      g.strokeStyle = im.colour;
      g.globalAlpha = (1 - k) * 0.8;
      g.lineWidth = 3;
      g.stroke();
      g.globalAlpha = 1;
    }
    // Foreground: hand on the handle while aiming, brooms while sliding.
    if (['aim', 'charge', 'aiAim'].includes(state.phase)) {
      const team = TEAMS[state.phase === 'aiAim' ? 1 : state.turnTeam];
      this.drawFpHandStone(g, state, team);
    } else if (state.phase === 'sliding' && state.sliding) {
      this.drawFpBrooms(g, state, TEAMS[state.sliding.team],
        state.sliding.sweeping, state.sliding.sweepPower || 0);
    } else if (state.phase === 'replay' && state.replayFrame) {
      this.drawFpBrooms(g, state, TEAMS[state.replay.team || 0],
        state.replayFrame.sweeping, state.replayFrame.sweeping ? 1 : 0);
    }
    // Board frame + soft vignette.
    g.strokeStyle = 'rgba(20,80,160,0.55)';
    g.lineWidth = 3;
    g.strokeRect(SHEET.left + 1, SHEET.top + 1, SHEET.width - 2, SHEET.bottom - SHEET.top - 2);
    const vig = g.createRadialGradient(548, 440, 300, 548, 440, 760);
    vig.addColorStop(0, 'rgba(8,28,61,0)');
    vig.addColorStop(1, 'rgba(8,28,61,0.28)');
    g.fillStyle = vig;
    g.fillRect(SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top);
    g.restore();
  }
  drawFpBroomMarker(g, state, P, broom, team) {
    if (!broom) return;
    const p = P(broom.x, broom.y);
    const bob = Math.sin(state.time * 3) * 2;
    const headW = clamp(40 * p.s, 26, 60);
    g.save();
    g.strokeStyle = 'rgba(24,84,144,0.45)';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(p.x, p.y, headW * 0.8, headW * 0.34, 0, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = 'rgba(90,58,30,0.95)';
    g.lineWidth = 4;
    g.lineCap = 'round';
    line(g, p.x, p.y + bob, p.x + headW * 0.6, p.y - 64 + bob);
    roundRect(g, p.x - headW / 2, p.y - 6 + bob, headW, 11, 4);
    g.fillStyle = team.handle;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 1.6;
    g.stroke();
    g.restore();
  }
  drawFpStone(g, P, stone, isShot) {
    const p = P(stone.x, stone.y);
    if (p.depth < 30 || p.y > SHEET.bottom + 90) return;
    const rx = clamp(STONE_RADIUS * p.s, 3.5, 96);
    const ry = rx * 0.42;
    const bodyH = rx * 0.52;
    const team = TEAMS[stone.team];
    g.save();
    if (isShot) {
      g.beginPath();
      g.ellipse(p.x, p.y + 2, rx + 5, ry + 3, 0, 0, Math.PI * 2);
      g.strokeStyle = ACCENT;
      g.lineWidth = 2.6;
      g.stroke();
    }
    g.beginPath();
    g.ellipse(p.x, p.y + 3, rx * 1.02, ry * 0.9, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(14,42,82,0.28)';
    g.fill();
    // Granite body: side wall + top face.
    g.beginPath();
    g.moveTo(p.x - rx, p.y - bodyH);
    g.lineTo(p.x - rx, p.y);
    g.ellipse(p.x, p.y, rx, ry, 0, Math.PI, 0, true);
    g.lineTo(p.x + rx, p.y - bodyH);
    g.closePath();
    const wall = g.createLinearGradient(p.x - rx, 0, p.x + rx, 0);
    wall.addColorStop(0, '#39434d');
    wall.addColorStop(0.5, '#6b7885');
    wall.addColorStop(1, '#2e3740');
    g.fillStyle = wall;
    g.fill();
    g.beginPath();
    g.ellipse(p.x, p.y - bodyH, rx, ry, 0, 0, Math.PI * 2);
    const top = g.createRadialGradient(p.x - rx * 0.3, p.y - bodyH - ry * 0.4, rx * 0.1, p.x, p.y - bodyH, rx);
    top.addColorStop(0, '#93a2b0');
    top.addColorStop(1, '#525f6b');
    g.fillStyle = top;
    g.fill();
    if (stone.flash) {
      g.globalAlpha = stone.flash * 0.55;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(p.x, p.y - bodyH, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    }
    // Handle: posts + grip in team colours.
    if (rx > 7) {
      g.strokeStyle = team.handleDark;
      g.lineWidth = Math.max(2, rx * 0.13);
      g.lineCap = 'round';
      line(g, p.x - rx * 0.34, p.y - bodyH - ry * 0.2, p.x - rx * 0.34, p.y - bodyH - rx * 0.42);
      line(g, p.x + rx * 0.34, p.y - bodyH - ry * 0.2, p.x + rx * 0.34, p.y - bodyH - rx * 0.42);
      roundRect(g, p.x - rx * 0.52, p.y - bodyH - rx * 0.58, rx * 1.04, rx * 0.24, rx * 0.12);
      g.fillStyle = team.handle;
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      g.lineWidth = 1.2;
      g.stroke();
    } else {
      g.beginPath();
      g.ellipse(p.x, p.y - bodyH, rx * 0.45, ry * 0.45, 0, 0, Math.PI * 2);
      g.fillStyle = team.handle;
      g.fill();
    }
    g.restore();
  }
  drawFpHandStone(g, state, team) {
    const charge = state.phase === 'charge' ? state.aim.charge : 0;
    const broom = state.phase === 'aiAim' && state.aiBroom ? state.aiBroom : state.aim.broom;
    const cx = 548 + (broom.y - SHEET.centerY) * 0.32
      + (charge ? Math.sin(state.time * 42) * charge * 2.2 : 0);
    const scale = 1 + charge * 0.13;
    const rx = 104 * scale;
    const ry = 44 * scale;
    const cy = 688 + charge * 22;
    g.save();
    g.beginPath();
    g.ellipse(cx, cy + 16, rx * 1.05, ry * 0.8, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(14,42,82,0.3)';
    g.fill();
    // Stone body in the foreground.
    g.beginPath();
    g.moveTo(cx - rx, cy - 44 * scale);
    g.lineTo(cx - rx, cy);
    g.ellipse(cx, cy, rx, ry, 0, Math.PI, 0, true);
    g.lineTo(cx + rx, cy - 44 * scale);
    g.closePath();
    const wall = g.createLinearGradient(cx - rx, 0, cx + rx, 0);
    wall.addColorStop(0, '#333d47');
    wall.addColorStop(0.5, '#74828f');
    wall.addColorStop(1, '#28313a');
    g.fillStyle = wall;
    g.fill();
    g.beginPath();
    g.ellipse(cx, cy - 44 * scale, rx, ry, 0, 0, Math.PI * 2);
    const top = g.createRadialGradient(cx - 34, cy - 66 * scale, 12, cx, cy - 44 * scale, rx);
    top.addColorStop(0, '#a7b6c4');
    top.addColorStop(1, '#55636f');
    g.fillStyle = top;
    g.fill();
    // Handle + gripping hand with team sleeve sweeping in from below.
    const gripY = cy - 44 * scale - 52 * scale;
    g.strokeStyle = team.handleDark;
    g.lineWidth = 13 * scale;
    g.lineCap = 'round';
    line(g, cx - 38 * scale, cy - 52 * scale, cx - 38 * scale, gripY + 8);
    line(g, cx + 38 * scale, cy - 52 * scale, cx + 38 * scale, gripY + 8);
    roundRect(g, cx - 62 * scale, gripY - 13 * scale, 124 * scale, 27 * scale, 13 * scale);
    g.fillStyle = team.handle;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 1.6;
    g.stroke();
    g.strokeStyle = team.handle;
    g.lineWidth = 24 * scale;
    line(g, cx + 150 * scale, SHEET.bottom + 26, cx + 34 * scale, gripY + 16 * scale);
    g.fillStyle = '#e8b48c';
    g.beginPath();
    g.ellipse(cx + 26 * scale, gripY + 4 * scale, 27 * scale, 19 * scale, -0.35, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.ellipse(cx + (2 + i * 15) * scale, gripY - 8 * scale, 8.5 * scale, 12 * scale, 0.25, 0, Math.PI * 2);
      g.fillStyle = i % 2 ? '#dfa87e' : '#eebd97';
      g.fill();
    }
    // Spin indicator beside the stone.
    if (state.phase !== 'aiAim') {
      const dir = state.aim.spin >= 0 ? 1 : -1;
      g.strokeStyle = team.handle;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(cx, cy - 40 * scale, rx + 22, dir > 0 ? -0.5 : Math.PI + 0.5,
        dir > 0 ? 1.2 : Math.PI - 1.2, dir < 0);
      g.stroke();
      label(g, t_(state.lang, dir > 0 ? 'inTurn' : 'outTurn'), cx, cy - 44 * scale - ry - 74 * scale,
        '#0f4c8c', 13, 'center', 800);
    }
    g.restore();
  }
  drawFpBrooms(g, state, team, sweeping, power) {
    const t = state.time;
    const speed = sweeping ? 15 : 5.5;
    const amp = sweeping ? 52 : 16;
    g.save();
    for (const side of [-1, 1]) {
      const scrub = Math.sin(t * speed + (side > 0 ? Math.PI : 0)) * amp;
      const headX = 548 + side * 168 + scrub;
      const headY = 646 + Math.abs(Math.cos(t * speed + (side > 0 ? Math.PI : 0))) * (sweeping ? 12 : 5);
      // Sleeve arm from the bottom corner to the shaft.
      g.strokeStyle = team.handle;
      g.lineCap = 'round';
      g.lineWidth = 19;
      line(g, 548 + side * 310, SHEET.bottom + 30, headX + side * 62, headY - 60);
      g.strokeStyle = 'rgba(90,58,30,0.97)';
      g.lineWidth = 9;
      line(g, headX + side * 84, headY - 88, headX, headY - 8);
      g.fillStyle = '#e8b48c';
      g.beginPath();
      g.ellipse(headX + side * 62, headY - 62, 17, 13, side * 0.5, 0, Math.PI * 2);
      g.fill();
      // Broom head scrubbing the ice ahead of the stone.
      g.save();
      g.translate(headX, headY);
      g.rotate(side * 0.16 + scrub * 0.0012);
      roundRect(g, -62, -13, 124, 26, 8);
      g.fillStyle = team.handle;
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = 2;
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.75)';
      g.lineWidth = 2.2;
      for (let i = -4; i <= 4; i++) {
        line(g, i * 13, 13, i * 13 - scrub * 0.14, 27);
      }
      g.restore();
      if (sweeping) {
        for (let i = 0; i < 7; i++) {
          const fx = headX + ((i * 37 + (t * 260) % 37) % 110) - 55;
          const fy = headY + 16 + ((i * 23) % 26);
          g.globalAlpha = 0.35 + power * 0.5;
          g.beginPath();
          g.arc(fx, fy, 1.8 + (i % 3), 0, Math.PI * 2);
          g.fillStyle = '#ffffff';
          g.fill();
        }
        g.globalAlpha = 1;
      }
    }
    if (sweeping) {
      const who = state.teamNames[state.sliding ? state.sliding.team : (state.replay?.team || 0)];
      const text = t_(state.lang, 'sweepingBadge')(who);
      g.font = `800 15px ${FONT}`;
      const w = g.measureText(text).width + 36;
      roundRect(g, 548 - w / 2, SHEET.top + 14, w, 32, 16);
      g.fillStyle = 'rgba(10,32,68,0.82)';
      g.fill();
      g.strokeStyle = team.accent;
      g.lineWidth = 1.6;
      g.stroke();
      label(g, text, 548, SHEET.top + 36, '#ffffff', 15, 'center', 800);
    }
    g.restore();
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
      g.strokeStyle = ['rgba(64,170,255,0.16)', 'rgba(84,160,255,0.13)', 'rgba(255,138,42,0.10)'][i];
      g.lineWidth = 15 - i * 3;
      g.lineCap = 'round';
      g.stroke();
    }
    g.beginPath();
    g.rect(SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top);
    g.clip();
    for (let i = 0; i < 2; i++) {
      const x = ((t * 26 + i * 520) % 1500) - 260;
      const grad = g.createLinearGradient(x, 0, x + 240, 0);
      const colour = i ? '255,138,42' : '64,170,255';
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
  // The aurora ribbons themselves: soft, feathered bands of charged ice
  // glowing through the sheet — light, not a hard-edged slash. The glow
  // spills past the physics width and fades out; flowing light纹 drift
  // along the band so it reads as living aurora. Physics width unchanged.
  drawRibbons(g, state) {
    const t = state.time;
    g.save();
    g.beginPath();
    g.rect(SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top);
    g.clip();
    state.ice.ribbons.forEach((ribbon, ribbonIndex) => {
      const kind = RIBBON_KINDS[ribbon.kind];
      const boost = state.storm ? 1.55 : 1;
      g.save();
      g.translate(ribbon.x, ribbon.y);
      g.rotate(ribbon.angle);
      // Feathered bell gradient, wider than the physics band.
      const vw = ribbon.w * 2.1;
      const grad = g.createLinearGradient(-vw / 2, 0, vw / 2, 0);
      const stops = [[0, 0], [0.22, 0.10], [0.38, 0.24], [0.5, 0.34],
        [0.62, 0.24], [0.78, 0.10], [1, 0]];
      for (const [at, a] of stops) {
        grad.addColorStop(at, `${kind.colours[at < 0.5 ? 0 : 1]}${(a * boost).toFixed(3)})`);
      }
      g.fillStyle = grad;
      g.fillRect(-vw / 2, -430, vw, 860);
      // Flowing light streaks drifting along the band, soft and wavy.
      g.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const baseX = -ribbon.w / 2 + (i + 0.5) * (ribbon.w / 9);
        const drift = Math.sin(t * 0.9 + i * 1.7 + ribbon.x * 0.01) * 7;
        const alpha = (0.055 + 0.05 * (0.5 + 0.5 * Math.sin(t * 1.8 + i * 2.3))) * boost;
        g.strokeStyle = `${kind.colours[i % 2]}${alpha.toFixed(3)})`;
        g.lineWidth = 9 - (i % 3) * 2;
        g.beginPath();
        for (let y = -340; y <= 340; y += 28) {
          const xx = baseX + drift + Math.sin(y / 110 + t * 1.1 + i * 1.4) * 9;
          y === -340 ? g.moveTo(xx, y) : g.lineTo(xx, y);
        }
        g.stroke();
      }
      // A soft bright core, still feathered — no edge lines anywhere.
      const core = g.createLinearGradient(-ribbon.w * 0.32, 0, ribbon.w * 0.32, 0);
      core.addColorStop(0, `${kind.colours[1]}0)`);
      core.addColorStop(0.5, `${kind.colours[1]}${(0.16 * boost).toFixed(3)})`);
      core.addColorStop(1, `${kind.colours[1]}0)`);
      g.fillStyle = core;
      g.fillRect(-ribbon.w * 0.32, -430, ribbon.w * 0.64, 860);
      g.restore();
      // Label sits level (not slanted with the band) so it reads as a tag.
      const labelY = SHEET.top + 34 + ribbonIndex * 30;
      const labelX = ribbon.x + Math.tan(ribbon.angle) * (ribbon.y - labelY);
      g.save();
      g.translate(clamp(labelX, SHEET.left + 70, SHEET.right - 70), labelY);
      roundRect(g, -62, -13, 124, 22, 11);
      g.fillStyle = 'rgba(10,32,68,0.72)';
      g.fill();
      g.strokeStyle = `${kind.colours[0]}0.8)`;
      g.lineWidth = 1.2;
      g.stroke();
      label(g, dataText(state.lang, 'ribbons', ribbon.kind, 'label', kind.label), 0, 3, '#eaf6ff', 10.5, 'center', 800);
      g.restore();
    });
    g.restore();
  }
  drawGuardZone(g, zone, lang) {
    g.save();
    g.setLineDash([8, 7]);
    roundRect(g, zone.x - zone.w / 2, zone.y - zone.h / 2, zone.w, zone.h, 12);
    g.fillStyle = 'rgba(255,138,42,0.13)';
    g.fill();
    g.strokeStyle = 'rgba(255,138,42,0.9)';
    g.lineWidth = 2.4;
    g.stroke();
    g.setLineDash([]);
    label(g, t_(lang, 'guardZone'), zone.x, zone.y - zone.h / 2 - 10, '#5c2e00', 12, 'center', 800);
    g.restore();
  }
  drawTrails(g, state) {
    for (const t of state.trails) {
      const a = clamp(t.life / 2.6, 0, 1) * (t.brushed ? 0.72 : 0.18);
      g.save();
      g.translate(t.x, t.y);
      g.rotate(t.angle);
      g.fillStyle = t.brushed ? `rgba(255,255,255,${a})` : `rgba(150,200,235,${a})`;
      g.beginPath();
      g.ellipse(0, 0, t.brushed ? 42 : 16, t.brushed ? 20 : 9, 0, 0, Math.PI * 2);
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
        [11, 'rgba(64,170,255,0.20)'],
        [5.5, 'rgba(64,170,255,0.38)'],
      ]) {
        g.strokeStyle = style;
        g.lineWidth = width;
        g.beginPath();
        predicted.points.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
        g.stroke();
      }
      g.setLineDash([2, 9]);
      g.strokeStyle = 'rgba(18,72,128,0.75)';
      g.lineWidth = 3;
      g.beginPath();
      predicted.points.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
      g.stroke();
      g.setLineDash([]);
      const stop = predicted.stop;
      const pulse = Math.sin(state.time * 4.5) * 2.2;
      g.beginPath();
      g.arc(stop.x, stop.y, STONE_RADIUS + 3 + pulse, 0, Math.PI * 2);
      g.strokeStyle = predicted.hit ? 'rgba(226,59,59,0.95)' : 'rgba(20,80,160,0.9)';
      g.lineWidth = 2.8;
      g.stroke();
      g.beginPath();
      g.arc(stop.x, stop.y, 3.4, 0, Math.PI * 2);
      g.fillStyle = predicted.hit ? '#e23b3b' : '#1450a0';
      g.fill();
      label(g, t_(state.lang, 'stopsHere'), stop.x, stop.y - STONE_RADIUS - 12, '#0f4c8c', 11, 'center', 800);
      const sweptStop = state.aim.predictedSwept && state.aim.predictedSwept.stop;
      if (sweptStop && Math.hypot(sweptStop.x - stop.x, sweptStop.y - stop.y) > 24) {
        g.beginPath();
        g.arc(sweptStop.x, sweptStop.y, STONE_RADIUS + 1, 0, Math.PI * 2);
        g.setLineDash([5, 5]);
        g.strokeStyle = 'rgba(240,125,26,0.95)';
        g.lineWidth = 2.4;
        g.stroke();
        g.setLineDash([]);
        label(g, t_(state.lang, 'ifSwept'), sweptStop.x, sweptStop.y + STONE_RADIUS + 16, '#6b3600', 11, 'center', 800);
      }
      if (predicted.hitPoint) {
        const hp = predicted.hitPoint;
        g.strokeStyle = '#e23b3b';
        g.lineWidth = 3;
        g.lineCap = 'round';
        line(g, hp.x - 8, hp.y - 8, hp.x + 8, hp.y + 8);
        line(g, hp.x - 8, hp.y + 8, hp.x + 8, hp.y - 8);
        label(g, t_(state.lang, 'contact'), hp.x, hp.y - 22, '#a02330', 11, 'center', 800);
      }
      g.restore();
    }
    this.drawSkip(g, broom, team, state.time);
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
    label(g, t_(state.lang, spin >= 0 ? 'inTurn' : 'outTurn'), HACK.x, HACK.y + 54, '#2a5d96', 11, 'center', 700);
    g.restore();
  }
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
    g.strokeStyle = 'rgba(24,84,144,0.4)';
    g.lineWidth = 2;
    g.stroke();
    g.restore();
  }
  drawThrower(g, x, y, team, time) {
    g.save();
    g.translate(x, y);
    g.scale(1.3, 1.3);
    g.translate(-x, -y);
    g.beginPath();
    g.ellipse(x + 6, y + 18, 22, 7, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(14,42,82,0.28)';
    g.fill();
    g.strokeStyle = '#1a4070';
    g.lineWidth = 7;
    g.lineCap = 'round';
    line(g, x, y + 4, x + 14, y + 16);        // front leg bent
    line(g, x, y + 4, x - 22, y + 14);        // trailing leg
    g.fillStyle = '#10294d';
    g.beginPath(); g.ellipse(x + 17, y + 17, 7, 3.4, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x - 25, y + 15, 7, 3.4, 0, 0, Math.PI * 2); g.fill();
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
    g.strokeStyle = team.handleDark;
    g.lineWidth = 5.5;
    line(g, x + 18, y - 4, x + 32, y + 2);
    g.beginPath();
    g.arc(x + 24, y - 14, 8, 0, Math.PI * 2);
    g.fillStyle = '#f2c9a0';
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
  drawFigure(g, x, y, team, pose = {}) {
    const lean = pose.lean ?? 4;
    const stride = pose.stride ?? 10;
    g.save();
    g.beginPath();
    g.ellipse(x + 2, y + 19, 16, 6, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(14,42,82,0.28)';
    g.fill();
    g.strokeStyle = '#1a4070';
    g.lineWidth = 6.5;
    g.lineCap = 'round';
    line(g, x, y + 2, x - stride, y + 17);
    line(g, x, y + 2, x + stride + 1, y + 15);
    g.fillStyle = '#10294d';
    g.beginPath(); g.ellipse(x - stride - 2, y + 18, 6.5, 3.2, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x + stride + 4, y + 16, 6.5, 3.2, 0, 0, Math.PI * 2); g.fill();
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
    g.beginPath();
    g.arc(x + lean + 2, y - 25, 7.8, 0, Math.PI * 2);
    g.fillStyle = '#f2c9a0';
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
    if (pose.armTo) {
      g.strokeStyle = team.handleDark;
      g.lineWidth = 5;
      line(g, x + lean + 4, y - 13, pose.armTo.x, pose.armTo.y);
      g.beginPath();
      g.arc(pose.armTo.x, pose.armTo.y, 3.4, 0, Math.PI * 2);
      g.fillStyle = '#f2c9a0';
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
    if (stone.pop) {
      const age = stone.popAge || 0;
      const s = 1 + 0.15 * stone.pop * Math.exp(-age * 9) * Math.cos(age * 40);
      g.scale(s, s);
    }
    g.beginPath();
    g.ellipse(4, 7, STONE_RADIUS * 1.08, STONE_RADIUS * 0.85, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(14,42,82,0.34)';
    g.fill();
    if (stone.challengeTarget) {
      g.beginPath();
      g.arc(0, 0, STONE_RADIUS + 7 + Math.sin(state.time * 4) * 1.6, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(226,59,59,0.9)';
      g.setLineDash([6, 5]);
      g.lineWidth = 2.6;
      g.stroke();
      g.setLineDash([]);
    } else if (isShot && state.phase !== 'title') {
      g.beginPath();
      g.arc(0, 0, STONE_RADIUS + 6 + Math.sin(state.time * 4) * 1.6, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(255,138,42,0.95)';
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
      g.fillStyle = rng() < 0.5 ? 'rgba(232,244,255,0.5)' : 'rgba(16,30,54,0.45)';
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
    g.strokeStyle = 'rgba(236,247,255,0.55)';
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
    g.fillStyle = '#f0f8ff';
    g.fill();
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
    const power = state.sliding.sweepPower ?? (sweeping ? 1 : 0);
    const ux = stone.vx / speed;
    const uy = stone.vy / speed;
    const px = -uy;
    const py = ux;
    if (sweeping) {
      // Polished shine band the brooms are laying down ahead of the stone,
      // with friction streaks — brighter the harder they work.
      g.save();
      g.translate(stone.x + ux * 52, stone.y + uy * 52);
      g.rotate(Math.atan2(uy, ux));
      const shine = g.createRadialGradient(0, 0, 4, 0, 0, 74);
      shine.addColorStop(0, `rgba(255,255,255,${0.34 + 0.3 * power})`);
      shine.addColorStop(0.55, `rgba(190,230,255,${0.16 + 0.16 * power})`);
      shine.addColorStop(1, 'rgba(190,230,255,0)');
      g.fillStyle = shine;
      g.beginPath();
      g.ellipse(0, 0, 78, 34, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = `rgba(255,255,255,${0.35 + 0.4 * power})`;
      g.lineCap = 'round';
      for (let i = -3; i <= 3; i++) {
        g.lineWidth = i === 0 ? 2.6 : 1.5;
        const wob = Math.sin(state.time * 30 + i * 1.7) * 3;
        line(g, -34, i * 7 + wob, 58, i * 7 - wob);
      }
      g.restore();
    }
    for (const side of [-1, 1]) {
      const baseX = stone.x + ux * 50 + px * side * 46;
      const baseY = stone.y + uy * 50 + py * side * 46;
      this.drawSweeper(g, baseX, baseY, stone, side, sweeping, TEAMS[team], state.time, ux, uy, px, py, power);
    }
    if (sweeping) {
      const who = state.teamNames[team];
      const pulse = 1 + Math.sin(state.time * 14) * 0.06;
      g.save();
      g.translate(stone.x, stone.y - 66);
      g.scale(pulse, pulse);
      roundRect(g, -86, -17, 172, 30, 15);
      g.fillStyle = team === 0 ? 'rgba(160,40,44,0.92)' : 'rgba(15,76,140,0.92)';
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = 1.6;
      g.stroke();
      label(g, t_(state.lang, 'sweepingBadge')(who), 0, 5, '#ffffff', who.length > 8 ? 13 : 15, 'center', 800);
      g.restore();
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
        TEAMS[stone.team], state.time, ux, uy, -uy, ux, frame.sweeping ? 1 : 0);
    }
  }
  drawSweeper(g, x, y, stone, side, sweeping, team, time, ux, uy, px, py, power = 0) {
    // Fast side-to-side scrubbing, amplitude and tempo rising with power;
    // the two sweepers work out of phase like real broom strokes.
    const amp = sweeping ? 8 + 11 * power : 2;
    const scrub = Math.sin(time * (sweeping ? 30 + 10 * power : 5) + side * 2.4) * amp;
    const brushX = stone.x + ux * 34 + px * (side * 12 + scrub);
    const brushY = stone.y + uy * 34 + py * (side * 12 + scrub);
    const bob = sweeping ? Math.abs(Math.sin(time * 15 + side)) * (2 + 3 * power) : 0;
    this.drawFigure(g, x, y - bob, team, {
      lean: sweeping ? 9 + 5 * power : 4,
      stride: sweeping ? 13 : 9,
      armTo: { x: (x + brushX) / 2 + 4, y: (y + brushY) / 2 - 6 },
    });
    g.save();
    // Motion arcs trailing the brush head.
    if (sweeping) {
      for (let k = 1; k <= 3; k++) {
        const lag = Math.sin(time * (30 + 10 * power) + side * 2.4 - k * 0.55) * amp;
        const gx = stone.x + ux * 34 + px * (side * 12 + lag);
        const gy = stone.y + uy * 34 + py * (side * 12 + lag);
        g.globalAlpha = 0.28 - k * 0.07;
        roundRect(g, gx - 15, gy - 5, 30, 10, 4);
        g.fillStyle = team.handle;
        g.fill();
      }
      g.globalAlpha = 1;
    }
    g.strokeStyle = '#7a4a24';
    g.lineWidth = 4;
    g.lineCap = 'round';
    line(g, x + 12, y - 22 - bob, brushX, brushY);
    // Second arm gripping lower on the handle.
    g.strokeStyle = team.handleDark;
    g.lineWidth = 4.6;
    line(g, x + 4, y - 26 - bob, (x + 12 + brushX) / 2, (y - 22 - bob + brushY) / 2);
    g.save();
    g.translate(brushX, brushY);
    g.rotate(Math.atan2(uy, ux));
    roundRect(g, -16, -5.5, 32, 11, 4);
    g.fillStyle = team.handle;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 1.4;
    g.stroke();
    if (sweeping) {
      g.strokeStyle = 'rgba(255,255,255,0.8)';
      g.lineWidth = 1.6;
      for (let i = -3; i <= 3; i++) {
        line(g, -13, i * 2.6, -21 - power * 5, i * 3.4);
      }
    }
    g.restore();
    g.restore();
  }
  drawSparks(g, state) {
    g.save();
    g.lineCap = 'round';
    for (const s of state.sparks) {
      const a = clamp(s.life, 0, 1);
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
  drawImpacts(g, state) {
    for (const im of state.impacts || []) {
      const t = clamp(im.age / im.life, 0, 1);
      const strength = im.strength;
      g.save();
      const flashR = 24 + 52 * strength;
      const grad = g.createRadialGradient(im.x, im.y, 1, im.x, im.y, flashR);
      grad.addColorStop(0, `rgba(255,255,255,${(0.9 * (1 - t) * (1 - t)).toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(255,190,130,${(0.45 * (1 - t)).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255,190,130,0)');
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
        g.strokeStyle = im.colour || '#ffb37e';
        g.globalAlpha = (1 - rt) * alpha * (0.45 + 0.55 * strength);
        g.lineWidth = Math.max(1, width * (1 - rt * 0.7) * (0.6 + strength));
        g.stroke();
      }
      g.globalAlpha = 1;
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
  drawSkyBackdrop(g, state) {
    const t = state.time;
    const sky = g.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, '#050f24');
    sky.addColorStop(0.45, '#0e2a52');
    sky.addColorStop(0.78, '#123763');
    sky.addColorStop(1, '#0e2a52');
    g.fillStyle = sky;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const s of this.stars) {
      g.globalAlpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.7 + s.tw));
      g.beginPath();
      g.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      g.fillStyle = '#dff1ff';
      g.fill();
    }
    g.globalAlpha = 1;
    // Aurora curtains over the northern ice.
    for (let i = 0; i < 4; i++) {
      const colours = ['64,170,255', '84,200,255', '255,138,42', '64,170,255'][i];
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
    this.drawMountains(g, 560, '#16457a', 90, 7);
    this.drawMountains(g, 610, '#10305c', 64, 13);
    const lake = g.createLinearGradient(0, 612, 0, 800);
    lake.addColorStop(0, '#14406e');
    lake.addColorStop(1, '#0a2145');
    g.fillStyle = lake;
    g.fillRect(0, 612, VIEW.width, 188);
    for (let i = 0; i < 26; i++) {
      const x = (i * 173 + 60) % VIEW.width;
      const w = 40 + (i * 37) % 110;
      g.fillStyle = `rgba(${i % 3 ? '64,170,255' : '255,138,42'},${0.05 + 0.04 * Math.sin(t * 1.3 + i)})`;
      g.fillRect(x, 626 + (i * 29) % 150, w, 3);
    }
    g.save();
    g.translate(640, 754);
    g.scale(0.85, 0.34);
    ['rgba(20,80,160,0.5)', 'rgba(246,251,255,0.45)', 'rgba(226,59,59,0.5)', 'rgba(248,252,255,0.5)']
      .forEach((colour, i) => {
        g.beginPath();
        g.arc(0, 0, [150, 104, 60, 25][i], 0, Math.PI * 2);
        g.fillStyle = colour;
        g.fill();
      });
    g.restore();
  }
  // Opening screen: big title over the aurora arena, wind streaming
  // across the whole scene, three centred buttons (start / language /
  // how to play). Start leads to the mode menu.
  drawSplash(g, state) {
    this.drawSkyBackdrop(g, state);
    this.drawWind(g, { ...state, storm: false });
    label(g, 'AURORA HOUSE', 640, 238, INK, 92, 'center', 800);
    label(g, 'C U R L I N G', 640, 292, '#7fc4ff', 38, 'center', 800);
    label(g, t_(state.lang, 'splashSub'), 640, 340, '#ffc79a', 24, 'center', 750);
    label(g, t_(state.lang, 'splashTag'), 640, 376, '#d8efff', 17, 'center', 650);
    for (const b of state.buttons.filter((b) => b.group === 'splash')) {
      this.drawButton(g, b, state);
    }
  }
  drawMenu(g, state) {
    this.drawSkyBackdrop(g, state);
    label(g, 'AURORA HOUSE', 640, 118, INK, 76, 'center', 800);
    label(g, 'C U R L I N G', 640, 160, '#7fc4ff', 30, 'center', 800);
    label(g, t_(state.lang, 'menuSub'), 640, 196, '#d8efff', 19, 'center', 650);
    label(g, t_(state.lang, 'menuTag'), 640, 224, '#ffc79a', 16, 'center', 750);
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
    if (state.menuMode === 'tour') {
      // Tour progress: four stops, beaten / next / locked at a glance.
      label(g, t_(state.lang, 'tourStrip'), 70, 408, DIM, 12, 'left', 800);
      SKIPS.forEach((skip, i) => {
        const x = 70 + i * 296;
        const beaten = state.tour.beaten.includes(i);
        const locked = i >= state.tour.unlocked;
        roundRect(g, x, 420, 278, 62, 12);
        g.fillStyle = beaten ? 'rgba(64,170,255,0.16)' : locked ? 'rgba(10,32,68,0.85)' : 'rgba(255,138,42,0.14)';
        g.fill();
        g.strokeStyle = beaten ? 'rgba(64,170,255,0.7)' : locked ? 'rgba(140,200,245,0.25)' : ACCENT;
        g.lineWidth = 1.6;
        g.stroke();
        label(g, `${i + 1}. ${skip.name}`, x + 16, 446, locked ? DIM : INK, 15, 'left', 800);
        label(g, locked ? t_(state.lang, 'locked') : beaten ? `${t_(state.lang, 'beaten')} · ${dataText(state.lang, 'venues', VENUES[i].id, 'name', VENUES[i].name)}` : `${t_(state.lang, 'next')} · ${dataText(state.lang, 'venues', VENUES[i].id, 'name', VENUES[i].name)}`,
          x + 16, 468, beaten ? '#8fd8ff' : locked ? DIM : '#ffc79a', 11.5, 'left', 700);
      });
      label(g, state.tour.champion ? t_(state.lang, 'championLine') : t_(state.lang, 'tourLine'),
      70, 512, '#d8efff', 14.5, 'left', 600);
    } else if (state.menuMode !== 'challenge') {
      label(g, t_(state.lang, 'ends'), 70, 408, DIM, 12, 'left', 800);
      label(g, state.menuMode === 'match' ? t_(state.lang, 'difficulty') : t_(state.lang, 'players'), 540, 408, DIM, 12, 'left', 800);
      label(g, t_(state.lang, 'rivalBlurb')(RIVAL.name, state.lang === 'zh' ? '冰川队长' : RIVAL.title, state.lang === 'zh' ? '耐心筑墙。藏起计分壶，惩罚松散的进营。' : RIVAL.style), 70, 512, '#d8efff', 14.5, 'left', 600);
    }
    // Clean menu: no name panel here — PLAY opens the centred
    // ENTER YOUR NAME pop-up. Career line only.
    const career = state.career;
    const totalStars = Object.values(career.stars).reduce((a, b) => a + b, 0);
    label(g, `${state.tour.champion ? '🏆 ' : ''}★ ${totalStars}/18${career.matches ? ` · ${t_(state.lang, 'careerWL')(career.wins, career.losses)}` : ''}`,
      548, 592, ACCENT, 16, 'center', 800);
    label(g, state.menuMode === 'tour' ? t_(state.lang, 'pressTour') : t_(state.lang, 'pressPlay'),
    548, 622, '#d8efff', 14.5, 'center', 700);
    for (const b of state.buttons.filter((b) => b.id === 'play' || b.id === 'help')) {
      this.drawButton(g, b, state);
    }
    label(g, t_(state.lang, 'menuFoot1'), 640, 684, 'rgba(238,247,255,0.95)', 15, 'center', 750);
    label(g, t_(state.lang, 'menuFoot2'),
      640, 708, 'rgba(168,205,234,0.9)', 13.5, 'center', 600);
  }
  // Centred ENTER YOUR NAME modal over a dimmed menu/map/summary.
  drawNamePrompt(g, state) {
    const np = state.namePrompt;
    const t = state.time;
    const L = (k) => t_(state.lang, k);
    g.fillStyle = 'rgba(10,32,68,0.72)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    const panelY = np.two ? 150 : 190;
    const panelH = np.two ? 462 : 420;
    panel(g, 320, panelY, 640, panelH);
    g.strokeStyle = 'rgba(255,138,42,0.9)';
    g.lineWidth = 2.6;
    roundRect(g, 320, panelY, 640, panelH, 18);
    g.stroke();
    label(g, np.two ? L('namesTitle') : L('nameTitle'), 640, panelY + 58, ACCENT, 34, 'center', 800);
    label(g, np.two ? L('namesSub') : L('nameSub'),
      640, panelY + 92, '#d8efff', 16, 'center', 700);
    for (const b of state.buttons.filter((x) => x.group === 'name')) {
      const active = np.active === b.id.slice(5);
      if (np.two) {
        label(g, b.id === 'name-p1' ? L('player1') : L('player2'),
          b.x, b.y - 10, active ? ACCENT : DIM, 13, 'left', 800);
      }
      roundRect(g, b.x, b.y, b.w, b.h, 11);
      g.fillStyle = active ? 'rgba(255,138,42,0.18)' : 'rgba(10,32,68,0.9)';
      g.fill();
      g.strokeStyle = active ? ACCENT : 'rgba(140,200,245,0.55)';
      g.lineWidth = active ? 2.6 : 1.5;
      g.stroke();
      const shown = b.label || '';
      label(g, shown || '—', b.x + 20, b.y + 39, INK, 27, 'left', 800);
      if (active && Math.sin(t * 6) > 0) {
        g.font = `800 27px ${FONT}`;
        const tw = g.measureText(shown).width;
        label(g, '▌', b.x + 22 + tw, b.y + 39, ACCENT, 27, 'left', 800);
      }
      if (!active) label(g, L('clickType'), b.x + b.w - 16, b.y + 37, DIM, 13, 'right', 700);
    }
    for (const b of state.buttons.filter((x) => x.group === 'preset' || x.group === 'name-modal')) {
      this.drawButton(g, b, state);
    }
    label(g, L('nameFoot'), 640, panelY + panelH - 18, DIM, 13, 'center', 650);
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
    g.fillStyle = 'rgba(232,246,255,0.55)';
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
    grad.addColorStop(0, b.active ? 'rgba(24,76,128,0.96)' : 'rgba(12,38,80,0.92)');
    grad.addColorStop(1, b.active ? 'rgba(14,48,96,0.96)' : 'rgba(10,32,68,0.92)');
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = b.active ? ACCENT : hover ? 'rgba(160,212,250,0.8)' : 'rgba(140,200,245,0.35)';
    g.lineWidth = b.active ? 3 : 1.6;
    g.stroke();
    const icons = { tour: '🏆', match: 'VS', challenge: '★', '2p': '2P' };
    g.beginPath();
    g.arc(b.x + 44, b.y + 44, 27, 0, Math.PI * 2);
    g.fillStyle = b.active ? 'rgba(255,138,42,0.92)' : 'rgba(110,185,240,0.22)';
    g.fill();
    label(g, icons[b.mode], b.x + 44, b.y + 52, b.active ? '#123763' : INK, 19, 'center', 800);
    label(g, b.title, b.x + 86, b.y + 42, INK, b.title.length > 9 ? 21 : 27, 'left', 800);
    label(g, b.sub, b.x + 86, b.y + 68, '#7fc4ff', 15, 'left', 700);
    wrapText(g, b.detail, b.x + 24, b.y + 100, b.w - 44, 19, DIM, 13.5, 600);
  }
  drawChallengeButton(g, b, state) {
    const hover = state.hoverId === b.id;
    roundRect(g, b.x, b.y, b.w, b.h, 12);
    g.fillStyle = b.active ? 'rgba(24,76,128,0.95)' : hover ? 'rgba(18,56,104,0.94)' : 'rgba(10,32,68,0.92)';
    g.fill();
    g.strokeStyle = b.active ? ACCENT : 'rgba(140,200,245,0.35)';
    g.lineWidth = b.active ? 2.6 : 1.4;
    g.stroke();
    label(g, b.label, b.x + 18, b.y + 26, INK, 16.5, 'left', 800);
    label(g, b.sub, b.x + 18, b.y + 48, DIM, 12, 'left', 600);
    label(g, '★'.repeat(b.stars) + '☆'.repeat(3 - b.stars), b.x + b.w - 16, b.y + 30, b.stars ? ACCENT : 'rgba(168,205,234,0.6)', 17, 'right', 800);
  }
  drawScoreboard(g, state) {
    panel(g, 40, 16, 1028, 118);
    if (state.mode === 'challenge' && state.challenge) {
      const { def, shotsUsed } = state.challenge;
      label(g, t_(state.lang, 'challengeWord'), 66, 48, '#7fc4ff', 13, 'left', 800);
      label(g, dataText(state.lang, 'challenges', def.id, 'name', def.name), 66, 82, INK, 30, 'left', 800);
      label(g, dataText(state.lang, 'challenges', def.id, 'goal', def.goal), 66, 110, DIM, 15, 'left', 600);
      const best = state.career.stars[def.id] || 0;
      label(g, `${t_(state.lang, 'best')} ${'★'.repeat(best)}${'☆'.repeat(3 - best)}`, 700, 64, best ? ACCENT : DIM, 24, 'left', 800);
      label(g, t_(state.lang, 'stoneOf')(Math.min(shotsUsed + 1, def.shots), def.shots), 700, 92, INK, 16, 'left', 800);
      label(g, state.iceSummary, 700, 116, DIM, 13, 'left', 700);
      return;
    }
    // match score reads at a glance, even on a phone preview.
    label(g, 'AURORA HOUSE', 66, 46, INK, 20, 'left', 800);
    label(g, state.mode === '2p' ? t_(state.lang, 'twoPDuel') : state.mode === 'tour' ? `${t_(state.lang, 'vs')} ${state.skip.name}` : `${t_(state.lang, 'vs')} ${RIVAL.name}`, 67, 68, '#7fc4ff', 12, 'left', 700);
    label(g, state.mode === 'tour' ? `${dataText(state.lang, 'venues', state.venue.id, 'name', state.venue.name)} · ${t_(state.lang, 'endsN')(state.endsTotal)}` : `${state.difficultyLabel} · ${t_(state.lang, 'endsN')(state.endsTotal)}`, 67, 88, DIM, 11, 'left', 600);
    if (state.storm) {
      label(g, t_(state.lang, 'stormEnd'), 67, 110, '#8fd8ff', 12.5, 'left', 800);
    } else if (state.stormEnd && state.end < state.stormEnd) {
      label(g, t_(state.lang, 'stormAt')(state.stormEnd), 67, 110, 'rgba(143,216,255,0.75)', 11.5, 'left', 700);
    }
    const [nameA, nameB] = state.teamNames;
    const [totalA, totalB] = state.totals;
    const leader = totalA === totalB ? -1 : (totalA > totalB ? 0 : 1);
    const cx = 566;
    if (leader !== -1) {
      roundRect(g, leader === 0 ? cx - 252 : cx + 62, 28, 190, 62, 16);
      g.fillStyle = leader === 0 ? 'rgba(255,160,77,0.16)' : 'rgba(127,196,255,0.15)';
      g.fill();
      g.strokeStyle = leader === 0 ? 'rgba(255,160,77,0.65)' : 'rgba(127,196,255,0.6)';
      g.lineWidth = 1.6;
      g.stroke();
    }
    const fit = (n) => (n.length > 11 ? 15 : n.length > 8 ? 18 : n.length > 6 ? 20 : 23);
    label(g, nameA, cx - 70, 66, leader === 0 ? ACCENT : TEAMS[0].accent, fit(nameA), 'right', 800);
    label(g, `${totalA} : ${totalB}`, cx, 74, INK, 48, 'center', 800);
    label(g, nameB, cx + 70, 66, leader === 1 ? ACCENT : TEAMS[1].accent, fit(nameB), 'left', 800);
    label(g, leader === -1 ? t_(state.lang, 'tied') : t_(state.lang, 'leads')(state.teamNames[leader]), cx, 98, leader === -1 ? DIM : ACCENT, 11, 'center', 800);
    const ends = state.endsTotal;
    const lineFor = (t) => Array.from({ length: ends }, (_, e) =>
      state.scores[e] ? String(state.scores[e][t]) : '·').join('  ');
    label(g, t_(state.lang, 'endsWord'), 318, 122, DIM, 10.5, 'left', 700);
    label(g, `${state.names.p1.slice(0, 3)}  ${lineFor(0)}`, 372, 122, TEAMS[0].accent, 13, 'left', 750);
    label(g, `${state.mode === 'tour' ? state.skip.short.slice(0, 3) : state.mode === '2p' ? state.names.p2.slice(0, 3) : TEAMS[1].short}  ${lineFor(1)}`, 372 + 150 + ends * 22, 122, TEAMS[1].accent, 13, 'left', 750);
    const rx = 878;
    label(g, t_(state.lang, 'endOf')(Math.min(state.end, state.endsTotal), state.endsTotal), rx, 50, INK, 21, 'left', 800);
    const hammerTeam = TEAMS[state.hammer];
    roundRect(g, rx, 62, 176, 30, 8);
    g.fillStyle = 'rgba(255,138,42,0.15)';
    g.fill();
    g.strokeStyle = 'rgba(255,138,42,0.55)';
    g.stroke();
    drawHammer(g, rx + 18, 77);
    label(g, t_(state.lang, 'hammerWord')(state.teamNames[state.hammer]), rx + 34, 82, '#ffb37e', state.teamNames[state.hammer].length > 10 ? 10.5 : 12.5, 'left', 800);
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
    label(g, t_(state.lang, 'theHouse'), 1173, 38, INK, 13.5, 'center', 800);
    this.drawHouseInset(g, state, 1173, 112, 0.44);
    const counting = countingStones(state.stones);
    const text = counting.team === -1
      ? t_(state.lang, 'houseEmpty')
      : t_(state.lang, 'counting')(state.teamNames[counting.team], counting.count);
    label(g, text, 1173, 192, counting.team === -1 ? DIM : TEAMS[counting.team].accent, 13.5, 'center', 800);
    // Ice condition + aurora ribbons: the living-ice readout.
    roundRect(g, 1094, 202, 158, 56, 10);
    g.fillStyle = state.storm ? 'rgba(64,170,255,0.22)' : 'rgba(64,170,255,0.10)';
    g.fill();
    g.strokeStyle = state.storm ? '#4fb3ff' : 'rgba(64,170,255,0.45)';
    g.lineWidth = state.storm ? 2.2 : 1.3;
    g.stroke();
    label(g, state.storm ? t_(state.lang, 'auroraStorm') : dataText(state.lang, 'iceConditions', state.ice.condition.id, 'label', state.ice.condition.label), 1173, 222, '#8fd8ff', 13, 'center', 800);
    label(g, t_(state.lang, 'frictionCurl')(state.ice.env.friction.toFixed(2), state.ice.env.curl.toFixed(2)), 1173, 240, DIM, 11, 'center', 650);
    label(g, t_(state.lang, 'ribbonsN')(state.ice.ribbons.length,
      state.ice.ribbons.map((r) => state.lang === 'zh' ? dataText('zh', 'ribbons', r.kind, 'short', '') : RIBBON_KINDS[r.kind].label[0]).join('+')),
    1173, 254, '#d8efff', 10.5, 'center', 700);
    // Tactical panel: skip's suggestion and predicted counting.
    label(g, t_(state.lang, 'tactics'), 1098, 276, DIM, 10.5, 'left', 800);
    if (state.suggestion && (state.phase === 'aim' || state.phase === 'charge')) {
      const lines = wrapText(g, state.suggestion.text, 1098, 293, 152, 15, '#ffc79a', 11.5, 650);
      const pc = state.predictedCounting;
      if (pc) {
        const pred = pc.team === -1
          ? t_(state.lang, 'previewEmpty')
          : t_(state.lang, 'previewCounts')(state.teamNames[pc.team], pc.count);
        label(g, pred, 1098, 293 + lines * 15 + 3, pc.team === state.turnTeam ? '#8fd8ff' : '#ffc4a3', 11.5, 'left', 750);
      }
    } else if (state.mode === 'challenge' && state.challenge) {
      wrapText(g, dataText(state.lang, 'challenges', state.challenge.def.id, 'hint', state.challenge.def.hint), 1098, 293, 152, 15, '#ffc79a', 11.5, 650);
    } else {
      wrapText(g, dataText(state.lang, 'iceConditions', state.ice.condition.id, 'note', state.ice.condition.note), 1098, 294, 152, 16, DIM, 12, 600);
    }
    for (const b of state.buttons.filter((b) => b.group === 'call')) {
      const suggested = state.suggestion && state.suggestion.call === b.id.slice(5)
        && (state.phase === 'aim' || state.phase === 'charge');
      this.drawButton(g, b, state);
      if (suggested) label(g, t_(state.lang, 'skipsCall'), b.x + b.w - 8, b.y + 12, b.active ? '#123763' : ACCENT, 8.5, 'right', 800);
    }
    label(g, t_(state.lang, 'turn'), 1173, 524, DIM, 10.5, 'center', 700);
    for (const b of state.buttons.filter((b) => b.group === 'turn' || b.group === 'rail')) {
      this.drawButton(g, b, state);
    }
  }
  drawHouseInset(g, state, cx, cy, scale) {
    g.save();
    g.translate(cx, cy);
    const colours = ['#1450a0', '#f6fbff', '#e23b3b', '#f8fcff'];
    HOUSE.rings.forEach((r, i) => {
      g.beginPath();
      g.arc(0, 0, r * scale, 0, Math.PI * 2);
      g.fillStyle = colours[i];
      g.fill();
    });
    g.strokeStyle = 'rgba(14,42,82,0.5)';
    g.lineWidth = 1.4;
    line(g, -HOUSE.rings[0] * scale, 0, HOUSE.rings[0] * scale, 0);
    line(g, 0, -HOUSE.rings[0] * scale, 0, HOUSE.rings[0] * scale);
    g.beginPath();
    g.arc(0, 0, 4, 0, Math.PI * 2);
    g.fillStyle = '#123763';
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
        g.strokeStyle = ACCENT;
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
      ? 'rgba(255,138,42,0.92)'
      : hover && !b.disabled ? 'rgba(110,185,240,0.34)' : 'rgba(110,185,240,0.16)';
    g.fill();
    g.strokeStyle = active ? '#ffc79a' : 'rgba(160,212,250,0.4)';
    g.lineWidth = 1.4;
    g.stroke();
    label(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 5, active ? '#123763' : b.disabled ? 'rgba(238,247,255,0.4)' : INK, b.fontSize || 13, 'center', 800);
  }
  // Always-on control strip while aiming/charging/sliding: the current
  // step lights up, so hold-to-charge and hold-to-sweep are never a guess.
  drawHintBar(g, state) {
    const phase = state.phase;
    if (!['aim', 'charge', 'sliding', 'aiAim'].includes(phase)) return;
    const touch = state.touchMode;
    const steps = t_(state.lang, touch ? 'hintTouch' : 'hint');
    const active = phase === 'aim' ? 0 : phase === 'charge' ? 2 : phase === 'sliding' ? 4 : -1;
    roundRect(g, 40, 686, 1028, 38, 12);
    g.fillStyle = 'rgba(10,32,68,0.88)';
    g.fill();
    g.strokeStyle = 'rgba(79,179,255,0.55)';
    g.lineWidth = 1.5;
    g.stroke();
    let x = 58;
    steps.forEach((text, i) => {
      const isActive = i === active || (phase === 'charge' && i === 3);
      g.font = `800 14px ${FONT}`;
      const w = g.measureText(text).width + 22;
      if (isActive) {
        roundRect(g, x - 8, 692, w, 26, 13);
        g.fillStyle = 'rgba(255,138,42,0.92)';
        g.fill();
      }
      label(g, `${i + 1} ${text}`, x, 710, isActive ? '#123763' : 'rgba(216,239,255,0.92)', 14, 'left', 800);
      x += w + 14;
    });
    if (phase === 'aiAim') {
      label(g, t_(state.lang, 'hintAi'), 1052, 710, '#7fc4ff', 14, 'right', 800);
    }
  }
  drawGuide(g, state) {
    g.fillStyle = 'rgba(10,32,68,0.55)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(g, 330, 196, 620, 392);
    label(g, t_(state.lang, 'guideTitle'), 640, 244, INK, 27, 'center', 800);
    const touch = state.touchMode;
    const rows = t_(state.lang, 'guideRows')(touch);
    rows.forEach(([head, text], i) => {
      const y = 286 + i * 34;
      label(g, head, 372, y, '#7fc4ff', 16, 'left', 800);
      label(g, text, 512, y, INK, 15.5, 'left', 600);
    });
    for (const b of state.buttons.filter((b) => b.group === 'guide')) {
      this.drawButton(g, b, state);
    }
    label(g, t_(state.lang, 'guideSkip'), 640, 640, DIM, 12.5, 'center', 600);
  }
  drawBottomBar(g, state) {
    panel(g, 40, 728, 1224, 64);
    label(g, state.instruction, 62, 754, INK, 15.5, 'left', 650);
    this.drawTicker(g, state);
    if (state.phase === 'aim' || state.phase === 'charge') {
      this.drawWeightMeter(g, state);
    } else if (state.phase === 'replay' && state.replay) {
      const w = 420;
      const x = 800;
      label(g, t_(state.lang, 'replay'), x, 744, '#7fc4ff', 11, 'left', 800);
      roundRect(g, x, 750, w, 9, 4.5);
      g.fillStyle = 'rgba(110,185,240,0.25)';
      g.fill();
      roundRect(g, x, 750, Math.max(9, w * clamp(state.replay.time / state.replay.duration, 0, 1)), 9, 4.5);
      g.fillStyle = '#4fb3ff';
      g.fill();
    } else if (state.phase === 'sliding' && state.sliding) {
      const team = TEAMS[state.sliding.team];
      const pace = Math.round(Math.hypot(state.sliding.stone.vx, state.sliding.stone.vy));
      label(g, state.sliding.sweeping ? t_(state.lang, 'sweepingLine') : t_(state.lang, 'pace')(pace), 1244, 754, team.accent, 15, 'right', 750);
    } else if (state.rivalLine && (state.mode === 'match' || state.mode === 'tour') && state.phase === 'aiAim') {
      label(g, state.rivalLineText || state.rivalLine, 1244, 754, '#a8cdea', 13, 'right', 600);
    }
  }
  drawWeightMeter(g, state) {
    const x = 700;
    const y = 738;
    const w = 520;
    const h = 17;
    // Call markers move with the ice: on keen/storm ice the DRAW weight is
    // a shorter hold than on heavy ice, and the meter says so honestly.
    const friction = (state.ice && state.ice.env && state.ice.env.friction) || 1;
    const chargeFor = (distance, arrival = 0) => clamp(
      (Math.sqrt(2 * 56 * friction * distance + arrival * arrival) - 150) / 415, 0.02, 0.98);
    const callLabel = (id) => t_(state.lang, 'call' + id[0].toUpperCase() + id.slice(1));
    const calls = [
      { id: 'guard', label: callLabel('guard'), at: chargeFor(500) },
      { id: 'draw', label: callLabel('draw'), at: chargeFor(736) },
      { id: 'raise', label: callLabel('raise'), at: chargeFor(736, 95) },
      { id: 'takeout', label: callLabel('takeout'), at: chargeFor(736, 175) },
    ];
    const predicted = state.aim.predicted;
    let readout = t_(state.lang, 'weightIdle');
    if (predicted) {
      const metres = Math.hypot(predicted.stop.x - HACK.x, predicted.stop.y - HACK.y) / 82;
      const weight = state.aim.charging ? state.aim.charge
        : (calls.find((c) => c.id === state.aim.call)?.at ?? 0);
      const zoneId = weight < (calls[0].at + calls[1].at) / 2 ? 'guard'
        : weight < (calls[1].at + calls[2].at) / 2 ? 'draw'
        : weight < (calls[2].at + calls[3].at) / 2 ? 'raise' : 'takeout';
      const zone = callLabel(zoneId);
      const swept = state.aim.predictedSwept;
      const carry = swept
        ? Math.max(0, (Math.hypot(swept.stop.x - HACK.x, swept.stop.y - HACK.y)
          - Math.hypot(predicted.stop.x - HACK.x, predicted.stop.y - HACK.y)) / 82)
        : 0;
      readout = t_(state.lang, 'weightReadout')(Math.round(weight * 100), zone,
        metres.toFixed(1), carry > 0.3 ? carry.toFixed(1) : null);
    }
    label(g, readout, x, y - 7, '#ffc79a', 12.5, 'left', 800);
    const zones = [[0, '#8fc0e8'], [(calls[0].at + calls[1].at) / 2, '#3fa9f5'],
      [(calls[1].at + calls[2].at) / 2, '#ff8a2a'], [(calls[2].at + calls[3].at) / 2, '#ff7a3c']];
    zones.forEach(([from, colour], i) => {
      const to = i + 1 < zones.length ? zones[i + 1][0] : 1;
      g.fillStyle = colour;
      g.globalAlpha = 0.34;
      g.fillRect(x + from * w, y, (to - from) * w, h);
      g.globalAlpha = 1;
    });
    roundRect(g, x, y, w, h, 6);
    g.strokeStyle = 'rgba(224,242,255,0.55)';
    g.lineWidth = 1.4;
    g.stroke();
    for (const call of calls) {
      const cx = x + call.at * w;
      g.strokeStyle = 'rgba(238,247,255,0.7)';
      line(g, cx, y - 3, cx, y + h + 3);
      label(g, call.label, cx, y + h + (call.id === 'raise' ? 27 : 15), call.id === state.aim.call ? ACCENT : DIM, 10, 'center', 700);
    }
    const charge = state.aim.charge;
    if (charge > 0) {
      roundRect(g, x, y, Math.max(10, charge * w), h, 6);
      const grad = g.createLinearGradient(x, 0, x + w, 0);
      grad.addColorStop(0, '#3fa9f5');
      grad.addColorStop(0.55, '#ff8a2a');
      grad.addColorStop(1, '#e83a3a');
      g.fillStyle = grad;
      g.fill();
    }
    const call = calls.find((c) => c.id === state.aim.call);
    if (call) {
      const cx = x + call.at * w;
      g.beginPath();
      g.moveTo(cx - 6, y - 12);
      g.lineTo(cx + 6, y - 12);
      g.lineTo(cx, y - 4);
      g.closePath();
      g.fillStyle = ACCENT;
      g.fill();
    }
  }
  drawReplayBadge(g, state) {
    roundRect(g, 52, 146, 150, 34, 9);
    g.fillStyle = 'rgba(10,32,68,0.88)';
    g.fill();
    g.strokeStyle = 'rgba(79,179,255,0.8)';
    g.lineWidth = 1.6;
    g.stroke();
    g.beginPath();
    g.arc(74, 163, 6, 0, Math.PI * 2);
    g.fillStyle = Math.sin(state.time * 5) > 0 ? '#e83a3a' : 'rgba(232,58,58,0.35)';
    g.fill();
    label(g, t_(state.lang, 'replay'), 90, 169, INK, 15, 'left', 800);
  }
  drawBanner(g, state) {
    const { title, sub, team } = state.banner;
    g.save();
    g.globalAlpha = clamp(state.banner.life, 0, 1);
    roundRect(g, 310, 196, 660, sub ? 92 : 66, 16);
    g.fillStyle = 'rgba(10,32,68,0.88)';
    g.fill();
    g.strokeStyle = team >= 0 ? TEAMS[team].accent : 'rgba(255,138,42,0.8)';
    g.lineWidth = 2;
    g.stroke();
    label(g, title, 640, sub ? 240 : 238, INK, 30, 'center', 800);
    if (sub) label(g, sub, 640, 268, DIM, 15, 'center', 600);
    g.restore();
  }
  careerLine(state) {
    const c = state.career;
    const stars = Object.values(c.stars).reduce((a, b) => a + b, 0);
    return t_(state.lang, 'careerLine')(c.wins, c.losses, c.draws, stars, c.takeouts);
  }
  achievements(state) {
    const c = state.career;
    const stars = Object.values(c.stars).reduce((a, b) => a + b, 0);
    const names = t_(state.lang, 'achievements');
    return [
      [names[0], c.wins >= 1],
      [names[1], Object.values(c.stars).some((s) => s >= 3)],
      [names[2], c.matches >= 5],
      [names[3], c.takeouts >= 10],
      [names[4], stars >= 9],
    ];
  }
  drawEndSummary(g, state) {
    const s = state.endResult;
    g.fillStyle = 'rgba(10,32,68,0.45)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(g, 390, 222, 500, 330);
    label(g, t_(state.lang, 'endComplete')(s.end), 640, 272, DIM, 15, 'center', 700);
    const title = s.team === -1 ? t_(state.lang, 'blankEnd') : `${state.teamNames[s.team]} +${s.count}`;
    label(g, title, 640, 322, s.team === -1 ? INK : TEAMS[s.team].accent, 44, 'center', 800);
    label(g, s.note, 640, 354, DIM, 15, 'center', 600);
    label(g, `${state.teamNames[0]} ${state.totals[0]}  —  ${state.totals[1]} ${state.teamNames[1]}`, 640, 398, INK, 22, 'center', 800);
    label(g, s.team === -1 ? t_(state.lang, 'keepsHammer')(state.teamNames[state.hammer])
      : t_(state.lang, 'hasHammerNext')(state.teamNames[state.hammer]), 640, 428, '#ffb37e', 14.5, 'center', 700);
    if ((state.mode === 'match' || state.mode === 'tour') && state.rivalLine) {
      label(g, state.rivalLineText || state.rivalLine, 640, 458, '#a8cdea', 13.5, 'center', 600);
    }
    label(g, this.careerLine(state), 640, 486, DIM, 13, 'center', 650);
    for (const b of state.buttons.filter((b) => b.group === 'summary')) {
      this.drawButton(g, b, state);
    }
  }
  drawMatchSummary(g, state) {
    const winner = state.totals[0] === state.totals[1] ? -1 : state.totals[0] > state.totals[1] ? 0 : 1;
    g.fillStyle = 'rgba(10,32,68,0.55)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(g, 340, 180, 600, 396);
    const tour = state.mode === 'tour';
    const champion = tour && state.tourResult && state.tourResult.champion;
    label(g, tour ? t_(state.lang, 'tourAt')(dataText(state.lang, 'venues', state.venue.id, 'name', state.venue.name)) : t_(state.lang, 'matchResult'), 640, 224, DIM, 14, 'center', 700);
    if (champion) this.drawTrophy(g, 640, 292, 1.15);
    label(g, champion ? t_(state.lang, 'crownChampion') : winner === -1 ? t_(state.lang, 'aDraw') : t_(state.lang, 'wins')(state.teamNames[winner].split(' ·')[0]), 640, champion ? 368 : 300,
    winner === -1 ? INK : champion ? ACCENT : TEAMS[winner].accent, champion ? 36 : 46, 'center', 800);
    label(g, `${state.teamNames[0]} ${state.totals[0]}  —  ${state.totals[1]} ${state.teamNames[1]}`, 640, champion ? 402 : 346, INK, 24, 'center', 800);
    label(g, champion ? t_(state.lang, 'championLine2')(state.names.p1[0] + state.names.p1.slice(1).toLowerCase()) : tour && state.tourResult && state.tourResult.unlockedNext
        ? t_(state.lang, 'unlockedLine')(SKIPS[state.tourStage + 1].name, dataText(state.lang, 'venues', VENUES[state.tourStage + 1].id, 'name', VENUES[state.tourStage + 1].name))
        : tour && winner === 1 ? t_(state.lang, 'holdsVenue')(state.skip.name)
          : winner === 0 ? t_(state.lang, 'clubTrophy')(state.names.p1[0] + state.names.p1.slice(1).toLowerCase())
            : winner === 1 ? t_(state.lang, 'sigridTrophy')
              : t_(state.lang, 'honoursEven'), 640, champion ? 428 : 380, DIM, 15, 'center', 600);
    label(g, this.careerLine(state), 640, 452, '#d8efff', 14.5, 'center', 700);
    if (tour && state.rivalLine) label(g, state.rivalLineText || state.rivalLine, 640, 476, '#a8cdea', 13, 'center', 600);
    const badges = tour ? [] : this.achievements(state);
    badges.forEach(([name, earned], i) => {
      const x = 640 + (i - (badges.length - 1) / 2) * 104;
      g.beginPath();
      g.arc(x, 488, 15, 0, Math.PI * 2);
      g.fillStyle = earned ? 'rgba(255,138,42,0.92)' : 'rgba(110,185,240,0.16)';
      g.fill();
      label(g, earned ? '★' : '☆', x, 494, earned ? '#123763' : DIM, 15, 'center', 800);
      label(g, name, x, 514, earned ? INK : DIM, 9.5, 'center', 700);
    });
    for (const b of state.buttons.filter((b) => b.group === 'summary')) {
      this.drawButton(g, b, state);
    }
  }
  drawChallengeResult(g, state) {
    const { def, result } = state.challenge;
    g.fillStyle = 'rgba(10,32,68,0.45)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(g, 380, 222, 520, 330);
    label(g, dataText(state.lang, 'challenges', def.id, 'name', def.name).toUpperCase(), 640, 272, DIM, 15, 'center', 700);
    label(g, result.success ? t_(state.lang, 'challengeComplete') : t_(state.lang, 'notThisTime'), 640, 320, result.success ? '#8fd8ff' : '#ffc4a3', 36, 'center', 800);
    label(g, '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars), 640, 376, result.stars ? ACCENT : DIM, 44, 'center', 800);
    wrapText(g, result.detail, 640, 412, 440, 21, INK, 15.5, 600, 'center');
    const best = state.career.stars[def.id] || 0;
    label(g, `${t_(state.lang, 'bestOnChallenge')('★'.repeat(best) + '☆'.repeat(3 - best))}   ·   ${this.careerLine(state)}`, 640, 486, DIM, 13, 'center', 650);
    for (const b of state.buttons.filter((b) => b.group === 'summary')) {
      this.drawButton(g, b, state);
    }
  }
  // ---- Championship Tour map ---------------------------------------------
  drawTourMap(g, state) {
    const t = state.time;
    const sky = g.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, '#050f24');
    sky.addColorStop(0.5, '#0e2a52');
    sky.addColorStop(1, '#0e2c55');
    g.fillStyle = sky;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const s of this.stars) {
      g.globalAlpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.7 + s.tw));
      g.beginPath();
      g.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      g.fillStyle = '#dff1ff';
      g.fill();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      const colours = ['64,170,255', '84,200,255', '255,138,42'][i];
      g.beginPath();
      for (let x = -40; x <= VIEW.width + 40; x += 20) {
        const y = 36 + i * 30 + Math.sin(x / 260 + t * 0.4 + i * 1.6) * 22;
        x === -40 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      for (let x = VIEW.width + 40; x >= -40; x -= 20) {
        g.lineTo(x, 96 + i * 30 + Math.sin(x / 260 + t * 0.4 + i * 1.6) * 22);
      }
      g.closePath();
      const grad = g.createLinearGradient(0, 16 + i * 26, 0, 150 + i * 26);
      grad.addColorStop(0, `rgba(${colours},${0.28 - i * 0.05})`);
      grad.addColorStop(1, `rgba(${colours},0)`);
      g.fillStyle = grad;
      g.fill();
    }
    this.drawMountains(g, 800, '#10305c', 120, 21);
    label(g, t_(state.lang, 'tourTitle'), 640, 96, INK, 46, 'center', 800);
    label(g, t_(state.lang, 'tourSub2')(state.names.p1), 640, 130, '#ffc79a', 17, 'center', 750);
    label(g, state.tour.champion ? t_(state.lang, 'tourChampionLine')
      : t_(state.lang, 'tourBeatLine'),
    640, 158, DIM, 15, 'center', 600);
    g.save();
    g.strokeStyle = 'rgba(255,138,42,0.55)';
    g.lineWidth = 3;
    g.setLineDash([10, 8]);
    line(g, 209, 282, 1071, 282);
    g.setLineDash([]);
    g.restore();
    for (const b of state.buttons.filter((x) => x.group === 'tour-stage')) {
      this.drawTourCard(g, b, state);
    }
    for (const b of state.buttons.filter((x) => x.group === 'tour')) {
      this.drawButton(g, b, state);
    }
    const beatenCount = state.tour.beaten.length;
    label(g, t_(state.lang, 'tourProgress')(beatenCount, state.tour.champion),
      1210, 700, '#d8efff', 15, 'right', 700);
    label(g, t_(state.lang, 'tourFoot'), 640, 756, 'rgba(168,205,234,0.9)', 13.5, 'center', 600);
  }
  drawTourCard(g, b, state) {
    const i = b.stage;
    const skip = SKIPS[i];
    const venue = VENUES[i];
    const beaten = state.tour.beaten.includes(i);
    const locked = i >= state.tour.unlocked;
    const hover = state.hoverId === b.id && !locked;
    g.beginPath();
    g.arc(b.x + b.w / 2, 282, 17, 0, Math.PI * 2);
    g.fillStyle = beaten ? '#4fb3ff' : locked ? '#2a5d96' : ACCENT;
    g.fill();
    label(g, beaten ? '✓' : locked ? '🔒' : `${i + 1}`, b.x + b.w / 2, 289, '#123763', beaten || !locked ? 16 : 12, 'center', 800);
    if (i < SKIPS.length - 1) {
      label(g, '›', b.x + b.w + 9, 290, 'rgba(255,138,42,0.8)', 26, 'center', 800);
    }
    roundRect(g, b.x, b.y, b.w, b.h, 16);
    const grad = g.createLinearGradient(0, b.y, 0, b.y + b.h);
    grad.addColorStop(0, locked ? 'rgba(10,32,68,0.94)' : 'rgba(20,62,112,0.96)');
    grad.addColorStop(1, 'rgba(10,32,68,0.96)');
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = beaten ? 'rgba(79,179,255,0.85)' : locked ? 'rgba(140,200,245,0.25)'
      : hover || b.active ? ACCENT : 'rgba(140,200,245,0.45)';
    g.lineWidth = b.active && !locked ? 3 : 1.6;
    g.stroke();
    // Venue scenery banner inside the card.
    g.save();
    roundRect(g, b.x + 12, b.y + 12, b.w - 24, 74, 10);
    g.clip();
    const bannerGrad = g.createLinearGradient(0, b.y, 0, b.y + 86);
    bannerGrad.addColorStop(0, '#0e2c55');
    bannerGrad.addColorStop(1, '#14406e');
    g.fillStyle = bannerGrad;
    g.fillRect(b.x + 12, b.y + 12, b.w - 24, 74);
    this.drawScenery(g, venue.scenery, b.x + 12, b.y + 86, b.w - 24, state.time, venue.accent);
    g.restore();
    label(g, dataText(state.lang, 'venues', venue.id, 'name', venue.name), b.x + b.w / 2, b.y + 108, venue.accent, 14.5, 'center', 800);
    label(g, t_(state.lang, 'endsAtVenue')(dataText(state.lang, 'venues', venue.id, 'place', venue.place), venue.ends), b.x + b.w / 2, b.y + 128, DIM, 11.5, 'center', 600);
    // Skip portrait medallion + identity.
    g.beginPath();
    g.arc(b.x + 40, b.y + 164, 24, 0, Math.PI * 2);
    g.fillStyle = locked ? 'rgba(110,185,240,0.18)' : skip.accent;
    g.fill();
    label(g, locked ? '?' : skip.short[0], b.x + 40, b.y + 173, '#123763', 22, 'center', 800);
    label(g, skip.name, b.x + 74, b.y + 158, locked ? DIM : INK, 17, 'left', 800);
    label(g, dataText(state.lang, 'skips', skip.id, 'title', skip.title), b.x + 74, b.y + 178, skip.accent, 12.5, 'left', 700);
    label(g, dataText(state.lang, 'skips', skip.id, 'styleLabel', skip.styleLabel), b.x + 20, b.y + 208, '#ffc79a', 13.5, 'left', 750);
    wrapText(g, dataText(state.lang, 'skips', skip.id, 'blurb', skip.blurb), b.x + 20, b.y + 228, b.w - 40, 17, DIM, 12.5, 600);
    const stats = [
      [t_(state.lang, 'statGuard'), skip.guard],
      [t_(state.lang, 'statTakeout'), skip.takeout],
      [t_(state.lang, 'statAccuracy'), 1 - skip.difficulty.aiAimError / 34],
    ];
    stats.forEach(([name, v], k) => {
      const y = b.y + 260 + k * 19;
      label(g, name, b.x + 20, y + 4, DIM, 10.5, 'left', 800);
      roundRect(g, b.x + 92, y - 6, 128, 9, 4.5);
      g.fillStyle = 'rgba(110,185,240,0.22)';
      g.fill();
      roundRect(g, b.x + 92, y - 6, Math.max(9, 128 * v), 9, 4.5);
      g.fillStyle = skip.accent;
      g.fill();
      label(g, `${Math.round(v * 100)}%`, b.x + b.w - 18, y + 4, INK, 11.5, 'right', 800);
    });
    label(g, locked ? t_(state.lang, 'beatToUnlock')(SKIPS[i - 1].short) : beaten ? t_(state.lang, 'beatenAgain') : t_(state.lang, 'playStage'), b.x + b.w / 2, b.y + b.h - 14,
    beaten ? '#8fd8ff' : locked ? DIM : ACCENT, 13.5, 'center', 800);
  }
  // Procedural venue scenery along a baseline: fjord peaks and flags,
  // harbour lighthouse, lantern village, colosseum crowd. Used in the tour
  drawScenery(g, kind, x, baseY, w, time, accent) {
    g.save();
    if (kind === 'fjord' || kind === 'crown') {
      const rng = makeRng(kind === 'fjord' ? 7 : 31);
      g.beginPath();
      g.moveTo(x, baseY);
      let px = x;
      while (px < x + w) {
        const seg = 34 + rng() * 52;
        g.lineTo(px + seg / 2, baseY - 22 - rng() * 30);
        g.lineTo(px + seg, baseY - rng() * 8);
        px += seg;
      }
      g.lineTo(x + w, baseY);
      g.closePath();
      g.fillStyle = kind === 'fjord' ? '#16457a' : '#143763';
      g.fill();
    }
    if (kind === 'harbor') {
      // Lighthouse with a sweeping beam.
      const lx = x + w * 0.78;
      g.fillStyle = '#e6f3ff';
      g.beginPath();
      g.moveTo(lx - 9, baseY);
      g.lineTo(lx - 6, baseY - 52);
      g.lineTo(lx + 6, baseY - 52);
      g.lineTo(lx + 9, baseY);
      g.closePath();
      g.fill();
      g.fillStyle = '#e23b3b';
      g.fillRect(lx - 7.5, baseY - 40, 15, 9);
      g.fillRect(lx - 8.5, baseY - 20, 17, 9);
      g.fillStyle = '#123763';
      g.fillRect(lx - 6, baseY - 60, 12, 8);
      const beam = Math.sin(time * 0.7) * 0.35;
      const grad = g.createLinearGradient(lx, baseY - 56, lx - 150, baseY - 56 + beam * 90);
      grad.addColorStop(0, 'rgba(255,214,170,0.5)');
      grad.addColorStop(1, 'rgba(255,214,170,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(lx - 4, baseY - 56);
      g.lineTo(lx - 155, baseY - 74 + beam * 90);
      g.lineTo(lx - 155, baseY - 38 + beam * 90);
      g.closePath();
      g.fill();
      const rng = makeRng(99);
      for (let hx = x + 8; hx < x + w * 0.62; hx += 30) {
        const hh = 16 + rng() * 14;
        g.fillStyle = '#123763';
        g.fillRect(hx, baseY - hh, 24, hh);
        g.beginPath();
        g.moveTo(hx - 2, baseY - hh);
        g.lineTo(hx + 12, baseY - hh - 9);
        g.lineTo(hx + 26, baseY - hh);
        g.closePath();
        g.fillStyle = '#0c2650';
        g.fill();
        g.fillStyle = 'rgba(255,185,120,0.95)';
        g.fillRect(hx + 5, baseY - hh + 6, 5, 6);
        g.fillRect(hx + 14, baseY - hh + 6, 5, 6);
      }
    }
    if (kind === 'village') {
      const rng = makeRng(55);
      for (let hx = x + 4; hx < x + w - 20; hx += 36) {
        const hh = 15 + rng() * 16;
        g.fillStyle = '#122e57';
        g.fillRect(hx, baseY - hh, 28, hh);
        g.beginPath();
        g.moveTo(hx - 3, baseY - hh);
        g.lineTo(hx + 14, baseY - hh - 11);
        g.lineTo(hx + 31, baseY - hh);
        g.closePath();
        g.fillStyle = '#e6f3ff';
        g.fill();
        g.fillStyle = 'rgba(255,190,120,0.95)';
        g.fillRect(hx + 6, baseY - hh + 6, 6, 7);
        g.fillRect(hx + 17, baseY - hh + 6, 6, 7);
      }
      for (let i = 0; i <= 10; i++) {
        const lx = x + (w / 10) * i;
        const ly = baseY - 44 + Math.sin(i / 10 * Math.PI) * 10;
        const glow = g.createRadialGradient(lx, ly, 1, lx, ly, 13);
        glow.addColorStop(0, 'rgba(255,170,90,0.85)');
        glow.addColorStop(1, 'rgba(255,170,90,0)');
        g.fillStyle = glow;
        g.beginPath();
        g.arc(lx, ly, 13, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.arc(lx, ly, 3.4, 0, Math.PI * 2);
        g.fillStyle = i % 2 ? '#ffa04d' : '#ffb37e';
        g.fill();
      }
    }
    if (kind === 'crown' || kind === 'fjord') {
      const rng = makeRng(kind === 'crown' ? 123 : 77);
      for (let cx = x + 8; cx < x + w - 4; cx += 15) {
        const bob = Math.sin(time * 3 + cx * 0.4) * 1.6;
        g.beginPath();
        g.arc(cx, baseY - 9 + bob, 4.6, 0, Math.PI * 2);
        g.fillStyle = 'rgba(10,32,68,0.92)';
        g.fill();
        g.fillRect(cx - 5, baseY - 5 + bob, 10, 6);
        if (rng() < 0.16) {
          g.strokeStyle = 'rgba(238,247,255,0.7)';
          g.lineWidth = 1.4;
          line(g, cx + 5, baseY - 6 + bob, cx + 5, baseY - 24 + bob);
          g.beginPath();
          g.moveTo(cx + 5, baseY - 24 + bob);
          g.lineTo(cx + 16, baseY - 20 + bob + Math.sin(time * 6 + cx) * 1.5);
          g.lineTo(cx + 5, baseY - 16 + bob);
          g.closePath();
          g.fillStyle = accent || ACCENT;
          g.fill();
        }
      }
    }
    g.restore();
  }
  // Stands strip between scoreboard and sheet: venue sign + scenery +
  // crowd, so every gameplay frame says where in the tour you are.
  drawVenueStands(g, state) {
    const venue = state.mode === 'tour' ? state.venue : VENUES[0];
    const y0 = 136;
    const y1 = SHEET.top - 2;
    g.save();
    g.beginPath();
    g.rect(40, y0, 1028, y1 - y0);
    g.clip();
    const grad = g.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, 'rgba(10,34,72,0.92)');
    grad.addColorStop(1, 'rgba(16,54,104,0.92)');
    g.fillStyle = grad;
    g.fillRect(40, y0, 1028, y1 - y0);
    this.drawScenery(g, venue.scenery, 40, y1, 1028, state.time, venue.accent);
    // Venue sign, centred over the stands.
    const sign = state.mode === 'tour'
      ? `🏆 ${dataText(state.lang, 'venues', venue.id, 'name', venue.name)} · ${t_(state.lang, 'vs')} ${state.skip.name}`
      : state.mode === '2p' ? t_(state.lang, 'venueSign2p') : t_(state.lang, 'venueSignDefault');
    g.font = `800 13px ${FONT}`;
    const tw = g.measureText(sign).width + 34;
    roundRect(g, 554 - tw / 2, y0 + 2, tw, 19, 9);
    g.fillStyle = 'rgba(10,32,68,0.88)';
    g.fill();
    g.strokeStyle = venue.accent;
    g.lineWidth = 1.3;
    g.stroke();
    label(g, sign, 554, y0 + 16, '#eef7ff', 13, 'center', 800);
    g.restore();
  }
  // Wind over the WHOLE scene — stands, boards and sheet alike. Layered
  // translucent streaks and snow stream diagonally with gusts; a storm end
  // blows hard, ordinary ends keep a light ambient drift so the arena
  // always feels alive without stealing focus from the stones.
  drawWind(g, state) {
    const t = state.time;
    const storm = !!state.storm;
    const gust = storm ? 0.82 + 0.28 * Math.sin(t * 1.7) + 0.12 * Math.sin(t * 4.3)
      : 0.55 + 0.2 * Math.sin(t * 0.8);
    const W = VIEW.width + 320;
    const H = 760;
    g.save();
    g.beginPath();
    g.rect(0, 96, VIEW.width, 648);
    g.clip();
    g.lineCap = 'round';
    for (const p of this.wind) {
      const layerSpeed = [0.45, 0.8, 1.25][p.layer];
      const baseSpeed = (storm ? 300 : 95) * layerSpeed * p.speed;
      const x = ((p.x * W + t * baseSpeed * gust) % W) - 160;
      const y = 96 + ((p.y * H + t * baseSpeed * 0.30 * gust) % H)
        + Math.sin(t * 1.6 + p.sway + x * 0.004) * (storm ? 9 : 5);
      if (y > 744) continue;
      const len = p.len * (storm ? 1.5 : 0.8) * (0.6 + layerSpeed * 0.45);
      const alpha = (storm ? [0.16, 0.30, 0.46] : [0.05, 0.10, 0.17])[p.layer] * gust;
      // Curved streak: head bright, tail fading — drawn as 3 segments.
      for (let seg = 0; seg < 3; seg++) {
        const f0 = seg / 3; const f1 = (seg + 1) / 3;
        g.strokeStyle = p.layer === 1 ? `rgba(120,180,225,${(alpha * (1 - f0 * 0.75)).toFixed(3)})` : `rgba(230,245,255,${(alpha * (1 - f0 * 0.75)).toFixed(3)})`;
        g.lineWidth = [1.1, 1.7, 2.6][p.layer] * (1 - f0 * 0.4);
        g.beginPath();
        g.moveTo(x - len * f0, y - len * 0.30 * f0 + Math.sin(p.sway + f0 * 2.2) * 3);
        g.lineTo(x - len * f1, y - len * 0.30 * f1 + Math.sin(p.sway + f1 * 2.2) * 3);
        g.stroke();
      }
      // Snow grains ride the same wind.
      if (p.layer > 0) {
        g.beginPath();
        g.arc(x, y, p.r * (storm ? 1.15 : 0.85), 0, Math.PI * 2);
        g.fillStyle = `rgba(240,249,255,${(alpha * 1.9).toFixed(3)})`;
        g.fill();
      }
    }
    if (storm) {
      // Charged aurora tint washing the whole arena, breathing with gusts.
      const wash = g.createLinearGradient(0, 96, VIEW.width, 744);
      wash.addColorStop(0, `rgba(64,170,255,${(0.05 * gust).toFixed(3)})`);
      wash.addColorStop(0.55, 'rgba(64,170,255,0)');
      wash.addColorStop(1, `rgba(255,138,42,${(0.04 * gust).toFixed(3)})`);
      g.fillStyle = wash;
      g.fillRect(0, 96, VIEW.width, 648);
    }
    g.restore();
  }
  drawStormBadge(g, state) {
    const pulse = 0.75 + 0.25 * Math.sin(state.time * 5);
    const text = t_(state.lang, 'stormBadge')(state.end, STORM.friction, STORM.curl, state.ice.ribbons.length);
    g.font = `800 15px ${FONT}`;
    const tw = g.measureText(text).width + 44;
    roundRect(g, 554 - tw / 2, SHEET.top + 10, tw, 30, 15);
    g.fillStyle = `rgba(8,32,68,${0.82 * pulse + 0.1})`;
    g.fill();
    g.strokeStyle = '#4fb3ff';
    g.lineWidth = 2;
    g.stroke();
    label(g, text, 554, SHEET.top + 30, '#d6f0ff', 15, 'center', 800);
  }
  // Live commentary ticker along the bottom bar: newest events scroll by,
  // each one a real game event (takeout, steal, hammer, counting, storm).
  drawTicker(g, state) {
    const items = state.ticker && state.ticker.length
      ? state.ticker : [t_(state.lang, 'tickerDefault')];
    label(g, t_(state.lang, 'live'), 62, 785, '#4fb3ff', 12.5, 'left', 800);
    g.save();
    g.beginPath();
    g.rect(128, 772, 1116, 20);
    g.clip();
    const text = items.join('    ◆    ');
    g.font = `650 13.5px ${FONT}`;
    const tw = g.measureText(text).width;
    const age = Math.max(0, state.time - (state.tickerBorn || 0) - 1.4);
    const span = tw + 500;
    const offset = tw > 1080 ? (age * 52) % span : 0;
    label(g, text, 134 - offset, 785, '#d8efff', 13.5, 'left', 650);
    if (offset > 0) label(g, text, 134 - offset + span, 785, '#d8efff', 13.5, 'left', 650);
    g.restore();
  }
  drawCoverOverlay(g, state) {
    g.save();
    roundRect(g, 66, 186, 672, 148, 18);
    const grad = g.createLinearGradient(66, 186, 66, 334);
    grad.addColorStop(0, 'rgba(10,32,68,0.88)');
    grad.addColorStop(1, 'rgba(10,32,68,0.72)');
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = 'rgba(79,179,255,0.75)';
    g.lineWidth = 2;
    g.stroke();
    label(g, 'AURORA HOUSE CURLING', 96, 240, INK, 44, 'left', 800);
    label(g, t_(state.lang, 'coverSub'), 97, 272, '#7fc4ff', 24, 'left', 800);
    label(g, t_(state.lang, 'coverTag'), 97, 302, '#ffc79a', 17.5, 'left', 750);
    label(g, t_(state.lang, 'coverTag2'), 97, 326, '#d8efff', 14.5, 'left', 650);
    g.restore();
  }
  drawTrophy(g, cx, cy, scale = 1) {
    g.save();
    g.translate(cx, cy);
    g.scale(scale, scale);
    const gold = g.createLinearGradient(-34, -44, 34, 30);
    gold.addColorStop(0, '#ffd0a3');
    gold.addColorStop(0.5, '#ff8a2a');
    gold.addColorStop(1, '#e56f14');
    g.strokeStyle = '#f07d1a';
    g.lineWidth = 7;
    g.beginPath();
    g.arc(-38, -22, 17, Math.PI * 0.4, Math.PI * 1.55);
    g.stroke();
    g.beginPath();
    g.arc(38, -22, 17, -Math.PI * 0.55, Math.PI * 0.6);
    g.stroke();
    g.beginPath();
    g.moveTo(-34, -46);
    g.lineTo(34, -46);
    g.quadraticCurveTo(32, 6, 10, 16);
    g.lineTo(-10, 16);
    g.quadraticCurveTo(-32, 6, -34, -46);
    g.closePath();
    g.fillStyle = gold;
    g.fill();
    g.strokeStyle = 'rgba(150,80,10,0.65)';
    g.lineWidth = 2;
    g.stroke();
    label(g, '★', 0, -12, '#5c2e00', 26, 'center', 800);
    g.fillStyle = gold;
    g.fillRect(-6, 16, 12, 16);
    roundRect(g, -24, 32, 48, 10, 4);
    g.fill();
    g.strokeRect(-24, 32, 48, 10);
    for (const [sx, sy] of [[-52, -44], [54, -38], [44, 8], [-48, 2]]) {
      label(g, '✦', sx, sy, '#ffd0a3', 16, 'center', 800);
    }
    g.restore();
  }
  drawHelp(g, state) {
    g.fillStyle = 'rgba(10,32,68,0.72)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(g, 270, 92, 740, 620);
    label(g, t_(state.lang, 'introTitle'), 640, 146, INK, 30, 'center', 800);
    const rows = t_(state.lang, 'introRows');
    rows.forEach(([head, text], i) => {
      const y = 182 + i * 22;
      label(g, head, 326, y, '#7fc4ff', 15, 'left', 800);
      label(g, text, 440, y, INK, 15, 'left', 550);
    });
    for (const b of state.buttons.filter((b) => b.group === 'help')) {
      this.drawButton(g, b, state);
    }
  }
  drawPaused(g, state) {
    g.fillStyle = 'rgba(10,32,68,0.5)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    label(g, t_(state.lang, 'paused'), 640, 410, INK, 44, 'center', 800);
    label(g, t_(state.lang, 'pressP'), 640, 446, DIM, 16, 'center', 600);
  }
}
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
  grad.addColorStop(0, 'rgba(14,42,82,0.94)');
  grad.addColorStop(1, 'rgba(10,32,68,0.94)');
  g.fillStyle = grad;
  g.fill();
  g.strokeStyle = 'rgba(140,200,245,0.35)';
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
  // Word wrap for English; character wrap for spaceless CJK text.
  const cjk = /[\u4e00-\u9fff]/.test(text);
  const words = cjk ? [...text.replace(/ /g, '')] : text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? (cjk ? `${current}${word}` : `${current} ${word}`) : word;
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
  g.fillStyle = '#c97a3b';
  g.fillRect(-2.4, -2, 4.8, 15);
  roundRect(g, -9, -10, 18, 9, 3);
  g.fillStyle = '#d3e7fa';
  g.fill();
  g.strokeStyle = 'rgba(14,42,82,0.6)';
  g.lineWidth = 1;
  g.stroke();
  g.restore();
}
