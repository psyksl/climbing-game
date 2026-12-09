// M1 골목 한 판 자동 완주(스크립트 입력 — 사람 손 아님). 게임과 같은 설정(동작 중심 등반 + 손발 고르기)으로
//   시작 자리에서 걸어가 → 땅에서 창턱 클릭 → GPT 경로 점(alley-map.json route)을 따라 손·발 클릭 → 꼭대기 W → 한 판 진행(run.js)이 '도착'인가.
//   한 단계가 안 되면 까닭을 보고 몸 키(위·옆)로 한 번 고쳐 다시 해 보고, 그래도 안 되면 그 단계에서 멈춘다.
// 사용: [REC=기록.json(play_replay용)] [VERB=1] node test/m1_alley_run.mjs   (받은 동작 = assets_local/uta/ — 저장소 밖)
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const THREE = await import('three'); const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld, alleyLanded } = await imp('alley.js'), { ccInfo } = await imp('clipclimb.js'), { makeRun, runStep, fmtTime } = await imp('run.js');
if (E.CCDBG) globalThis.CCDBG = 1;
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json'))) { console.log('받은 동작 자료 없음'); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const DIR = path.join(HERE, '../docs/골목_p3d-0.17.38'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const world = makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json') }, { gripAll: true }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
const OPT = { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true };
sim.reset(world.spawn); Object.assign(sim.opt, OPT); const K = sim.climb, opt0 = JSON.parse(JSON.stringify(sim.opt));
const R = makeRun(world.alley.id, world.spawn), V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => v.toFixed(2);
let arriveT = 0, runEv = [], landAt = null; const inputs = [], seen = [];
const mode = () => (K.act ? (K.act.kind === 'cc' ? K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground');
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { const cmd = inp.cmd && i === 0 ? inp.cmd : [], x = { mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd }; inputs.push(JSON.parse(JSON.stringify(x))); sim.step(x);
  for (const e of K.events) if (e.type === 'cc' || e.type === 'mantle' || e.type === 'exit') seen.push(`${(e.k / 120).toFixed(2)} [${e.type}] ${e.why}${e.clip ? ' · ' + e.clip : ''}`);
  const b = sim.body; arriveT = alleyLanded(world, b, K.on) ? arriveT + 1 / 120 : 0;
  const ev = runStep(R, { pos: [b.pos.x, b.pos.y, b.pos.z], yaw: b.yaw, onGround: !!b.onGround, onWall: !!(K.on || K.act), arrived: arriveT >= 0.5 }, 1 / 120); if (ev) runEv.push(`${(sim.tick / 120).toFixed(2)} ${ev}`);
  // 게임(main.js)과 같이(p3d-0.19.2): 떨어지면 셈만 — 몸은 떨어진 자리에 그대로
  if (ev === 'fall') landAt = [b.pos.x, b.pos.z]; } };
const settle = () => { let w = 0; while (mode() !== 'idle' && mode() !== 'ground' && w < 900) { run(1); w++; } run(6); };
const rep = tag => { const c = ccInfo(K); console.log(`${tag.padEnd(22)} ${mode().padEnd(6)} 손 ${c ? c.hw.map(p => p.map(f2).join(',')).join(' | ') : '-'} · 발 ${c ? c.fb.map(p => (p ? p.map(f2).join(',') : '뜸')).join(' | ') : '-'} · 골반 ${f2(rig.bones.hips.getWorldPosition(V(0, 0, 0)).y)}`); };
const cmd = (type, i, p) => { const n0 = seen.length; run(1, { look: p, cmd: [{ type, i, p }] }); settle(); const L = seen.slice(n0); if (E.VERB) for (const l of L) console.log('     ' + l);
  return { ok: L.some(l => /옮김 끝|붙음/.test(l)), why: (L.find(l => /못 옮김|닿지|없음/.test(l)) || '').replace(/.*못 옮김: /, '') }; };
const holdKey = (k, sec) => { for (let i = 0; i < Math.round(sec * 120) && mode() !== 'ground'; i++) { run(1, k); if (K.act && K.act.kind !== 'cc') { for (let j = 0; j < 900 && mode() !== 'ground'; j++) run(1, k); break; } } settle(); };
const keyFor = why => /위로/.test(why) ? { cy: 1 } : /아래로/.test(why) ? { cy: -1 } : /오른쪽/.test(why) ? { cx: 1 } : /왼쪽/.test(why) ? { cx: -1 } : /발이|낮아요/.test(why) ? { cy: 1 } : null;
// 경로 점(게임 좌표): alley-map.json의 route — 손 점은 턱 윗면 앞 모서리, 발 점은 디딤 윗면
const P = id => { const r = world.alley.route.find(q => q.id === id); return [r.p.x, r.p.y, r.p.z]; };
const box = n => world.boxes.find(b => b.name === n);
// 1) 시작 자리에서 받침 쪽으로 걸어감(실제 키 입력 — cc_keys step 장면과 같음) → 땅에서 창턱 클릭
run(15); run(2, { mz: -1 }); run(22, { mx: Math.SQRT1_2, mz: -Math.SQRT1_2 }); run(32, { mz: -1 }); run(60);
const sill = box('sill'), stone = box('left-base-stone');
{ const t = [-2.423, sill.max.y, sill.max.z]; run(1, { look: t, cmd: [{ type: 'hand', i: 0, p: t, hold: true }] }); run(170, { look: t }); run(60); rep('창턱 잡음(땅에서)'); }
// 2) 경로: [종류, 손발 번호, 점, 이름]
// 길: 창턱을 따라 오른쪽으로(발은 기단 띠 0.26 · 환기구 돌 0.70) → 번지 판·받침쇠 → 띠 → 지붕 턱 → W. 자리는 cc_alley(WASD)가 실제로 간 손발 자리에서
const sy = sill.max.y, sz = sill.max.z, H = (i, x, y, z, n) => ['hand', i, [x, y, z], n], F = (i, x, y, z, n) => ['foot', i, [x, y, z], n];
const STEPS = (E.STEPS ? JSON.parse(fs.readFileSync(E.STEPS, 'utf8')) : [
  F(0, -2.40, stone.max.y - 0.02, stone.max.z, '왼발 기단 돌'),
  H(1, -1.90, sy, sz, '오른손 창턱'), F(1, -2.05, 0.26, 0.05, '오른발 기단 띠'), H(0, -2.20, sy, sz, '왼손 창턱'),
  H(1, -1.50, sy, sz, '오른손 창턱'), F(0, -1.75, 0.26, 0.05, '왼발 기단 띠'), F(1, -1.40, 0.26, 0.05, '오른발 기단 띠'), H(0, -1.85, sy, sz, '왼손 창턱'),
  H(1, -1.10, sy, sz, '오른손 창턱 끝'), F(0, -1.15, 0.26, 0.05, '왼발 기단 띠'), H(0, -1.45, sy, sz, '왼손 창턱'), F(1, -0.55, 0.70, 0.07, '오른발 환기구 돌'),
  H(1, -0.85, sy, sz, '오른손 창턱 끝'), H(0, -1.15, sy, sz, '왼손 창턱'), F(0, -0.72, 0.70, 0.07, '왼발 환기구 돌'), F(1, -0.36, 0.70, 0.07, '오른발 환기구 돌 오른쪽'),
  H(1, -0.12, 1.91, 0.20, '오른손 받침쇠'), H(0, -0.35, 2.12, 0.07, '왼손 번지 판'),
  F(1, -0.48, 1.41, 0.13, '오른발 벽 돌'), F(0, -0.64, 1.41, 0.13, '왼발 벽 돌'), H(0, -0.46, 2.71, 0.24, '왼손 띠'), H(1, -0.09, 2.71, 0.24, '오른손 띠'),
  F(1, -0.15, 1.91, 0.20, '오른발 받침쇠'), F(0, -0.35, 2.12, 0.07, '왼발 번지 판'),
  H(1, 0.25, 2.71, 0.24, '오른손 띠 오른쪽'), H(0, 0.05, 3.50, 0.20, '왼손 지붕 턱'), H(1, 0.45, 3.50, 0.20, '오른손 지붕 턱'),
]);
let stuck = null;
for (const [type, i, p, name] of STEPS) {
  if (mode() === 'ground' && sim.body.pos.y < 0.3) { stuck = `${name} 전에 땅으로 떨어짐`; break; }
  let r = cmd(type, i, p), tries = 0;
  while (!r.ok && tries < 3) { const k = keyFor(r.why); if (!k) break; holdKey(k, 0.6); tries++; r = cmd(type, i, p); }
  rep(`${r.ok ? '' : '✗ '}${name}${tries ? ` (몸 고침 ${tries})` : ''}`); if (!r.ok) { stuck = `${name}: ${r.why || '까닭 없음'}`; if (!E.GOON) break; }
  // FALL=이름: 그 단계 뒤 손발을 모두 놓아 떨어뜨린다 → 떨어짐 1 · 떨어진 자리에서 그대로 이어 하는가(오르기 전 자리로 옮기지 않음)
  if (E.FALL && name.includes(E.FALL)) { const y0 = sim.body.pos.y; run(1, { cmd: [0, 1].map(i => ({ type: 'release', limb: 'hand', i })).concat([0, 1].map(i => ({ type: 'release', limb: 'foot', i }))) }); run(5 * 120);
    const now = [sim.body.pos.x, sim.body.pos.z], ok = R.falls === 1 && landAt && R.phase === 'climb' && mode() === 'ground' && Math.hypot(now[0] - landAt[0], now[1] - landAt[1]) < 0.3;
    console.log(`떨어짐 시험(${name} 뒤, 몸 자리 높이 ${f2(y0)}m에서 놓음): ${ok ? '통과' : '실패'} · 떨어짐 ${R.falls} · 떨어진 자리 ${landAt ? landAt.map(f2).join(',') : '없음'} · 5초 뒤 ${now.map(f2).join(',')} (오르기 전 자리 ${[R.stand.pos[0], R.stand.pos[2]].map(f2).join(',')}) · 지금 ${mode()} · 한 판 ${R.phase}`);
    console.log(`한 판 사건: ${runEv.join(' · ')}`); process.exit(ok ? 0 : 1); }
}
// 3) 꼭대기: W를 눌러 올라서기 → 테라스에 서기
if (!stuck) { holdKey({ cy: 1, mz: -1 }, 2.5); run(240); }
console.log(`끝: ${mode()} · 게임 시간 ${(sim.tick / 120).toFixed(1)}초 · 한 판 ${R.phase}${R.phase === 'done' ? ` ${fmtTime(R.doneT)}` : ''} · 떨어짐 ${R.falls}${stuck ? ` · 멈춘 단계: ${stuck}` : ''}`);
console.log(`한 판 사건: ${runEv.join(' · ') || '없음'}`);
if (E.REC) { const runs = []; for (const x of inputs) { const js = JSON.stringify(x), L = runs[runs.length - 1]; if (L && L[1] === js) L[0]++; else runs.push([1, js]); }
  fs.writeFileSync(E.REC, JSON.stringify({ kind: 'p3d-play', version: 'm1_alley_run', profile: 'm1', search: '', world: world.alley.id, plat: null, segs: [{ why: 'm1', reset: world.spawn, opt: opt0, optEv: [], mode: 'clip', steps: inputs.length, inputs: runs, trace: [] }] })); }
process.exit(R.phase === 'done' ? 0 : 1);
