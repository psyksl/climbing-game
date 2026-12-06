// p3d-0.18.7 난간 넘기(tryFence · 옵션 ccFence · OLDCCFENCE)를 플레이 기록의 매달린 자리에서 잰다 — 기록을 node에서 T초까지 다시 튼 뒤(브라우저 재현이 아님) W를 HOLD초 누른다(대조: KEY=0 = 아무 키 없음).
//   0.1초마다 모드·골반·두 발목, 뼈(다리·팔·몸통 선분 위 점, 반지름 4cm)가 지형에 2cm 넘게 든 걸음 수, 골반의 가장 빠른 빠르기(m/s), 끝 상태(벽/땅 · 몸 높이 − 너머 바닥).
//   사용: REC=기록.json [T=초(기본 120)] [HOLD=초(기본 4)] [KEY=0] [SW=OLD…] [EVERY=0.1] node test/cc_fence.mjs
//   (받은 동작 자료 = assets_local/uta/acts_merged.json — 저장소 밖)
//
//
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
for (const s of (E.SW || '').split(',').filter(Boolean)) { const [k, v] = s.split('='); globalThis[k] = v === undefined ? true : +v; }
const THREE = await import('three'); const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld } = await imp('alley.js');
const DIR = path.join(HERE, '../docs/골목_p3d-0.17.38'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const ACTSF = path.resolve(E.ACTSF || path.join(HERE, '../assets_local/uta/acts_merged.json')); if (!fs.existsSync(ACTSF)) { console.log('받은 동작 자료 없음:', ACTSF); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(ACTSF, 'utf8')), CLF = [path.join(HERE, '../assets_local/uta/clips_uta.json'), path.join(HERE, '../assets_local/clips.json')].find(f => fs.existsSync(f)), CLIPS = CLF ? JSON.parse(fs.readFileSync(CLF, 'utf8')) : null;
const R = JSON.parse(fs.readFileSync(E.REC, 'utf8')), G = R.segs[E.SEG !== undefined ? +E.SEG : R.segs.length - 1];
const q = new URLSearchParams(R.search || ''), gripAll = q.get('alleygrip') === 'all' || q.get('cc') === '1' || !!(G.opt && G.opt.clipClimb);
const world = makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json') }, { gripAll }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
Object.assign(sim.opt, G.opt || {}); sim.reset(G.reset || { pos: [0, 0, 4], yaw: 0 }); if (sim.setMode) sim.setMode(G.mode || 'clip');
const inputs = []; for (const [n, js] of G.inputs) { const x = JSON.parse(js); for (let i = 0; i < n; i++) inputs.push(x); }
const optEv = new Map((G.optEv || []).map(e => [e.k, e.opt])), T0 = +(E.FROM || 0) * 120, T1 = E.TO !== undefined ? +E.TO * 120 : inputs.length;

const T = Math.round(+(E.T || 120) * 120), HOLD = Math.round(+(E.HOLD || 4) * 120), KEY = E.KEY !== '0', EV = Math.max(1, Math.round(+(E.EVERY || 0.1) * 120));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), B = rig.bones, wp = n => B[n].getWorldPosition(V()), K = sim.climb;
const mode = () => K.act ? (K.act.kind === 'cc' ? K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground', f2 = v => v.toArray().map(x => x.toFixed(2)).join(',');
const boxDepth = (p, r, b) => { const dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x), dy = Math.max(b.min.y - p.y, 0, p.y - b.max.y), dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z), d = Math.hypot(dx, dy, dz); if (d > 0) return r - d; return r + Math.min(p.x - b.min.x, b.max.x - p.x, p.y - b.min.y, b.max.y - p.y, p.z - b.min.z, b.max.z - p.z); };
const SEG = [['upLeg.L', 'leg.L'], ['leg.L', 'foot.L'], ['upLeg.R', 'leg.R'], ['leg.R', 'foot.R'], ['upperArm.L', 'foreArm.L'], ['foreArm.L', 'hand.L'], ['upperArm.R', 'foreArm.R'], ['foreArm.R', 'hand.R'], ['hips', 'spine2']].filter(([a, b]) => B[a] && B[b]);
for (let k = 0; k < Math.min(inputs.length, T); k++) { if (optEv.has(k)) Object.assign(sim.opt, optEv.get(k)); sim.step(inputs[k]);
  if (E.SCAN && k % 120 === 0) { const A = K.act; console.log(`  [훑기] ${(k / 120).toFixed(0)}초 ${mode()} 골반 ${f2(wp('hips'))} 손 ${A && A.g ? A.g.map(g => g ? (g.edge && g.edge.box && g.edge.box.name || '-') + '@' + g.p.y.toFixed(2) : '-').join(' ') : '-'}`); } }
const last = { ...inputs[Math.min(inputs.length, T) - 1], reach: [false, false], pickI: null, jump: false, crouch: false };
console.log(`[cc_fence] 기록 ${path.basename(E.REC)} (${R.version}) · node 재생 ${(T / 120).toFixed(1)}초까지 · ${KEY ? 'W ' + (HOLD / 120) + '초' : '키 없음(대조)'} · 스위치 ${E.SW || '-'}`);
const A0 = K.act; console.log(`  시작: ${mode()} · 골반 ${f2(wp('hips'))} · 손 ${A0 && A0.g ? A0.g.map(g => g ? f2(g.p) + '(' + (g.edge && g.edge.box && g.edge.box.name || '-') + ')' : '-').join(' ') : '-'}`);
let pen = 0, penMax = 0, penAt = '', vMax = 0, vAt = '', prev = wp('hips'), fenceK = -1;
for (let i = 0; i < HOLD + 240; i++) { const k = T + i, inp = { ...last, cy: KEY && i < HOLD ? 1 : 0, mz: 0, mx: 0 };
  sim.step(inp); for (const e of K.events) if (e.type === 'cc' || e.type === 'exit' || e.type === 'reject') console.log(`  ${(i / 120).toFixed(2)} [${e.type}] ${e.why || ''}`);
  if (fenceK < 0 && K.act && K.act.mode === 'fence') fenceK = i;
  const h = wp('hips'), v = h.distanceTo(prev) * 120; prev = h; if (i > 0 && v > vMax) { vMax = v; vAt = `${(i / 120).toFixed(2)} ${mode()}`; }
  let m = 0, at = ''; for (const [a, b2] of SEG) { const pa = wp(a), pb = wp(b2); for (let j = 1; j <= 5; j++) { const p = pa.clone().lerp(pb, j / 5); for (const bx of world.boxes) { if (bx.kind === 'floor') continue; const d = boxDepth(p, 0.04, bx); if (d > m) { m = d; at = `${b2}·${bx.name || '-'}`; } } } }
  if (m > 0.02) pen++; if (m > penMax) { penMax = m; penAt = `${at} ${(i / 120).toFixed(2)} ${mode()}`; }
  if (i % EV === 0) console.log(`  ${(i / 120).toFixed(2)} ${mode()}${K.act && K.act.f !== undefined ? ' f' + K.act.f.toFixed(1) : ''} 골반 ${f2(h)} 발목 ${f2(wp('foot.L'))} ${f2(wp('foot.R'))} 든 ${(m * 100).toFixed(1)}cm ${at}`); }
console.log(`  뼈가 지형에 2cm 넘게 든 걸음 ${pen} · 최대 ${(penMax * 100).toFixed(1)}cm ${penAt} · 골반 가장 빠름 ${vMax.toFixed(2)}m/s ${vAt}`);
console.log(`  넘기 시작 ${fenceK < 0 ? '없음' : (fenceK / 120).toFixed(2) + '초'} · 끝: ${mode()} · 몸 ${f2(sim.body.pos)}${K.act && K.act.fenceWhy ? ' · 못 넘은 까닭 ' + K.act.fenceWhy : ''}`);
