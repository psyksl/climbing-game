// p3d-0.18.0 동작 중심 등반(옵션 clipClimb — src/clipclimb.js)을 골목에서 키 입력으로(스크립트 입력 — 사람 손 아님).
//   벽 쪽으로 걸어 붙기 → 방향 키를 짧게 눌러 한 번씩 옮기기 → 꼭대기에서 W. 단계마다: 동작 이름 · 두 손이 잡은 자리 · 발 자리 · 못 옮긴 까닭 · 몸통(골반·가슴·머리)이 지형에 든 깊이 · 끝에 테라스에 섰는가.
// 사용: [STEPS='D,D,WD,W,W,D,W*'] [START=x,z] [RECIN=기록.json] [SHOT=폴더(단계 끝마다 뼈 자리 기록)] node test/cc_alley.mjs   (받은 동작 자료 = assets_local/uta/acts_merged.json — 저장소 밖)
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const THREE = await import('three'); const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld, alleyLanded } = await imp('alley.js'), { ccInfo } = await imp('clipclimb.js');
const E = process.env, DIR = path.join(HERE, '../docs/골목_p3d-0.17.38'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const ACTSF = path.resolve(E.ACTSF || path.join(HERE, '../assets_local/uta/acts_merged.json')); if (!fs.existsSync(ACTSF)) { console.log('받은 동작 자료 없음:', ACTSF); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(ACTSF, 'utf8')), CLF = [path.join(HERE, '../assets_local/uta/clips_uta.json'), path.join(HERE, '../assets_local/clips.json')].find(f => fs.existsSync(f)), CLIPS = CLF ? JSON.parse(fs.readFileSync(CLF, 'utf8')) : null; // 지상 동작 = 골목 개인 빌드와 같은 UTA 걷기(없으면 Mixamo)
const world = makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json') }, { gripAll: true }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
// JOINT=1 = 관절 범위 검사(test/joint_mon.mjs — 걸음마다 팔·다리가 anat.js 범위를 넘었는지)
if (process.env.JOINT) (await import('./joint_mon.mjs')).attachJoint(sim, rig, { mode: () => { const K = sim.climb; return K.act ? (K.act.kind === 'cc' ? 'cc·' + K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground'; } });
Object.assign(sim.opt, { clipClimb: true, topUta: true, topClip: true, posture: 'fb' });
const [sx, sz] = (E.START || '-1.85,0.75').split(',').map(Number), opt0 = { ...sim.opt }; sim.reset({ pos: [sx, 0, sz], yaw: Math.PI });
const V = (x, y, z) => new THREE.Vector3(x, y, z), K = sim.climb, f3 = v => v.toFixed(2);
const inputs = [], step = (inp = {}) => { const x = { mx: 0, mz: 0, cx: 0, cy: 0, cmd: [], ...inp }; inputs.push(x); sim.step(x); };
const seen = []; const drain = () => { for (const e of K.events) if (e.type === 'cc' || e.type === 'mantle' || e.type === 'exit') seen.push(`${(e.k / 120).toFixed(2)} [${e.type}] ${e.why}${e.clip ? ' · ' + e.clip : ''}${e.D ? ' · D ' + e.D.join(',') : ''}`); };
// 몸통이 지형에 든 깊이(골반·가슴·머리 공 — 걸음마다 최대)
const B = rig.bones, wp = n => B[n].getWorldPosition(V(0, 0, 0)); let pen = { d: 0, at: '' };
const penTick = () => { for (const [n, r] of [['hips', 0.10], ['chest', 0.11], ['head', 0.09]]) { const p = wp(n); for (const b of world.boxes) { if (b.kind === 'floor') continue; const dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x), dy = Math.max(b.min.y - p.y, 0, p.y - b.max.y), dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z), d = r - Math.hypot(dx, dy, dz); if (d > pen.d) pen = { d, at: `${n}·${b.name}·${(sim.tick / 120).toFixed(2)}` }; } } };
// 손발이 지형에 든 깊이(발목·발끝·무릎·손목 — 공 반지름 3cm · 상자 안이면 가장 가까운 면까지 + 3cm). 벽에 붙은 동안 걸음마다 최대 · 2cm 넘는 걸음 수
const boxDepth = (p, r, b) => { const dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x), dy = Math.max(b.min.y - p.y, 0, p.y - b.max.y), dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z), d = Math.hypot(dx, dy, dz); if (d > 0) return r - d; return r + Math.min(p.x - b.min.x, b.max.x - p.x, p.y - b.min.y, b.max.y - p.y, p.z - b.min.z, b.max.z - p.z); };
let limb = { d: 0, n: 0, at: '' }; const limbBy = {}; const LB = ['foot.L', 'foot.R', 'toe.L', 'toe.R', 'leg.L', 'leg.R', 'hand.L', 'hand.R'];
const limbTick = () => { if (!K.act) return; let m = 0, at = ''; for (const n of LB) { const p = wp(n); for (const b of world.boxes) { if (b.kind === 'floor') continue; const d = boxDepth(p, 0.03, b); if (d > m) { m = d; at = `${n}·${b.name}`; } } } if (m > 0.02) { limb.n++; const kk = `${at.split('·')[0]}·${mode()}`; limbBy[kk] = (limbBy[kk] || 0) + 1; if (E.LIMBDBG) console.log(`  관통 ${(sim.tick / 120).toFixed(2)} ${at} ${(m * 100).toFixed(1)}cm ${K.act && K.act.name || ''}`); } if (m > limb.d) limb = { d: m, n: limb.n, at: `${at}·${mode()}·${(sim.tick / 120).toFixed(2)}` }; };
// 발이 골반보다 높은가(벽에 붙은 동안 걸음마다 — 받은 동작의 네 손발 자세는 골반이 발볼보다 0.33m 위. 발뼈가 골반 − 5cm보다 높으면 셈)
let footHi = { n: 0, d: -9, at: '' }; const footTick = () => { if (!K.act || K.act.kind !== 'cc') return; const h = wp('hips').y, f = Math.max(wp('foot.L').y, wp('foot.R').y), d = f - h; if (d > -0.05) footHi.n++; if (d > footHi.d) footHi = { n: footHi.n, d, at: `${K.act.mode}·${K.act.name || ''}·${(sim.tick / 120).toFixed(2)}` }; };
// 튐: 골반·손·발 뼈의 걸음당 옮김을 빠르기(m/s)로 — 벽에 붙은 동안(받은 동작·올라서기) 가장 빠른 때
const VB = ['hips', 'hand.L', 'hand.R', 'foot.L', 'foot.R'].filter(n => B[n]); let vPrev = null, vMax = {};
const vTick = () => { const on = K.on || K.act; const cur = VB.map(n => wp(n)); if (on && vPrev) VB.forEach((n, i) => { const v = cur[i].distanceTo(vPrev[i]) * 120, key = `${n}${K.act && K.act.kind === 'cc' ? '' : '(올라서기)'}`; if (!vMax[key] || v > vMax[key].v) vMax[key] = { v, at: `${mode()}·${(sim.tick / 120).toFixed(2)}` }; }); vPrev = on ? cur : null; };
// VDBG=t0,t1: 그 사이 걸음마다 골반·두 발·두 손 자리(튐 찾기)
const [vd0, vd1] = (E.VDBG || '0,0').split(',').map(Number), vDbg = () => { const t = sim.tick / 120; if (t >= vd0 && t <= vd1) console.log(`  ${t.toFixed(3)} ${mode().padEnd(5)} w ${K.act && K.act.w != null ? K.act.w.toFixed(2) : '-'} ` + VB.map(n => `${n} ${wp(n).toArray().map(f3).join(',')}`).join(' · ')); };
const run = (n, inp) => { for (let i = 0; i < n; i++) { step(inp); drain(); penTick(); footTick(); vTick(); vDbg(); limbTick(); } };
const mode = () => (K.act ? (K.act.kind === 'cc' ? K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground');
// 1) 벽 쪽으로 걷기(붙을 때까지 최대 3초)
let t = 0; while (!K.on && t < 360) { run(1, { mz: -1 }); t++; }
console.log(`붙기: ${K.on ? (t / 120).toFixed(2) + '초' : '못 붙음'} · ${seen.slice(-1)[0] || ''}`);
run(Math.round(120 * 1.6), {}); // 붙는 동작 + 쉬기
const keys = { W: { cy: 1 }, S: { cy: -1 }, A: { cx: -1 }, D: { cx: 1 }, WA: { cy: 1, cx: -1 }, WD: { cy: 1, cx: 1 }, SA: { cy: -1, cx: -1 }, SD: { cy: -1, cx: 1 } };
const STEPS = (E.STEPS || 'D,D,WD,W,W,D,W*').split(',');
const rep = tag => { const c = ccInfo(K); console.log(`${tag.padEnd(5)} ${mode().padEnd(6)} 손 ${c ? c.hw.map(p => p.map(f3).join(',')).join(' | ') : '-'} · 발 ${c ? c.fb.map(p => (p ? p.map(f3).join(',') : '뜸')).join(' | ') : '-'} · 몸 ${[sim.body.pos.x, sim.body.pos.y, sim.body.pos.z].map(f3).join(',')} · 골반 높이 ${f3(wp('hips').y)} · 발뼈 ${['foot.L','foot.R'].map(n => B[n] ? f3(wp(n).y) : '?').join('·')}`); };
rep('붙음');
// BOT=1: 사람이 할 법한 순서로(스크립트) — W를 눌러 보고, 못 옮기면 WD·WA, 그래도 안 되면 옆(마지막에 된 옆쪽 먼저). 꼭대기 올라서기는 W를 누른 채. 옮긴 횟수 MAXMV(기본 25)
if (E.BOT === '1') { let side = 'D', mv = 0, stuck = 0; const MAXMV = +(E.MAXMV || 25);
  const tryKey = k => { const n0 = seen.length; run(14, keys[k]); if (K.act && K.act.kind !== 'cc') { for (let i = 0; i < 600 && mode() !== 'ground'; i++) run(1, keys[k]); }
    let w = 0; while (mode() !== 'idle' && mode() !== 'ground' && w < 720) { run(1, {}); w++; } run(20, {}); return seen.slice(n0).some(l => /옮김:|올라섬/.test(l) && !/못 옮김/.test(l)); };
  while (mv < MAXMV && mode() !== 'ground') { const order = ['W', 'WD', 'WA', side, side === 'D' ? 'A' : 'D']; let done = null; for (const k of order) if (tryKey(k)) { done = k; break; }
    if (!done) { stuck++; break; } mv++; if (done === 'D' || done === 'A') side = done; rep(done); }
  rep(stuck ? '막힘' : '끝'); }
else
// 'W*' = W를 누른 채 4초(꼭대기 올라서기 — 손이 모서리를 떠나기 전에 W를 떼면 그만둔다)
for (const k0 of STEPS) { const hold = k0.endsWith('*'), k = k0.replace('*', ''), n0 = seen.length; if (hold) { for (let i = 0; i < 480 && mode() !== 'ground'; i++) run(1, keys[k]); } else run(14, keys[k]); let w = 0; while (mode() !== 'idle' && mode() !== 'ground' && w < 120 * 6) { run(1, {}); w++; } run(30, {}); rep(k0); for (const l of seen.slice(n0)) console.log('       ' + l); }
// 꼭대기: 땅에 섰으면 테라스에 섰는가
let land = 0; for (let i = 0; i < 120; i++) { run(1, {}); if (alleyLanded(world, sim.body, K.on)) land++; }
console.log(`끝: ${mode()} · 몸 ${[sim.body.pos.x, sim.body.pos.y, sim.body.pos.z].map(f3).join(',')} · 테라스 도착 ${land >= 60 ? '예' : '아니오'} · 몸통이 지형에 든 깊이 최대 ${(pen.d * 100).toFixed(1)}cm (${pen.at || '-'}) · 발이 골반 가까이·위(골반 − 5cm 위) ${footHi.n}걸음 · 발 − 골반 최대 ${(footHi.d * 100).toFixed(0)}cm (${footHi.at || '-'})`);
console.log(`손발이 지형에 든 깊이(공 3cm) 최대 ${(limb.d * 100).toFixed(1)}cm (${limb.at || '-'}) · 2cm 넘게 든 걸음 ${limb.n} (${Object.entries(limbBy).map(([k, v]) => k + ' ' + v).join(' · ')})`);
console.log('가장 빠른 걸음(m/s): ' + Object.keys(vMax).sort().map(n => `${n} ${vMax[n].v.toFixed(1)} (${vMax[n].at})`).join(' · '));
// RECIN=파일: play_replay가 읽는 형식(화면의 Enter 기록과 같은 꼴) — 같은 입력을 브라우저 빌드에서 걸음마다 다시 틀어 그림을 찍는다(영상용 · node와 브라우저는 마지막 자리가 다를 수 있다)
if (E.RECIN) { const runs = []; for (const x of inputs) { const js = JSON.stringify(x), Lr = runs[runs.length - 1]; if (Lr && Lr[1] === js) Lr[0]++; else runs.push([1, js]); }
  fs.writeFileSync(E.RECIN, JSON.stringify({ kind: 'p3d-play', version: 'cc_alley', profile: 'cc_alley', search: '', world: world.alley.id, segs: [{ why: 'cc_alley', reset: { pos: [sx, 0, sz], yaw: Math.PI }, opt: opt0, optEv: [], mode: 'clip', steps: inputs.length, inputs: runs, trace: [] }] })); }
