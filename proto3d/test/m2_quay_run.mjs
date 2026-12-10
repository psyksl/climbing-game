// M2 부두 사무동 한 판 시험(p3d-0.22.4부터 R7)(스크립트 입력 — 사람 손 아님). 게임과 같은 설정(동작 중심 등반 + 손발 고르기)으로
//   길 → 하역장(낮은 단 올라서기) → 캐노피 앞 끝 뛰어 잡기 → 배수관 1 → 저층동 옥상 → 기둥 0 띠(R7 — 중간 발 띠 · 발판 서쪽 끝 −8.65) → 지붕 갓돌 넘기 → 지붕 도착(docs/부두사무동_R7/README.md)
//   구간 사이는 점을 향해 걷기(walkTo — 이동 키만). 구간이 실패하면 멈춘다.
// 사용: [ONLY=dock,canopy,…] [AT=x,y,z] [REC=기록.json(play_replay용)] [VERB=1] node test/m2_quay_run.mjs   (받은 동작 = assets_local/uta/ — 저장소 밖)
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld, alleyLanded } = await imp('alley.js'), { ccInfo } = await imp('clipclimb.js'), { makeRun, runStep, fmtTime } = await imp('run.js');
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json'))) { console.log('받은 동작 자료 없음'); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const DIR = path.join(HERE, '../docs/부두사무동_R7'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const world = makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json'), trav: rd('traversal.json') }, { gripAll: true }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
const OPT = { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true };
// AT=x,y,z = 시험용 시작 자리(게임 좌표 — 구간만 볼 때)
const START = E.AT ? { pos: E.AT.split(',').map(Number), yaw: Math.PI } : world.spawn; sim.reset(START); Object.assign(sim.opt, OPT); const K = sim.climb, opt0 = JSON.parse(JSON.stringify(sim.opt)), ROUTE = E.ROUTE || 'west';
const R = makeRun(world.alley.id, world.spawn), f2 = v => v.toFixed(2);
let arriveT = 0; const runEv = [], inputs = [], seen = [];
// PROF=1 = 걸음마다 계산 시간(끊김 찾기 — p3d-0.22.5)
const PROF = [];
const mode = () => (K.act ? (K.act.kind === 'cc' ? K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground');
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { if (typeof stepWatch === 'function') stepWatch(); const cmd = inp.cmd && i === 0 ? inp.cmd : [], x = { mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd }; inputs.push(JSON.parse(JSON.stringify(x))); const pt0 = performance.now(), hr0 = E.PROF ? process.hrtime.bigint() : 0n; sim.step(x); if (E.PROF) PROF.push([performance.now() - pt0, sim.tick / 120, mode(), Number(hr0 / 1000n)]);
  for (const e of K.events) if (e.type === 'cc' || e.type === 'mantle' || e.type === 'exit') seen.push(`${(e.k / 120).toFixed(2)} [${e.type}] ${e.why}${e.clip ? ' · ' + e.clip : ''}`);
  const b = sim.body; arriveT = alleyLanded(world, b, K.on) ? arriveT + 1 / 120 : 0;
  const ev = runStep(R, { pos: [b.pos.x, b.pos.y, b.pos.z], yaw: b.yaw, onGround: !!b.onGround, onWall: !!(K.on || K.act), arrived: arriveT >= 0.5 }, 1 / 120); if (ev) runEv.push(`${(sim.tick / 120).toFixed(2)} ${ev}`); } };
const settle = () => { let w = 0; while (mode() !== 'idle' && mode() !== 'ground' && w < 900) { run(1); w++; } run(6); };
const where = () => { const b = sim.body.pos; return `몸 ${f2(b.x)},${f2(b.y)},${f2(b.z)}`; };
const rep = tag => console.log(`${(sim.tick / 120).toFixed(1).padStart(5)}초 ${tag.padEnd(26)} ${mode().padEnd(6)} ${where()}`);
const cmd = (type, i, p) => { const n0 = seen.length; run(1, { look: p, cmd: [{ type, i, p, hold: true }] }); for (let w = 0; w < 240 && mode() === 'ground'; w++) run(1, { look: p }); settle(); const L = seen.slice(n0); if (E.VERB) for (const l of L) console.log('       ' + l);
  // 벽에서는 '옮김 끝·잡음·붙음'이 있고 '못 옮김'이 없어야 성공(p3d-0.22.3 — 전에는 벽에 붙어 있기만 해도 성공으로 셌다)
  return { ok: L.some(l => /옮김 끝|붙음|잡음/.test(l)) && !L.some(l => /못 옮김|못함/.test(l)), why: (L.find(l => /못 옮김|못함|닿지|없음|거부/.test(l)) || '').replace(/.*못 옮김: /, '') }; };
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

// p3d-0.22.5: 배관은 눌러서 붙는다 — 가장 가까운 배관의 가슴 높이를 오른손으로 누름
const { poles } = await imp('pole.js');
const poleClick = () => { const b = sim.body, L = poles(world).reduce((a, x) => Math.hypot(x.axis.x - b.pos.x, x.axis.z - b.pos.z) < Math.hypot(a.axis.x - b.pos.x, a.axis.z - b.pos.z) ? x : a), p = [L.axis.x, b.pos.y + 1.3, L.axis.z]; run(1, { cmd: [{ type: 'hand', i: 1, p, w: p }] }); };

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
// 기둥 0 둘레 막는 것(발판·받침·난간·배수관 2)에 뼈가 든 깊이 — 가장 깊은 것
const NEAR = world.boxes.filter(q => /Former hoist landing|Terrace support 1$|Painted (end|terrace) rail [1-9]$|Cast iron downpipe 2/.test(q.name) && q.min.y < 13.5), BONES = Object.keys(rig.bones).filter(k => !/finger|thumb|index|middle|ring|pinky|f_/i.test(k)); let nearDeep = { d: 0 };
const stepWatch = () => { if (K.act && K.act.step) { const w = boneIn(K.act.step.box); if (w.d > stepDeep.d) stepDeep = w; }
  if (sim.tick % 4 === 0 && sim.body.pos.y > 6 && sim.body.pos.y < 14) for (const k of BONES) { const p = worldPos(rig.bones[k]); for (const q of NEAR) { const d = Math.min(p.x - q.min.x, q.max.x - p.x, p.y - q.min.y, q.max.y - p.y, p.z - q.min.z, q.max.z - p.z); if (d > nearDeep.d) nearDeep = { d, k, box: q.name, t: (sim.tick / 120).toFixed(1) }; } } };
// 띠 기둥 오르기: 손을 띠 k0(6.75 + 0.95k), 발을 띠 k0-1 → 되풀이 [한 발 벽면(띠 위 0.47) · 다른 발 다음 띠 · 그 발도 다음 띠 · 두 손 두 띠 위]. 막히면 그침 · 가장 높이 잡은 손 높이
// 발끝(toe 뼈)이 닿은 상자 이름 — 띠를 딛는지 벽면을 딛는지(R7 중간 발 띠 확인)
const footTally = {}; const footBox = i => { const p = worldPos(rig.bones[i ? 'toe.R' : 'toe.L']), m = 0.06; const b = world.boxes.find(q => q.kind !== 'floor' && p.x > q.min.x - m && p.x < q.max.x + m && p.y > q.min.y - m && p.y < q.max.y + m && p.z > q.min.z - m && p.z < q.max.z + m); return b ? b.name : '(없음)'; };
const climbPier = (k0, X, stopY, mid = 0.47) => { const Z = -2.81, lv = n => +(6.75 + 0.95 * n).toFixed(2); let top = 0;
  const T = (t, i, p) => { const H = K.hands[i]; if (t === 'hand' && H.st === 'hold' && H.grip && Math.abs(H.grip.y - p[1]) < 0.08 && Math.abs(H.grip.x - p[0]) < 0.3) { rep(`손${i} ${p[1]} 이미 잡고 있음(붙을 때 잡음)`); return true; }
    let r = cmd(t, i, p); for (let k = 0; !r.ok && k < 3 && /위로/.test(r.why); k++) { holdKey({ cy: 1 }, 0.6); r = cmd(t, i, p); } const fb = t === 'foot' ? footBox(i) : ''; if (fb) footTally[fb] = (footTally[fb] || 0) + 1; rep(`${r.ok ? '' : '✗ '}${t === 'hand' ? '손' : '발'}${i} ${p[1]} ${r.why}${fb ? ' · 발끝 ' + fb : ''}`); return r.ok; };
  if (!T('hand', 0, [X[0], lv(k0), Z]) || !T('hand', 1, [X[1], lv(k0), Z]) || !T('foot', 0, [X[0], lv(k0 - 1), Z]) || !T('foot', 1, [X[1], lv(k0 - 1), Z])) return top;
  top = lv(k0); if (!T('hand', 0, [X[0], lv(k0 + 1), Z]) || !T('hand', 1, [X[1], lv(k0 + 1), Z])) return top; top = lv(k0 + 1);
  for (let k = k0 - 1; top < stopY; k++) { if (!T('foot', 0, [X[0], +(lv(k) + mid).toFixed(2), Z]) || !T('foot', 1, [X[1], lv(k + 1), Z]) || !T('foot', 0, [X[0], lv(k + 1), Z])) break;
    if (!T('hand', 0, [X[0], lv(k + 3), Z]) || !T('hand', 1, [X[1], lv(k + 3), Z])) break; top = lv(k + 3); }
  return top; };
const STEPS = {
  // 하역장(0.88) 위에서 캐노피 앞 끝(3.38 · z 2.72)을 뛰어 잡고 → W 올라서기
  canopy: () => { walkTo(-10.5, 3.0, 0.06, '캐노피 앞 끝 밑'); run(10, { mz: -1 }); run(30); if (!jumpHand(0, [-10.8, 3.38, 2.72], '캐노피 앞 끝')) return false; run(90); tryHand(1, [-10.3, 3.38, 2.72], '캐노피 앞 끝');
    holdKey({ cy: 1, mz: -1 }, 2.5); run(240); return mode() === 'ground' && Math.abs(sim.body.pos.y - 3.38) < 0.05; },
  // 캐노피 위(3.38)에서 배수관 1(x -12.2 · z 0.24)에 붙어 오름 → 꼭대기에서 저층동 옥상 앞 띠(6.2)로 건너 잡고 올라섬
  //   p3d-0.22.5: 배관을 눌러 붙음 · 꼭대기에서 양쪽 다 건널 수 있으면 멈춰 기다림 → A(왼쪽 — PIPE1=right면 D)로 고름
  pipe1: () => { walkTo(-12.2, 1.2, 0.08, '배수관 1 앞'); poleClick(); let on = false, wait = 0; const cx = E.PIPE1 === 'right' ? 1 : -1;
    for (let t = 0; t < 20 * 120; t++) { const top = !!(A().pole && A().topWhy); if (top) wait++; run(1, top ? { cx } : { cy: 1 }); if (A().pole) on = true; if (on && mode() === 'ground') break; }
    run(60); rep(`배수관 1 꼭대기에서 고르기를 기다린 걸음 ${wait} · ${cx < 0 ? 'A' : 'D'}`); return on && Math.abs(sim.body.pos.y - 6.2) < 0.05; },
  // 창 1 왼쪽 기둥(R6 새 띠 — 윗면 6.75 + 0.95n · 벽에서 8cm · x -10.02~-8.65 이어짐): 저층동 옥상에서 띠를 사다리처럼 — 손 두 칸(1.9m) 위 · 발을 한 칸씩
  //   x -9.5부터 옛 하역 문 앞 발판(11.61~11.85 · 벽에서 1.6m)이 덮음 → 손발은 x -9.95~-9.6(발판 옆)으로 올라 11.5 · 12.45 띠까지
  // 창 기둥(R6 — 띠 147개 · 윗면 6.75 + 0.95n · 벽에서 8cm): 띠 간격 0.95m는 한 걸음에 발을 못 올린다(발 한 걸음 한도 약 0.6m — 0.60 됨 · 0.75 안 됨, 스크립트로 잼)
  //   → 띠 사이 벽면에 발을 한 번 딛고(띠 위 0.47) 다음 띠로. 발판 아래 기둥 1은 11.5m 띠에서 머리가 발판 받침(Terrace support 1)에 막힘
  pier1: () => { walkTo(-9.2, -2.35, 0.06, '창 1 왼쪽 기둥 앞'); run(10, { mz: -1 }); run(30); const top = climbPier(1, [-9.35, -9.0], 12.4); console.log(`       창 1 왼쪽 기둥(발판 아래): 손 가장 높이 ${top.toFixed(2)}m`); return top >= 12.4; },
  // 옛 하역 발판(11.85) 위에서 창 기둥 1 → 지붕 갓돌(26.66) 넘기 → 지붕(26.0). 발판까지는 배수관 2로 가야 하는데 아직 못 감 → AT로 발판 위에서 시작
  upper: () => { walkTo(-9.15, -2.3, 0.06, '발판 위 기둥 1 앞'); run(10, { mz: -1 }); run(30); const top = climbPier(7, [-9.35, -9.0], 99); console.log(`       창 기둥 1(발판 위): 손 가장 높이 ${top.toFixed(2)}m`);
    holdKey({ cy: 1, mz: -1 }, 2.5); run(240); return R.phase === 'done' && Math.abs(sim.body.pos.y - 26.0) < 0.05; },
  // 배수관 2(R6 — x -9.91 · 6.2~11.86 · 옛 하역 문 앞 발판 옆면에서 관 표면까지 0.33m): 저층동 옥상에서 붙어 오름 → 꼭대기에서 발판 옆 모서리를 잡음 → 발판(11.85)으로 올라섬
  drain2: () => { walkTo(-9.91, -1.75, 0.08, '배수관 2 앞'); const ok = (poleClick(), ride({ cy: 1 }, () => !!A().pole)); rep(`배수관 2 ${ok ? '붙음' : '못 붙음'}`); if (!ok) return false;
    holdKey({ cy: 1, mz: -1 }, 2.5); run(120); return mode() === 'ground' && Math.abs(sim.body.pos.y - 11.85) < 0.05; },

  // R7: 저층동 옥상(6.2)에서 기둥 0 띠(6.75 + 0.95n) + 중간 발 띠(7.225 + 0.95n · 깊이 6cm)를 한 번에 → 지붕 갓돌(26.66) 넘기 → 지붕(26.0) 도착
  spine: () => { walkTo(-9.2, -2.35, 0.06, '기둥 0 앞'); run(10, { mz: -1 }); run(30); const top = climbPier(1, [-9.35, -9.0], 99, 0.475); console.log(`       기둥 0: 손 가장 높이 ${top.toFixed(2)}m · 발끝 ${JSON.stringify(footTally)}\n       발판·받침·난간·배수관 2에 든 뼈(6~14m): ${nearDeep.d > 0 ? `${(nearDeep.d * 100).toFixed(1)}cm ${nearDeep.k} → ${nearDeep.box} (${nearDeep.t}초)` : '없음'} · 살핀 상자 ${NEAR.length} · 뼈 ${BONES.length}`);
    holdKey({ cy: 1, mz: -1 }, 2.5); run(240); return R.phase === 'done' && Math.abs(sim.body.pos.y - 26.0) < 0.05; },
  dock: () => { walkTo(-11.0, 4.0, 0.08, '하역장 앞'); for (let t = 0; t < 360 && !(K.act && K.act.step); t++) run(1, { mz: -1 }); if (!(K.act && K.act.step)) return false; settle(); run(30); rep(`단에 든 뼈 최대 ${(stepDeep.d * 100).toFixed(1)}cm ${stepDeep.k || ''} 장면 ${stepDeep.f != null ? stepDeep.f.toFixed(1) : '-'}`); return mode() === 'ground' && Math.abs(sim.body.pos.y - 0.88) < 0.05; },
};
// 기본 = 길 → 지붕 한 판(R7). 기둥 0만: ONLY=spine AT=-9.2,6.2,-1.4. pier1·upper·drain2는 R6 때 구간(R7에서는 쓰지 않음 — drain 경로 없음)
const ORDER = (E.ONLY || 'dock,canopy,pipe1,spine').split(',');
run(30); rep('시작'); let stuck = null;
for (const s of ORDER) { const n0 = seen.length, ok = STEPS[s](); if (E.VERB) for (const l of seen.slice(n0)) console.log('       ' + l); rep(`${ok ? '' : '✗ '}${s}`); if (!ok) { stuck = s; break; } }
console.log(`끝: ${mode()} · 게임 시간 ${(sim.tick / 120).toFixed(1)}초 · 한 판 ${R.phase} · 떨어짐 ${R.falls}${stuck ? ` · 멈춘 구간: ${stuck}` : ''}`);
if (E.REC) { const runs = []; for (const x of inputs) { const js = JSON.stringify(x), L = runs[runs.length - 1]; if (L && L[1] === js) L[0]++; else runs.push([1, js]); }
  fs.writeFileSync(E.REC, JSON.stringify({ kind: 'p3d-play', version: 'm2_quay_run', profile: 'm1', search: '', world: world.alley.id, plat: null, segs: [{ why: 'm2', reset: START, opt: opt0, optEv: [], mode: 'clip', steps: inputs.length, inputs: runs, trace: [] }] })); }
if (E.PROF) { const ms = PROF.map(p => p[0]).sort((a, b) => a - b), q = f => ms[Math.min(ms.length - 1, Math.floor(ms.length * f))].toFixed(2), by = {};
  for (const [t, , m] of PROF) { const b = by[m] || (by[m] = { n: 0, sum: 0, max: 0, over8: 0 }); b.n++; b.sum += t; b.max = Math.max(b.max, t); if (t > 8) b.over8++; }
  console.log(`계산 시간(걸음당 ms · node): 평균 ${(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(2)} · 중간 ${q(0.5)} · 99% ${q(0.99)} · 가장 큼 ${q(1)} · 8ms 넘음 ${ms.filter(t => t > 8).length}/${ms.length}`);
  for (const [m, b] of Object.entries(by)) console.log(`  ${m.padEnd(12)} 걸음 ${b.n} · 평균 ${(b.sum / b.n).toFixed(2)} · 가장 큼 ${b.max.toFixed(1)} · 8ms 넘음 ${b.over8}`);
  // PROFOUT=파일: 걸음마다 [ms, 게임 초, 상태, 시작 µs(hrtime — node --cpu-prof 표본과 맞대기)]
  if (E.PROFOUT) fs.writeFileSync(E.PROFOUT, JSON.stringify(PROF));
  const top = PROF.map((p, i) => [...p, i]).sort((a, b) => b[0] - a[0]).slice(0, 12); for (const [t, s, m] of top) console.log(`  긴 걸음 ${t.toFixed(1)}ms · ${s.toFixed(2)}초 · ${m}`); }
