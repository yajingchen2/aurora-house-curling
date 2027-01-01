// Six preset shot challenges. Each stages a real sheet position, gives the
import { HOUSE, ICE_CONDITIONS, SHEET } from './config.js?v=20270102-fp3';
import { distanceToButton, isInHouse } from './physics.js?v=20270102-fp3';
import { countingStones } from './ai.js?v=20270102-fp3';
const hx = HOUSE.x;
const hy = HOUSE.y;
export const CHALLENGES = [
  {
    id: 'draw-button',
    name: 'Draw to the Button',
    goal: 'Draw one stone onto the button.',
    hint: 'Empty house, one stone. Watch the cold ribbon bend it late.',
    shots: 1,
    call: 'draw',
    setup: [],
    evaluate(stones, mine, lang) {
      const d = mine.length ? distanceToButton(mine[0]) : 999;
      const stars = d <= 15 ? 3 : d <= 30 ? 2 : d <= 48 ? 1 : 0;
      return {
        success: stars > 0, stars,
        detail: lang === 'zh' ? `停在距圆心 ${Math.round(d)}px 处${stars === 3 ? ' — 正中圆心！' : '。'}` : `Finished ${Math.round(d)}px from the button${stars === 3 ? ' — buried on the pin!' : '.'}`,
      };
    },
  },
  {
    id: 'takeout-shot',
    name: 'Take Out the Shot Stone',
    goal: 'Remove Glacier’s shot stone from the house.',
    hint: 'Firm weight, hit it full. Staying in the rings earns more stars.',
    shots: 1,
    call: 'takeout',
    setup: [[1, -14, -10], [0, 74, 66], [1, -196, 74]],
    evaluate(stones, mine, lang) {
      const target = stones.find((s) => s.challengeTarget);
      const out = !target || target.removed || !isInHouse(target);
      const mineIn = mine.some((s) => !s.removed && isInHouse(s));
      const counting = countingStones(stones);
      const stars = !out ? 0 : counting.team === 0 && mineIn ? 3 : mineIn ? 2 : 1;
      return {
        success: out, stars,
        detail: lang === 'zh'
          ? (out ? (mineIn ? '计分壶没了，你的壶留在营内。' : '计分壶击走了 — 你的壶也滚出去了。') : '冰川队仍占计分位。打得更正、更有力。')
          : out
            ? (mineIn ? 'Shot stone gone and yours stayed in the house.' : 'Shot stone removed — yours rolled out too.')
            : 'Glacier still lies shot. Hit it fuller, with pace.',
      };
    },
  },
  {
    id: 'guard-house',
    name: 'Guard the House',
    goal: 'Park a guard in front of your shot stone.',
    hint: 'Guard weight only. The orange zone is where the guard belongs.',
    shots: 1,
    call: 'guard',
    setup: [[0, -8, 6], [1, 68, -58]],
    guardZone: { x: hx - 196, y: hy, w: 104, h: 150 },
    evaluate(stones, mine, lang) {
      const s = mine[0];
      const z = this.guardZone;
      const inside = s && !s.removed &&
        Math.abs(s.x - z.x) <= z.w / 2 && Math.abs(s.y - z.y) <= z.h / 2;
      const d = s ? Math.hypot(s.x - z.x, s.y - z.y) : 999;
      const stars = !inside ? 0 : d <= 26 ? 3 : d <= 52 ? 2 : 1;
      return {
        success: !!inside, stars,
        detail: lang === 'zh'
          ? (inside ? `占位壶停在距理想位置 ${Math.round(d)}px 处，计分壶受保护。` : '这没守住任何东西。力度再轻很多。')
          : inside
            ? `Guard set ${Math.round(d)}px from the ideal spot. Shot stone protected.`
            : 'That is not guarding anything. Ease the weight right off.',
      };
    },
  },
  {
    id: 'double-takeout',
    name: 'Double Takeout',
    goal: 'Remove both Glacier stones with one delivery.',
    hint: 'Strike the front stone into the back one.',
    shots: 1,
    call: 'takeout',
    setup: [[1, -34, -34], [1, 34, 8], [0, 96, 84]],
    evaluate(stones, mine, lang) {
      const targets = stones.filter((s) => s.challengeTarget);
      const out = targets.filter((s) => s.removed || !isInHouse(s)).length;
      const mineIn = mine.some((s) => !s.removed && isInHouse(s));
      const stars = out < 2 ? 0 : mineIn ? 3 : 2;
      return {
        success: out === 2, stars,
        detail: lang === 'zh'
          ? (out === 2 ? (mineIn ? '双击出成功 — 你的壶还占计分位！' : '两颗都没了，大本营干净了。')
            : out === 1 ? '击走一颗，另一颗仍计分。擦前壶再薄一点。'
              : '两颗都没出营。更有力、角度更好。')
          : out === 2
            ? (mineIn ? 'Double made — and yours stayed for shot!' : 'Both gone. The house is clean.')
            : out === 1
              ? 'One removed, one still counting. Catch the front stone thinner.'
              : 'Neither stone left the house. More pace, better angle.',
      };
    },
  },
  {
    id: 'freeze',
    name: 'Freeze to the Shot Stone',
    goal: 'Freeze your stone against Glacier’s, inside the house.',
    hint: 'Draw weight with a whisper extra. Stop touching, do not move it.',
    shots: 1,
    call: 'draw',
    setup: [[1, 0, -44], [0, 84, 70]],
    evaluate(stones, mine, lang) {
      const target = stones.find((s) => s.challengeTarget);
      const s = mine[0];
      const gap = s && target ? Math.hypot(s.x - target.x, s.y - target.y) : 999;
      const targetHome = target && !target.removed && isInHouse(target);
      const mineHome = s && !s.removed && isInHouse(s);
      const ok = mineHome && targetHome && gap <= 46;
      const stars = !ok ? 0 : gap <= 36 ? 3 : gap <= 41 ? 2 : 1;
      return {
        success: ok, stars,
        detail: lang === 'zh'
          ? (ok ? `冻结成功，圆心距 ${Math.round(gap)}px。Sigrid 现在动不了它。`
            : !targetHome ? '你把她的壶推出去了 — 那是击出，不是冻结。'
              : '没冻上。更轻地落在她壶边。')
          : ok
            ? `Frozen ${Math.round(gap)}px centre-to-centre. Sigrid cannot move it now.`
            : !targetHome
              ? 'You moved her stone out — that is a takeout, not a freeze.'
              : 'Not frozen on. Land it softer, right against her stone.',
      };
    },
  },
  {
    id: 'steal-end',
    name: 'Steal the End',
    goal: 'Glacier counts 2. With two stones, steal the end.',
    hint: 'No hammer, no mercy. Draw one in, then protect or add another.',
    shots: 2,
    call: 'draw',
    setup: [[1, -20, -18], [1, 30, 34], [0, -118, 96], [1, -210, -64]],
    evaluate(stones, mine, lang) {
      const counting = countingStones(stones);
      const stars = counting.team !== 0 ? 0 : Math.min(3, counting.count);
      return {
        success: counting.team === 0, stars,
        detail: lang === 'zh'
          ? (counting.team === 0 ? `偷分成功！无后手计 ${counting.count} 分。`
            : counting.team === 1 ? `冰川队仍计 ${counting.count} 分，偷分溜走了。`
              : '空局。偷分需要一颗比她更近的壶。')
          : counting.team === 0
            ? `Stolen! Ember counts ${counting.count} without the hammer.`
            : counting.team === 1
              ? `Glacier still counts ${counting.count}. The steal slipped away.`
              : 'Blanked. A steal needs a stone nearer than hers.',
      };
    },
  },
];
export function challengeById(id) {
  return CHALLENGES.find((c) => c.id === id) || CHALLENGES[0];
}
// aurora ribbons are re-rolled. The cold ribbon always comes first so the
// challenge across many layouts (the aim preview reads the same ice).
export function rollChallengeLayout(def, rng) {
  const shiftX = (rng() * 2 - 1) * 7;
  const shiftY = (rng() * 2 - 1) * 7;
  const offsets = def.setup.map(([team, dx, dy]) => [
    team,
    dx + shiftX + (rng() * 2 - 1) * 3.5,
    dy + shiftY + (rng() * 2 - 1) * 3.5,
  ]);
  const condition = ICE_CONDITIONS[Math.floor(rng() * ICE_CONDITIONS.length)];
  const ribbons = [
    { kind: 'cold', x: 465 + rng() * 95, y: SHEET.centerY, w: 76 + rng() * 36, angle: (rng() - 0.5) * 0.5 },
    { kind: 'warm', x: 655 + rng() * 85, y: SHEET.centerY, w: 54 + rng() * 30, angle: (rng() - 0.5) * 0.5 },
  ];
  return { offsets, condition, ribbons };
}
