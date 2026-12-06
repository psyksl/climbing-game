// p3d-0.18.1 동작 중심 등반의 손발 고르기(옵션 ccPick — src/clipclimb.js)를 골목에서 명령 수준으로(스크립트 입력 — 사람 손 아님).
//   벽 쪽으로 걸어 붙기 → 봇: 낮은 손을 위·오른쪽의 잡을 곳으로(누른 자리 = 모서리 위 점) · 몸을 W로 올림 · 낮은 발을 골반 아래 벽면으로 · 꼭대기에서 W.
//   단계마다 손발 자리·까닭 · 몸통/손발이 지형에 든 깊이 · 걸음당 빠르기(m/s) · 발이 골반 위 · 끝에 테라스에 섰는가.
// 사용: [START=x,z] [MAXACT=40] [JIT=0.08(누른 자리를 흔듦 · 씨앗 SEED)] [VERB=1] node test/cc_pick.mjs   (받은 동작 자료 = assets_local/uta/acts_merged.json — 저장소 밖)
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const THREE = await import('three'); const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld, alleyLanded } = await imp('alley.js'), { ccInfo, PK } = await imp('clipclimb.js'), { gripEdges } = await imp('climb.js');
for (const [k, v] of Object.entries(process.env)) if (/^(OLD|CC)[A-Z0-9_]*$/.test(k)) globalThis[k] = isNaN(+v) ? v : +v;
const E = process.env; for (const [k, v] of Object.entries(E)) if (/^PK_/.test(k)) PK[k.slice(3)] = +v; // 실험값 바꿔 보기: PK_LEAN_IN=0.25
const DIR = path.join(HERE, '../docs/골목_p3d-0.17.38'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const ACTSF = path.resolve(E.ACTSF || path.join(HERE, '../assets_local/uta/acts_merged.json')); if (!fs.existsSync(ACTSF)) { console.log('받은 동작 자료 없음:', ACTSF); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(ACTSF, 'utf8')), CLF = [path.join(HERE, '../assets_local/uta/clips_uta.json'), path.join(HERE, '../assets_local/clips.json')].find(f => fs.existsSync(f)), CLIPS = CLF ? JSON.parse(fs.readFileSync(CLF, 'utf8')) : null;
const world = makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json') }, { gripAll: true }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
// JOINT=1 = 관절 범위 검사(test/joint_mon.mjs — 걸음마다 팔·다리가 anat.js 범위를 넘었는지)
if (process.env.JOINT) (await import('./joint_mon.mjs')).attachJoint(sim, rig, { mode: () => { const K = sim.climb; return (globalThis.__ccSweep ? 'sweep·' : '') + (K.act ? (K.act.kind === 'cc' ? 'cc·' + K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground'); } });
Object.assign(sim.opt, { clipClimb: E.PICK !== '0', ccPick: E.PICK !== '0', topUta: true, topClip: true, posture: 'fb' });
console.log(`[실제 설정] ${JSON.stringify(sim.effect ? { cc: sim.effect().cc, ccpick: sim.effect().ccpick } : {})} · 시작 ${E.START || '-1.85,0.75'} · 흔듦 ${E.JIT || 0} 씨앗 ${E.SEED || 1}`);
const [sx, sz] = (E.START || '-1.85,0.75').split(',').map(Number); sim.reset({ pos: [sx, 0, sz], yaw: Math.PI });
const V = (x, y, z) => new THREE.Vector3(x, y, z), K = sim.climb, f2 = v => v.toFixed(2), B = rig.bones, wp = n => B[n].getWorldPosition(V(0, 0, 0));
let seed = +(E.SEED || 1); const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, JIT = +(E.JIT || 0);
const jit = p => JIT ? p.clone().add(V((rnd() * 2 - 1) * JIT, (rnd() * 2 - 1) * JIT, 0)) : p;
const seen = []; const drain = () => { for (const e of K.events) if (e.type === 'cc' || e.type === 'mantle' || e.type === 'exit') seen.push(`${(e.k / 120).toFixed(2)} [${e.type}] ${e.why}${e.clip ? ' · ' + e.clip : ''}${e.D ? ' · D ' + e.D.join(',') : ''}`); };
const boxDepth = (p, r, b) => { const dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x), dy = Math.max(b.min.y - p.y, 0, p.y - b.max.y), dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z), d = Math.hypot(dx, dy, dz); if (d > 0) return r - d; return r + Math.min(p.x - b.min.x, b.max.x - p.x, p.y - b.min.y, b.max.y - p.y, p.z - b.min.z, b.max.z - p.z); };
const mode = () => (K.act ? (K.act.kind === 'cc' ? K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground');
const TR = E.TRACE ? E.TRACE.split(',').map(Number) : null;
let pen = { d: 0, at: '' }, limb = { d: 0, n: 0, at: '' }, footHi = { n: 0, d: -9 }; const limbBy = {}, VB = ['hips', 'hand.L', 'hand.R', 'foot.L', 'foot.R']; let vPrev = null; const vMax = {};
const LB = ['foot.L', 'foot.R', 'toe.L', 'toe.R', 'leg.L', 'leg.R', 'hand.L', 'hand.R'];
const tick = () => { if (!K.act) { vPrev = null; return; } const cc = K.act.kind === 'cc';
  for (const [n, r] of [['hips', 0.10], ['chest', 0.11], ['head', 0.09]]) { const p = wp(n); for (const b of world.boxes) { if (b.kind === 'floor') continue; const d = boxDepth(p, r, b); if (d > pen.d) pen = { d, at: `${n}·${b.name}·${(sim.tick / 120).toFixed(2)}·${mode()}` }; } }
  let m = 0, at = ''; for (const n of LB) { const p = wp(n); for (const b of world.boxes) { if (b.kind === 'floor') continue; const d = boxDepth(p, 0.03, b); if (d > m) { m = d; at = `${n}·${b.name}`; } } }
  if (m > 0.02) { limb.n++; const kk = `${at.split('·')[0]}·${mode()}`; limbBy[kk] = (limbBy[kk] || 0) + 1; } if (m > limb.d) limb = { d: m, n: limb.n, at: `${at}·${(sim.tick / 120).toFixed(2)}·${mode()}` };
  if (cc) { const d = Math.max(wp('foot.L').y, wp('foot.R').y) - wp('hips').y; if (d > -0.05) footHi.n++; if (d > footHi.d) footHi.d = d; }
  const cur = VB.map(n => wp(n)); if (vPrev) VB.forEach((n, i) => { const v = cur[i].distanceTo(vPrev[i]) * 120, key = n + (cc ? '' : '(올라서기)'); if (!vMax[key] || v > vMax[key].v) vMax[key] = { v, at: `${mode()}·${(sim.tick / 120).toFixed(2)}` }; }); vPrev = cur;
  if (TR && sim.tick / 120 >= TR[0] && sim.tick / 120 <= TR[1]) { const a = K.act; console.log(`  t ${(sim.tick / 120).toFixed(3)} ${mode()} w ${a.w != null ? a.w.toFixed(2) : '-'} · 골반 ${cur[0].toArray().map(f2).join(',')} · 왼발 ${cur[3].toArray().map(f2).join(',')} · 오른발 ${cur[4].toArray().map(f2).join(',')}${a.cmd ? ' · cmd' : ''}${a.blockT ? ' · 막힘 ' + a.blockT.toFixed(2) : ''}`); } };
const inputs = [], opt0 = { ...sim.opt }; // RECIN=파일: play_replay가 읽는 꼴로 입력을 남긴다(영상용 — node와 브라우저는 마지막 자리가 다를 수 있다)
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { const cmd = inp.cmd && i === 0 ? inp.cmd : [], x = { mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd }; inputs.push(x); sim.step(x); drain(); tick(); } };
const settle = () => { let w = 0; while (mode() !== 'idle' && mode() !== 'ground' && w < 720) { run(1); w++; } run(6); };
// 붙기
// p3d-0.18.5: 땅에서 걸어 붙기는 손발 고르기에서 빠졌다 — 이 시험의 출발은 옛 걸어 붙기 그대로(0.18.4와 같은 상태에서 잼)
const WE0 = globalThis.OLDCCWENTER; globalThis.OLDCCWENTER = 1; let t = 0; while (!K.on && t < 360) { run(1, { mz: -1 }); t++; } globalThis.OLDCCWENTER = WE0; run(Math.round(120 * 1.6)); settle();
console.log(`붙기: ${K.on ? (t / 120).toFixed(2) + '초' : '못 붙음'} · ${mode()}`);
if (!K.act || K.act.kind !== 'cc') process.exit(1);
const A = () => K.act, n = () => A().n, right = () => n().clone().negate().cross(V(0, 1, 0));
const rep = tag => { const c = ccInfo(K); console.log(`${tag.padEnd(14)} ${mode().padEnd(6)} 손 ${c ? c.hw.map(p => p.map(f2).join(',')).join(' | ') : '-'} · 발 ${c ? c.fb.map(p => (p ? p.map(f2).join(',') : '뜸')).join(' | ') : '-'} · 골반 ${f2(wp('hips').y)}`); };
const last = n0 => seen.slice(n0);
const cmd = (type, i, p) => { const n0 = seen.length; run(1, { cmd: [{ type, i, p: p.toArray() }] }); settle(); const L = last(n0); if (E.VERB) for (const l of L) console.log('     ' + l); return { ok: L.some(l => /옮김 끝/.test(l)), why: (L.find(l => /못 옮김/.test(l)) || '').replace(/.*못 옮김: /, '') }; };
const holdKey = (k, sec) => { const n0 = seen.length; for (let i = 0; i < Math.round(sec * 120) && mode() !== 'ground'; i++) { run(1, k); if (K.act && K.act.kind !== 'cc') { for (let j = 0; j < 600 && mode() !== 'ground'; j++) run(1, k); break; } } settle(); if (E.VERB) for (const l of last(n0)) console.log('     ' + l); };
// 잡을 곳 후보: 손 모서리 위의 점(벽 바깥이 n 쪽) — 낮은 손을 다른 손보다 높이, 높이 + 오른쪽으로 점수
const edgePts = () => { const out = []; for (const e of gripEdges(world)) { if (e.n.dot(n()) < 0.7) continue; const ab = e.b.clone().sub(e.a), L = ab.length(); for (let s = 0.04; s < L - 0.03; s += 0.06) out.push(e.a.clone().addScaledVector(ab, s / L)); } return out; };
const stats = { hand: 0, foot: 0, why: {} }; let acts = 0; const MAXACT = +(E.MAXACT || 40);
const tryHand = () => { const c = ccInfo(K), hw = c.hw.map(a => V(...a)), r = right(), hip = wp('hips'), dy = hw[0].y - hw[1].y, order = Math.abs(dy) < 0.05 ? [1, 0] : dy < 0 ? [0, 1] : [1, 0];
  for (const i of order) { const o = hw[1 - i], me = hw[i];
    // 손 순서를 지킴(왼손은 오른손 왼쪽) · 지금 손에서 0.75m 안 · 높은 손은 다른 손보다 0.9m 위까지 · 점수 = 높이 + 오른쪽
    const C = edgePts().filter(p => p.distanceTo(me) > 0.08 && p.distanceTo(me) < 0.9 && p.y > me.y - 0.05 && p.y < o.y + 0.9 && (i ? p.dot(r) > o.dot(r) + 0.1 : p.dot(r) < o.dot(r) - 0.1) && p.distanceTo(o) > 0.12)
      .map(p => ({ p, s: p.y + 0.7 * p.clone().sub(hip).dot(r) })).filter(q => q.s > me.y + 0.7 * me.clone().sub(hip).dot(r) + 0.05).sort((a, b) => b.s - a.s);
    for (const { p } of C.slice(0, 6)) { const res = cmd('hand', i, jit(p)); acts++; if (res.ok) { stats.hand++; rep(`${i ? '오른' : '왼'}손`); return true; } stats.why[res.why] = (stats.why[res.why] || 0) + 1; lastWhy = res.why;
      if (/옮기면 닿아요/.test(res.why)) { const up = /위로/.test(res.why) ? { cy: 1 } : /아래로/.test(res.why) ? { cy: -1 } : /오른쪽/.test(res.why) ? { cx: 1 } : { cx: -1 }; holdKey(up, 0.6); const r2 = cmd('hand', i, jit(p)); acts++; if (r2.ok) { stats.hand++; rep(`${i ? '오른' : '왼'}손(몸 옮긴 뒤)`); return true; } } } }
  return false; };
let lastWhy = '';
const tryFoot = (hi = false) => { const c = ccInfo(K), fb = c.fb.map(a => a && V(...a)), A0 = A(); let done = false;
  for (const e of [0, 1]) { const ys = fb.map(p => (p ? p.y : -9)), lo = ys[0] <= ys[1] ? 0 : 1, i = e ? 1 - lo : lo, hip = wp('hips'), side = (i ? 1 : -1) * 0.13;
    for (const dy of hi ? [0.35, 0.45, 0.15, 0.25, 0.55] : [0.55, 0.45, 0.65, 0.35]) { const T = hip.clone().addScaledVector(right(), side).add(V(0, -dy, 0)).addScaledVector(n(), -0.3); if (fb[i] && T.y < fb[i].y + 0.1 && Math.abs(T.clone().sub(fb[i]).dot(right())) < 0.15) continue; const res = cmd('foot', i, jit(T)); acts++; if (res.ok) { stats.foot++; rep(`${i ? '오른' : '왼'}발 ↑`); done = true; break; } stats.why[res.why] = (stats.why[res.why] || 0) + 1; }
  } return done; };
rep('붙음');
while (acts < MAXACT && mode() !== 'ground') { const y0 = wp('hips').y; holdKey({ cy: 1 }, 1.0); const h = tryHand(); if (mode() === 'ground') break; holdKey({ cy: 1 }, 1.0); if (mode() === 'ground') break; const f = tryFoot(!h && /발이 (다 펴|낮)/.test(lastWhy)); lastWhy = ''; if (mode() === 'ground') break;
  if (!h && !f) { holdKey({ cy: 1 }, 1.5); if (mode() === 'ground') break; if (wp('hips').y < y0 + 0.02) { rep('막힘'); break; } } }
// SWEEP=1 = 끝 자리에서 WASD로 몸만 옮겨 본다(옆 ±·아래·위 — 관절 범위 검사에서 'sweep·'으로 따로 셈 · 0.18.1 뒤 관절 2단계: 붙은 손발이 범위를 넘는 쪽으로는 몸이 안 가는가)
if (E.SWEEP && mode() === 'idle') { globalThis.__ccSweep = 1; const h0 = wp('hips'), mv = [];
  for (const [k, sec] of [[{ cx: 1 }, 1.5], [{ cx: -1 }, 3.0], [{ cx: 1 }, 1.5], [{ cy: -1 }, 0.8], [{ cy: 1 }, 0.8]]) { const a = wp('hips'); holdKey(k, sec); mv.push(`${JSON.stringify(k)} ${(wp('hips').sub(a).length() * 100).toFixed(0)}cm`); if (mode() !== 'idle') break; }
  globalThis.__ccSweep = 0; console.log(`몸만 옮겨 보기: ${mv.join(' · ')} · 끝 ${mode()} · 처음에서 ${(wp('hips').sub(h0).length() * 100).toFixed(0)}cm`); }
let land = 0; for (let i = 0; i < 120; i++) { run(1); if (alleyLanded(world, sim.body, K.on)) land++; }
console.log(`끝: ${mode()} · 시간 ${(sim.tick / 120).toFixed(1)}초 · 명령 ${acts} (손 옮김 ${stats.hand} · 발 옮김 ${stats.foot}) · 테라스 도착 ${land >= 60 ? '예' : '아니오'}`);
console.log(`못 옮긴 까닭: ${Object.entries(stats.why).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
console.log(`몸통이 지형에 든 깊이 최대 ${(pen.d * 100).toFixed(1)}cm (${pen.at || '-'}) · 손발(공 3cm) 최대 ${(limb.d * 100).toFixed(1)}cm (${limb.at || '-'}) · 2cm 넘게 든 걸음 ${limb.n} (${Object.entries(limbBy).map(([k, v]) => k + ' ' + v).join(' · ')}) · 발이 골반 − 5cm 위 ${footHi.n}걸음`);
console.log('가장 빠른 걸음(m/s): ' + Object.keys(vMax).sort().map(k => `${k} ${vMax[k].v.toFixed(1)} (${vMax[k].at})`).join(' · '));
if (E.RECIN) { const runs = []; for (const x of inputs) { const js = JSON.stringify(x), Lr = runs[runs.length - 1]; if (Lr && Lr[1] === js) Lr[0]++; else runs.push([1, js]); }
  fs.writeFileSync(E.RECIN, JSON.stringify({ kind: 'p3d-play', version: 'cc_pick', profile: 'cc_pick', search: '', world: world.alley.id, segs: [{ why: 'cc_pick', reset: { pos: [sx, 0, sz], yaw: Math.PI }, opt: opt0, optEv: [], mode: 'clip', steps: inputs.length, inputs: runs, trace: [] }] })); console.log('기록', E.RECIN, inputs.length, '걸음'); }
