// p3d-0.18.3 손발 고르기(ccPick)에서 옮기는 도중에 다음 클릭을 넣었을 때(명령 수준 — 스크립트 입력, 사람 손 아님).
//   사용자 기록 p3d-0.18.2: 옮김이 끝난 바로 다음 걸음에 기다리던 클릭이 나가면 몸이 한 걸음 16 ~ 61cm 튀었다(OLDCCHS = 전처럼).
//   붙기 → 손을 번갈아 위·옆 잡을 곳으로, 앞 옮김이 시작되고 LEAD걸음 뒤에 다음 클릭(기다려 주는 시간 CMD_T 안) · 걸음마다 몸 자리(b.pos)와 그려진 골반의 한 걸음 옮김.
// 사용: [OLDCCHS=1] [LEAD=10] [N=12] node test/cc_queue.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const THREE = await import('three'); const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld } = await imp('alley.js'), { ccInfo } = await imp('clipclimb.js'), { gripEdges } = await imp('climb.js');
for (const [k, v] of Object.entries(process.env)) if (/^(OLD|CC)[A-Z0-9_]*$/.test(k)) globalThis[k] = isNaN(+v) ? v : +v;
const E = process.env, DIR = path.join(HERE, '../docs/골목_p3d-0.17.38'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const ACTSF = path.resolve(E.ACTSF || path.join(HERE, '../assets_local/uta/acts_merged.json')); if (!fs.existsSync(ACTSF)) { console.log('받은 동작 자료 없음:', ACTSF); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(ACTSF, 'utf8')), CLF = [path.join(HERE, '../assets_local/uta/clips_uta.json'), path.join(HERE, '../assets_local/clips.json')].find(f => fs.existsSync(f)), CLIPS = CLF ? JSON.parse(fs.readFileSync(CLF, 'utf8')) : null;
const world = makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json') }, { gripAll: true }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
Object.assign(sim.opt, { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb' });
console.log(`[실제 설정] ${JSON.stringify({ cc: sim.effect().cc, ccpick: sim.effect().ccpick })} · OLDCCHS ${globalThis.OLDCCHS ? 1 : 0} · LEAD ${E.LEAD || 10}`);
sim.reset({ pos: [-1.85, 0, 0.75], yaw: Math.PI });
const V = (x, y, z) => new THREE.Vector3(x, y, z), K = sim.climb, B = rig.bones, wp = n => B[n].getWorldPosition(V(0, 0, 0)), LEAD = +(E.LEAD || 10), N = +(E.N || 12);
const mode = () => (K.act ? (K.act.kind === 'cc' ? K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground');
let pb = null, ph = null, jb = { d: 0, at: '' }, jh = { d: 0, at: '' }, nb = 0; const evs = [];
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { sim.step({ mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd: i === 0 && inp.cmd ? inp.cmd : [] }); for (const e of K.events) if (e.type === 'cc') evs.push(`${(e.k / 120).toFixed(2)} ${e.why}`);
  const b = sim.body.pos.clone(), h = wp('hips'); if (K.act && K.act.kind === 'cc' && pb) { const d1 = b.distanceTo(pb), d2 = h.distanceTo(ph); if (d1 > 0.05) nb++; if (d1 > jb.d) jb = { d: d1, at: `${(sim.tick / 120).toFixed(2)} ${mode()}` }; if (d2 > jh.d) jh = { d: d2, at: `${(sim.tick / 120).toFixed(2)} ${mode()}` }; } pb = b; ph = h; } };
// p3d-0.18.5: 땅에서 걸어 붙기는 손발 고르기에서 빠졌다 — 이 시험의 출발은 옛 걸어 붙기 그대로(0.18.4와 같은 상태에서 잼)
const WE0 = globalThis.OLDCCWENTER; globalThis.OLDCCWENTER = 1; let t = 0; while (!K.on && t < 360) { run(1, { mz: -1 }); t++; } globalThis.OLDCCWENTER = WE0; run(240); let w = 0; while (mode() !== 'idle' && w < 720) { run(1); w++; }
if (!K.act || K.act.kind !== 'cc') { console.log('붙지 못함'); process.exit(1); }
const n = () => K.act.n, right = () => n().clone().negate().cross(V(0, 1, 0));
const pts = () => { const out = []; for (const e of gripEdges(world)) { if (e.n.dot(n()) < 0.7) continue; const ab = e.b.clone().sub(e.a), L = ab.length(); for (let s = 0.04; s < L - 0.03; s += 0.06) out.push(e.a.clone().addScaledVector(ab, s / L)); } return out; };
// 다음 클릭: 손 i를 지금 자리에서 0.15 ~ 0.6m · 다른 손과 순서를 지키는 잡을 곳 가운데 위·옆으로 가장 먼 것(못 옮김이면 다음 후보)
const pick = (i, k) => { const c = ccInfo(K), hw = c.hw.map(a => V(...a)), me = hw[i], o = hw[1 - i], r = right();
  const C = pts().filter(p => p.distanceTo(me) > 0.15 && p.distanceTo(me) < 0.6 && p.distanceTo(o) > 0.15 && (i ? p.dot(r) > o.dot(r) + 0.05 : p.dot(r) < o.dot(r) - 0.05)).sort((a, b) => (b.y - a.y) - (a.y - b.y) * 0);
  return C.length ? C[k % C.length] : null; };
let sent = 0, moves = 0;
for (let s = 0; s < N; s++) { const i = s % 2, p = pick(i, s); if (!p) continue;
  const m0 = evs.length; run(1, { cmd: [{ type: 'hand', i, p: p.toArray() }] }); sent++;
  if (mode() === 'move') { moves++; run(LEAD); const j = 1 - i, q = pick(j, s + 1); if (q) { run(1, { cmd: [{ type: 'hand', i: j, p: q.toArray() }] }); sent++; } }
  let w2 = 0; while (mode() !== 'idle' && w2 < 720) { run(1); w2++; } run(30); }
console.log(`보낸 클릭 ${sent} · 옮김 ${evs.filter(e => /옮김$/.test(e) && !/못/.test(e)).length} · 못 옮김 ${evs.filter(e => /못 옮김/.test(e)).length}`);
console.log(`몸 자리 한 걸음 최대 ${(jb.d * 100).toFixed(1)}cm (${jb.at}) · 5cm 넘은 걸음 ${nb} · 그린 골반 한 걸음 최대 ${(jh.d * 100).toFixed(1)}cm (${jh.at})`);
if (E.VERB) for (const e of evs) console.log('   ' + e);
