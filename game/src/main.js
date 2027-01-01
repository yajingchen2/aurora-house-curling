// Aurora House Curling — Championship Tour edition: match flow and input.
// Four modes share one sheet: Championship Tour (4 rival skips at 4 venues,
// unlocked in order, Crown trophy at the top), Match (Ember vs Sigrid
// Frost's Glacier AI), Challenge (six preset shot puzzles, 18 stars) and
// 2P local hot-seat. Every match has one Aurora Storm end — widened,
// multiplied ribbons and storm physics — forecast on the commentary ticker.
// aurora ribbons — visible bands that really change friction and curl for
// any stone crossing them. The aim preview simulates the same ice.
// A coin toss decides the hammer at match start (the hammer throws last,
// and the challenge layout — fresh ice, never the same sheet twice.
import {
  DIFFICULTIES, FP_BOX, HACK, HOG_LINE_X, HOUSE, ICE, ICE_CONDITIONS, RIBBON_KINDS, RIVAL, SHEET, THROWER_HIT,
  STONES_PER_TEAM, TEAMS, VIEW, WEIGHT_CALLS, clamp, makeRng,
} from './config.js?v=20270102-fp1';
import { makeStone, predictPath, speedOf, stepStones } from './physics.js?v=20270102-fp1';
import { chooseShot, countingStones, planDelivery, shouldSweep } from './ai.js?v=20270102-fp1';
import { CHALLENGES, challengeById, rollChallengeLayout } from './challenges.js?v=20270102-fp1';
import { SKIPS, STORM, VENUES } from './tour.js?v=20270102-fp1';
import { Renderer } from './render.js?v=20270102-fp1';
import { t, dataText, LINES_ZH } from './i18n.js?v=20270102-fp1';
import { RinkAudio } from './audio.js?v=20270102-fp1';
const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const renderer = new Renderer(canvas);
const audio = new RinkAudio();
const statusLine = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotScene = params.get('shot');
// aurora ribbons, the coin toss and the AI's choices all change. With
const seedParam = params.get('seed');
const hasSeed = seedParam !== null && seedParam !== '';
const seed = Number(seedParam || 7);
const freshSeed = () => (Math.floor(Math.random() * 4294967296) >>> 0) || 1;
// ---- career record, kept locally; every access is failure-tolerant --------
const CAREER_KEY = 'aurora-house-career-v1';
const LANG_KEY = 'aurora-house-lang';
function loadLang() {
  try { return window.localStorage.getItem(LANG_KEY) === 'zh' ? 'zh' : 'en'; }
  catch { return 'en'; }
}
export const PRESET_NAMES = ['EMBER', 'NIILO', 'AURORA', 'FROST'];
const cleanName = (raw, fallback) => {
  const name = String(raw || '').toUpperCase().replace(/[^A-Z0-9 -]/g, '').trim().slice(0, 10);
  return name || fallback;
};
function loadCareer() {
  const blank = {
    matches: 0, wins: 0, losses: 0, draws: 0, stars: {}, takeouts: 0,
    tour: { unlocked: 1, beaten: [], trophies: 0, champion: false },
    names: { p1: 'EMBER', p2: 'GLACIER' }, seenGuide: false,
  };
  try {
    const raw = window.localStorage.getItem(CAREER_KEY);
    if (!raw) return blank;
    const parsed = JSON.parse(raw);
    return {
      ...blank, ...parsed,
      tour: { ...blank.tour, ...(parsed.tour || {}) },
      names: {
        p1: cleanName(parsed.names?.p1, 'EMBER') === 'EMBER' ? 'EMBER' : cleanName(parsed.names?.p1, 'EMBER'),
        p2: cleanName(parsed.names?.p2, 'GLACIER') === 'EMBER' ? 'GLACIER' : cleanName(parsed.names?.p2, 'GLACIER'),
      },
    };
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
    this.phase = 'splash';   // opening screen: start / language / intro
    this.time = 0;
    this.mode = 'match';
    this.menuMode = 'match';
    this.endsTotal = 4;
    this.difficultyKey = 'club';
    this.selectedChallenge = CHALLENGES[0].id;
    this.tourStage = 0;      // Championship Tour stage being played / viewed
    this.venue = VENUES[0];  // current venue (tour stage or exhibition)
    this.skip = SKIPS[0];    // current rival skip
    this.challenge = null;
    this.career = loadCareer();
    this.muted = false;
    this.paused = false;
    this.showHelp = false;
    this.showIntro = false;
    this.lang = loadLang();
    this.hoverId = null;
    this.editingName = null;   // legacy mirror of namePrompt.active
    this.namePrompt = null;    // centred ENTER YOUR NAME modal, after PLAY
    this.touchMode = false;    // hint wording switches after first touch
    // First-person delivery cam (picture-in-picture, top-left): click the
    // thrower to toggle, click the box to close. Purely a view — physics,
    // balance and scoring never read it.
    this.fpCam = { open: false, heading: 0, releasedAt: -9, linger: null, lingerUntil: 0 };
    this.guide = null;         // first-match how-to overlay { until }
    this.mouse = { x: HOUSE.x, y: HOUSE.y, down: false };
    this.spaceDown = false;
    this.camera = { scale: 1, x: 548, y: SHEET.centerY };
    this.resetMatch();
    this.rollIce();
    if (shotScene) this.stageShot(shotScene);
  }
  isHuman(team) {
    return this.mode === '2p' || this.mode === 'challenge' || team === 0;
  }
  // The rival skip's AI personality + accuracy for this match.
  rivalStyle() {
    return { guard: this.skip.guard, takeout: this.skip.takeout };
  }
  rivalDifficulty() {
    return this.mode === 'tour' ? this.skip.difficulty : DIFFICULTIES[this.difficultyKey];
  }
  L(key) { return t(this.lang, key); }
  rivalLines() {
    if (this.lang === 'zh') return LINES_ZH[this.mode === 'tour' ? this.skip.id : 'sigrid'];
    return this.mode === 'tour' ? this.skip.lines : RIVAL.lines;
  }
  challengeText(def, field) {
    return dataText(this.lang, 'challenges', def.id, field, def[field]);
  }
  callLabel(id) { return this.L('call' + id[0].toUpperCase() + id.slice(1)); }
  playerName(team) {
    return team === 0 ? this.career.names.p1 : this.career.names.p2;
  }
  setPlayerName(which, raw) {
    const fallback = which === 'p1' ? 'EMBER' : 'GLACIER';
    this.career.names[which] = cleanName(raw, fallback);
    saveCareer(this.career);
  }
  // ---- ENTER YOUR NAME modal ---------------------------------------------
  // The menu stays clean: pressing PLAY (or a tour stage) opens a centred
  // pop-up to type/pick a name; only START / Enter begins play. Esc or
  // CANCEL returns to the screen behind it. Drafts are not saved until
  // confirmed, so cancelling never changes the stored names.
  openNamePrompt(action) {
    const two = action.kind === 'selected' && this.menuMode === '2p';
    this.namePrompt = {
      action,
      two,
      active: 'p1',
      returnPhase: this.phase,
      values: { p1: this.career.names.p1, p2: this.career.names.p2 },
    };
    this.editingName = 'p1';
    announce(two ? this.L('enterNamesAnnounce') : this.L('enterNameAnnounce'));
  }
  cancelNamePrompt() {
    if (!this.namePrompt) return;
    this.phase = this.namePrompt.returnPhase;
    this.namePrompt = null;
    this.editingName = null;
  }
  confirmNamePrompt() {
    if (!this.namePrompt) return;
    const { action, two, values } = this.namePrompt;
    this.setPlayerName('p1', values.p1);
    if (two) this.setPlayerName('p2', values.p2);
    this.namePrompt = null;
    this.editingName = null;
    if (action.kind === 'selected') this.startSelected();
    else if (action.kind === 'tour-stage') this.startTourStage(action.stage);
    else if (action.kind === 'challenge') this.startChallenge(action.id);
    else if (action.kind === 'match-again') this.startMatch();
  }
  requestSelected() {
    if (this.menuMode === 'tour') this.openTourMap();
    else this.openNamePrompt({ kind: 'selected' });
  }
  requestTourStage(stage) {
    if (stage < this.career.tour.unlocked) {
      this.openNamePrompt({ kind: 'tour-stage', stage });
    }
  }
  teamNames() {
    if (this.mode === '2p') return [`${this.career.names.p1} · P1`, `${this.career.names.p2} · P2`];
    if (this.mode === 'tour') return [this.career.names.p1, this.skip.short];
    return [this.career.names.p1, TEAMS[1].name];
  }
  // Title-case name for banners and the ticker: the player's chosen name.
  displayName(team) {
    const title = (n) => n[0] + n.slice(1).toLowerCase();
    if (this.mode === '2p') return `${title(this.playerName(team))} · P${team + 1}`;
    if (team === 1) {
      return this.mode === 'tour' ? title(this.skip.short) : 'Glacier';
    }
    return title(this.career.names.p1);
  }
  // Rival lines were written for "Ember"; speak the chosen name instead.
  rivalLineText() {
    if (!this.rivalLine) return '';
    return this.rivalLine.replace(/Ember/g, this.displayName(0));
  }
  maybeShowGuide() {
    if (!this.career.seenGuide && !shotScene) {
      this.guide = { until: this.time + 9 };
    }
  }
  dismissGuide() {
    if (!this.guide) return;
    this.guide = null;
    this.career.seenGuide = true;
    saveCareer(this.career);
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
    this.stormEnd = 0;        // which end the Aurora Storm breaks (0 = none)
    this.storm = false;       // storm active this end
    this.hammerAtEndStart = 0;
    this.ticker = [];         // live commentary items, newest last
    this.tickerBorn = 0;
    this.tourResult = null;   // { won, unlockedNext, champion } after a tour match
    this.coverOverlay = false;
    this.aim = { broom: { x: HOUSE.x, y: HOUSE.y }, spin: 0.85, call: 'draw', charge: 0, charging: false, predicted: null };
    this.aiBroom = null;
    this.aiTimer = 0;
    this.aiPlan = null;
    this.settleTimer = 0;
    this.instruction = this.L('welcome');
  }
  rollIce() {
    const r = this.rng;
    const condition = ICE_CONDITIONS[Math.floor(r() * ICE_CONDITIONS.length)];
    const venue = this.mode === 'tour' ? this.venue : null;
    let count = venue
      ? venue.ribbonCount[0] + Math.floor(r() * (venue.ribbonCount[1] - venue.ribbonCount[0] + 1))
      : (r() < 0.42 ? 1 : 2);
    if (this.storm) count += STORM.extraRibbons;
    const kinds = r() < 0.5 ? ['cold', 'warm'] : ['warm', 'cold'];
    const ribbons = [];
    for (let i = 0; i < count; i++) {
      let kind = kinds[i % 2];
      if (venue && venue.kindBias && r() < 0.75) kind = venue.kindBias;
      const spread = count === 1 ? [470 + r() * 220]
        : Array.from({ length: count }, (_, k) => 380 + (k + 0.5) * (420 / count) + (r() - 0.5) * 70);
      ribbons.push({
        kind,
        x: spread[i],
        y: SHEET.centerY,
        w: (68 + r() * 40) * (venue ? venue.ribbonWidth : 1) * (this.storm ? STORM.ribbonWidth : 1),
        angle: (r() - 0.5) * 0.55,
      });
    }
    this.setIce(condition, ribbons);
  }
  setIce(condition, ribbons) {
    const venue = this.mode === 'tour' ? this.venue : null;
    const vm = venue ? venue.iceMul : { friction: 1, curl: 1 };
    const sm = this.storm ? STORM : { friction: 1, curl: 1 };
    this.ice = {
      condition,
      ribbons,
      storm: !!this.storm,
      env: {
        friction: condition.friction * vm.friction * sm.friction,
        curl: condition.curl * vm.curl * sm.curl,
        ribbons,
      },
    };
  }
  // Live commentary: real events push one line each; the ticker strip
  pushTicker(text) {
    this.ticker.push(text);
    if (this.ticker.length > 6) this.ticker.splice(0, this.ticker.length - 6);
    this.tickerBorn = this.time;
  }
  iceSummary() {
    const names = this.ice.ribbons.map((r) =>
      dataText(this.lang, 'ribbons', r.kind, 'label', RIBBON_KINDS[r.kind].label)).join(' + ');
    const cond = dataText(this.lang, 'iceConditions', this.ice.condition.id, 'label', this.ice.condition.label);
    return `${this.storm ? `${this.L('stormWord')} · ` : ''}${cond}${names ? ` · ${names}` : ''}`;
  }
  toTitle() {
    this.fpCam.open = false;
    this.fpCam.linger = null;
    this.namePrompt = null;
    this.editingName = null;
    this.phase = 'splash';   // opening screen: start / language / intro
    this.challenge = null;
    this.replay = null;
    this.paused = false;
    this.resetMatch();
    this.rollIce();
    this.instruction = this.L('welcome');
  }
  startSelected() {
    this.mode = this.menuMode;
    if (this.mode === 'challenge') this.startChallenge(this.selectedChallenge);
    else if (this.mode === 'tour') this.openTourMap();
    else this.startMatch();
  }
  openTourMap() {
    this.namePrompt = null;
    this.editingName = null;
    this.mode = 'tour';
    this.menuMode = 'tour';
    this.phase = 'tourMap';
    this.challenge = null;
    this.replay = null;
    this.paused = false;
    this.instruction = this.L('tourInstruction');
  }
  // Start (or retry) a Championship Tour stage: this skip, at this venue,
  // over the venue's ends. Losing costs nothing — the stage stays open.
  startTourStage(stage) {
    this.tourStage = stage;
    this.skip = SKIPS[stage];
    this.venue = VENUES[stage];
    this.mode = 'tour';
    this.menuMode = 'tour';
    this.endsTotal = this.venue.ends;
    this.startMatch();
  }
  startMatch() {
    const ends = this.endsTotal;
    const difficulty = this.difficultyKey;
    const mode = this.mode === 'challenge' ? 'match' : this.mode;
    if (mode === 'match') { this.skip = SKIPS[0]; this.venue = VENUES[0]; }
    this.reseed();
    this.resetMatch();
    this.endsTotal = ends;
    this.difficultyKey = difficulty;
    this.mode = mode;
    this.challenge = null;
    // Coin toss for the hammer: the winner throws the last stone of each
    this.hammer = this.rng() < 0.5 ? 0 : 1;
    this.coinToss = { hammer: this.hammer, first: 1 - this.hammer };
    // One Aurora Storm end per match, never the first: forecast on the
    // ticker from the coin toss so both skips can plan around it.
    this.stormEnd = this.endsTotal >= 2 ? 2 + Math.floor(this.rng() * (this.endsTotal - 1)) : 0;
    this.pushTicker(this.mode === 'tour'
      ? this.L('tickerTourStart')(this.displayName(0), this.skip.name,
        dataText(this.lang, 'skips', this.skip.id, 'title', this.skip.title),
        dataText(this.lang, 'venues', this.venue.id, 'name', this.venue.name))
      : this.L('tickerCoinToss'));
    if (this.stormEnd) {
      this.pushTicker(this.L('tickerStormForecast')(this.stormEnd, STORM.friction, STORM.curl));
    }
    this.maybeShowGuide();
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
    this.hammerAtEndStart = this.hammer;
    this.storm = this.stormEnd > 0 && this.end === this.stormEnd;
    this.rollIce();
    this.rivalLine = (this.mode === 'match' || this.mode === 'tour')
      ? this.rivalLines().start[(this.end - 1) % this.rivalLines().start.length]
      : '';
    if (this.storm) {
      this.pushTicker(this.L('tickerStormEnd')(this.end, this.ice.ribbons.length));
    }
    if (this.end === 1 && this.coinToss) {
      const sub = this.L('coinTossSub')(this.displayName(this.hammer), this.displayName(1 - this.hammer));
      this.showBanner(this.L('coinTossTitle'), sub, this.hammer);
      this.banner.life = 3.6;
      announce(`${this.L('coinTossTitle')}: ${sub}. ${this.iceSummary()}.`);
    } else if (this.storm) {
      this.showBanner(this.L('stormBannerTitle'),
        this.L('stormBannerSub')(STORM.friction, STORM.curl, this.displayName(this.hammer)), this.hammer);
      this.banner.life = 3.4;
      announce(`${this.L('stormBannerTitle')} ${this.end}. ${this.iceSummary()}.`);
    } else {
      this.showBanner(this.L('endTitle')(this.end),
        this.L('endBannerSub')(this.iceSummary(), this.displayName(this.hammer)), this.hammer);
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
    // the ice/ribbons re-roll, so a retry is a new read, not a memorised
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
    this.storm = false;
    this.setIce(layout.condition, layout.ribbons);
    this.turnTeam = 0;
    this.aim.call = def.call;
    this.maybeShowGuide();
    this.beginAim();
    this.showBanner(this.challengeText(def, 'name').toUpperCase(), this.challengeText(def, 'goal'), 0);
    this.banner.life = 3.2;
  }
  beginAim() {
    this.phase = 'aim';
    this.aim.charge = 0;
    this.aim.charging = false;
    this.aim.broom = { x: HOUSE.x - 10, y: HOUSE.y };
    if (this.mode === 'challenge') {
      const { def, shotsUsed } = this.challenge;
      this.instruction = this.L('challengeInstruction')(this.challengeText(def, 'goal'), shotsUsed + 1, def.shots);
    } else if (this.mode === '2p') {
      this.instruction = this.L('toThrow')(this.teamNames()[this.turnTeam]);
    } else {
      this.instruction = this.storm ? this.L('stormAim') : this.L('placeBroom');
      if (STONES_PER_TEAM - this.thrown[this.turnTeam] === 1 && this.hammer === this.turnTeam) {
        this.pushTicker(this.L('tickerHammerStone')(this.displayName(this.turnTeam)));
      }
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
      const difficulty = this.rivalDifficulty();
      const stonesLeft = STONES_PER_TEAM - this.thrown[1];
      const shot = chooseShot(this.stones, 1, stonesLeft, this.hammer, this.rng, this.rivalStyle());
      this.aiPlan = planDelivery(shot, difficulty, this.rng, this.ice.env, this.stones);
      this.aiBroom = this.aiPlan.broom;
      this.aiTimer = 1.5;
      this.phase = 'aiAim';
      const who = this.mode === 'tour' ? this.skip.name : 'Sigrid Frost';
      this.instruction = this.L('aiCalls')(who, this.lang === 'zh' ? this.callLabel(this.aiPlan.kind || 'draw') : this.aiPlan.label.toLowerCase());
      if (stonesLeft === 1 && this.hammer === 1) {
        this.pushTicker(this.L('tickerHammerToCome')(who));
      }
    }
  }
  suggestion() {
    if (this.mode === 'challenge' && this.challenge) {
      return { call: this.challenge.def.call, text: this.challengeText(this.challenge.def, 'hint') };
    }
    if (this.phase !== 'aim' && this.phase !== 'charge') return null;
    const stonesLeft = STONES_PER_TEAM - this.thrown[this.turnTeam];
    const shot = chooseShot(this.stones, this.turnTeam, stonesLeft, this.hammer,
      makeRng(991 + this.stones.length * 37 + this.end * 131));
    const why = this.L('suggestWhy')[shot.kind] || this.L('suggestWhy').fallback;
    return { call: shot.kind, text: `${this.callLabel(shot.kind)} — ${why}` };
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
    this.sliding = { stone, team, sweeping: false, sweepPower: 0, scratchClock: 0, trailClock: 0, aiSweepClock: 0, chipClock: 0 };
    this.fpCam.heading = angle;
    this.fpCam.releasedAt = this.time;
    this.fpCam.linger = null;
    this.phase = 'sliding';
    this.settleTimer = 0;
    this.recording = { team, clock: 0, frames: [this.snapshot(0, false)] };
    this.instruction = this.isHuman(team)
      ? this.L('stoneRunningHuman')
      : this.L('stoneRunningAi')(this.displayName(team));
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
    // Where full sweeping would carry it — shown as the IF SWEPT marker so
    // the readout never lies about what the brooms will do.
    this.aim.predictedSwept = predictPath(this.stones, HACK.x, HACK.y, angle, speed,
      this.aim.spin, true, this.ice.env);
    const finals = this.aim.predicted.finalStones.map((s, i) => ({
      ...s, team: i === 0 ? this.turnTeam : s.team,
    }));
    this.predictedCounting = countingStones(finals);
  }
  finishStone() {
    const { stone, team } = this.sliding;
    if (this.fpCam.open) {
      this.fpCam.linger = { x: stone.x, y: stone.y, team, heading: this.fpCam.heading };
      this.fpCam.lingerUntil = this.time + 1.4;
    }
    audio.hush();
    this.sliding = null;
    if (this.recording) {
      this.recording.frames.push(this.snapshot(this.recording.clock, false));
      this.lastReplay = this.recording;
      this.recording = null;
    }
    if (!stone.removed && !stone.delivered) {
      stone.removed = true;
      this.showBanner(this.L('hoggedTitle'), this.L('hoggedSub'), team);
      this.pushTicker(this.L('tickerHogged')(this.displayName(team)));
    } else if (this.mode !== 'challenge') {
      const counting = countingStones(this.stones);
      if (counting.team !== -1) {
        this.instruction = this.L('countingInstruction')(this.teamNames()[counting.team], counting.count);
        const shotDist = Math.round(Math.hypot(counting.shot.x - HOUSE.x, counting.shot.y - HOUSE.y));
        this.pushTicker(counting.count >= 2
          ? this.L('tickerCounting')(this.displayName(counting.team), counting.count, shotDist)
          : this.L('tickerLiesShot')(this.displayName(counting.team), shotDist));
      } else {
        this.pushTicker(this.L('tickerHouseEmpty'));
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
    const result = ch.def.evaluate(this.stones, ch.mine, this.lang);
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
    announce(`${this.challengeText(ch.def, 'name')}: ${result.success
      ? (this.lang === 'zh' ? `完成，${result.stars} 星` : `complete, ${result.stars} stars`)
      : this.L('notThisTime')}. ${result.detail}`);
  }
  scoreEnd() {
    const counting = countingStones(this.stones);
    const row = [0, 0];
    if (counting.team !== -1) row[counting.team] = counting.count;
    this.scores[this.end - 1] = row;
    this.totals[0] += row[0];
    this.totals[1] += row[1];
    const note = counting.team === -1
      ? this.L('endNoteBlank')
      : counting.count >= 3
        ? this.L('endNoteBig')
        : counting.team === 0
          ? this.L('endNoteMine')(this.displayName(0))
          : this.L('endNoteTheirs')(this.displayName(1));
    this.endResult = { end: this.end, team: counting.team, count: counting.count, note };
    const stole = counting.team !== -1 && counting.team !== this.hammerAtEndStart;
    if (counting.team !== -1) this.hammer = 1 - counting.team;
    this.phase = 'endSummary';
    this.instruction = this.L('endCompleteInstruction');
    if (counting.team === -1) {
      this.pushTicker(this.L('tickerBlank')(this.end, this.displayName(this.hammer)));
    } else if (stole) {
      this.pushTicker(this.L('tickerSteal')(this.displayName(counting.team), counting.count, this.totals[0], this.totals[1]));
    } else if (counting.count >= 3) {
      this.pushTicker(this.L('tickerBigEnd')(this.displayName(counting.team), counting.count, this.totals[0], this.totals[1]));
    } else {
      this.pushTicker(this.L('tickerEnd')(this.end, this.displayName(counting.team), counting.count, this.totals[0], this.totals[1], this.displayName(this.hammer)));
    }
    if (this.mode === 'match' || this.mode === 'tour') {
      const lines = this.rivalLines();
      const pool = counting.team === -1 ? lines.blank
        : counting.team === 1 ? lines.rivalScores : lines.emberScores;
      this.rivalLine = pool[(this.end - 1) % pool.length];
    }
    if (counting.team !== -1) this.celebrate(HOUSE.x, HOUSE.y, counting.team);
    audio.chime(counting.team === 0);
    announce(this.lang === 'zh'
      ? `第 ${this.end} 局：${counting.team === -1 ? '空局' : `${this.teamNames()[counting.team]} 得 ${counting.count} 分`}。${this.teamNames()[0]} ${this.totals[0]}，${this.teamNames()[1]} ${this.totals[1]}。`
      : `End ${this.end}: ${counting.team === -1 ? 'blank' : `${this.teamNames()[counting.team]} scores ${counting.count}`}. ${this.teamNames()[0]} ${this.totals[0]}, ${this.teamNames()[1]} ${this.totals[1]}.`);
  }
  advanceFromSummary() {
    if (this.end >= this.endsTotal) {
      if (this.totals[0] === this.totals[1]) {
        this.endsTotal++;
        this.end++;
        this.startEnd();
      } else {
        this.phase = 'matchSummary';
        this.instruction = this.L('matchComplete');
        this.recordCareer();
        const winner = this.totals[0] > this.totals[1] ? 0 : 1;
        this.celebrate(HOUSE.x, HOUSE.y, winner);
        if (this.mode === 'tour') this.recordTourResult(winner === 0);
        const venueName = this.mode === 'tour'
          ? dataText(this.lang, 'venues', this.venue.id, 'name', this.venue.name) : null;
        this.pushTicker(winner === 0
          ? this.L('tickerWin')(this.displayName(0), this.totals[0], this.totals[1], venueName)
          : this.L('tickerWin')(this.displayName(1), this.totals[1], this.totals[0], venueName));
      }
    } else {
      this.end++;
      this.startEnd();
    }
  }
  // Tour progression persists in the career record; losing never revokes
  // an unlock, and beating the Aurora Queen earns the Crown trophy.
  recordTourResult(won) {
    const tour = this.career.tour;
    const wasUnlocked = tour.unlocked;
    if (won) {
      if (!tour.beaten.includes(this.tourStage)) tour.beaten.push(this.tourStage);
      tour.unlocked = Math.max(tour.unlocked, Math.min(SKIPS.length, this.tourStage + 2));
      if (this.tourStage === SKIPS.length - 1 && !tour.champion) {
        tour.champion = true;
        tour.trophies++;
      }
    }
    this.tourResult = {
      won,
      unlockedNext: won && tour.unlocked > wasUnlocked && this.tourStage < SKIPS.length - 1,
      champion: won && this.tourStage === SKIPS.length - 1,
    };
    this.rivalLine = won ? this.skip.lines.lose : this.skip.lines.win;
    saveCareer(this.career);
  }
  recordCareer() {
    if (this.careerRecorded || (this.mode !== 'match' && this.mode !== 'tour')) return;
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
      ? ['#ffa04d', '#e83a3a', '#ffc79a', '#4fb3ff']
      : ['#7fc4ff', '#1e7fd9', '#c4e9ff', '#ff8a2a'];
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
  // kiss of sparks, a firm takeout throws a shockwave ring, a contact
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
    this.shakeAmp = Math.max(this.shakeAmp, Math.pow(strength, 1.5) * 7);
    const sparks = Math.round(7 + strength * 48);
    for (let i = 0; i < sparks; i++) {
      const a = this.rng() * Math.PI * 2;
      const v = 35 + this.rng() * (70 + e.impact * 1.15);
      this.sparks.push({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.45 + this.rng() * (0.4 + 0.5 * strength),
        colour: i % 4 === 0 ? '#ffb37e' : i % 4 === 1 ? TEAMS[team].accent : '#ffffff',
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
        colour: i % 3 ? '#eaf6ff' : '#bfe0ff',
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
    this.instruction = this.L('replayInstruction');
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
  update(dt) {
    if (this.paused || this.showHelp) return;
    this.time += dt;
    if (this.guide && this.time > this.guide.until) this.dismissGuide();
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
      this.aim.charge += dt * 0.5 * (this.aim.chargeDir || 1);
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
      if (speedOf(stone) > 24) {
        // First-person cam heading eases after the stone, never snaps.
        const want = Math.atan2(stone.vy, stone.vx);
        let diff = want - this.fpCam.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.fpCam.heading += diff * Math.min(1, dt * 3.2);
      }
      if (this.isHuman(team)) {
        this.sliding.sweeping = (this.mouse.down || this.spaceDown) && speedOf(stone) > 30;
      } else {
        this.sliding.aiSweepClock -= dt;
        if (this.sliding.aiSweepClock <= 0) {
          this.sliding.aiSweepClock = 0.25;
          this.sliding.sweeping = shouldSweep(this.stones, stone, this.aiPlan,
            this.ice.env, this.rivalDifficulty().aiSweepSkill, this.rng);
        }
      }
      // Broom power ramps while sweeping: animation, sound and ice spray
      // all read it, for the player's sweepers and the AI's alike.
      const sp = this.sliding;
      sp.sweepPower = clamp((sp.sweepPower || 0) + (sp.sweeping ? dt * 2.6 : -dt * 3.2), 0, 1);
      if (sp.sweeping && speedOf(stone) > 30) {
        sp.scratchClock -= dt;
        if (sp.scratchClock <= 0) {
          sp.scratchClock = 0.085;
          audio.sweepScratch(team, sp.sweepPower);
        }
      }
      const events = stepStones(this.stones, dt, this.sliding.sweeping, stone, this.ice.env);
      for (const e of events) {
        audio.clack(e.impact);
        this.registerImpact(e, team);
        if (e.impact > 46) {
          this.showBanner(this.L('takeoutBanner'), this.L('takeoutSub'), team);
          this.banner.life = 1.5;
          this.pushTicker(this.L('tickerTakeout')(this.displayName(team), Math.round(e.impact)));
          if (team === 0 && (this.mode === 'match' || this.mode === 'tour')) {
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
          this.sliding.chipClock = 0.022;
          const angle = Math.atan2(stone.vy, stone.vx);
          const power = this.sliding.sweepPower || 0;
          for (const side of [-1, 1]) {
            for (let k = 0; k < 2; k++) {
              this.particles.push({
                x: stone.x + Math.cos(angle) * 36 - Math.sin(angle) * (side * 13 + (this.rng() - 0.5) * 16),
                y: stone.y + Math.sin(angle) * 36 + Math.cos(angle) * (side * 13 + (this.rng() - 0.5) * 16),
                vx: -Math.cos(angle) * 30 - Math.sin(angle) * side * (50 + power * 90) + (this.rng() - 0.5) * 70,
                vy: -Math.sin(angle) * 30 + Math.cos(angle) * side * (50 + power * 90) + (this.rng() - 0.5) * 70,
                life: 0.4 + this.rng() * 0.45, maxLife: 0.85,
                colour: k ? '#ffffff' : '#cfe9ff', size: 1.6 + this.rng() * 2.6, gravity: 60,
              });
            }
          }
          if (this.particles.length > 420) this.particles.splice(0, this.particles.length - 420);
        }
      }
      if (this.recording) {
        this.recording.clock += dt;
        const frames = this.recording.frames;
        if (this.recording.clock - frames[frames.length - 1].t >= 1 / 30) {
          frames.push(this.snapshot(this.recording.clock, this.sliding.sweeping));
        }
      }
      audio.slide(speedOf(stone), this.sliding.sweeping, team, this.sliding.sweepPower || 0);
      const anyMoving = this.stones.some((s) => !s.removed && s.moving);
      if (!anyMoving) {
        this.settleTimer += dt;
        if (this.settleTimer > 0.55) this.finishStone();
      } else {
        this.settleTimer = 0;
      }
    }
  }
  buttons() {
    const list = [];
    if (this.namePrompt) {
      const np = this.namePrompt;
      const panelY = np.two ? 150 : 190;
      const inputY = np.two ? 292 : 326;
      list.push({ id: 'name-p1', group: 'name', label: np.values.p1, x: 400, y: inputY, w: 480, h: 58, fontSize: 26, active: np.active === 'p1' });
      if (np.two) {
        list.push({ id: 'name-p2', group: 'name', label: np.values.p2, x: 400, y: inputY + 92, w: 480, h: 58, fontSize: 26, active: np.active === 'p2' });
      }
      const presetY = inputY + (np.two ? 172 : 84);
      PRESET_NAMES.forEach((name, i) => {
        list.push({
          id: `preset-${name}`, group: 'preset', label: name,
          x: 400 + i * 122, y: presetY, w: 112, h: 40, fontSize: 16,
          active: np.values[np.active] === name,
        });
      });
      list.push({ id: 'name-cancel', group: 'name-modal', label: t(this.lang, 'cancel'), x: 400, y: presetY + 62, w: 170, h: 56, fontSize: 16 });
      list.push({ id: 'name-start', group: 'name-modal', label: t(this.lang, 'nameStart'), x: 586, y: presetY + 62, w: 294, h: 56, fontSize: 19, active: true });
      return list;
    }
    if (this.phase === 'splash') {
      const L = (k) => t(this.lang, k);
      if (this.showIntro) {
        list.push({ id: 'intro-close', group: 'help', label: L('close'), x: 570, y: 648, w: 140, h: 44, active: true });
        return list;
      }
      list.push({ id: 'splash-start', group: 'splash', label: L('start'), x: 440, y: 430, w: 400, h: 68, fontSize: 24, active: true });
      list.push({ id: 'splash-lang', group: 'splash', label: L('language'), x: 440, y: 516, w: 400, h: 56, fontSize: 19 });
      list.push({ id: 'splash-intro', group: 'splash', label: L('intro'), x: 440, y: 588, w: 400, h: 56, fontSize: 19 });
      return list;
    }
    if (this.phase === 'tourMap') {
      SKIPS.forEach((skip, i) => {
        list.push({
          id: `tour-stage-${i}`, group: 'tour-stage', stage: i,
          label: skip.name, disabled: i >= this.career.tour.unlocked,
          x: 70 + i * 296, y: 300, w: 278, h: 330,
          active: i === Math.min(this.career.tour.unlocked - 1, SKIPS.length - 1),
        });
      });
      list.push({ id: 'tour-back', group: 'tour', label: `← ${this.L('mainMenu')}`, x: 70, y: 668, w: 200, h: 52, fontSize: 15 });
      if (this.showHelp) {
        list.push({ id: 'help-close', group: 'help', label: t(this.lang, 'close'), x: 570, y: 648, w: 140, h: 44, active: true });
      }
      return list;
    }
    if (this.phase === 'title') {
      const L = (k) => t(this.lang, k);
      const cards = [
        { id: 'mode-tour', mode: 'tour', title: L('tour'), sub: L('tourSub'), detail: L('tourDetail') },
        { id: 'mode-match', mode: 'match', title: L('match'), sub: `${this.displayName(0)} ${this.L('vs')} Sigrid Frost`, detail: L('matchDetail') },
        { id: 'mode-challenge', mode: 'challenge', title: L('challenge'), sub: L('challengeSub'), detail: L('challengeDetail') },
        { id: 'mode-2p', mode: '2p', title: L('twoP'), sub: L('twoPSub'), detail: L('twoPDetail') },
      ];
      cards.forEach((c, i) => {
        list.push({
          ...c, group: 'mode', label: c.title,
          x: 70 + i * 296, y: 252, w: 278, h: 132,
          active: this.menuMode === c.mode,
        });
      });
      if (this.menuMode === 'challenge') {
        CHALLENGES.forEach((def, i) => {
          list.push({
            id: `challenge-${def.id}`, group: 'challenge', label: this.challengeText(def, 'name'),
            sub: `${this.L('stonesN')(def.shots)} · ${this.challengeText(def, 'goal')}`,
            stars: this.career.stars[def.id] || 0,
            x: 70 + (i % 3) * 396, y: 404 + Math.floor(i / 3) * 72, w: 368, h: 62,
            active: this.selectedChallenge === def.id,
          });
        });
      } else if (this.menuMode === 'tour') {
        // Tour progress strip is drawn by the menu renderer; PLAY opens the map.
      } else {
        [2, 4, 6].forEach((n, i) => {
          list.push({
            id: `ends-${n}`, group: 'title', label: t(this.lang, 'endsN')(n),
            x: 70 + i * 150, y: 420, w: 140, h: 48, active: this.endsTotal === n,
          });
        });
        if (this.menuMode === 'match') {
          ['club', 'pro'].forEach((key, i) => {
            list.push({
              id: `diff-${key}`, group: 'title',
              label: t(this.lang, key),
              x: 540 + i * 230, y: 420, w: 220, h: 48, active: this.difficultyKey === key,
            });
          });
        } else {
          list.push({
            id: 'diff-none', group: 'title', label: t(this.lang, 'noAi'),
            x: 540, y: 420, w: 450, h: 48, disabled: true,
          });
        }
      }
      list.push({
        id: 'play', group: 'title',
        label: this.menuMode === 'challenge' ? t(this.lang, 'playChallenge')
          : this.menuMode === 'tour' ? t(this.lang, 'openTour') : t(this.lang, 'play'),
        x: 880, y: 566, w: 330, h: 62, fontSize: 21, active: true,
      });
      list.push({ id: 'help', group: 'title', label: t(this.lang, 'howTo'), x: 70, y: 566, w: 150, h: 62, fontSize: 14 });
      if (this.showHelp) {
        list.push({ id: 'help-close', group: 'help', label: t(this.lang, 'close'), x: 570, y: 648, w: 140, h: 44, active: true });
      }
      return list;
    }
    WEIGHT_CALLS.forEach((call, i) => {
      list.push({
        id: `call-${call.id}`, group: 'call', label: this.callLabel(call.id),
        x: 1098, y: 344 + i * 42, w: 150, h: 35,
        active: this.aim.call === call.id,
        disabled: this.phase !== 'aim' && this.phase !== 'charge',
      });
    });
    list.push(
      { id: 'turn-in', group: 'turn', label: this.L('inTurn'), x: 1098, y: 530, w: 72, h: 36, fontSize: 11, active: this.aim.spin > 0 },
      { id: 'turn-out', group: 'turn', label: this.L('outTurn'), x: 1178, y: 530, w: 72, h: 36, fontSize: 11, active: this.aim.spin < 0 },
      {
        id: 'replay', group: 'rail', label: this.phase === 'replay' ? this.L('exitReplay') : this.L('replay'),
        x: 1098, y: 574, w: 72, h: 34, fontSize: 10.5,
        disabled: !this.lastReplay || this.phase === 'sliding',
      },
      { id: 'menu', group: 'rail', label: this.L('menu'), x: 1178, y: 574, w: 72, h: 34, fontSize: 11 },
      { id: 'pause', group: 'rail', label: this.paused ? this.L('resume') : this.L('pause'), x: 1098, y: 614, w: 72, h: 34, fontSize: 11 },
      { id: 'mute', group: 'rail', label: this.muted ? this.L('unmute') : this.L('mute'), x: 1178, y: 614, w: 72, h: 34, fontSize: 11 },
      { id: 'help', group: 'rail', label: this.L('help'), x: 1098, y: 654, w: 72, h: 34, fontSize: 11 },
      { id: 'restart', group: 'rail', label: this.L('restart'), x: 1178, y: 654, w: 72, h: 34, fontSize: 11 },
    );
    if (this.phase === 'endSummary' || this.phase === 'matchSummary') {
      if (this.phase === 'matchSummary' && this.mode === 'tour') {
        const won = this.tourResult && this.tourResult.won;
        const hasNext = won && this.tourStage < SKIPS.length - 1;
        list.push({
          id: hasNext ? 'tour-next' : 'tour-retry', group: 'summary',
          label: hasNext ? this.L('nextSkip')(SKIPS[this.tourStage + 1].short) : won ? this.L('defendCrown') : this.L('retryStage'),
          x: 380, y: 520, w: 230, h: 48, fontSize: 15, active: true,
        });
        list.push({ id: 'tour-map', group: 'summary', label: this.L('tourMapBtn'), x: 624, y: 520, w: 150, h: 48, fontSize: 15 });
        list.push({ id: 'summary-menu', group: 'summary', label: this.L('mainMenu'), x: 788, y: 520, w: 140, h: 48, fontSize: 15 });
      } else {
        list.push({
          id: 'summary-next', group: 'summary',
          label: this.phase === 'matchSummary' ? this.L('playAgain') : this.end >= this.endsTotal ? this.L('finalResult') : this.L('nextEnd'),
          x: 470, y: 520, w: 230, h: 48, fontSize: 16, active: true,
        });
        list.push({
          id: 'summary-menu', group: 'summary', label: this.L('mainMenu'),
          x: 714, y: 520, w: 170, h: 48, fontSize: 15,
        });
      }
    }
    if (this.phase === 'challengeResult') {
      const idx = CHALLENGES.indexOf(this.challenge.def);
      list.push({ id: 'challenge-retry', group: 'summary', label: this.L('retry'), x: 400, y: 520, w: 150, h: 48, fontSize: 16, active: true });
      if (idx < CHALLENGES.length - 1) {
        list.push({ id: 'challenge-next', group: 'summary', label: this.L('nextChallenge'), x: 564, y: 520, w: 220, h: 48, fontSize: 15 });
      }
      list.push({ id: 'summary-menu', group: 'summary', label: this.L('mainMenu'), x: 798, y: 520, w: 150, h: 48, fontSize: 15 });
    }
    if (this.guide) {
      list.push({ id: 'guide-close', group: 'guide', label: this.L('guideGotIt'), x: 540, y: 566, w: 200, h: 50, fontSize: 16, active: true });
    }
    if (this.showHelp) {
      list.push({ id: 'help-close', group: 'help', label: t(this.lang, 'close'), x: 570, y: 648, w: 140, h: 44, active: true });
    }
    return list;
  }
  pressButton(id) {
    audio.ensure();
    if (id === 'guide-close') { this.dismissGuide(); return; }
    if (this.namePrompt) {
      if (id === 'name-p1' || id === 'name-p2') {
        const which = id.slice(5);
        this.namePrompt.active = which;
        this.editingName = which;
        if (this.touchMode && typeof window.prompt === 'function') {
          const typed = window.prompt(this.L('namePromptTouch')(which.toUpperCase()), this.namePrompt.values[which]);
          if (typed !== null) this.namePrompt.values[which] = cleanName(typed, which === 'p1' ? 'EMBER' : 'GLACIER');
        }
      } else if (id.startsWith('preset-')) {
        this.namePrompt.values[this.namePrompt.active] = id.slice(7);
      } else if (id === 'name-start') this.confirmNamePrompt();
      else if (id === 'name-cancel') this.cancelNamePrompt();
      return;
    }
    if (id.startsWith('call-')) {
      this.aim.call = id.slice(5);
      const call = WEIGHT_CALLS.find((c) => c.id === this.aim.call);
      this.instruction = this.L('callInstruction')(this.callLabel(call.id), this.L('callHint' + call.id[0].toUpperCase() + call.id.slice(1)));
      this.updatePrediction();
    } else if (id === 'turn-in') { this.aim.spin = 0.85; this.updatePrediction(); }
    else if (id === 'turn-out') { this.aim.spin = -0.85; this.updatePrediction(); }
    else if (id === 'pause') this.paused = !this.paused;
    else if (id === 'mute') { this.muted = !this.muted; audio.ensure(); audio.setMuted(this.muted); }
    else if (id === 'splash-start') this.phase = 'title';
    else if (id === 'splash-lang') {
      this.lang = this.lang === 'zh' ? 'en' : 'zh';
      try { window.localStorage.setItem(LANG_KEY, this.lang); } catch { /* ignore */ }
    }
    else if (id === 'splash-intro') this.showIntro = true;
    else if (id === 'intro-close') this.showIntro = false;
    else if (id === 'help' || id === 'help-close') this.showHelp = !this.showHelp;
    else if (id === 'restart') {
      if (this.mode === 'challenge' && this.challenge) this.startChallenge(this.challenge.def.id);
      else if (this.mode === 'tour') this.startTourStage(this.tourStage);
      else this.startMatch();
    } else if (id === 'tour-back') { this.phase = 'title'; }
    else if (id === 'tour-map') this.openTourMap();
    else if (id.startsWith('tour-stage-')) {
      this.requestTourStage(Number(id.slice(11)));
    } else if (id === 'tour-next') this.openNamePrompt({ kind: 'tour-stage', stage: Math.min(this.tourStage + 1, SKIPS.length - 1) });
    else if (id === 'tour-retry') this.openNamePrompt({ kind: 'tour-stage', stage: this.tourStage });
    else if (id === 'menu' || id === 'summary-menu') this.toTitle();
    else if (id === 'replay') {
      if (this.phase === 'replay') this.endReplay();
      else this.startReplay();
    } else if (id === 'play') {
      this.requestSelected();
    }
    else if (id.startsWith('mode-')) this.menuMode = id.slice(5);
    else if (id === 'challenge-retry') this.openNamePrompt({ kind: 'challenge', id: this.challenge.def.id });
    else if (id === 'challenge-next') {
      const idx = CHALLENGES.indexOf(this.challenge.def);
      this.openNamePrompt({ kind: 'challenge', id: CHALLENGES[Math.min(idx + 1, CHALLENGES.length - 1)].id });
    } else if (id.startsWith('challenge-')) {
      this.selectedChallenge = id.slice(10);
    } else if (id.startsWith('ends-')) this.endsTotal = Number(id.slice(5));
    else if (id.startsWith('diff-') && id !== 'diff-none') this.difficultyKey = id.slice(5);
    else if (id === 'summary-next') {
      if (this.phase === 'matchSummary') this.openNamePrompt({ kind: 'match-again' });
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
      difficultyLabel: this.mode === '2p' ? this.L('difficultyLabel2p')
        : this.mode === 'challenge' ? this.L('difficultyLabelChallenge')
          : this.mode === 'tour' ? this.L('difficultyLabelTour')(this.tourStage + 1)
            : (this.lang === 'zh' ? (this.difficultyKey === 'pro' ? '职业' : '俱乐部') : DIFFICULTIES[this.difficultyKey].label),
      skip: this.skip,
      venue: this.venue,
      tourStage: this.tourStage,
      tour: this.career.tour,
      tourResult: this.tourResult,
      storm: this.storm,
      stormEnd: this.stormEnd,
      ticker: this.ticker,
      tickerBorn: this.tickerBorn,
      coverOverlay: this.coverOverlay,
      names: this.career.names,
      editingName: this.editingName,
      namePrompt: this.namePrompt,
      presetNames: PRESET_NAMES,
      touchMode: this.touchMode,
      guide: this.guide,
      rivalLineText: this.rivalLineText(),
      paused: this.paused,
      showHelp: this.showHelp,
      showIntro: this.showIntro,
      lang: this.lang,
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
      fpCam: this.fpCam,
      replay: this.replay,
      replayFrame: this.replayFrame(),
      hasReplay: !!this.lastReplay,
    };
  }
  stageShot(scene) {
    this.frozen = true;
    this.time = 3.2;
    const stagedCareer = {
      matches: 14, wins: 9, losses: 4, draws: 1, takeouts: 23,
      stars: { 'draw-button': 3, 'takeout-shot': 2, 'guard-house': 3, 'double-takeout': 1, 'freeze': 2 },
      tour: { unlocked: 3, beaten: [0, 1], trophies: 0, champion: false },
    };
    stagedCareer.names = { p1: 'EMBER', p2: 'GLACIER' };
    stagedCareer.seenGuide = true;
    this.career = stagedCareer;
    const keenWithRibbons = () => this.setIce(ICE_CONDITIONS[0], [
      { kind: 'cold', x: 520, y: SHEET.centerY, w: 96, angle: 0.2 },
      { kind: 'warm', x: 700, y: SHEET.centerY, w: 62, angle: -0.15 },
    ]);
    const setTicker = (items) => { this.ticker = items; this.tickerBorn = this.time; };
    if (scene === 'championship') {
      this.mode = 'tour';
      this.menuMode = 'tour';
      this.tourStage = 2;
      this.skip = SKIPS[2];
      this.venue = VENUES[2];
      this.phase = 'tourMap';
      this.instruction = 'Championship Tour — beat each skip to unlock the next venue.';
      return;
    }
    if (scene === 'challenge') {
      this.startChallenge('double-takeout');
      // Deterministic with ?seed=: skip a heavy-ice layout, where the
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
    if (scene === 'cover') {
      // The cover is a real Championship Tour end, mid-delivery: house full
      // of both colours, sweepers working a brushed trail, big score,
      // hammer and end on the board, commentary running — title overlaid.
      this.mode = 'tour';
      this.menuMode = 'tour';
      this.tourStage = 2;
      this.skip = SKIPS[2];
      this.venue = VENUES[2];
      this.end = 5;
      this.endsTotal = 6;
      this.scores = [[2, 0], [0, 1], [1, 0], [1, 2]];
      this.totals = [4, 3];
      this.hammer = 0;
      this.stormEnd = 6;
      this.storm = false;
      this.setIce(ICE_CONDITIONS[0], [
        { kind: 'cold', x: 505, y: SHEET.centerY, w: 118, angle: 0.18 },
        { kind: 'warm', x: 705, y: SHEET.centerY, w: 74, angle: -0.14 },
      ]);
      this.stones = [
        placed(1, HOUSE.x - 20, HOUSE.y - 30),   // Yuna lies shot
        placed(0, HOUSE.x + 26, HOUSE.y + 44),
        placed(0, HOUSE.x + 74, HOUSE.y - 58),
        placed(1, HOUSE.x + 96, HOUSE.y + 26),
        placed(1, HOUSE.x - 188, HOUSE.y - 46),  // guard
        placed(0, HOUSE.x - 142, HOUSE.y + 108),
        placed(1, HOUSE.x - 96, HOUSE.y + 132),
      ];
      const runner = placed(0, 618, 512);
      runner.vx = 305; runner.vy = -58; runner.moving = true; runner.spin = -0.85;
      this.stones.push(runner);
      this.thrown = [5, 5];
      this.turnTeam = 0;
      this.phase = 'sliding';
      this.sliding = { stone: runner, team: 0, sweeping: true, sweepPower: 1 };
      this.trails = [...trailBehind(runner, 15, true), ...trailBehind(runner, 9, false)];
      this.rivalLine = SKIPS[2].lines.start[0];
      this.instruction = '🧹 SWEEP! Ember carrying it past the guard — Yuna still lies shot.';
      setTicker([
        '🏆 Championship Tour — Ember vs YUNA PARK (The Lantern Surgeon) at LANTERN VILLAGE ICE',
        '🥷 STEAL! Yuna scores 2 without the hammer — 4:3',
        '⚡ Aurora storm forecast: end 6 — ribbons widen, friction ×0.88, curl ×1.35',
        '🎯 Yuna lies shot, 36px from the button',
      ]);
      for (let i = 0; i < 46; i++) {
        const side = i % 2 ? 1 : -1;
        this.particles.push({
          x: runner.x + 36 + (this.rng() - 0.5) * 46,
          y: runner.y - 8 + side * (10 + this.rng() * 30),
          vx: -40 - this.rng() * 80, vy: side * (30 + this.rng() * 80),
          life: 0.7, maxLife: 0.85, colour: i % 3 ? '#ffffff' : '#cfe9ff',
          size: 1.8 + this.rng() * 2.6, gravity: 60,
        });
      }
      this.coverOverlay = true; // fp cam shows on the aim shot; cover title owns this frame
      this.camera = { scale: 1, x: 548, y: SHEET.centerY };
      return;
    }
    if (scene === 'aim') {
      // Aurora Storm end at the Crown: four wide ribbons, storm physics in
      // the preview line, Ingrid waiting with the hammer situation live.
      this.mode = 'tour';
      this.menuMode = 'tour';
      this.tourStage = 3;
      this.skip = SKIPS[3];
      this.venue = VENUES[3];
      this.end = 4;
      this.endsTotal = 6;
      this.scores = [[0, 2], [2, 0], [1, 1]];
      this.totals = [3, 3];
      this.hammer = 0;
      this.stormEnd = 4;
      this.storm = true;
      this.setIce(ICE_CONDITIONS[3], [
        { kind: 'cold', x: 420, y: SHEET.centerY, w: 150, angle: 0.22 },
        { kind: 'warm', x: 565, y: SHEET.centerY, w: 128, angle: -0.16 },
        { kind: 'cold', x: 700, y: SHEET.centerY, w: 142, angle: 0.12 },
        { kind: 'warm', x: 815, y: SHEET.centerY, w: 96, angle: -0.2 },
      ]);
      this.stones = [
        placed(1, HOUSE.x - 18, HOUSE.y - 28),
        placed(0, HOUSE.x + 34, HOUSE.y + 52),
        placed(1, HOUSE.x + 72, HOUSE.y + 30),
        placed(1, HOUSE.x - 184, HOUSE.y - 40),
        placed(0, HOUSE.x - 128, HOUSE.y + 104),
      ];
      this.thrown = [2, 3];
      this.turnTeam = 0;
      let best = null;
      for (let by = HOUSE.y - 150; by <= HOUSE.y + 150; by += 5) {
        for (let charge = 0.18; charge <= 0.42; charge += 0.01) {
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
            - Math.abs(charge - 0.3) * 30;
          if (!best || score > best.score) best = { score, by, charge, spin: this.aim.spin };
        }
      }
      this.aim.broom = { x: HOUSE.x - 40, y: best.by };
      this.aim.spin = best.spin;
      this.aim.charge = best.charge;
      this.aim.charging = true;
      this.aim.call = 'draw';
      this.phase = 'charge';
      this.fpCam.open = true;
      this.fpCam.heading = Math.atan2(this.aim.broom.y - HACK.y, this.aim.broom.x - HACK.x);
      this.rivalLine = SKIPS[3].lines.start[1];
      this.instruction = '⚡ Storm ice — friction ×0.88, curl ×1.35. Ride the cold ribbon home.';
      setTicker([
        '⚡ AURORA STORM END 4 — 4 wide ribbons, sheet runs fast and curls hard',
        '🎯 Ingrid lies shot, 34px from the button',
        '🔨 Ember holds the hammer — last stone can take the end',
      ]);
      this.updatePrediction();
      return;
    }
    if (scene === 'score') {
      // Championship won: the Aurora Crown trophy over the final house.
      this.mode = 'tour';
      this.menuMode = 'tour';
      this.tourStage = 3;
      this.skip = SKIPS[3];
      this.venue = VENUES[3];
      this.end = 6;
      this.endsTotal = 6;
      this.scores = [[0, 2], [2, 0], [1, 1], [0, 1], [2, 0], [1, 0]];
      this.totals = [6, 4];
      this.hammer = 1;
      this.stormEnd = 5;
      this.storm = false;
      this.career.tour = { unlocked: 4, beaten: [0, 1, 2, 3], trophies: 1, champion: true };
      this.tourResult = { won: true, unlockedNext: false, champion: true };
      this.setIce(ICE_CONDITIONS[0], [
        { kind: 'cold', x: 500, y: SHEET.centerY, w: 124, angle: 0.16 },
        { kind: 'warm', x: 690, y: SHEET.centerY, w: 92, angle: -0.12 },
        { kind: 'cold', x: 800, y: SHEET.centerY, w: 84, angle: 0.2 },
      ]);
      this.stones = [
        placed(0, HOUSE.x - 24, HOUSE.y - 30),
        placed(0, HOUSE.x + 20, HOUSE.y + 38),
        placed(1, HOUSE.x + 78, HOUSE.y - 52),
        placed(1, HOUSE.x - 150, HOUSE.y + 92),
        placed(0, HOUSE.x - 196, HOUSE.y - 60),
        placed(1, HOUSE.x + 118, HOUSE.y + 66),
      ];
      this.thrown = [6, 6];
      this.phase = 'matchSummary';
      this.rivalLine = SKIPS[3].lines.lose;
      this.instruction = 'Match complete — Aurora Crown champion.';
      setTicker([
        '💥 TAKEOUT by Ember — granite on granite at 212 pace',
        '🏆 Ember wins 6:4 at AURORA CROWN COLOSSEUM — CHAMPION',
      ]);
      this.camera = { scale: 1.03, x: 760, y: SHEET.centerY };
      this.celebrate(HOUSE.x, HOUSE.y, 0);
      for (const p of this.particles) {
        p.x += p.vx * 0.55;
        p.y += p.vy * 0.55 + 20;
        p.life = 1.6;
      }
      return;
    }
    this.mode = 'match';
    this.end = 3;
    this.endsTotal = 4;
    this.scores = [[2, 0], [0, 1]];
    this.totals = [2, 1];
    this.hammer = 0;
    keenWithRibbons();
    this.rivalLine = RIVAL.lines.start[0];
    if (scene === 'takeout') {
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
      this.impacts = [{
        x: HOUSE.x - 120, y: HOUSE.y - 44, age: 0.14, life: 0.9,
        strength: 0.92, colour: TEAMS[0].accent,
      }];
      runner.flash = 0.85; runner.pop = 0.9; runner.popAge = 0.05;
      this.stones[0].flash = 0.7; this.stones[0].pop = 0.75; this.stones[0].popAge = 0.05;
      this.shakeAmp = 3.5;
      this.banner = { title: 'TAKEOUT!', sub: 'Granite on granite — that stone is gone.', team: 0, life: 2 };
      this.instruction = 'Ember stone running…';
      setTicker(['💥 TAKEOUT by Ember — granite on granite at 248 pace']);
      this.camera = { scale: 1.045, x: 820, y: 420 };
    } else {
      this.phase = 'splash';   // opening screen: start / language / intro
      this.menuMode = 'tour';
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
      colour: i % 4 === 0 ? '#ffb37e' : i % 4 === 1 ? '#ffa04d' : '#ffffff',
      size: 1.8 + rng() * 2.6,
    };
  });
}
function announce(text) {
  if (statusLine) statusLine.textContent = text;
}
const game = new Game();
window.__curling = game;
window.__curlingAudio = audio;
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
const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
const fpPhases = ['aim', 'charge', 'aiAim', 'sliding'];
function toggleFpCam(open) {
  game.fpCam.open = open;
  if (!open) game.fpCam.linger = null;
  announce(game.L(open ? 'fpOn' : 'fpOff'));
}
canvas.addEventListener('pointermove', (event) => {
  const p = toLogical(event);
  game.mouse.x = p.x;
  game.mouse.y = p.y;
  const b = buttonAt(p.x, p.y);
  game.hoverId = b ? b.id : null;
  const fpHover = fpPhases.includes(game.phase)
    && ((game.fpCam.open && inRect(p, FP_BOX)) || (game.phase === 'aim' && inRect(p, THROWER_HIT)));
  canvas.style.cursor = b || fpHover ? 'pointer' : 'crosshair';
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
  if (event.pointerType === 'touch') game.touchMode = true;
  if (game.guide) {
    const gp = toLogical(event);
    const gb = buttonAt(gp.x, gp.y);
    if (!gb || gb.id !== 'guide-close') { game.dismissGuide(); game.mouse.down = false; return; }
  }
  const p = toLogical(event);
  // First-person cam: click the box to close it, click your thrower to
  // open/close it. Neither press may start a charge (or a sweep), so the
  // mouse is marked up and the press is swallowed here.
  if (fpPhases.includes(game.phase) && !game.namePrompt && !game.paused && !game.showHelp) {
    if (game.fpCam.open && inRect(p, FP_BOX)) {
      toggleFpCam(false);
      game.mouse.down = false;
      return;
    }
    if (game.phase === 'aim' && inRect(p, THROWER_HIT)) {
      toggleFpCam(!game.fpCam.open);
      game.mouse.down = false;
      return;
    }
  }
  game.mouse.down = true;
  const b = buttonAt(p.x, p.y);
  if (b) {
    game.pressButton(b.id);
    game.mouse.down = false;
    return;
  }
  if (game.namePrompt) { game.mouse.down = false; return; }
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
    game.instruction = game.L('releaseWeight');
  }
});
window.addEventListener('pointerup', () => {
  const wasDown = game.mouse.down;
  game.mouse.down = false;
  if (wasDown && game.phase === 'charge' && game.aim.charging) {
    if (game.aim.charge < 0.04) {
      game.phase = 'aim';
      game.aim.charging = false;
      game.instruction = game.L('placeBroom');
    } else {
      game.deliverPlayer();
    }
  }
});
window.addEventListener('keydown', (event) => {
  // The ENTER YOUR NAME modal swallows game keys (A/D/H/R…) until
  // Enter confirms or Esc cancels back to the menu.
  if (game.namePrompt) {
    const np = game.namePrompt;
    const which = np.active;
    if (event.key === 'Enter') game.confirmNamePrompt();
    else if (event.key === 'Escape') game.cancelNamePrompt();
    else if (event.key === 'Tab' && np.two) {
      event.preventDefault();
      np.active = which === 'p1' ? 'p2' : 'p1';
      game.editingName = np.active;
    } else if (event.key === 'Backspace') {
      event.preventDefault();
      np.values[which] = np.values[which].slice(0, -1);
    } else if (/^[a-zA-Z0-9 -]$/.test(event.key) && np.values[which].length < 10) {
      np.values[which] = (np.values[which] + event.key.toUpperCase()).slice(0, 10);
    }
    return;
  }
  if (game.guide && event.key !== ' ') game.dismissGuide();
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
  else if (key === 'f' && fpPhases.includes(game.phase)) toggleFpCam(!game.fpCam.open);
  else if (key === 'escape') {
    if (game.phase === 'replay') game.endReplay();
    else if (game.showHelp) game.showHelp = false;
    else if (game.phase === 'tourMap') game.toTitle();
    else if (game.phase !== 'title') game.toTitle();
  } else if (key === 'enter') {
    if (game.phase === 'title') game.requestSelected();
    else if (game.phase === 'tourMap') {
      game.requestTourStage(Math.min(game.career.tour.unlocked - 1, SKIPS.length - 1));
    }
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
announce(game.L('announceStart'));
