// ACTSF=/.../gallery.json CLIPS=/.../clips.json [OUT=결과.json] node test/body_sequence.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Vector3 } from 'three';
import { buildCharacter } from '../src/rig.js';
import { makeSim } from '../src/sim.js';
import { buildHuman, makeRetarget } from '../src/human.js';
import { makeAlleyWorld } from '../src/alley.js';
import { makeGymData, groundWalk } from '../src/world.js';
import { bodyStart, bodyOptions, bodyWallData, bodyInputs, prepareBodyTerrace } from './body_sequence_scene.mjs';
const actsFile = process.env.ACTSF, clipsFile = process.env.CLIPS;
if (!actsFile || !fs.existsSync(actsFile) || !clipsFile || !fs.existsSync(clipsFile)) throw new Error('ACTSF와 CLIPS를 실제 외부 동작 자료로 지정해야 한다');
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const acts = read(actsFile), clips = read(clipsFile);
const experimental = process.env.ARM_EXPERIMENT === '1';
globalThis.POSE_ARM_EXPERIMENT = experimental;
const doc = new URL('../docs/골목_p3d-0.17.38/', import.meta.url);
const alley = { map: read(new URL('alley-map.json', doc)), coll: read(new URL('alley-collision.json', doc)) };
function run(name, old = false, drawEvery = 1, checkReset = false) {
  globalThis.OLDFLOORREST = old; globalThis.OLDGROUNDHAND = old;
  const top = name === 'terrace', tilt = name === 'slab' ? -12 : name === 'overhang' ? 12 : 0;
  const world = ['alley', 'terrace'].includes(name) ? makeAlleyWorld(alley, { gripAll: true }) : makeGymData(bodyWallData(tilt));
  const rig = buildCharacter(), sim = makeSim(rig, world, clips, acts); sim.noStat = true;
  sim.reset(bodyStart); Object.assign(sim.opt, bodyOptions);
  if (top) prepareBodyTerrace(sim);
  const H = buildHuman(), render = makeRetarget(rig, H), stop = render.bind(sim);
  const frames = [], phase = {}, max = { elbow: 0, wristGap: 0, diagnosticError: 0, floorPenetration: 0, escapes: 0, invalidFinal: 0 };
  let prior = null, planted = false, moved = false, attached = false;
  const inputs = top ? Array.from({ length: 420 }, (_, i) => ({ cy: i < 180 ? 1 : 0, mz: i >= 200 && i < 260 ? -1 : 0 })) : bodyInputs(tilt);
  const t0 = performance.now();
  for (const input of inputs) {
    sim.step(input);
    if (sim.tick % drawEvery === 0) { render.apply(sim.fing, sim.pron, sim.climb, sim.world, sim.gw); render.apply(sim.fing, sim.pron, sim.climb, sim.world, sim.gw); }
    const A = sim.climb.act, mode = A?.kind === 'cc' ? A.mode : A?.kind || 'ground'; phase[mode] = (phase[mode] || 0) + 1;
    const v = () => new Vector3(), elbows = ['l', 'r'].map(s => H.bones['lowerarm_' + s].getWorldPosition(v()));
    if (prior) { const speed = Math.max(...elbows.map((p, i) => p.distanceTo(prior[i]) * 120)); if (speed > max.elbow) { max.elbow = speed; max.elbowAt = [sim.tick, mode]; } } prior = elbows;
    for (const [i, side] of ['l', 'r'].entries()) {
      max.wristGap = Math.max(max.wristGap, H.bones['hand_' + side].getWorldPosition(v()).distanceTo(rig.bones['hand.' + (i ? 'R' : 'L')].getWorldPosition(v())));
      const actual = render.wristAngles(side), reported = render.info.hp?.[side]?.wa;
      if (actual && reported) max.diagnosticError = Math.max(max.diagnosticError, Math.abs(actual.flex - reported.flex), Math.abs(actual.dev - reported.dev));
      const result = render.info.arms?.[side];
      if (result?.escaped) max.escapes++;
      if (result && !result.valid) max.invalidFinal++;
      if (A?.kind === 'cc' && !A.fb[i]) {
        const toe = rig.bones['toe.' + (i ? 'R' : 'L')].getWorldPosition(v()), hip = rig.bones.hips.getWorldPosition(v());
        const floor = groundWalk(world, toe.x, toe.z, hip.y, 0, .025);
        if (floor.box) max.floorPenetration = Math.max(max.floorPenetration, floor.y - toe.y);
      }
    }
    if (!top && sim.tick === 326) attached = sim.climb.hands.every(h => h.st === 'hold');
    if (!top && sim.tick === 506) planted = !!A?.fb?.[0] && A.fb[0].y > .7;
    if (!top && sim.tick === 666) moved = !!A?.hw?.[1] && A.hw[1].x > -2.05;
    if (sim.tick % 60 === 0) frames.push(H.list.flatMap(b => b.getWorldPosition(v()).toArray()));
  }
  const ms = performance.now() - t0;
  const final = { on: sim.climb.on, ground: sim.body.onGround, pos: sim.body.pos.toArray(), feet: sim.climb.act?.fb?.map(p => !!p) };
  let resetDifference = null;
  if (checkReset) {
    const previous = H.list.flatMap(b => b.getWorldPosition(new Vector3()).toArray());
    sim.reset(bodyStart);
    for (const input of inputs) sim.step(input);
    const restarted = H.list.flatMap(b => b.getWorldPosition(new Vector3()).toArray());
    resetDifference = Math.max(...previous.map((x, i) => Math.abs(x - restarted[i])));
    assert.ok(resetDifference < 1e-7, '다시 시작한 뒤 이전 팔 보정이 남지 않음');
  }
  stop();
  return { resetDifference, name, old, ticks: sim.tick, ms, phase, max, attached, planted, moved, final, frames };
}
try {
  const results = [];
  for (const name of ['alley', 'slab', 'overhang', 'terrace']) {
    const before = run(name, true), after = run(name, false, 1, name === 'alley');
    assert.ok(after.max.wristGap < .001, `${name}: 화면 손목 접점`);
    assert.ok(after.max.diagnosticError < .001, `${name}: 최종 손목 진단`);
    assert.equal(after.max.invalidFinal, 0, `${name}: 최종 후보 조건`);
    if (name !== 'terrace') {
      assert.ok(after.attached && after.planted && after.moved, `${name}: 잡기/디딤/손 이동`);
      assert.deepEqual(after.final.feet, [false, false], `${name}: 양발 놓기`);
      assert.ok(after.max.floorPenetration < .002, `${name}: 빈발 바닥 여유`);
    } else {
      assert.ok(after.phase.top > 60 && after.final.ground && Math.abs(after.final.pos[1] - 3.5) < .01, '테라스 올라서기와 지상 복귀');
    }
    if (experimental) assert.ok(after.max.elbow <= before.max.elbow + .25, `${name}: 실험 팔 보정의 순간 이동 악화`);
    results.push({ before: { ...before, frames: undefined }, after: { ...after, frames: undefined } });
  }
  const dense = run('alley', false, 1), sparse = run('alley', false, 8);
  const cadenceDifference = Math.max(...dense.frames.flatMap((row, i) => row.map((p, j) => Math.abs(p - sparse.frames[i][j]))));
  assert.ok(cadenceDifference < 1e-7, '그리기 조회 빈도와 계산 결과 분리');
  console.log(JSON.stringify({ experimental, results, cadenceDifference, assets: Object.keys(acts.clips) }));
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify({ experimental, results, cadenceDifference, assets: Object.keys(acts.clips) }, null, 2));
} finally { delete globalThis.OLDFLOORREST; delete globalThis.OLDGROUNDHAND; delete globalThis.POSE_ARM_EXPERIMENT; }
