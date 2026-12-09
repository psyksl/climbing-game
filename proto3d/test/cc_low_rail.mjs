// 명령 수준 합성 장면이다. 구매 동작이나 사용자 플레이를 다시 틀지 않는다.
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { buildCharacter } from '../src/rig.js';
import { actPrep } from '../src/clipact.js';
import { poseRaw } from '../src/clipmotion.js';
import { CC, PK, ccStep } from '../src/clipclimb.js';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const box = (name, min, max) => ({ name, kind: 'block', min: V(...min), max: V(...max) });
const raw = n => ({ n, fps: 15, q: [], hip: Array.from({ length: n }, () => [0, .95, 0]).flat() });
const IDs = ['Left', 'Right'].map(s => 'UTA Movement_LazyVault_' + s);
const switches = values => {
  for (const k of ['OLDCCRAIL', 'OLDCCLAZY', 'OLDCCFENCEDIR', 'OLDCCFENCEWHY']) delete globalThis[k];
  Object.assign(globalThis, values);
};
globalThis.OLDCCJOINT = true;
const DT = 1 / 120;

function scene({ steps = false, obstacle = false, wall = false, noFloor = false, missing = false, angle = 0, prefer = 0 } = {}) {
  const idle = raw(2), rig = buildCharacter(), G = { bones: [], clips: { [CC.IDLE]: idle } };
  const P = actPrep(G, CC.IDLE), Fr = P.F[0];
  const normal = V(0, 0, -1), anchorY = 1;
  const grip = [V(.22, anchorY, -angle), V(-.22, anchorY, angle)];
  const blockers = [];
  if (!noFloor) blockers.push(box('테라스', [-2, -.1, .15], [2, .28, 2]));
  if (wall) blockers.push(box('벽', [-1, 0, .15], [1, 2.5, .65]));
  if (obstacle) {
    const lo = obstacle === 'one' ? .22 : -1;
    blockers.push(box('테라스 화분', [lo, .29, .51], [1, .78, 1.20]));
  }
  const edge = { box: box('난간', [-.7, .3, -.08], [.7, 1, .08]) };
  const g = grip.map(p => ({ edge, p, n: normal }));
  const Ob = V(0, anchorY + PK.CHEST_UP - Fr.chest.y, 0);
  const hw = grip.map(p => p.clone().add(V(0, 0, -.055)));
  const fb = [V(.11, .38, -.19), V(-.11, .38, -.19)];
  const A = { kind: 'cc', mode: 'idle', pick: true, n: normal, yaw: 0, P, name: P.name, Ob,
    t: 0, t0: 0, w: 1, tb: .15, hw, fb, g, ht: hw.slice(), ft: fb.slice(), blockT: steps ? 1 : 0,
    plan: { O0: V(0, Ob.y, -.055), D: V(), depth0: 0, depth1: 0, out: [0], hw1: hw, fb1: fb, g1: g } };
  poseRaw(rig, [], idle, 0, V(prefer, 0, -.36), 0);

  for (const [hand, nm] of IDs.entries()) {
    if (missing) continue;
    const c = raw(17), sign = hand ? -1 : 1;
    const active = '00000001110000000';
    c.eff = hand ? ['0'.repeat(17), active] : [active, '0'.repeat(17)];
    G.clips[nm] = c;
    const clip = actPrep(G, nm);
    for (let f = 0; f < c.n; f++) {
      const u = Math.max(0, (f - 7) / 8), across = .47 * u * sign, z = .40 + u * .90;
      const high = Math.sin(u * Math.PI) * .78;
      clip.F[f] = { ...clip.F[f],
        hips: V(across, 1 + high * .32, z),
        chest: V(across, 1.34 + high * .32, z),
        head: V(across, 1.67 + high * .32, z),
        wrist: [V(.22, 1.04, .53), V(-.22, 1.04, .53)],
        knee: [.09, -.09].map(x => V(x + across, .60 + high, z + .06)),
        ank: [.09, -.09].map(x => V(x + across, .16 + high, z + .03)),
        ball: [.09, -.09].map(x => V(x + across, .06 + high, z + .09)),
      };
    }
  }

  const K = { act: A, tick: 0, ref: V(), on: true, hands: hw.map(p => ({
    st: 'hold', edge, grip: p.clone(), n: normal.clone(), goal: p.clone(), w: p.clone(),
  })) };
  const S = { rig, acts: G, opt: {}, world: { boxes: blockers }, climb: K,
    body: { pos: V(), vel: V(), yaw: 0, charging: false, onGround: false } };
  const notes = [];
  const api = { C: {}, note: (_, type, i, g, why) => notes.push(why),
    exit: (_, standing, support) => { assert(standing); S.body.onGround = true; K.act = null; K.on = false; notes.push(support.box.name); } };
  const tick = (cy = 0, jump = false) => { K.tick++; ccStep(S, { cy, jump }, DT, api); };
  return { S, A, K, notes, tick };
}

switches({});
const idle = scene({ missing: true });
for (let i = 0; i < 60; i++) idle.tick();
assert.equal(idle.A.railRaised, undefined);
const start = idle.S.body.pos.y;
for (let i = 0; i < 75; i++) idle.tick(1);
assert(idle.A.railRaised && idle.S.body.pos.y - start > .17, 'W raises a supported pose');
const raised = idle.S.body.pos.y;
for (let i = 0; i < 60; i++) idle.tick();
assert.equal(idle.S.body.pos.y, raised, 'idle does not keep rising or snap back');

switches({ OLDCCRAIL: true });
const oldRise = scene({ missing: true });
oldRise.tick();
const oldY = oldRise.S.body.pos.y;
for (let i = 0; i < 75; i++) oldRise.tick(1);
assert(oldRise.S.body.pos.y - oldY < .02, `the old chest limit is retained: ${oldY} -> ${oldRise.S.body.pos.y}, ${oldRise.A.fenceWhy}, ${oldRise.A.Ob.y}`);
switches({});
const wall = scene({ wall: true, missing: true });
wall.tick();
const wallY = wall.S.body.pos.y;
for (let i = 0; i < 75; i++) wall.tick(1);
assert(wall.S.body.pos.y - wallY < .02 && !wall.A.railRaised, 'ordinary wall grips do not activate the rail posture');

switches({ OLDCCRAIL: true });
const vault = scene({ steps: true, angle: .045, prefer: .08 });
vault.tick(1);
assert.equal(vault.A.mode, 'fence', vault.notes.join(' / '));
assert.equal(vault.A.plan.lazy.hand, 0);
const across = V(-.44, 0, .09), facing = V(Math.sin(vault.A.yaw), 0, Math.cos(vault.A.yaw));
assert(Math.abs(facing.dot(across)) < 1e-8 && facing.z > 0);
vault.tick(1);
assert(vault.A.ht[0] && !vault.A.ht[1], 'only the chosen wrist is held');
assert.equal(vault.K.hands[1].st, 'free');
let released = false;
for (let i = 0; i < 140 && vault.K.act; i++) {
  vault.tick(1);
  if (!vault.A.ht[0] && vault.A.f < vault.A.plan.lazy.end) released = true;
}
assert(released && vault.S.body.onGround && !vault.K.act);
assert.equal(vault.S.body.pos.y, .28);
assert.equal(vault.S.body.vel.length(), 0);

switches({ OLDCCRAIL: true, OLDCCFENCEDIR: true });
const oldDir = scene({ steps: true, angle: .045 });
oldDir.tick(1);
assert.equal(oldDir.A.mode, 'fence', oldDir.notes.join(' / '));
assert.equal(oldDir.A.yaw, 0);

switches({ OLDCCRAIL: true });
const fallback = scene({ steps: true, obstacle: 'one', prefer: .10 });
fallback.tick(1);
assert.equal(fallback.A.plan.lazy?.hand, 1, fallback.notes.join(' / '));
const blocked = scene({ steps: true, obstacle: 'both' });
blocked.tick(1);
assert.equal(blocked.A.mode, 'idle');
assert.match(blocked.A.fenceWhy, /테라스 화분/);
const missing = scene({ steps: true, missing: true });
missing.tick(1);
assert.match(missing.A.fenceWhy, /낮은 난간 동작 자료 없음/);
const noFloor = scene({ steps: true, noFloor: true });
noFloor.tick(1);
assert.match(noFloor.A.fenceWhy, /디딜 바닥이 없음/);
switches({ OLDCCRAIL: true, OLDCCLAZY: true });
const oldVault = scene({ steps: true });
oldVault.tick(1);
assert.equal(oldVault.A.mode, 'idle');
assert.equal(oldVault.A.fenceWhy, '동작 자료 없음');
switches({});
console.log('PASS 낮은 난간 합성 시험 · W/대기/일반 벽 · 한 손/방향/착지 · 반대편 선택/화분/바닥 없음/자료 없음 · 비교 스위치');
