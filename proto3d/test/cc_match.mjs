// p3d-0.18.4 손발 고르기(ccPick)의 같은 홀드 맞잡기(명령 수준 — 스크립트 입력, 사람 손 아님).
//   사용자 기록 p3d-0.18.3: 아치 받침(폭 21.6cm)에 오른손을 둔 채 왼손을 누르면 "다른 손과 너무 붙음"(58번). OLDCCMATCH = 전처럼.
//   붙기 → 한 손을 잡을 곳 E(길이 ≥ MINL) 위 STEP 간격 자리(지금 손 가운데에서 RAD 안)로 → 다른 손을 E 위 그 손 자리 옆(±DX)에 누름. 결과·두 손목 사이·두 손이 놓인 순서(왼손이 왼쪽인가)를 적는다.
// 사용: [OLDCCMATCH=1] [MINL=0.15] [DX=0.03] [NMAX=12] [STEP=0.3] [RAD=0.9] node test/cc_match.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const THREE = await import('three'); const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld } = await imp('alley.js'), { ccInfo } = await imp('clipclimb.js'), { gripEdges } = await imp('climb.js');
for (const [k, v] of Object.entries(process.env)) if (/^(OLD|CC)[A-Z0-9_]*$/.test(k)) globalThis[k] = isNaN(+v) ? v : +v;
const E = process.env, DIR = path.join(HERE, '../docs/골목_p3d-0.17.38'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const ACTSF = path.resolve(E.ACTSF || path.join(HERE, '../assets_local/uta/acts_merged.json')); if (!fs.existsSync(ACTSF)) { console.log('받은 동작 자료 없음:', ACTSF); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(ACTSF, 'utf8')), CLF = [path.join(HERE, '../assets_local/uta/clips_uta.json'), path.join(HERE, '../assets_local/clips.json')].find(f => fs.existsSync(f)), CLIPS = CLF ? JSON.parse(fs.readFileSync(CLF, 'utf8')) : null;
const MAP = rd('alley-map.json'), COLL = rd('alley-collision.json'), V = (x, y, z) => new THREE.Vector3(x, y, z), MINL = +(E.MINL || 0.15), DX = +(E.DX || 0.03), NMAX = +(E.NMAX || 12), STEP = +(E.STEP || 0.3), RAD = +(E.RAD || 0.9);
console.log(`[실제 설정] cc · ccpick · OLDCCMATCH ${globalThis.OLDCCMATCH ? 1 : 0} · MINL ${MINL} · DX ${DX}`);
function fresh() { const world = makeAlleyWorld({ map: MAP, coll: COLL }, { gripAll: true }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
  Object.assign(sim.opt, { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb' }); sim.reset({ pos: [-1.85, 0, 0.75], yaw: Math.PI }); const K = sim.climb, evs = [];
  const mode = () => (K.act ? (K.act.kind === 'cc' ? K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground');
  const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { sim.step({ mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd: i === 0 && inp.cmd ? inp.cmd : [] }); for (const e of K.events) if (e.type === 'cc') evs.push(e.why); } };
  // p3d-0.18.5: 땅에서 걸어 붙기는 손발 고르기에서 빠졌다 — 이 시험의 출발은 옛 걸어 붙기 그대로(0.18.4와 같은 상태에서 잼)
  const WE0 = globalThis.OLDCCWENTER; globalThis.OLDCCWENTER = 1; let t = 0; while (!K.on && t < 360) { run(1, { mz: -1 }); t++; } globalThis.OLDCCWENTER = WE0; run(240); let w = 0; while (mode() !== 'idle' && w < 720) { run(1); w++; }
  const send = (i, p) => { const m0 = evs.length; run(1, { cmd: [{ type: 'hand', i, p: p.toArray() }] }); let w2 = 0; while (mode() !== 'idle' && w2 < 720) { run(1); w2++; } run(20); return evs.slice(m0).join(' / '); };
  return { sim, K, world, mode, send }; }
const f0 = fresh(); if (!f0.K.act || f0.K.act.kind !== 'cc') { console.log('붙지 못함'); process.exit(1); }
const n0 = f0.K.act.n, r0 = n0.clone().negate().cross(V(0, 1, 0)), hw0 = ccInfo(f0.K).hw.map(a => V(...a)), mid0 = hw0[0].clone().add(hw0[1]).multiplyScalar(0.5);
const EDG = gripEdges(f0.world).filter(e => e.n.dot(n0) > 0.7 && e.a.distanceTo(e.b) >= MINL).map(e => ({ e, m: e.a.clone().add(e.b).multiplyScalar(0.5) })).filter(x => x.m.distanceTo(mid0) < RAD + 1).sort((a, b) => a.m.distanceTo(mid0) - b.m.distanceTo(mid0)).slice(0, NMAX);
let ok = 0, near = 0, tot = 0;
const SPOTS = []; for (const { e } of EDG) { const L = e.a.distanceTo(e.b); for (let s = 0.1; s <= L - 0.1 + 1e-6; s += STEP) SPOTS.push({ e, m: e.a.clone().lerp(e.b, s / L) }); }
for (const { e, m } of SPOTS.filter(x => x.m.distanceTo(mid0) < RAD)) for (const first of [1, 0]) { const F = fresh(), o = 1 - first, a = F.send(first, m), c1 = ccInfo(F.K); if (!/옮김 끝/.test(a)) { console.log(`  ${e.box.name || '?'} 길이 ${(e.a.distanceTo(e.b) * 100).toFixed(0)}cm · ${first ? '오른손' : '왼손'} 먼저 못 옮김: ${a}`); continue; }
  const h1 = V(...c1.hw[first]), u = e.b.clone().sub(e.a).normalize(), side = (o ? 1 : -1) * Math.sign(u.dot(r0) || 1), tgt = h1.clone().addScaledVector(u, side * DX), b = F.send(o, tgt), c2 = ccInfo(F.K), hw = c2.hw.map(q => V(...q)), d = hw[0].distanceTo(hw[1]), lr = hw[1].dot(r0) > hw[0].dot(r0);
  tot++; const moved = /옮김 끝/.test(b); if (moved) ok++; if (/너무 붙음/.test(b)) near++;
  console.log(`  ${e.box.name || '?'} 길이 ${(e.a.distanceTo(e.b) * 100).toFixed(0)}cm · ${first ? '오른손' : '왼손'} 먼저 → ${o ? '오른손' : '왼손'}: ${moved ? '옮김' : b} · 두 손목 사이 ${(d * 100).toFixed(1)}cm · 왼손이 왼쪽 ${lr ? '예' : '아니오'}`); }
console.log(`맞잡기 시도 ${tot} · 옮김 ${ok} · "너무 붙음" ${near}`);
