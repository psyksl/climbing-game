// M2 부두 사무동 R5 한 판 시험(만드는 중)(스크립트 입력 — 사람 손 아님). 게임과 같은 설정(동작 중심 등반 + 손발 고르기)으로
//   길 → 하역장(낮은 단 올라서기) → 캐노피 앞 끝 뛰어 잡기 → 배수관 1 → 저층동 옥상 → 창 기둥 1(창턱 2에서 맵 치수로 막힘 — docs/부두사무동_p3d-0.22.0/README.md)
//   구간 사이는 점을 향해 걷기(walkTo — 이동 키만). 구간이 실패하면 멈춘다.
// 사용: [ONLY=dock,canopy,…] [AT=x,y,z] [REC=기록.json(play_replay용)] [VERB=1] node test/m2_quay_run.mjs   (받은 동작 = assets_local/uta/ — 저장소 밖)
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld, alleyLanded } = await imp('alley.js'), { ccInfo } = await imp('clipclimb.js'), { makeRun, runStep, fmtTime } = await imp('run.js');
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json'))) { console.log('받은 동작 자료 없음'); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const DIR = path.join(HERE, '../docs/부두사무동_p3d-0.22.0'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const world = makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json'), trav: rd('traversal.json') }, { gripAll: true }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
const OPT = { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true };
// AT=x,y,z = 시험용 시작 자리(게임 좌표 — 구간만 볼 때)
const START = E.AT ? { pos: E.AT.split(',').map(Number), yaw: Math.PI } : world.spawn; sim.reset(START); Object.assign(sim.opt, OPT); const K = sim.climb, opt0 = JSON.parse(JSON.stringify(sim.opt)), ROUTE = E.ROUTE || 'west';
const R = makeRun(world.alley.id, world.spawn), f2 = v => v.toFixed(2);
let arriveT = 0; const runEv = [], inputs = [], seen = [];
const mode = () => (K.act ? (K.act.kind === 'cc' ? K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground');
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { if (typeof stepWatch === 'function') stepWatch(); const cmd = inp.cmd && i === 0 ? inp.cmd : [], x = { mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd }; inputs.push(JSON.parse(JSON.stringify(x))); sim.step(x);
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
const A = () => K.act || {};

// AT=x,y,z = 시험용 시작 자리(게임 좌표 — 구간만 볼 때)
const tryHand = (i, p, tag) => { const r = cmd('hand', i, p); rep(`${r.ok ? '' : '✗ '}손${i} ${tag} ${r.why}`); return r.ok; };
const tryFoot = (i, p, tag) => { const r = cmd('foot', i, p); rep(`${r.ok ? '' : '✗ '}발${i} ${tag} ${r.why}`); return r.ok; };
// Space를 누른 채 손 클릭(예약) → 놓아 뛰어 잡기
const jumpHand = (i, p, tag) => { const n0 = seen.length; run(40, { jump: true, look: p }); run(1, { jump: true, look: p, cmd: [{ type: 'hand', i, p, hold: true }] }); run(60, { jump: true, look: p }); run(1, { jump: false });
  let w = 0, top = -9; while (w++ < 240 && !(K.act && K.act.kind === 'cc' && mode() !== 'ground')) { run(1); top = Math.max(top, worldPos(rig.bones['upperArm.L']).y); } settle(); if (E.VERB) console.log(`       어깨 최고 ${top.toFixed(2)} · 잡을 곳 ${p[1]}`); const L = seen.slice(n0), ok = K.hands[i].st !== 'free';
  rep(`${ok ? '' : '✗ '}뛰어 손${i} ${tag} ${(L.find(l => /못|없음|거부|닿지/.test(l)) || '').replace(/^\S+ /, '')}`); return ok; };
// 벽에서: 예약된 손이 있으면 Space를 눌렀다 놓아 뛰어 잡기
const wallJump = (tag, hold = +(E.WJHOLD || 100)) => { const n0 = seen.length; run(hold, { jump: true }); run(1, { jump: false }); for (let i = 0; i < 200; i++) run(1); settle(); const L = seen.slice(n0);
  rep(`벽에서 뛰기 ${tag}: ${L.map(l => l.replace(/^\s*\S+ \[cc\] /, '')).join(' / ').slice(0, 300)}`); };
// 단 올라서기 동안 뼈가 단 상자에 든 깊이(무릎 = leg 뼈 시작 · 발목 = foot · 발끝 = toe · 손)
const { worldPos } = await imp('ik.js'); let stepDeep = { d: 0 };
const boneIn = box => { let w = { d: 0 }; for (const k of ['leg.L', 'leg.R', 'foot.L', 'foot.R', 'toe.L', 'toe.R', 'hand.L', 'hand.R', 'hips']) { const p = worldPos(rig.bones[k]);
  const d = Math.min(p.x - box.min.x, box.max.x - p.x, p.y - box.min.y, box.max.y - p.y, p.z - box.min.z, box.max.z - p.z); if (d > w.d) w = { d, k, f: K.act && K.act.f }; } return w; };
const stepWatch = () => { if (K.act && K.act.step) { const w = boneIn(K.act.step.box); if (w.d > stepDeep.d) stepDeep = w; } };
const STEPS = {
  // 하역장(0.88) 위에서 캐노피 앞 끝(3.38 · z 2.72)을 뛰어 잡고 → W 올라서기
  canopy: () => { walkTo(-10.5, 3.0, 0.06, '캐노피 앞 끝 밑'); run(10, { mz: -1 }); run(30); if (!jumpHand(0, [-10.8, 3.38, 2.72], '캐노피 앞 끝')) return false; run(90); tryHand(1, [-10.3, 3.38, 2.72], '캐노피 앞 끝');
    holdKey({ cy: 1, mz: -1 }, 2.5); run(240); return mode() === 'ground' && Math.abs(sim.body.pos.y - 3.38) < 0.05; },
  // 캐노피 위(3.38)에서 배수관 1(x -12.2 · z 0.24)에 붙어 오름 → 꼭대기에서 저층동 옥상 앞 띠(6.2)로 건너 잡고 올라섬
  pipe1: () => { walkTo(-12.2, 1.2, 0.08, '배수관 1 앞'); const ok = ride({ mz: -1, cy: 1 }, () => !!A().pole); return ok && Math.abs(sim.body.pos.y - 6.2) < 0.05; },
  // 창 기둥 1(x -8.7~-6.9): 저층동 옥상 → 인방 1(8.59) 손 · 창턱 1(6.8) 발 → 창턱 2(9.6) 손
  win1: () => { walkTo(-7.8, -2.35, 0.06, '창 1 앞'); run(10, { mz: -1 }); run(30);
    jumpHand(0, [-8.1, 8.591, -2.74], '인방1'); run(90); tryHand(1, [-7.5, 8.591, -2.74], '인방1');
    tryFoot(0, [-8.2, 6.8, -2.75], '창턱1'); tryFoot(1, [-7.4, 6.8, -2.75], '창턱1');
    tryHand(0, [-8.1, 9.6, -2.67], '창턱2'); wallJump('창턱2 벽에서 뛰기'); if (K.hands[0].st !== 'free' && K.hands[0].grip.y > 9.5) tryHand(1, [-7.5, 9.6, -2.67], '창턱2');
    return K.hands.some(H => H.st !== 'free' && H.edge && H.edge.p && H.edge.p.y > 9.5); },

  dock: () => { walkTo(-11.0, 4.0, 0.08, '하역장 앞'); for (let t = 0; t < 360 && !(K.act && K.act.step); t++) run(1, { mz: -1 }); if (!(K.act && K.act.step)) return false; settle(); run(30); rep(`단에 든 뼈 최대 ${(stepDeep.d * 100).toFixed(1)}cm ${stepDeep.k || ''} 장면 ${stepDeep.f != null ? stepDeep.f.toFixed(1) : '-'}`); return mode() === 'ground' && Math.abs(sim.body.pos.y - 0.88) < 0.05; },
};
const ORDER = (E.ONLY || 'dock,canopy,pipe1,win1').split(',');
run(30); rep('시작'); let stuck = null;
for (const s of ORDER) { const n0 = seen.length, ok = STEPS[s](); if (E.VERB) for (const l of seen.slice(n0)) console.log('       ' + l); rep(`${ok ? '' : '✗ '}${s}`); if (!ok) { stuck = s; break; } }
console.log(`끝: ${mode()} · 게임 시간 ${(sim.tick / 120).toFixed(1)}초 · 한 판 ${R.phase} · 떨어짐 ${R.falls}${stuck ? ` · 멈춘 구간: ${stuck}` : ''}`);
if (E.REC) { const runs = []; for (const x of inputs) { const js = JSON.stringify(x), L = runs[runs.length - 1]; if (L && L[1] === js) L[0]++; else runs.push([1, js]); }
  fs.writeFileSync(E.REC, JSON.stringify({ kind: 'p3d-play', version: 'm2_quay_run', profile: 'm1', search: '', world: world.alley.id, plat: null, segs: [{ why: 'm2', reset: START, opt: opt0, optEv: [], mode: 'clip', steps: inputs.length, inputs: runs, trace: [] }] })); }
