// p3d-0.22.9 맵 검사기(맵 설계 계획 2단계) — 스크립트 입력(사람 손 아님).
//   게임과 같은 설정으로 시작 자리에서 실제 입력(손 클릭 · 발 클릭 · W · 걷기 · 뛰어 잡기 · 배관)을 넣어 갈 수 있는 자세를 넓게 찾는다.
//   자세마다 계산 상태를 저장해 두고(sim.save — p3d-0.22.9) 거기서 다음 동작을 하나씩 해 본다. 판정은 모두 게임 걸음(손발이 실제로 잡고 디딤 · 몸 충돌 포함).
//   찾은 자세와 이동으로 그래프를 만들고: 정상(도착 지붕)까지 이어지는 자세(살아 있음) · 높이 경계마다 정상까지 이어지는 서로 떨어진 통로 수 · 합류점(서는 면) · 막다른 곳 · 이동 단계(닿는 범위 단계표).
//   한계(문서에 적음): 자세는 칸(가로 1m · 높이 0.5m)마다 몇 개만 펼친다 · 벽에서 뛰어 잡기는 아직 안 함 · 발은 모서리 윗면과 벽면 몇 점만 해 본다.
// 사용: [MAP=quay|quay8|alley|pump|natrock|scan|rock|cliff|snow|crag|gorge|crack] [START=x,z] [SEED=1] [MAXN=2500] [MAXT=1800(초)] [ORDER=top] [CELL=3] [XR=x0,x1] [OUT=파일.json] [VERB=1] node test/map_check.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const THREE = await import('three'); const { buildCharacter, DIM } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld, alleyLanded } = await imp('alley.js'), { reachProbe } = await imp('climb.js');
const { CC } = await imp('clipclimb.js'), { poles } = await imp('pole.js'), { walkable, groundWalk } = await imp('world.js');
const { terrGround, TERR: TERRC } = await imp('terrain.js');
// p3d-0.23.7 WALKDEG=도(걷는 면 기울기 한도를 바꿔 견줘 보기 — 게임 기본 40°는 그대로) · START3=x,y,z(시작 자리 세 좌표) · WALKTEST="x,z;x,z"(그 자리부터 차례로 걸어 보고 끝냄)
if (E.WALKDEG) TERRC.WALK_NY = Math.cos(+E.WALKDEG * Math.PI / 180);
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json'))) { console.log('받은 동작 자료 없음'); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const MAPS = { quay: '부두사무동_R7', quay8: '부두사무동_R8', alley: '골목_p3d-0.17.38', pump: '양수장_p3d-0.20.0' }, rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
// p3d-0.23.1 MAP=natrock(자연 바위 시험장 · SEED) = 면 지형(terrain.js)
// p3d-0.23.3 MAP=scan(스캔 바위 — tools/scan_map.mjs · Poly Haven 원본은 assets_local/polyhaven)
// p3d-0.23.5 MAP=rock|cliff|snow|crag = GPT 자연 지형(docs/자연지형/<MAP> 충돌 GLB → tools/terrain_lib.mjs) · 정상 = 도착 범위에 섬(landed) · START=x,z(시작 자리 — 암장 길마다)
const TERR = ['rock', 'cliff', 'snow', 'crag', 'gorge'].includes(E.MAP) || E.MAP === 'crack';
const SCAN = E.MAP === 'scan', NAT = E.MAP === 'natrock' || SCAN || TERR, DIR = NAT ? null : path.join(HERE, '../docs', MAPS[E.MAP || 'quay']), trav = !NAT && fs.existsSync(path.join(DIR, 'traversal.json')) ? rd('traversal.json') : null;
// p3d-0.23.6 MAP=crack = 크랙 시험 벽(test/crack_wall.mjs — 손 자리가 파인 가로 틈뿐)
const world = E.MAP === 'crack' ? (await imp('terrain.js')).makeTerrainWorld((await import(pathToFileURL(path.join(HERE, 'crack_wall.mjs')).href)).crackWall()) : TERR ? (await imp('terrain.js')).makeTerrainWorld((await import(pathToFileURL(path.join(HERE, '../tools/terrain_lib.mjs')).href)).terrainFromFolder(path.join(HERE, '../docs/자연지형', E.MAP)).out) : NAT ? (await imp('terrain.js')).makeTerrainWorld(SCAN ? (await import(pathToFileURL(path.join(HERE, '../tools/scan_map.mjs')).href)).scanMap() : (await imp('natrock.js')).natRock(+(E.SEED || 1))) : makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json'), trav }, { gripAll: true }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
const OPT = { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true };
const V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => v.toFixed(2), ARM = DIM.upperArm + DIM.foreArm, K = () => sim.climb;
if (E.START) { const [sx, sz] = E.START.split(',').map(Number); world.spawn = { ...world.spawn, pos: [sx, world.spawn.pos[1], sz] }; }
if (E.START3) world.spawn = { ...world.spawn, pos: E.START3.split(',').map(Number) };
sim.reset(world.spawn); Object.assign(sim.opt, OPT);
// p3d-0.23.9 PEN=1 = 바위 관통 검사(test/pen_mon.mjs · 면 지형만) · JOINT=1 = 관절 범위 검사(test/joint_mon.mjs)
const ccMode = () => { const k = sim.climb; return k.act ? (k.act.kind === 'cc' ? 'cc·' + k.act.mode : k.act.kind) : k.on ? 'wall' : 'ground'; };
if (E.PEN && world.terrain) (await import('./pen_mon.mjs')).attachPen(sim, rig, world.terrain, { mode: ccMode });
if (E.JOINT) (await import('./joint_mon.mjs')).attachJoint(sim, rig, { mode: ccMode });
// ---- 입력(m2_quay_run과 같은 꼴)
let evs = []; const mode = () => { const k = K(); return k.act ? (k.act.kind === 'cc' ? k.act.mode : k.act.kind) : k.on ? 'wall' : 'ground'; };
let steps = 0; const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { steps++; const cmd = inp.cmd && i === 0 ? inp.cmd : [], x = { mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd }; sim.step(x); for (const e of K().events) if (e.type === 'cc' || e.type === 'mantle' || e.why) evs.push(e.why || e.type); } };
const settle = () => { let w = 0; while (mode() !== 'idle' && mode() !== 'ground' && w < 900) { run(1); w++; } run(+(E.SETTLE || 6)); };
const cmd = (type, i, p) => { run(1, { look: p, cmd: [{ type, i, p, hold: true }] }); for (let w = 0; w < 240 && mode() === 'ground'; w++) run(1, { look: p }); settle(); };
const holdKey = (k, sec) => { for (let i = 0; i < Math.round(sec * 120); i++) { run(1, k); const a = K().act; if (a && a.kind !== 'cc') { for (let j = 0; j < 900 && mode() !== 'ground'; j++) run(1, k); break; } } settle(); };
// p3d-0.23.7 걷다가 단 올라서기(바위 단 포함)가 시작되면 끝날 때까지 두고 이어 걷는다
const walkTo = (x, z, tol = 0.1) => { let best = 1e9, still = 0; for (let t = 0; t < 2400; t++) { if (mode() === 'step') { for (let j = 0; j < 600 && mode() === 'step'; j++) run(1); best = 1e9; still = 0; continue; }
    const b = sim.body.pos, dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < tol || mode() !== 'ground') break;
    if (d < best - 0.01) { best = d; still = 0; } else if (++still > 180) return false; const k = Math.min(1, d / 0.4 + 0.25); run(1, { mx: dx / d * k, mz: dz / d * k }); } run(30); return mode() === 'ground'; };
// ---- 상태
const landed = () => alleyLanded(world, sim.body, K().on || K().act);
// p3d-0.23.4 스캔 바위는 앞면 한 장(올라설 윗면 없음): 손이 맨 위 손 턱 높이 0.3m 안에 닿은 벽 자세를 정상으로 센다(도착 점 = 맨 위 손 턱 − 2.2m · terrain.js landing)
//   정상 문턱은 몸과 가로(x) 1m 안 맨 위 손 턱(앞뒤 z는 안 봄 — 땅에 선 몸은 바위에서 멀어 둘레로 재면 낮은 턱만 듦) − 0.3m — 바위·길마다 높이가 달라서(나마콸란드 5~6.6m · 산비탈 10m · 처음엔 전체 맨 위 하나라 나마콸란드 길은 정상으로 못 셌다)
const SCAN_HOLDS = SCAN ? world.boxes.filter(b => b.terrHold != null).map(b => [(b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2]) : [];
const SCAN_TOP = SCAN ? world.alley.landing.min.y + 2.2 - 0.3 : null;
const scanTop = b => { let t = -1e9; for (const h of SCAN_HOLDS) if (Math.abs(h[0] - b.x) < 1) t = Math.max(t, h[1]); return t > -1e8 ? Math.min(SCAN_TOP, t - 0.3) : SCAN_TOP; };
const standBox = () => { const p = sim.body.pos; let best = null; for (const b of world.boxes) if (p.x >= b.min.x - 0.05 && p.x <= b.max.x + 0.05 && p.z >= b.min.z - 0.05 && p.z <= b.max.z + 0.05 && Math.abs(b.max.y - p.y) < 0.04 && (!best || b.max.y > best.max.y)) best = b; return best; };
const boxId = b => (b ? `${b.name || b.kind}@${f2(b.min.x)},${f2(b.min.z)}` : '?');
const CELL = +(E.CELL || 3), q = (v, s) => Math.round(v / s);
// p3d-0.22.12 벽 자세 칸 = 몸 자리 + 위 손 높이 + 아래 손 높이(몸이 그대로인 채 두 손을 윗모서리에 모은 자세가 앞 자세 칸에 묻혀 W를 못 해 보던 것 — 부두 R8 L4~L6 4.3m 턱)
function describe() { const m = mode(), b = sim.body.pos;
  if (m === 'ground' && sim.body.onGround) { const sb = standBox(); return { kind: 'stand', key: `S:${boxId(sb)}:${q(b.x, 3)},${q(b.z, 3)}`, cell: `S:${boxId(sb)}:${q(b.x, 3)},${q(b.z, 3)}`, y: b.y, top: b.y, pos: b.toArray(), box: sb ? sb.name || sb.kind : '?', summit: landed() }; }
  const A = K().act; if (m === 'idle' && A && A.kind === 'cc') { const hw = A.hw.map(p => p && p.toArray()), fb = A.fb.map(p => p && p.toArray()), top = Math.max(...A.hw.filter(Boolean).map(p => p.y));
    return { kind: 'wall', key: `W:${hw.map(p => (p ? p.map(v => q(v, 0.3)).join(',') : '-')).join('|')}/${fb.map(p => (p ? q(p[1], 0.4) : '-')).join('|')}`, cell: `W:${q(b.x, 1)},${q(b.y, 0.5)},${q(b.z, 1)}/${q(top, 0.3)},${q(Math.min(...A.hw.filter(Boolean).map(p => p.y)), 0.3)}`, y: b.y, top, pos: b.toArray(), hw, fb, summit: SCAN_TOP !== null && top >= scanTop(b) }; }
  return null; }
const nodes = [], byKey = new Map(), cellN = new Map(), edges = [], queue = []; let nExp = 0;
function addNode(d, via) { let n = byKey.get(d.key); if (n) return { n, fresh: false };
  const c = cellN.get(d.cell) || []; if (c.length >= (d.kind === 'stand' ? 1 : CELL)) return { n: c[0], fresh: false, merged: true };
  n = { id: nodes.length, ...d, snap: sim.save(), via }; nodes.push(n); byKey.set(d.key, n); c.push(n); cellN.set(d.cell, c); if (!d.summit) queue.push(n); return { n, fresh: true }; }
// ---- 이동 후보
const TIER = { direct: 0, body: 1, wasd: 2, jump: 3, ground: 1, walk: 0, up: 1, pole: 1, step: 1 };
// p3d-0.23.4 XR=x0,x1: 손·발 모서리 점을 그 가로 범위 안으로만(한 길씩 따로 재기 — 스캔 바위는 넓게 보면 너무 느림)
const XR = E.XR ? E.XR.split(',').map(Number) : null;
// p3d-0.23.4 땅에서 손 잡기: 턱 앞 0.5m까지 못 걸어가도(바위 발치가 울퉁불퉁) 멈춘 자리에서 누름 — 게임 땅 클릭은 스스로 다가가 붙음
const edgePts = (filter0, step, mid = false) => { const filter = XR ? (p, e) => p.x >= XR[0] && p.x <= XR[1] && filter0(p, e) : filter0; const out = []; for (const e of reachProbe.edges(sim)) { const ab = e.b.clone().sub(e.a), L = ab.length(); if (L < 0.08) continue; const m = Math.min(0.06, L / 2), k = Math.max(1, Math.floor((L - 2 * m) / step));
  for (const t of [...Array(k + 1).keys()].map(j => (k ? j / k : 0.5)).concat(mid && k ? [0.5] : [])) { const p = e.a.clone().addScaledVector(ab, (m + (L - 2 * m) * t) / L); if (filter(p, e)) out.push({ p, e }); } } return out; };
function wallMoves(n) { { const A = K().act; if (E.VERB > 1) console.log(`  벽 자세 ${n.id} n ${A.n.toArray().map(f2)} hw ${JSON.stringify(n.hw)} 모서리 ${reachProbe.edges(sim).length}`); } const A = K().act, sh = ['L', 'R'].map(s => rig.bones[`upperArm.${s}`].getWorldPosition(V(0, 0, 0))), out = [], hy = Math.min(...A.hw.filter(Boolean).map(p => p.y)), hip = sim.body.pos;
  // 손: 어깨에서 팔 + 0.8m 안의 모서리 점(0.35m 간격) → 클릭 판정(ccReach)이 그냥·몸인 것 · 손마다 위 셋(가로로 퍼지게) · 옆 둘(왼·오른)
  for (const i of [0, 1]) { const C = [];
    for (const { p, e } of edgePts((p, e) => e.n.dot(A.n) >= CC.FACE && p.distanceTo(sh[i]) < ARM + 0.8 && !(A.hw[i] && p.distanceTo(A.hw[i]) < 0.2), 0.35)) { const r = reachProbe.limb(sim, i, p); if (E.VERB > 1) console.log(`    손${i} ${p.toArray().map(f2)} ${r.tier} ${r.why || ''}`); if (r.tier === 'direct' || r.tier === 'body') C.push({ p, tier: r.tier, dy: p.y - (A.hw[i] ? A.hw[i].y : hy), dx: p.clone().sub(hip).dot(V(-A.n.z, 0, A.n.x)) }); else if (r.tier === 'wasd') n.wasd = (n.wasd || 0) + 1; }
    const up = C.filter(c => c.dy > 0.15).sort((a, b) => b.dy - a.dy), pick = [];
    for (const c of up) if (pick.length < 3 && pick.every(o => Math.abs(o.dx - c.dx) > 0.3 || Math.abs(o.dy - c.dy) > 0.3)) pick.push(c);
    const side = C.filter(c => Math.abs(c.dy) <= 0.15); for (const s of [-1, 1]) { const c = side.filter(c => c.dx * s > 0.2).sort((a, b) => Math.abs(b.dx) - Math.abs(a.dx))[0]; if (c) pick.push(c); }
    for (const c of pick) out.push({ type: 'hand', i, p: c.p.toArray(), tier: c.tier }); }
  // 발: 손 아래 0.4~1.9m · 몸에서 가로 0.7m 안의 모서리 윗면 점 + 벽면(몸 아래 세 높이) → 클릭 판정이 그냥·몸 · 발마다 높은 쪽 셋
  for (const i of [0, 1]) { const C = [], pts = edgePts((p, e) => e.n.dot(A.n) > 0.7 && p.y < hy - 0.4 && p.y > hy - 1.9 && Math.hypot(p.x - hip.x, p.z - hip.z) < 1.0, 0.3).map(o => o.p);
    for (const dy of [-0.5, -0.8, -1.1]) pts.push(V(hip.x + (i ? -0.15 : 0.15) * A.n.z, hip.y + dy, hip.z + (i ? 0.15 : -0.15) * A.n.x).addScaledVector(A.n, -0.35));
    for (const p of pts) { const r = reachProbe.limb(sim, 2 + i, p); if (r.tier === 'direct' || r.tier === 'body') C.push({ p, tier: r.tier }); }
    C.sort((a, b) => b.p.y - a.p.y); const pick = []; for (const c of C) if (pick.length < 3 && pick.every(o => o.p.distanceTo(c.p) > 0.25)) pick.push(c);
    for (const c of pick) out.push({ type: 'foot', i, p: c.p.toArray(), tier: c.tier }); }
  out.push({ type: 'W', tier: 'up' }); return out; }
const standOk = (x, z, s) => { const g = groundWalk(world, x, z, s + 0.3); if (!g.box || Math.abs(g.y - s) > 0.35) return false; for (const y of [s + 0.5, s + 1.2]) if (world.boxes.some(b => b.kind !== 'floor' && x > b.min.x - 0.2 && x < b.max.x + 0.2 && z > b.min.z - 0.2 && z < b.max.z + 0.2 && y > b.min.y && y < b.max.y)) return false; return true; };
// p3d-0.22.12 같은 높이 면을 따라 걷기(부두 R8 22.8m 가운데 착지 → 연결부 → 앞 다리 → 서쪽 착지처럼 꺾인 길) — 곧은 길이 막히면 0.25m 칸으로 길을 찾아 칸마다 걸어감
// 캐시 칸은 1cm — 0.25m 칸이면 그 칸에서 처음 물은 점의 답이 남아 앞서 돌린 판에 따라 걷는 길이 달라짐(다시 틀기 입구 5가 입구 4 다음에만 실패)
const flatC = new Map(), flat = (x, z, s) => { const k = `${q(x, 0.01)},${q(z, 0.01)},${q(s, 0.01)}`; let v = flatC.get(k);
  if (v === undefined) { v = standOk(x, z, s) && [[0.18, 0], [-0.18, 0], [0, 0.18], [0, -0.18]].every(([a, c]) => { const g = groundWalk(world, x + a, z + c, s + 0.3); return g.box && Math.abs(g.y - s) < 0.06; }); flatC.set(k, v); } return v; };
function goTo(x, z, tol = 0.1) { const b = sim.body.pos, s = b.y, L = Math.hypot(x - b.x, z - b.z), n = Math.ceil(L / 0.25);
  let straight = true; for (let i = 1; i <= n && straight; i++) straight = flat(b.x + (x - b.x) * i / n, b.z + (z - b.z) * i / n, s);
  if (straight || !flat(x, z, s)) return walkTo(x, z, tol);
  const G = 0.25, x0 = Math.min(b.x, x) - 6, z0 = Math.min(b.z, z) - 6, W = Math.ceil((Math.max(b.x, x) + 6 - x0) / G), H = Math.ceil((Math.max(b.z, z) + 6 - z0) / G), id = (i, j) => i * H + j;
  const si = Math.round((b.x - x0) / G), sj = Math.round((b.z - z0) / G), ti = Math.round((x - x0) / G), tj = Math.round((z - z0) / G), prev = new Map([[id(si, sj), -1]]), Q = [[si, sj]];
  while (Q.length && !prev.has(id(ti, tj))) { const [i, j] = Q.shift(); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + c; if (u < 0 || v < 0 || u >= W || v >= H || prev.has(id(u, v)) || !flat(x0 + u * G, z0 + v * G, s)) continue; prev.set(id(u, v), id(i, j)); Q.push([u, v]); } }
  if (!prev.has(id(ti, tj))) return false;
  const path = []; for (let c = id(ti, tj); c !== -1; c = prev.get(c)) path.unshift([x0 + Math.floor(c / H) * G, z0 + (c % H) * G]);
  // 꺾이는 칸만 거쳐 감
  const way = path.filter((p, k) => k === path.length - 1 || (k > 0 && (p[0] - path[k - 1][0]) * (path[k + 1][1] - p[1]) !== (p[1] - path[k - 1][1]) * (path[k + 1][0] - p[0])));
  for (const [wx, wz] of way.slice(0, -1)) if (!walkTo(wx, wz, 0.2)) return false; return walkTo(x, z, tol); }
// p3d-0.23.4 다가설 자리: 턱 앞 0.5m · 면 지형(바위 발치가 울퉁불퉁 — 앞 0.5m가 바위)이면 0.8·1.1m도 — 게임 땅 클릭은 거기서 스스로 다가가 붙음
const grabAp = (p, e, s) => (world.terrain ? [0.5, 0.8, 1.1] : [0.5]).find(a => standOk(p.x + e.n.x * a, p.z + e.n.z * a, s)) || 0;
function standMoves(n) { const b = sim.body.pos.clone(), s = b.y, out = [], R = 9;
  // 땅에서 손 잡기(클릭 — 다가가 붙음) · 높은 턱은 Space 모았다 뛰어 잡기 — 2m 칸마다 하나
  //   p3d-0.22.12 턱 점은 0.5m 간격 + 가운데(1m 간격이면 2m 턱의 양 끝 모서리만 봄 — 두 손이 다 들어가는 가운데가 빠짐) · 뛰어 잡기는 턱 앞 0.3m에서 뜀(0.5m면 2.7m 턱에 못 닿음 — 부두 R8 20.1m 섬 → 22.8m 받침. 0.25~0.35m에서 잡힘)
  //   다가설 자리(턱 앞 0.5m)가 지금 면과 같은 높이로 걸어 닿는 땅이고 몸이 들어갈 틈이 있을 때만(아니면 걸어 보지 않음)
  //   칸 안에서는 가까운 점 — 턱 끝 0.35m 안(다른 손이 들어갈 자리 없음)은 1m 멀게 침
  const gk = o => Math.hypot(o.p.x - b.x, o.p.z - b.z) + (Math.min(o.p.distanceTo(o.e.a), o.p.distanceTo(o.e.b)) < 0.35 ? 1 : 0);
  const seen = new Set(); for (const { p, e } of edgePts((p, e) => Math.abs(e.n.y) < 0.5 && p.y > s + 1.1 && p.y < s + 3.3 && Math.hypot(p.x - b.x, p.z - b.z) < R && grabAp(p, e, s), 0.5, true).sort((u, v) => gk(u) - gk(v))) { const k = `${q(p.x, 2)},${q(p.y - s, 1)},${q(p.z, 2)},${e.n.x},${e.n.z}`; if (seen.has(k)) continue; seen.add(k);
    out.push({ type: p.y < s + 2.35 ? 'grab' : 'jumpgrab', p: p.toArray(), n: [e.n.x, e.n.z], ap: grabAp(p, e, s), tier: p.y < s + 2.35 ? 'ground' : 'jump' }); }
  // 낮은 단 올라서기 · 이어진 다른 면: 설 수 있는 윗면 s+0.1~1.05 · 가로 R 안 — 상자마다 가까운 점으로 걸어 들어감
  for (const x of world.boxes) { if (x.kind === 'floor' || !walkable(x) || x.max.y < s + 0.1 || x.max.y > s + 1.05 || (x.max.x - x.min.x) < 0.5 || (x.max.z - x.min.z) < 0.5) continue; const cx = THREE.MathUtils.clamp(b.x, x.min.x + 0.3, x.max.x - 0.3), cz = THREE.MathUtils.clamp(b.z, x.min.z + 0.3, x.max.z - 0.3);
    if (Math.hypot(cx - b.x, cz - b.z) < R && standOk(cx, cz, x.max.y)) out.push({ type: 'step', to: [cx, cz], box: x.name, tier: 'step' }); }
  // 배관(세로 물체): 붙어 오름 → 꼭대기에서 A·D
  for (const L of poles(world)) if (Math.hypot(L.axis.x - b.x, L.axis.z - b.z) < R && L.bottom < s + 1.5 && L.top > s + 1.8) for (const cx of [-1, 1]) out.push({ type: 'pole', id: L.id || 'pole', ax: [L.axis.x, L.axis.z], n: [L.n.x, L.n.z], cx, tier: 'pole' });
  // 같은 면의 다른 곳으로 걷기(6m 간격 — 면이 넓을 때)
  // p3d-0.22.12 같은 높이로 이어진 다른 면(연결부·다리)으로 걷기 — 면마다 가까운 점
  { const cur = standBox(); for (const x of world.boxes) { if (x === cur || x.kind === 'floor' || !walkable(x) || Math.abs(x.max.y - s) > 0.05 || (x.max.x - x.min.x) < 0.5 || (x.max.z - x.min.z) < 0.5) continue;
    const cx = THREE.MathUtils.clamp(b.x, x.min.x + 0.3, x.max.x - 0.3), cz = THREE.MathUtils.clamp(b.z, x.min.z + 0.3, x.max.z - 0.3); if (Math.hypot(cx - b.x, cz - b.z) < 15 && flat(cx, cz, s)) out.push({ type: 'walk', to: [cx, cz], box: x.name, tier: 'walk' }); } }
  // p3d-0.23.7 면 지형: 바위 비탈을 걸어 오르기(게임 걷기 그대로) — 도착 범위 가운데 쪽 곧장(15m 안) + 여덟 방향 3m 가운데 지금보다 0.3m 넘게 높은 걸을 수 있는 면(협곡 R4 슬랩·정상 둘레 — 전에는 상자 면만 걸어 봄)
  if (world.terrain) { const L = world.alley && world.alley.landing, to = [];
    if (L) { const cx = (L.min.x + L.max.x) / 2, cz = (L.min.z + L.max.z) / 2; if (Math.hypot(cx - b.x, cz - b.z) < 15) to.push([cx, cz]); }
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, x = b.x + 3 * Math.cos(a), z = b.z + 3 * Math.sin(a), g = terrGround(world.terrain, x, z, s + 1.5); if (g && g.y > s + 0.3) to.push([x, z]); }
    for (const t of to) out.push({ type: 'walk', to: t, tier: 'walk' }); }
  const sb = standBox(); if (sb && sb.kind === 'floor') for (const [dx, dz] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) if (standOk(b.x + dx, b.z + dz, s)) out.push({ type: 'walk', to: [b.x + dx, b.z + dz], tier: 'walk' });
  return out; }
// ---- 이동 해 보기(그 자세의 저장에서)
function doMove(m) { evs = [];
  if (m.type === 'hand' || m.type === 'foot') cmd(m.type, m.i, m.p);
  else if (m.type === 'W') holdKey({ cy: 1, mz: -1 }, 2.5);
  // p3d-0.23.5 몸 위로 잠깐(다시 넣기에서만 — 손이 안 닿을 때)
  else if (m.type === 'body') { run(Math.round(m.sec * 120), m.key); settle(); }
  else if (m.type === 'grab' || m.type === 'jumpgrab') { const [nx, nz] = m.n, ap = m.type === 'grab' ? (m.ap || 0.5) : Math.max(0.3, (m.ap || 0.5) - 0.2); if (!goTo(m.p[0] + nx * ap, m.p[2] + nz * ap) && (m.type !== 'grab' || mode() !== 'ground')) return '못 걸어감'; run(10, { mx: -nx, mz: -nz }); run(20);
    if (m.type === 'grab') cmd('hand', 0, m.p); else { run(40, { jump: true, look: m.p }); run(1, { jump: true, look: m.p, cmd: [{ type: 'hand', i: 0, p: m.p, hold: true }] }); run(60, { jump: true, look: m.p }); run(1, { jump: false }); let w = 0; while (w++ < 240 && !(K().act && K().act.kind === 'cc' && mode() !== 'ground')) run(1); settle(); } }
  else if (m.type === 'step') { if (!walkTo(m.to[0], m.to[1])) { for (let t = 0; t < 360 && !(K().act && K().act.step); t++) { const b = sim.body.pos, dx = m.to[0] - b.x, dz = m.to[1] - b.z, d = Math.hypot(dx, dz) || 1; run(1, { mx: dx / d, mz: dz / d }); } settle(); run(30); } }
  else if (m.type === 'walk') { if (!goTo(m.to[0], m.to[1], 0.3)) return '못 걸어감'; }
  else if (m.type === 'pole') { const [ax, az] = m.ax, [nx, nz] = m.n; if (!goTo(ax + nx * 0.6, az + nz * 0.6)) return '못 걸어감'; const p = [ax, sim.body.pos.y + 1.3, az]; run(1, { cmd: [{ type: 'hand', i: 1, p, w: p }] });
    let on = false; for (let t = 0; t < 20 * 120; t++) { const A = K().act || {}; const top = !!(A.pole && A.topWhy); run(1, top ? { cx: m.cx } : { cy: 1 }); if ((K().act || {}).pole) on = true; if (on && mode() === 'ground') break; } settle(); run(60); if (!on) return '배관에 못 붙음'; }
  return null; }
// p3d-0.23.7 PREWALK="x,z;x,z" = 탐색·다시 넣기 전에 그 자리들을 차례로 걸어 둠(협곡 경사 암반 입구 → 테라스 — 탐색의 걷기 이동은 3m씩 여덟 방향이라 긴 비탈길을 못 찾음)
const preWalk = () => { if (!E.PREWALK) return; for (const t of E.PREWALK.split(';')) { const [x, z] = t.split(',').map(Number); walkTo(x, z, 0.3); } run(30); };
// ---- 다시 틀기(REPLAY=결과.json): 검사기가 찾은 길을 처음 자리부터 이어서 넣는다(저장 자세로 건너뛰지 않음)
//   길 고르기 = 지나야 할 자리(VIA: "x,높이아래,높이위,가로반폭" 여럿을 ;로)를 지나 정상까지 이동이 가장 적은 길 · 이동마다 같은 종류 후보를 지금 자세에서 다시 만들어 목표 자세에 닿는 것을 씀
//   그다음 처음부터 고른 이동만 그대로 다시 넣어(되돌리기 없음) 정상 도착을 확인한다
if (E.REPLAY) {
  const G = JSON.parse(fs.readFileSync(E.REPLAY, 'utf8')), N = G.nodes, out = new Map(), inn = new Map();
  for (const e of G.edges) { if (!N[e.a].live || !N[e.b].live) continue; (out.get(e.a) || out.set(e.a, []).get(e.a)).push(e); (inn.get(e.b) || inn.set(e.b, []).get(e.b)).push(e); }
  const bfs = (src, adj, nx) => { const d = new Map(src.map(v => [v, 0])), pr = new Map(), Q = [...src]; while (Q.length) { const v = Q.shift(); for (const e of adj.get(v) || []) { const w = nx(e); if (!d.has(w)) { d.set(w, d.get(v) + 1); pr.set(w, e); Q.push(w); } } } return { d, pr }; };
  const F = bfs([0], out, e => e.b), B = bfs(N.filter(n => n.summit).map(n => n.id), inn, e => e.a);
  // p3d-0.22.12 MONO=1이면 지난 자리 높이(아래 끝 −0.6m)보다 낮은 자세로 내려가지 않음 — 입구에 잠깐 올랐다 내려와 다른 입구로 가는 길을 빼려고
  const pathVia = vias => { let cur = 0, P = [], floor = -1;
    for (const v of [...vias, null]) { const Fc = cur === 0 ? F : bfs([cur], new Map([...out].filter(([a]) => N[a].pos[1] >= floor).map(([a, es]) => [a, es.filter(e => N[e.b].pos[1] >= floor)])), e => e.b), ok = v ? N.filter(n => n.live && Fc.d.has(n.id) && B.d.has(n.id) && n.pos[1] >= v[1] && n.pos[1] <= v[2] && Math.abs(n.pos[0] - v[0]) <= v[3]) : N.filter(n => n.summit && Fc.d.has(n.id));
      if (!ok.length) return null; const t = ok.sort((a, b) => (Fc.d.get(a.id) + (v ? B.d.get(a.id) : 0)) - (Fc.d.get(b.id) + (v ? B.d.get(b.id) : 0)))[0]; const seg = []; let x = t.id; while (x !== cur) { const e = Fc.pr.get(x); seg.unshift(e); x = e.a; } P = P.concat(seg); cur = t.id; if (E.MONO && v) floor = v[1] - 0.6; }
    return P; };
  const same = (m, e) => m.type === e.type && (!e.p || !m.p || Math.hypot(m.p[0] - e.p[0], m.p[1] - e.p[1], m.p[2] - e.p[2]) < 0.02) && (e.i === undefined || m.i === undefined || m.i === e.i);
  // DIFFSNAP=1: 판마다 처음 자리로 되돌린 직후 상태를 첫 판과 견줌(되돌려도 남는 값 찾기 — 지형·동작 자료에 붙은 값 포함)
  let snap0 = null; const fp = () => { const seen = new WeakSet(), walk = (v, d) => { if (v === null || typeof v !== 'object') return typeof v === 'number' ? +v.toFixed(5) : typeof v === 'function' ? undefined : v; if (seen.has(v) || d > 6 || v.isObject3D || ArrayBuffer.isView(v)) return '#'; seen.add(v);
      if (v instanceof Map) return walk(Object.fromEntries([...v].map(([k, x]) => [String(k), x])), d + 1); if (v instanceof Set) return walk([...v], d + 1); if (Array.isArray(v)) return v.length > 400 ? `len${v.length}` : v.map(x => walk(x, d + 1));
      const o = {}; for (const k of Object.keys(v)) o[k] = walk(v[k], d + 1); return o; };
    return { f: walk(sim.save().f, 0), world: walk(Object.fromEntries(Object.keys(world).filter(k => k !== 'boxes').map(k => [k, world[k]])), 0), boxes: world.boxes.map(b => Object.fromEntries(Object.keys(b).filter(k => !['min', 'max', 'face', 'name', 'kind'].includes(k)).map(k => [k, walk(b[k], 3)]))) }; };
  const diffSnap = name => { const cur = fp(); if (!snap0) { snap0 = cur; return; } const out = []; const cmp = (a, b, p) => { if (out.length > 30) return; if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) cmp(a[k], b[k], `${p}.${k}`); } else if (JSON.stringify(a) !== JSON.stringify(b)) out.push(`${p}: ${JSON.stringify(a)?.slice(0, 60)} → ${JSON.stringify(b)?.slice(0, 60)}`); };
    cmp(snap0, cur, ''); console.log(`[DIFFSNAP ${name}] 첫 판과 다른 곳 ${out.length}${out.length ? '\n  ' + out.join('\n  ') : ''}`); };
  const RUNS = (E.VIA || '').split('|').filter(Boolean).map(r => { const [name, ...vv] = r.split(':'); return { name, vias: vv.join(':').split(';').filter(Boolean).map(s => s.split(',').map(Number)) }; });
  const res = [];
  // p3d-0.22.12 길 앞머리에서 땅(바닥)에 도로 내려선 이동(헛뛴 점프·못 오른 단)은 걷기 하나로 바꿈 — 그 끝자리가 판마다 몇 cm 달라 다음 먼 점프가 빗나감(입구 5)
  const groundLead = P => { let j = 0; while (j < P.length && N[P[j].b].kind === 'stand' && N[P[j].b].box === '바닥') j++; if (j < 1) return P; const g = N[P[j - 1].b];
    return [{ a: 0, b: g.id, type: 'walk', mv: { type: 'walk', to: [g.pos[0], g.pos[2]] }, alt: P.slice(0, j) }, ...P.slice(j)]; };
  for (const R of RUNS) { const P0 = pathVia(R.vias), P = P0 && groundLead(P0); if (!P) { console.log(`${R.name}: 그 자리를 지나 정상까지 이어진 길이 검사 결과에 없음`); res.push({ name: R.name, ok: false, why: '길 없음' }); continue; }
    sim.reset(world.spawn); Object.assign(sim.opt, OPT); run(30); preWalk(); steps = 0; if (E.DIFFSNAP) diffSnap(R.name); const chosen = []; let fail = null, k = 0;
    for (const e of P) { k++; const tgt = N[e.b], cand = e.mv ? [e.mv] : [];
      if (!cand.length) { const D = describe(), ms = D && D.kind === 'wall' ? wallMoves(D) : standMoves(D); for (const m of ms) if (same(m, e)) cand.push(m); if (e.type === 'hand' || e.type === 'foot') cand.unshift({ type: e.type, i: e.i, p: e.p, tier: e.tier }); }
      const s0 = sim.save(), st0 = steps; let pick = null, best = null;
      for (const m of cand) { sim.load(s0); steps = st0; const why = doMove(m), d = why ? null : describe(); if (!d) continue; const sc = d.key === tgt.key ? 3 : d.cell === tgt.cell ? 2 : (d.summit || d.y > N[e.a].y - 0.3) && d.key !== N[e.a].key ? 1 : 0; if (sc > (best ? best.sc : 0)) best = { m, sc }; if (sc === 3) break; }
      // 걷기로 못 가면(벽에 붙은 땅 자리 등) 원래 이동들로
      if (!best && e.alt) { sim.load(s0); steps = st0; P.splice(k, 0, ...e.alt); continue; }
      // p3d-0.23.5 손이 "몸을 위로 옮기면 닿아요"로 안 되면 사람처럼 W(몸 위로)를 잠깐 누른 뒤 같은 손을 다시 — 앞 자세가 몇 cm 달라 탐색 때 된 손이 안 닿는 것(암장 R1)
      if (!best && e.type === 'hand') for (const sec of [0.4, 0.8]) { sim.load(s0); steps = st0; const up = { type: 'body', key: { cy: 1, mz: -1 }, sec }; doMove(up); const s1 = sim.save(), st1 = steps;
        for (const m of cand) { sim.load(s1); steps = st1; const why = doMove(m), d = why ? null : describe(); if (d && (d.key === tgt.key || d.cell === tgt.cell || d.y > N[e.a].y - 0.3)) { best = { m, up }; break; } } if (best) break; }
      if (best && best.up) { sim.load(s0); steps = st0; doMove(best.up); chosen.push(best.up); doMove(best.m); chosen.push(best.m); if (describe() && describe().summit) break; continue; }
      if (!best) { fail = { k, at: N[e.a].pos, want: e.type, ev: evs.slice(-3) }; break; }
      sim.load(s0); steps = st0; doMove(best.m); chosen.push(best.m); if (describe() && describe().summit) break; }
    const t1 = steps / 120; let ok2 = false, t2 = 0;
    if (!fail) { sim.reset(world.spawn); Object.assign(sim.opt, OPT); run(30); steps = 0; preWalk(); for (const m of chosen) doMove(m); const d = describe(); ok2 = !!(d && d.summit) || landed(); t2 = steps / 120; }
    const c = {}; for (const m of chosen) c[m.type] = (c[m.type] || 0) + 1;
    const line = `${R.name}: 길 이동 ${P.length} · ${fail ? `${fail.k}번째 이동(${fail.want}) 못 함 — 자리 ${fail.at.map(f2).join(',')} · ${fail.ev.join(' / ')}` : `처음부터 다시 넣기 ${ok2 ? '정상 도착' : '정상 못 감'} · 게임 시간 ${t2.toFixed(1)}초`} · (${Object.entries(c).map(([a, b]) => `${a} ${b}`).join(' · ')}) · 지나는 높이 12m 자리 x ${(N.filter((n, i) => P.some(e => e.b === n.id) && Math.abs(n.pos[1] - 12) < 0.75).map(n => f2(n.pos[0]))[0]) || '-'}`;
    console.log(line); res.push({ name: R.name, ok: !fail && ok2, t: t2, moves: chosen.length, count: c, fail, path: P.map(e => e.b) }); }
  if (E.ROUT) fs.writeFileSync(E.ROUT, JSON.stringify(res));
  process.exit(0); }
if (E.WALKTEST) { run(30); for (const t of E.WALKTEST.split(';')) { const [x, z] = t.split(',').map(Number), ok = walkTo(x, z, 0.3);
  console.log(`걷기 → ${x},${z} · 멈춤 없음 ${ok} · 도착 ${landed()} · 몸 ${sim.body.pos.toArray().map(f2)} · 땅 ${sim.body.onGround} · 사건 ${evs.slice(-6).join(' / ')}`); } process.exit(0); }
// ---- 탐색
const t0 = Date.now(), MAXN = +(E.MAXN || 2500), MAXT = +(E.MAXT || 1800); run(30);
if (E.PREWALK) { preWalk(); console.log(`미리 걸음 → 몸 ${sim.body.pos.toArray().map(f2)}`); }
addNode(describe(), null);
const failWhy = new Map(), probeMiss = []; let nSame = 0, nSameP = 0;
// ORDER=top: 가장 높은 자세부터 펼침(넓게 다 보지 않고 위로 곧장 — 턱이 많은 자연 바위는 자세 하나에 20초쯤 걸려 넓게 보면 정상까지 못 감)
const nextNode = () => { if (E.ORDER !== 'top') return queue.shift(); let k = 0; for (let j = 1; j < queue.length; j++) if (queue[j].top > queue[k].top + 0.05) k = j; return queue.splice(k, 1)[0]; };
while (queue.length && nodes.length < MAXN && (Date.now() - t0) / 1000 < MAXT) { const n = nextNode(); sim.load(n.snap); nExp++; n.done = true;
  const moves = n.kind === 'wall' ? wallMoves(n) : standMoves(n); n.tried = moves.length; n.ok = 0;
  for (const m of moves) { sim.load(n.snap); const why = doMove(m), d = why ? null : describe();
    // 같은 자세 칸으로 끝났는데 실패 문구가 없으면 된 것(발이 같은 높이 칸 안에서 옮겨짐 등) — 실패로 세지 않음
    if (d && d.key === n.key && !why && !evs.some(e => /못|없음|닿지|거부|막/.test(e))) { nSame++; if (m.tier === 'direct' || m.tier === 'body') nSameP++; continue; }
    if (!d || d.key === n.key) { const w = why || evs.filter(e => /못|없음|닿지|거부|막/.test(e)).slice(-1)[0] || `끝 상태 ${mode()}`; { const k = `${m.type}: ${w}`.replace(/\(\d+cm\)|\d+cm/g, ''); failWhy.set(k, (failWhy.get(k) || 0) + 1); } if (m.tier === 'direct' || m.tier === 'body') probeMiss.push({ n: n.id, m, w }); (n.fails || (n.fails = [])).push(`${m.type}: ${w}`.slice(0, 80)); continue; }
    if (d.kind === 'stand' && d.y < n.y - 0.5 && n.kind === 'wall') { (n.fails || (n.fails = [])).push(`${m.type}: 떨어짐`); failWhy.set('떨어짐', (failWhy.get('떨어짐') || 0) + 1); continue; }
    const r = addNode(d, { from: n.id, m }); edges.push({ a: n.id, b: r.n.id, type: m.type, tier: m.tier, i: m.i, p: m.p && (m.p.toArray ? m.p.toArray() : m.p), merged: !!r.merged, ev: evs.slice(-4), mv: m }); n.ok++;
    if (r.fresh && r.n.summit) console.log(`  정상 도착 자세 ${r.n.id} (${((Date.now() - t0) / 1000).toFixed(0)}초 · 자세 ${nodes.length})`); }
  if (E.VERB || nExp % 100 === 0) console.log(`  펼침 ${nExp} · 자세 ${nodes.length} · 대기 ${queue.length} · 가장 높이 ${f2(Math.max(...nodes.map(x => x.top)))}m · ${((Date.now() - t0) / 1000).toFixed(0)}초`); }
const tAll = (Date.now() - t0) / 1000;
// ---- 그래프 읽기
const out = new Map(), inn = new Map(); for (const e of edges) { (out.get(e.a) || out.set(e.a, []).get(e.a)).push(e); (inn.get(e.b) || inn.set(e.b, []).get(e.b)).push(e); }
const live = new Set(nodes.filter(n => n.summit).map(n => n.id)); { const st = [...live]; while (st.length) { const v = st.pop(); for (const e of inn.get(v) || []) if (!live.has(e.a)) { live.add(e.a); st.push(e.a); } } }
const summit = nodes.filter(n => n.summit), topY = Math.max(...nodes.map(n => n.y));
console.log(`\n맵 ${E.MAP || 'quay'} · 자세 ${nodes.length}(펼친 것 ${nExp} · 남은 대기 ${queue.length}) · 이동 ${edges.length} · ${tAll.toFixed(0)}초 · 정상 자세 ${summit.length} · 살아 있는 자세 ${live.size}`);
// 가장 적은 이동으로 정상까지(그리고 그 길의 단계)
const path0 = (() => { const prev = new Map([[0, null]]), Q = [0]; while (Q.length) { const v = Q.shift(); if (nodes[v].summit) { const P = []; let x = v; while (prev.get(x)) { P.unshift(prev.get(x)); x = prev.get(x).a; } return P; } for (const e of out.get(v) || []) if (!prev.has(e.b)) { prev.set(e.b, e); Q.push(e.b); } } return null; })();
if (path0) { const c = {}; for (const e of path0) c[e.type] = (c[e.type] || 0) + 1; console.log(`가장 짧은 길: 이동 ${path0.length} (${Object.entries(c).map(([k, v]) => `${k} ${v}`).join(' · ')}) · 서는 면: ${path0.map(e => nodes[e.b]).filter(n => n.kind === 'stand').map(n => `${n.box}(${f2(n.y)})`).filter((v, i, a) => a.indexOf(v) === i).join(' → ')}`); }
else console.log('정상까지 이어진 길 없음');
// 높이 경계마다 통로: 살아 있는 이동 중 경계를 넘는 것(아래 → 위) · 경계 ±0.75m 안의 살아 있는 자세를 가로 1.2m 안이면 같은 통로로 묶음(옆으로 이어진 것은 하나)
const H = (E.BANDS || '1,3,6,9,12,15,18,21,24').split(',').map(Number), hz = (a, b) => Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]);
const bandsOf = L => H.map(h => { const cross = edges.filter(e => L.has(e.a) && L.has(e.b) && nodes[e.a].y < h && nodes[e.b].y >= h), win = nodes.filter(n => L.has(n.id) && Math.abs(n.y - h) < 0.75);
  for (const e of cross) for (const v of [nodes[e.a], nodes[e.b]]) if (!win.includes(v)) win.push(v);
  const par = new Map(win.map(n => [n.id, n.id])), f = x => { while (par.get(x) !== x) x = par.get(x); return x; };
  for (let i = 0; i < win.length; i++) for (let j = i + 1; j < win.length; j++) if (hz(win[i], win[j]) < 1.2) par.set(f(win[i].id), f(win[j].id));
  for (const e of cross) par.set(f(e.a), f(e.b)); const G = new Map(); for (const e of cross) { const r = f(e.b); if (!G.has(r)) G.set(r, []); G.get(r).push(nodes[e.b]); }
  return { h, n: G.size, at: [...G.values()].map(L => `x ${f2(Math.min(...L.map(v => v.pos[0])))}~${f2(Math.max(...L.map(v => v.pos[0])))} z ${f2(L[0].pos[2])}`) }; });
// p3d-0.22.12 내려가지 않고 정상까지: 그 자세 높이 − DOWN(기본 1m)보다 낮은 자세를 지나지 않고 정상에 닿음 — 다른 통로로 내려가 갈아타는 길을 뺌(부두 R8 중부 B·C)
const DOWN = +(E.DOWN || 1), up = new Set(nodes.filter(n => live.has(n.id)).filter(n => { const fl = n.y - DOWN, seen = new Set([n.id]), st = [n.id]; while (st.length) { const v = st.pop(); if (nodes[v].summit) return true; for (const e of out.get(v) || []) if (!seen.has(e.b) && nodes[e.b].y >= fl) { seen.add(e.b); st.push(e.b); } } return false; }).map(n => n.id));
const bands = bandsOf(live), bandsUp = bandsOf(up);
console.log(`\n높이(몸)   정상까지 이어진 통로 · 자리`); for (const b of bands) console.log(`${String(b.h).padStart(4)}m   ${String(b.n).padStart(3)}   ${b.at.join(' | ')}`);
console.log(`\n높이(몸)   내려가지 않고 정상까지 이어진 통로(${DOWN}m 넘게 내려가는 길 뺌 · 자세 ${up.size}/${live.size})`); for (const b of bandsUp) console.log(`${String(b.h).padStart(4)}m   ${String(b.n).padStart(3)}   ${b.at.join(' | ')}`);
// 합류점: 살아 있는 서는 면 중 서로 다른 아래 통로(들어온 이동의 출발 자세가 가로 2m 넘게 떨어짐)가 둘 이상 모이는 곳
const merges = []; { const S = new Map(); for (const n of nodes) if (n.kind === 'stand' && live.has(n.id)) { const k = n.box; if (!S.has(k)) S.set(k, []); S.get(k).push(n); }
  for (const [k, L] of S) { const src = L.flatMap(n => (inn.get(n.id) || []).map(e => nodes[e.a]).filter(v => v.kind === 'wall' || v.box !== k)), grp = []; for (const v of src) if (!grp.some(g => hz(g, v) < 2)) grp.push(v); if (grp.length >= 2) merges.push(`${k}(${f2(L[0].y)}m — 들어오는 길 ${grp.length})`); } }
console.log(`합류점(서는 면): ${merges.join(' · ') || '없음'}`);
// 막다른 곳: 펼쳤는데 정상으로 못 이어지는 자세 중 높은 것(위로 실패한 까닭)
const dead = nodes.filter(n => n.done && !live.has(n.id)).sort((a, b) => b.top - a.top).slice(0, 8);
console.log(`막다른 곳(높은 순): ${dead.map(n => `\n  ${n.kind === 'wall' ? '벽' : '섬'} 손 ${f2(n.top)}m 몸 ${n.pos.map(f2).join(',')} · 해 본 ${n.tried} 된 ${n.ok} · ${(n.fails || []).slice(0, 3).join(' / ')}`).join('')}`);
const tc = {}; for (const e of edges.filter(e => live.has(e.a) && live.has(e.b))) tc[e.tier] = (tc[e.tier] || 0) + 1;
console.log(`된 이동인데 같은 자세 칸으로 끝남 ${nSame} · 클릭 판정은 됨인데 실제로 안 된 이동 ${probeMiss.length} / 판정 됨 ${edges.filter(e => e.tier === 'direct' || e.tier === 'body').length + nSameP + probeMiss.length}: ${[...probeMiss.reduce((M, x) => M.set(x.w, (M.get(x.w) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
console.log(`살아 있는 이동의 단계: ${Object.entries(tc).map(([k, v]) => `${k} ${v}`).join(' · ')} · 실패 까닭 많은 순: ${[...failWhy].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify({ map: E.MAP || 'quay', t: tAll, nodes: nodes.map(({ snap, ...n }) => ({ ...n, live: live.has(n.id), up: up.has(n.id) })), edges, bands, bandsUp, merges, probeMiss }, null, 0));
