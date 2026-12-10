// p3d-0.22.9 계산 상태 저장·되돌리기 시험(스크립트 입력 — 사람 손 아님): 부두 한 판 입력 기록을 끝까지 돌리며 걸음마다 상태를 적고,
//   중간 여러 걸음에서 저장(되돌린 바로 뒤 상태 · 뼈 자리도 같아야 함) → 끝까지 돌린 뒤 되돌려 같은 입력을 다시 돌려 걸음마다 같은지 본다(몸·속도·손발·상태·뼈 자세 — 비트 단위).
// 사용: REC=기록.json(m2_quay_run REC=로 만듦) [EVERY=1500] node test/snap_check.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld } = await imp('alley.js'), { worldPos } = await imp('ik.js');
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json')) || !E.REC) { console.log('받은 동작 자료 또는 REC 없음'); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const DIR = path.join(HERE, '../docs/부두사무동_R7'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const world = makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json'), trav: rd('traversal.json') }, { gripAll: true }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
const R = JSON.parse(fs.readFileSync(E.REC, 'utf8')).segs[0], IN = []; for (const [n, js] of R.inputs) for (let i = 0; i < n; i++) IN.push(JSON.parse(js));
sim.reset(R.reset); Object.assign(sim.opt, R.opt);
const tr = () => { const K = sim.climb, b = sim.body, a = K.act; return JSON.stringify([b.pos, b.vel, b.yaw, !!b.onGround, a ? [a.kind, a.mode, a.hw, a.fb, a.f] : null, K.hands.map(h => [h.st, h.w]), K.feet.map(f => [f.st, f.a]), ['hips', 'hand.L', 'foot.R', 'head'].map(k => worldPos(rig.bones[k]))]); };
const EV = +(E.EVERY || 1500), saves = [], ref = []; const t0 = Date.now(); let tSave = 0;
for (let i = 0; i < IN.length; i++) { if (i && i % EV === 0) { const ts = performance.now(); saves.push([i, sim.save()]); tSave += performance.now() - ts; } sim.step(IN[i]); ref.push(tr()); }
console.log(`기록 ${IN.length}걸음 · 끝 몸 ${sim.body.pos.toArray().map(v => v.toFixed(2))} · 저장 ${saves.length}번(평균 ${(tSave / saves.length).toFixed(1)}ms)`);
let bad = 0, tLoad = 0;
for (const [i0, s] of saves.reverse()) { const tl = performance.now(); sim.load(s); tLoad += performance.now() - tl; let first = -1; if (tr() !== ref[i0 - 1]) { bad++; console.log(`  ✗ ${i0}걸음: 되돌린 바로 뒤 상태(뼈 자리 포함)가 저장 때와 다름`); }
  for (let i = i0; i < IN.length; i++) { sim.step(IN[i]); if (first < 0 && tr() !== ref[i]) first = i; }
  if (first >= 0) { bad++; console.log(`  ✗ ${i0}걸음에서 되돌림 → ${first}걸음부터 다름 (${(first - i0)}걸음 뒤)`); } }
console.log(`되돌려 다시 돌림: ${saves.length - bad}/${saves.length} 끝까지 같음 · 되돌리기 평균 ${(tLoad / saves.length).toFixed(1)}ms · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
process.exit(bad ? 1 : 0);
