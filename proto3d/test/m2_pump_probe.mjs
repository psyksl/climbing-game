// M2 제4양수장 장면 시험(스크립트 입력 — 사람 손 아님). GPT README "구현 순서 1": 시작점에서 걷기 · 난간 충돌 · 중간 턱 잡기 · 옥상 도착 판정을 장면마다.
//   장면마다 몸을 그 자리에 두고(sim.reset) 게임과 같은 설정(동작 중심 등반 + 손발 고르기)으로 클릭·키를 넣는다.
// 사용: [SCENE=이름] [VERB=1] node test/m2_pump_probe.mjs   (받은 동작 = assets_local/uta/ — 저장소 밖)
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const THREE = await import('three'); const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld, alleyLanded } = await imp('alley.js'), { ccInfo } = await imp('clipclimb.js');
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json'))) { console.log('받은 동작 자료 없음'); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const DIR = path.join(HERE, '../docs/양수장_p3d-0.20.0'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const world = makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json'), trav: rd('traversal.json') }, { gripAll: true }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
const OPT = { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true };
let K = sim.climb; const V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => v.toFixed(2), seen = [];
const mode = () => (K.act ? (K.act.kind === 'cc' ? K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground');
let landT = 0;
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { const cmd = inp.cmd && i === 0 ? inp.cmd : [], x = { mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd }; sim.step(x);
  for (const e of K.events) if (e.type === 'cc' || e.type === 'mantle' || e.type === 'exit') seen.push(`${(e.k / 120).toFixed(2)} [${e.type}] ${e.why}${e.clip ? ' · ' + e.clip : ''}`);
  landT = alleyLanded(world, sim.body, K.on) ? landT + 1 / 120 : 0; } };
const settle = () => { let w = 0; while (mode() !== 'idle' && mode() !== 'ground' && w < 900) { run(1); w++; } run(6); };
const where = () => { const b = sim.body.pos; return `몸 ${f2(b.x)},${f2(b.y)},${f2(b.z)} ${sim.body.onGround ? '땅' : '뜸'}`; };
const rep = tag => { const c = ccInfo(K); console.log(`  ${tag.padEnd(24)} ${mode().padEnd(6)} ${where()} · 손 ${c ? c.hw.map(p => (p ? p.map(f2).join(',') : '-')).join(' | ') : '-'} · 발 ${c ? c.fb.map(p => (p ? p.map(f2).join(',') : '뜸')).join(' | ') : '-'}`); };
const cmd = (type, i, p) => { const n0 = seen.length; run(1, { look: p, cmd: [{ type, i, p, hold: true }] }); for (let w = 0; w < 240 && mode() === 'ground'; w++) run(1, { look: p }); settle(); const L = seen.slice(n0); if (E.VERB) for (const l of L) console.log('       ' + l);
  return { ok: L.some(l => /옮김 끝|붙음|잡음/.test(l)) || mode() !== 'ground', why: (L.find(l => /못 옮김|못함|닿지|없음|거부/.test(l)) || '').replace(/.*못 옮김: /, '') }; };
const holdKey = (k, sec) => { for (let i = 0; i < Math.round(sec * 120); i++) { run(1, k); if (K.act && K.act.kind !== 'cc') { for (let j = 0; j < 900 && mode() !== 'ground'; j++) run(1, k); break; } } settle(); };
const P = id => { const r = world.alley.route.find(q => q.id === id); return [r.p.x, r.p.y, r.p.z]; };
const put = (x, y, z, yaw) => { sim.reset({ pos: [x, y, z], yaw }); K = sim.climb; Object.assign(sim.opt, OPT); landT = 0; run(90); };
const res = [];
// 덕트(M2-4): 몸 마디가 덕트 상자 안에 든 가장 깊은 값(m) — 머리 꼭대기·목·가슴·팔
const { worldPos } = await imp('ik.js'), DUCT = world.boxes.find(x => x.name === 'Overhead service duct');
// p3d-0.22.5: 배관은 눌러서 붙는다 — 가장 가까운 배관의 가슴 높이를 오른손으로 누름
const { poles } = await imp('pole.js'), { ladders } = await imp('ladder.js');
const poleClick = () => { const b = sim.body, L = poles(world).reduce((a, x) => Math.hypot(x.axis.x - b.pos.x, x.axis.z - b.pos.z) < Math.hypot(a.axis.x - b.pos.x, a.axis.z - b.pos.z) ? x : a), p = [L.axis.x, b.pos.y + 1.3, L.axis.z]; run(1, { cmd: [{ type: 'hand', i: 1, p, w: p }] }); };
const ladClick = () => { const b = sim.body, L = ladders(world).reduce((a, x) => b.pos.distanceTo(x.c) < b.pos.distanceTo(a.c) ? x : a), p = [L.c.x, b.pos.y + 1.3, L.c.z]; run(1, { cmd: [{ type: 'hand', i: 1, p, w: p }] }); };
const ductIn = () => { const B = rig.bones, hd = worldPos(B.head); let w = 0; for (const p of [hd.clone().setY(hd.y + 0.23), ...['neck', 'chest', 'spine', 'upperArm.L', 'upperArm.R', 'foreArm.L', 'foreArm.R', 'hand.L', 'hand.R'].map(k => worldPos(B[k]))])
  w = Math.max(w, Math.min(p.x - DUCT.min.x, DUCT.max.x - p.x, p.y - DUCT.min.y, DUCT.max.y - p.y, p.z - DUCT.min.z, DUCT.max.z - p.z)); return w; };
const SCENES = {
  // 시작점: 야드에 서는가(바닥 높이 0)
  spawn() { put(...world.spawn.pos, world.spawn.yaw); rep('시작점'); return sim.body.onGround && Math.abs(sim.body.pos.y) < 0.05; },
  // 걷기: 시작점에서 앞(사다리·정비동 쪽)으로 4초 → 정비동 벽(게임 z 0.83)이나 발판 다리에서 멈추는가(뚫고 들어가지 않음)
  walk() { put(...world.spawn.pos, world.spawn.yaw); run(480, { mz: -1 }); run(30); rep('앞으로 4초 걸음'); return sim.body.pos.z > 0.83 - 0.05 && Math.abs(sim.body.pos.y) < 0.05; },
  // 난간: 동쪽 발판(3.42) 위에서 앞 난간(높이 0.92)을 향해 걸음 → 난간에서 멈춤
  rail() { put(3.0, 3.42, 1.6, 0); run(240, { mz: 1 }); run(30); rep('동쪽 발판 → 앞 난간'); return sim.body.pos.z < 2.795 + 0.02 && sim.body.pos.y > 3.3; },
  // 섬 턱: 동쪽 돌아가는 발판(3.42)에서 섬 턱(4.72) 두 손 → 발 턱 → W → 섬 위(4.72)에 섬
  island() { put(5.62, 3.42, 2.3, Math.PI); rep('섬 턱 앞');
    const a = cmd('hand', 0, P('service-step-left')); rep(`${a.ok ? '' : '✗ '}왼손 섬 턱 ${a.why}`); const b = cmd('hand', 1, P('service-step-right')); rep(`${b.ok ? '' : '✗ '}오른손 섬 턱 ${b.why}`);
    const c = cmd('foot', 0, P('service-step-foothold')); rep(`${c.ok ? '' : '✗ '}왼발 발 턱 ${c.why}`); const ci = ccInfo(K), held = !!ci && ci.hw.every(Boolean) && !!ci.fb[0] && Math.abs(ci.fb[0][1] - 4.05) < 0.08;
    // 턱 위 통로는 정비동 벽까지 0.64m — 보통 올라서기는 머리가 막혀, 좁은 모서리 웅크려 올라서기(p3d-0.21.3) → 일어서기
    holdKey({ cy: 1, mz: -1 }, 2.5); run(240); const up = mode() === 'ground' && Math.abs(sim.body.pos.y - 4.72) < 0.05; rep(`W 뒤 · 올라섬 ${up ? '예' : '아니오 — ' + (K.ccWhy || '')}`); return held && up; },
  // 중간 턱(섬 4.72): 양손 턱 + 왼발 발 턱
  // 옥상 턱: 섬 위(4.72)에서 압력탑 옥상 턱(6.55) 두 손 → W → 옥상 → 도착 판정(0.5초)
  tower() { put(6.7, 4.72, -1.2, Math.PI); rep('압력탑 앞');
    const a = cmd('hand', 0, P('final-grip-left')); rep(`${a.ok ? '' : '✗ '}왼손 옥상 턱 ${a.why}`); const b = cmd('hand', 1, P('final-grip-right')); rep(`${b.ok ? '' : '✗ '}오른손 옥상 턱 ${b.why}`);
    holdKey({ cy: 1, mz: -1 }, 2.5); run(240); rep('W 뒤'); run(50, { mz: -1 }); run(120); rep(`앞으로 걸음 · 도착 ${landT >= 0.5 ? '예' : '아니오'}`); return landT >= 0.5; },
  // 넘기: 동쪽 발판 위에서 화물 난간(윗면 4.34 · 발판 위 0.92m) 손 → 넘어가는가. 누르는 점 = 난간의 가까운 쪽(자료의 점 2.725는 두께 12.8cm의 가운데라 반대쪽 모서리가 골라짐 — 게임은 시선 쪽 모서리를 고른다)
  // 난간에 붙어 서서(걸어가 멈추는 자리) 누르면: 넘지 않고 물러서라는 안내
  vaultNear() { put(2.37, 3.42, 1.75, Math.PI / 2); const a = cmd('hand', 0, [2.67, 4.34, 1.75]); rep(`붙어 서서 누름 ${a.why}`); return mode() === 'ground' && /물러서/.test(a.why); },
  vault() { put(1.9, 3.42, 1.75, Math.PI / 2); rep('화물 난간 앞'); const a = cmd('hand', 0, [2.67, 4.34, 1.75]); run(120); rep(`난간 넘기 ${a.why}`); return sim.body.pos.x > 2.8 && sim.body.pos.y > 3.3; },
  // 사다리(M2-2): 사다리 앞(게임 z 3.6)에서 사다리 쪽으로 걸음 → 붙음 → W를 누르고 있음 → 위 발판(3.42)에 섬
  ladder() { put(-6.15, 0, 3.6, Math.PI); ladClick(); rep('사다리 앞'); let on = false, t = 0;
    for (; t < 1200; t++) { run(1, { mz: -1, cy: 1 }); if (K.act && K.act.lad) on = true; if (on && mode() === 'ground') break; } run(60); rep(`W ${(t / 120).toFixed(1)}초 뒤`); return on && Math.abs(sim.body.pos.y - 3.42) < 0.05 && sim.body.pos.z < 2.6; },
  // 사다리 내려가기: 붙어 반복 한 번 오르고 S를 누르고 있음 → 땅에 섬
  ladderDown() { put(-6.15, 0, 3.6, Math.PI); ladClick(); let top = -1; for (let t = 0; t < 190; t++) { run(1, { mz: -1, cy: 1 }); if (K.act && K.act.lad) top = Math.max(top, K.act.plan.r1); } rep(`1.6초 오름 · 발 가로대 ${top}`);
    let t = 0; for (; t < 1200 && mode() !== 'ground'; t++) run(1, { cy: -1 }); run(60); rep(`S ${(t / 120).toFixed(1)}초 뒤`); return mode() === 'ground' && Math.abs(sim.body.pos.y) < 0.05 && top >= 3; },
  // 사다리 손 놓기: 오르다 Space → 떨어져 땅에 섬
  ladderDrop() { put(-6.15, 0, 3.6, Math.PI); ladClick(); for (let t = 0; t < 180; t++) run(1, { mz: -1, cy: 1 }); const y0 = sim.body.pos.y; run(1, { jump: true }); for (let t = 0; t < 360; t++) run(1); rep(`손 놓음(몸 높이 ${f2(y0)}에서)`); return y0 > 0.5 && mode() === 'ground' && Math.abs(sim.body.pos.y) < 0.05; },
  // 세로 배관(M2-3): 배관 앞(게임 z 4.7)에서 배관 쪽으로 걸음 → 붙음 → W를 누르고 있음 → 꼭대기에서 옆 발판 턱으로 건너 잡음 → W 올라서기 → 발판(3.42)에 섬
  pole() { put(4.92, 0, 4.7, Math.PI); poleClick(); rep('배관 앞'); let on = false, hang = false, top = 0, t = 0, n0 = seen.length;
    for (; t < 2400; t++) { run(1, { mz: -1, cy: 1 }); if (K.act && K.act.pole) { on = true; top = Math.max(top, K.act.oy); } else if (on && K.act && K.act.kind === 'cc') hang = true; if (on && mode() === 'ground') break; }
    run(60); if (E.VERB) for (const l of seen.slice(n0)) console.log('       ' + l); rep(`W ${(t / 120).toFixed(1)}초 뒤 · 배관 최고 틀 ${f2(top)} · 건너 잡음 ${hang}`); return on && hang && Math.abs(sim.body.pos.y - 3.42) < 0.05 && sim.body.pos.z < 3.1; },
  // p3d-0.22.5 배관 쪽으로 걷기만 하면(W) 붙지 않음 — 누르지 않았으므로
  ladderNoWalk() { put(-6.15, 0, 3.6, Math.PI); let on = false; for (let t = 0; t < 360; t++) { run(1, { mz: -1, cy: 1 }); if (K.act && K.act.lad) on = true; } rep(`3초 걸음 · 붙음 ${on}`); return !on; },
  poleNoWalk() { put(4.92, 0, 4.7, Math.PI); let on = false; for (let t = 0; t < 360; t++) { run(1, { mz: -1, cy: 1 }); if (K.act && K.act.pole) on = true; } rep(`3초 걸음 · 붙음 ${on}`); return !on; },
  // 배관 내려가기: 2초 오르고 S를 누르고 있음 → 땅에 섬
  poleDown() { put(4.92, 0, 4.7, Math.PI); poleClick(); let top = 0; for (let t = 0; t < 240; t++) { run(1, { mz: -1, cy: 1 }); if (K.act && K.act.pole) top = Math.max(top, K.act.plan.to); } rep(`2초 오름 · 틀 ${f2(top)}`);
    let t = 0; for (; t < 1200 && mode() !== 'ground'; t++) run(1, { cy: -1 }); run(60); rep(`S ${(t / 120).toFixed(1)}초 뒤`); return mode() === 'ground' && Math.abs(sim.body.pos.y) < 0.05 && top > 1; },
  // 배관 손 놓기: 오르다 Space → 떨어져 땅에 섬
  poleDrop() { put(4.92, 0, 4.7, Math.PI); poleClick(); for (let t = 0; t < 200; t++) run(1, { mz: -1, cy: 1 }); const y0 = sim.body.pos.y; run(1, { jump: true }); for (let t = 0; t < 360; t++) run(1); rep(`손 놓음(몸 높이 ${f2(y0)}에서)`); return y0 > 0.5 && mode() === 'ground' && Math.abs(sim.body.pos.y) < 0.2; },
  // 철봉(M2-3): 출발 발판(3.42)에서 철봉 쪽(+x)으로 걸음 → 뛰어 매달림 → W를 누르고 있음 → 철봉 넷을 건너 도착 발판(x 0.97 넘어)에 섬
  bars() { put(-4.4, 3.42, 1.89, Math.PI / 2); rep('철봉 앞'); let on = false, top = 0, t = 0, n0 = seen.length;
    for (; t < 2400; t++) { run(1, { mx: 1, cy: 1 }); if (K.act && K.act.bars) { on = true; top = Math.max(top, K.act.i + 1); } if (on && mode() === 'ground') break; }
    run(60); if (E.VERB) for (const l of seen.slice(n0)) console.log('       ' + l); rep(`W ${(t / 120).toFixed(1)}초 뒤 · 지난 철봉 ${top}`); return on && top === 4 && Math.abs(sim.body.pos.y - 3.42) < 0.05 && sim.body.pos.x > 0.97; },
  // 철봉 내려오기: 매달린 뒤 S → 출발 발판에 섬
  barsBack() { put(-4.4, 3.42, 1.89, Math.PI / 2); let on = false; for (let t = 0; t < 360; t++) { run(1, { mx: 1 }); if (K.act && K.act.bars) on = true; } rep('매달림');
    let t = 0; for (; t < 600 && mode() !== 'ground'; t++) run(1, { cy: -1 }); run(60); rep(`S ${(t / 120).toFixed(1)}초 뒤`); return on && mode() === 'ground' && Math.abs(sim.body.pos.y - 3.42) < 0.05 && sim.body.pos.x < -3.4; },
  // 철봉 손 놓기: 건너다 Space → 떨어짐
  // 좁은 통로 + 덕트(M2-4): 섬 위 좁은 턱(z 1.67)에서 동쪽으로 걸어 모퉁이(x 6.98) → 덕트 쪽(-z)으로 걸어 숙여 지나감 → 덕트 너머(z < -1.2)에 섬 · 덕트에 든 몸 0
  duct() { put(5.64, 4.72, 1.67, Math.PI / 2); rep('좁은 턱 서쪽 끝'); run(Math.round(1.34 / 1.9 * 120) + 20, { mx: 1 }); run(30); rep('좁은 턱 동쪽 모퉁이'); let on = false, deep = 0, t = 0;
    for (; t < 1500; t++) { run(1, { mz: -1 }); if (K.act && K.act.duck) on = true; deep = Math.max(deep, ductIn()); if (on && mode() === 'ground') break; } run(60);
    rep(`앞으로 ${(t / 120).toFixed(1)}초 · 덕트에 든 몸 ${(deep * 100).toFixed(1)}cm`); return on && mode() === 'ground' && Math.abs(sim.body.pos.y - 4.72) < 0.05 && sim.body.pos.z < -1.2 && deep < 0.01; },
  // 덕트 물러나기: 숙여 들어가 멈춤 → 뒤로(S) → 덕트 앞에 섬
  ductBack() { put(6.98, 4.72, 1.3, Math.PI); let deep = 0; for (let t = 0; t < 600 && !(K.act && K.act.duck && K.act.plan.kind === 'fwd'); t++) { run(1, { mz: -1 }); deep = Math.max(deep, ductIn()); } for (let t = 0; t < 120; t++) { run(1); deep = Math.max(deep, ductIn()); } rep(`숙여 들어가 멈춤 ${K.act && K.act.duck ? K.act.plan.kind : mode()}`);
    let t = 0; for (; t < 900 && mode() !== 'ground'; t++) { run(1, { cy: -1 }); deep = Math.max(deep, ductIn()); } run(60); rep(`S ${(t / 120).toFixed(1)}초 뒤 · 덕트에 든 몸 ${(deep * 100).toFixed(1)}cm`);
    return mode() === 'ground' && Math.abs(sim.body.pos.y - 4.72) < 0.05 && sim.body.pos.z > 0.3 && deep < 0.01; },
  // 옥상 점프(선택 경로 · README 5): 압력탑 옥상에서 수신동 쪽(-x)으로 달리다 모서리 앞에서 Space → 1.71m 틈을 건너 수신동 옥상(6.50)에 섬
  roofJump() { put(6.6, 6.55, -3.08, -Math.PI / 2); let t = 0; for (; t < 240 && sim.body.pos.x > 5.0; t++) run(1, { mx: -1, run: true }); run(8, { mx: -1, run: true, jump: true }); run(240); rep('달려 뛰기'); return mode() === 'ground' && Math.abs(sim.body.pos.y - 6.5) < 0.05 && sim.body.pos.x < 2.7; },
  barsDrop() { put(-4.4, 3.42, 1.89, Math.PI / 2); for (let t = 0; t < 1200 && !(K.act && K.act.bars && K.act.i === 1 && K.act.seg === 'swing'); t++) run(1, { mx: 1, cy: 1 }); const i = K.act && K.act.bars ? K.act.i + 1 : 0; run(1, { jump: true }); for (let t = 0; t < 480; t++) run(1); rep(`철봉 ${i}에서 손 놓음`); return i === 2 && mode() === 'ground' && sim.body.pos.y < 3; },
};
for (const [n, f] of Object.entries(SCENES)) { if (E.SCENE && E.SCENE !== n) continue; console.log(`— ${n}`); let ok = false; try { ok = f(); } catch (e) { console.log('  오류', e.message); } res.push([n, ok]); }
console.log('결과: ' + res.map(([n, ok]) => `${n} ${ok ? '통과' : '실패'}`).join(' · '));
