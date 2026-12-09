// ACTSF=/path/to/acts_merged.json CLIPS=/path/to/clips_uta.json node test/cc_rotated_grip.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { buildCharacter } from '../src/rig.js';
import { makeSim } from '../src/sim.js';
import { makeGymData } from '../src/world.js';
import { arenaGripPoint } from '../src/arena.js';

const actsFile = process.env.ACTSF || new URL('../assets_local/uta/acts_merged.json', import.meta.url);
const clipsFile = process.env.CLIPS || [
  '../assets_local/uta/clips_uta.json', '../assets_local/clips.json',
].map(name => new URL(name, import.meta.url)).find(existsSync);
if (!existsSync(actsFile)) {
  console.log('건너뜀 · 외부 UTA 동작 자료 없음 (ACTSF)');
  process.exit(0);
}
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const acts = json(actsFile);
const clips = clipsFile ? json(clipsFile) : null;
const start = { pos: [-2.73, 0, 1.25], yaw: Math.PI };

function fixture(roll, width) {
  return makeGymData({
    면: { test: { 원점: [0, 0, 0.032], 오른쪽: [1, 0, 0], 바깥: [0, 0, 1], 가로범위: [-4, 0.6], 높이: 3 } },
    벽: [{ 이름: '접촉 시험 벽', 최소: [-4, 0, -0.59], 최대: [0.6, 3, 0.032] }],
    코스: [{
      id: 'test', 이름: '접촉 시험', 면: 'test', 색: '#df8a29',
      손홀드: [{ 가로: -2.54 + width / 2, 윗면높이: 1.491, 폭: width, 깊이: 0.258, 두께: 0.131, 역할: 'start', 형태: 'rail', 회전_도: roll }],
      발판: [],
    }],
    따로선것: [
      { 이름: '낮은 받침', 최소: [-2.91, 0.012, 0.08], 최대: [-2.08, 0.282, 0.64], 바깥: [0, 0, 1] },
      { 이름: '왼발판', 최소: [-2.67, 0.659, 0.01], 최대: [-2.32, 0.751, 0.20], 종류: 'foothold', 바깥: [0, 0, 1] },
    ],
  });
}

function replay(roll, width, old) {
  globalThis.OLDCCROTCONTACT = old;
  const world = fixture(roll, width);
  const hold = world.courses[0].holds[0];
  const frame = hold.arenaRotation;
  const target = x => frame
    ? arenaGripPoint(hold, (x - frame.origin.x - frame.v.x * frame.half.y) / frame.u.x).toArray()
    : [x, hold.max.y, hold.max.z];
  const rig = buildCharacter();
  const sim = makeSim(rig, world, clips, acts);
  sim.reset(start);
  Object.assign(sim.opt, {
    clipClimb: true, ccPick: true, bodyUse: true, bodyPass: true, bodyKeys: true,
    grabAssist: true, softGrip: true, pickBack: true, handMode: 2,
  });
  const ticks = (count, input = {}) => {
    for (let i = 0; i < count; i++) sim.step(input);
  };
  ticks(20);
  ticks(32, { mx: Math.SQRT1_2, mz: -Math.SQRT1_2 });
  ticks(24, { mz: -1 });
  ticks(60);
  const p = target(-2.4241278620717694);
  ticks(1, { look: p, aimHand: p, reach: [p, null], cmd: [{ type: 'hand', i: 0, p, hold: true }] });
  ticks(1, { look: p, aimHand: p, reach: [p, null] });
  ticks(1, { look: p, aimHand: p, cmd: [{ type: 'handUp', i: 0 }] });
  ticks(187, { look: p, aimHand: p });

  const attached = sim.climb.act?.kind === 'cc' && sim.climb.act.g.every(g => g?.edge.box === hold) &&
    sim.climb.hands.every(hand => hand.st === 'hold');
  if (!attached) return { attached: false, foot: false, moved: false };
  const step = [-2.402360790023681, 0.7382572372379852, 0.2];
  ticks(1, { look: step, cmd: [{ type: 'foot', i: 0, p: step, hold: false }] });
  ticks(179, { look: step });
  const planted = sim.climb.act?.fb?.[0];
  const toe = rig.bones['toe.L'].getWorldPosition(hold.min.clone());
  const foot = !!planted && Math.abs(planted.y - 0.776) < 0.02 && toe.distanceTo(planted) < 0.02;
  const before = sim.climb.act?.hw[1]?.clone();
  const right = target(-1.9689256157566906);
  ticks(1, { look: right, aimHand: right, cmd: [{ type: 'hand', i: 1, p: right, pick: true }] });
  ticks(93, { look: right, aimHand: right });
  const act = sim.climb.act;
  const moved = act?.mode === 'idle' && act.g[1]?.edge.box === hold &&
    !!before && act.hw[1].distanceTo(before) > 0.08 && sim.climb.hands[1].st === 'hold';
  return { attached, foot, moved };
}

try {
  const expected = { attached: true, foot: true, moved: true };
  for (const [roll, width] of [[-8, 1.2], [-5, 1.2], [0, 1.2], [5, 1.2], [8, 1.2], [-12, 1.77], [12, 1.77]]) {
    assert.deepEqual(replay(roll, width, false), expected, `${roll}° · ${width}m`);
    console.log(`통과 · ${roll}° · ${width}m · 양손 → 왼발 → 오른손`);
  }
  assert.equal(replay(8, 1.2, true).attached, false, '이전 판정 실패 재현');
  assert.deepEqual(replay(0, 1.2, true), expected, '수평 홀드 대조');
} finally {
  delete globalThis.OLDCCROTCONTACT;
}
