// 손 미리 보내 보기(dryReach, p3d-0.15.9)의 예측과 실제를 표본마다 맞댄다. **스크립트 입력이다(사람 손 아님).**
// 상태·표본 = limb_twist와 같다(코스의 시작 두 홀드 + 다음 홀드 DEPTH개를 잡은 자세에서 둘레 1.15m 안의 모든 홀드 × 두 손). 표본마다: ① 미리 돌려 본다(상태가 바뀌지 않았는지도 본다) ② 바로 이어서 실제로 눌러 보낸다(2초).
//   실제는 손 미리 보내 보기를 끈 채의 눌러 보내기다(손이 떠나야 예측과 견줄 수 있다). 예측 = grab(닿음) · reject(닿지 못함 → 켜면 손을 떼지 않는다) · unsure(모름 → 전처럼 보낸다)
// 사용: [MODE=clip] COURSES=green,pink [DEPTH=2] [EASY=1] [OUT=파일.jsonl] node test/dry_check.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter } = await imp('rig.js'), { makeGym } = await imp('world.js'), { makeSim } = await imp('sim.js'), { dryReach } = await imp('climb.js'), THREE = await import('three');
const E = process.env, CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter(), world = makeGym(), EASY = E.EASY === '1', DEPTH = +(E.DEPTH || 2), R = 1.15;
console.log(provLine(prov()), `· 쉬운 조작 ${EASY ? '켬' : '끔'} · 깊이 ${DEPTH}`);
const front = (b, n) => { const c = b.min.clone().add(b.max).multiplyScalar(0.5), half = Math.abs(n.x) * (b.max.x - b.min.x) / 2 + Math.abs(n.z) * (b.max.z - b.min.z) / 2; return c.addScaledVector(n, half).setY(b.max.y); };
function state(C, d) { const sim = makeSim(rig, world, CLIPS), n = new THREE.Vector3(...C.frame.n), holds = world.boxes.filter(b => b.course === C.id && b.role !== 'foot').sort((a, b) => a.seq - b.seq);
  sim.reset({ pos: C.startPos, yaw: C.startYaw }); Object.assign(sim.opt, { posture: 'fb', grabAssist: true, poseAssist: true, easy: EASY, press: true, footAssist: true, wallRest: false, linkPose: true, planReach: true, autoGuard: true, handDry: false }); if (!globalThis.__optLine) console.log(globalThis.__optLine = provOptLine(sim));
  let look = null; const step = (k, cmd = []) => { for (let i = 0; i < k; i++) sim.step({ mx: 0, mz: 0, cxSign: 1, ...(look ? { look } : {}), cmd: i ? [] : cmd }); }, setLook = p => { look = p.toArray(); };
  step(12); for (let j = 0; j < 2 + d; j++) { if (j >= holds.length) return null; const p = front(holds[j], n), i = j % 2; setLook(p); if (j >= 2) step(30); step(j < 2 ? 90 : 150, [{ type: 'hand', i, p: p.toArray() }]); const h = sim.climb.hands[i]; if (!(h.st === 'hold' && h.edge && h.edge.box === holds[j])) return null; }
  step(60); return { sim, step, setLook, n }; }
const rows = [], out = E.OUT ? fs.createWriteStream(E.OUT) : null; let ms = 0, mx = 0, impure = 0;
for (const id of (E.COURSES || 'green').split(',')) { const C = world.courses.find(c => c.id === id);
  for (let d = 0; d <= DEPTH; d++) { const S0 = state(C, d); if (!S0) break; const chest = S0.sim.body.pos.clone().add(new THREE.Vector3(0, 1.3, 0));
    const cand = world.boxes.filter(b => !b.stair && !b.hidden && b.kind !== 'floor' && b.kind !== 'wall' && b.max.y - b.min.y < 0.3 && front(b, S0.n).distanceTo(chest) < R);
    for (const b of cand) for (const i of [0, 1]) { const S = state(C, d), sim = S.sim, K = sim.climb, H = K.hands[i], p = front(b, S.n); if (H.st === 'hold' && H.edge && H.edge.box === b) continue; S.setLook(p); S.step(30);
      const sig = () => JSON.stringify([Array.from(K.fb.xs), sim.body.pos.toArray(), K.log.length, K.hands.map(h => [h.st, h.w.toArray(), h.grip.toArray(), h.why]), Object.entries(sim.poleS || {}).map(([k, v]) => [k, v && v.toArray ? v.toArray() : v])]);
      const s0 = sig(), t0 = performance.now(), pr = dryReach(sim, i, p), dt = performance.now() - t0, pure = sig() === s0; if (!pr) continue; ms += dt; mx = Math.max(mx, dt); if (!pure) impure++;
      const log0 = K.log.length, w0 = H.w.clone(); let left = false, blk = 0, first = -1;
      for (let k = 0; k < 240; k++) { S.step(1, k ? [] : [{ type: 'hand', i, p: p.toArray() }]); if (H.st === 'reach') { left = true; if ((H.armBlock || (H.blockT || 0) > 0) && H.w.distanceTo(w0) > 0.10) blk++; } if (first < 0 && H.st === 'hold' && H.edge && H.edge.box === b) first = k; }
      const got = H.st === 'hold' && !!H.edge && H.edge.box === b, evs = K.log.slice(log0).filter(e => e.limb === 'hand' && e.i === i), rej = evs.find(e => e.type === 'reject'), asst = evs.some(e => e.type === 'assist' || e.type === 'auto');
      const row = { course: id, d, box: b.name, i, pred: pr.end, pwhy: (pr.why || '').replace(/\(.*\)/, ''), pkind: pr.kind, psteps: pr.steps, pblk: pr.blk, ms: +dt.toFixed(1), left, got, first, blk, why: rej ? rej.why.replace(/\(.*\)/, '') : '', asst, pure };
      rows.push(row); if (out) out.write(JSON.stringify(row) + '\n'); } } }
if (out) out.end();
const tab = {}; for (const r of rows) { const a = !r.left ? '떠나지 않음' : r.got ? (r.blk >= 6 ? '닿음(막힘 거침)' : '닿음') : '못 닿음', k = `예측 ${r.pred.padEnd(6)} | 실제 ${a}`; tab[k] = (tab[k] || 0) + 1; }
for (const k of Object.keys(tab).sort()) console.log(String(tab[k]).padStart(4), k);
console.log(`표본 ${rows.length} · 미리 돌려 보기 평균 ${(ms / rows.length).toFixed(1)}ms · 최대 ${mx.toFixed(1)}ms · 상태가 바뀐 것 ${impure}`);
