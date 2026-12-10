// M2 제4양수장 한 판 자동 완주(스크립트 입력 — 사람 손 아님). 게임과 같은 설정(동작 중심 등반 + 손발 고르기)으로
//   시작 자리에서 걸어가 → GPT traversal.json의 길(서쪽: 사다리 → 철봉 → 난간 넘기 → 섬 턱 → 좁은 턱 → 덕트 → 옥상 턱 · 동쪽: 배관 → 섬 턱 → …)
//   → 한 판 진행(run.js)이 '도착'인가. 구간 사이는 점을 향해 걷기(walkTo — 이동 키만).
// 사용: [ROUTE=west|east] [REC=기록.json(play_replay용)] [VERB=1] node test/m2_pump_run.mjs   (받은 동작 = assets_local/uta/ — 저장소 밖)
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld, alleyLanded } = await imp('alley.js'), { ccInfo } = await imp('clipclimb.js'), { makeRun, runStep, fmtTime } = await imp('run.js');
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json'))) { console.log('받은 동작 자료 없음'); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const DIR = path.join(HERE, '../docs/양수장_p3d-0.20.0'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const world = makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json'), trav: rd('traversal.json') }, { gripAll: true }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
const OPT = { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true };
sim.reset(world.spawn); Object.assign(sim.opt, OPT); const K = sim.climb, opt0 = JSON.parse(JSON.stringify(sim.opt)), ROUTE = E.ROUTE || 'west';
const R = makeRun(world.alley.id, world.spawn), f2 = v => v.toFixed(2);
let arriveT = 0; const runEv = [], inputs = [], seen = [];
const mode = () => (K.act ? (K.act.kind === 'cc' ? K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground');
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { const cmd = inp.cmd && i === 0 ? inp.cmd : [], x = { mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd }; inputs.push(JSON.parse(JSON.stringify(x))); sim.step(x);
  for (const e of K.events) if (e.type === 'cc' || e.type === 'mantle' || e.type === 'exit') seen.push(`${(e.k / 120).toFixed(2)} [${e.type}] ${e.why}${e.clip ? ' · ' + e.clip : ''}`);
  const b = sim.body; arriveT = alleyLanded(world, b, K.on) ? arriveT + 1 / 120 : 0;
  const ev = runStep(R, { pos: [b.pos.x, b.pos.y, b.pos.z], yaw: b.yaw, onGround: !!b.onGround, onWall: !!(K.on || K.act), arrived: arriveT >= 0.5 }, 1 / 120); if (ev) runEv.push(`${(sim.tick / 120).toFixed(2)} ${ev}`); } };
const settle = () => { let w = 0; while (mode() !== 'idle' && mode() !== 'ground' && w < 900) { run(1); w++; } run(6); };
const where = () => { const b = sim.body.pos; return `몸 ${f2(b.x)},${f2(b.y)},${f2(b.z)}`; };
const rep = tag => console.log(`${(sim.tick / 120).toFixed(1).padStart(5)}초 ${tag.padEnd(26)} ${mode().padEnd(6)} ${where()}`);
const cmd = (type, i, p) => { const n0 = seen.length; run(1, { look: p, cmd: [{ type, i, p, hold: true }] }); for (let w = 0; w < 240 && mode() === 'ground'; w++) run(1, { look: p }); settle(); const L = seen.slice(n0); if (E.VERB) for (const l of L) console.log('       ' + l);
  return { ok: L.some(l => /옮김 끝|붙음|잡음/.test(l)) || mode() !== 'ground', why: (L.find(l => /못 옮김|못함|닿지|없음|거부/.test(l)) || '').replace(/.*못 옮김: /, '') }; };
const holdKey = (k, sec) => { for (let i = 0; i < Math.round(sec * 120); i++) { run(1, k); if (K.act && K.act.kind !== 'cc') { for (let j = 0; j < 900 && mode() !== 'ground'; j++) run(1, k); break; } } settle(); };
const P = id => { const r = world.alley.route.find(q => q.id === id); return [r.p.x, r.p.y, r.p.z]; };
// 점을 향해 걷기(이동 키만 — 기구에 붙으면 거기서 멈춤). 가까워지면 천천히(키를 반쯤) · 1.5초 넘게 거의 못 가면 막힘
const walkTo = (x, z, tol = 0.08, tag) => { let best = 1e9, still = 0;
  for (let t = 0; t < 2400; t++) { const b = sim.body.pos, dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < tol || mode() !== 'ground') break;
    if (d < best - 0.01) { best = d; still = 0; } else if (++still > 180) { rep(`✗ 막힘 → ${tag || [x, z].map(f2).join(',')}`); return false; }
    const k = Math.min(1, d / 0.4 + 0.25); run(1, { mx: dx / d * k, mz: dz / d * k }); }
  run(40); return true; };
// 들어가 끝날 때까지 키를 누르고 있음(기구 — 사다리·배관·철봉·덕트) → 땅에 서면 끝
const ride = (k, test, sec = 20) => { let on = false; for (let t = 0; t < sec * 120; t++) { run(1, k); if (test()) on = true; if (on && mode() === 'ground') break; } run(60); return on; };

// p3d-0.22.5: 배관은 눌러서 붙는다 — 가장 가까운 배관의 가슴 높이를 오른손으로 누름
const { poles } = await imp('pole.js'), { ladders } = await imp('ladder.js');
const poleClick = () => { const b = sim.body, L = poles(world).reduce((a, x) => Math.hypot(x.axis.x - b.pos.x, x.axis.z - b.pos.z) < Math.hypot(a.axis.x - b.pos.x, a.axis.z - b.pos.z) ? x : a), p = [L.axis.x, b.pos.y + 1.3, L.axis.z]; run(1, { cmd: [{ type: 'hand', i: 1, p, w: p }] }); };
const ladClick = () => { const b = sim.body, L = ladders(world).reduce((a, x) => b.pos.distanceTo(x.c) < b.pos.distanceTo(a.c) ? x : a), p = [L.c.x, b.pos.y + 1.3, L.c.z]; run(1, { cmd: [{ type: 'hand', i: 1, p, w: p }] }); };
const A = () => K.act || {};
const STEPS = {
  ladder: () => { walkTo(-6.15, 3.6, 0.1, '사다리 앞'); ladClick(); const ok = ride({ mz: -1, cy: 1 }, () => !!A().lad); return ok && Math.abs(sim.body.pos.y - 3.42) < 0.05; },
  bars: () => { walkTo(-4.6, 1.89, 0.1, '철봉 앞'); const ok = ride({ mx: 1, cy: 1 }, () => !!A().bars); return ok && Math.abs(sim.body.pos.y - 3.42) < 0.05 && sim.body.pos.x > 0.97; },
  vault: () => { walkTo(1.9, 1.75, 0.08, '화물 난간 앞'); const a = cmd('hand', 0, [2.67, 4.34, 1.75]); run(120); if (E.VERB) console.log('       ' + a.why); return sim.body.pos.x > 2.8 && Math.abs(sim.body.pos.y - 3.42) < 0.05; },
  shaft: () => { walkTo(4.92, 4.7, 0.1, '배관 앞'); const ok = (poleClick(), ride({ cy: 1 }, () => !!A().pole)); return ok && Math.abs(sim.body.pos.y - 3.42) < 0.05; },
  step: () => { if (sim.body.pos.z < 2.2) walkTo(sim.body.pos.x, 2.35, 0.08); walkTo(5.62, 2.3, 0.06, '섬 턱 앞'); run(6, { mz: -1 }); run(40);
    for (const [t, i, id] of [['hand', 0, 'service-step-left'], ['hand', 1, 'service-step-right'], ['foot', 0, 'service-step-foothold']]) { const r = cmd(t, i, P(id)); if (!r.ok) { rep(`✗ ${id} ${r.why}`); return false; } }
    holdKey({ cy: 1, mz: -1 }, 2.5); run(240); return mode() === 'ground' && Math.abs(sim.body.pos.y - 4.72) < 0.05; },
  ledge: () => walkTo(6.98, 1.62, 0.08, '좁은 턱 동쪽 모퉁이'),
  duct: () => { const ok = ride({ mz: -1 }, () => !!A().duck); return ok && sim.body.pos.z < -1.2 && Math.abs(sim.body.pos.y - 4.72) < 0.05; },
  mantle: () => { walkTo(6.7, -1.2, 0.06, '압력탑 앞'); for (const [i, id] of [[0, 'final-grip-left'], [1, 'final-grip-right']]) { const r = cmd('hand', i, P(id)); if (!r.ok) { rep(`✗ ${id} ${r.why}`); return false; } }
    holdKey({ cy: 1, mz: -1 }, 2.5); run(240); run(50, { mz: -1 }); run(120); return R.phase === 'done'; },
};
// FALL=bars|shaft|ladder: 그 기구 중간에서 Space로 놓아 떨어뜨린다 → 떨어짐 1 · 떨어진 자리에서 그대로(옮기지 않음 — 골목과 같은 규칙)
const FALLS = { ladder: ['사다리 앞', -6.15, 3.6, { mz: -1, cy: 1 }, () => A().lad && sim.body.pos.y > 1.5], shaft: ['배관 앞', 4.92, 4.7, { mz: -1, cy: 1 }, () => A().pole && sim.body.pos.y > 1.8], bars: ['철봉 앞', -4.6, 1.89, { mx: 1, cy: 1 }, () => A().bars && A().i >= 1] };
const fallAt = s => { const [tag, x, z, k, at] = FALLS[s]; walkTo(x, z, 0.1, tag); if (s === 'shaft') poleClick(); if (s === 'ladder') ladClick(); let t = 0; while (!at() && t++ < 2400) run(1, k); if (!at()) return false;
  const p0 = sim.body.pos.clone(); run(1, { jump: true }); run(5 * 120); const p1 = sim.body.pos; rep(`놓음(${f2(p0.y)}m) → 떨어짐 ${R.falls}`);
  return R.falls === 1 && mode() === 'ground' && Math.hypot(p1.x - p0.x, p1.z - p0.z) < 2.5; };
if (E.FALL) { if (!FALLS[E.FALL]) { console.log('FALL = ladder|shaft|bars'); process.exit(2); } run(30); const pre = E.FALL === 'bars' ? STEPS.ladder() : true, ok = pre && fallAt(E.FALL);
  console.log(`떨어짐 시험(${E.FALL}): ${ok ? '통과' : '실패'} · 떨어짐 ${R.falls} · 한 판 ${R.phase} · 사건 ${runEv.join(' · ')}`); process.exit(ok ? 0 : 1); }
const ORDER = ROUTE === 'east' ? ['shaft', 'step', 'ledge', 'duct', 'mantle'] : ['ladder', 'bars', 'vault', 'step', 'ledge', 'duct', 'mantle'];
run(30); rep(`시작(${ROUTE === 'east' ? '동쪽 배관 지름길' : '서쪽 정비 통로'})`); let stuck = null;
for (const s of ORDER) { const n0 = seen.length, ok = STEPS[s](); if (E.VERB) for (const l of seen.slice(n0)) console.log('       ' + l); rep(`${ok ? '' : '✗ '}${s}`); if (!ok) { stuck = s; break; } }
console.log(`끝: ${mode()} · 게임 시간 ${(sim.tick / 120).toFixed(1)}초 · 한 판 ${R.phase}${R.phase === 'done' ? ` ${fmtTime(R.doneT)}` : ''} · 떨어짐 ${R.falls}${stuck ? ` · 멈춘 구간: ${stuck}` : ''}`);
console.log(`한 판 사건: ${runEv.join(' · ') || '없음'}`);
if (E.REC) { const runs = []; for (const x of inputs) { const js = JSON.stringify(x), L = runs[runs.length - 1]; if (L && L[1] === js) L[0]++; else runs.push([1, js]); }
  fs.writeFileSync(E.REC, JSON.stringify({ kind: 'p3d-play', version: 'm2_pump_run', profile: 'm1', search: '', world: world.alley.id, plat: null, segs: [{ why: 'm2', reset: world.spawn, opt: opt0, optEv: [], mode: 'clip', steps: inputs.length, inputs: runs, trace: [] }] })); }
process.exit(R.phase === 'done' ? 0 : 1);
