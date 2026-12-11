// p3d-0.23.0 자연 지형 면 자료 시험(스크립트 입력 — 사람 손 아님): rock(화강암 암벽)을 게임 지형으로 열고
//   ① 묻는 함수의 값·걸리는 시간(terrGround·terrSolid·terrRay·terrPush) ② 손 턱(돌린 상자) 수 ③ 공터에서 걷기 · 바위에 막힘 ④ 낮은 턱을 눌러 붙기 → 매달림
// 사용: [MAP=rock|cliff|snow|natrock|scan(p3d-0.23.3 스캔 바위 — assets_local/polyhaven)] [SEED=1(natrock)] [VERB=1] node test/m2_rock_probe.mjs   (받은 동작 = assets_local/uta/ — 없으면 ③④는 건너뜀)
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const { terrainFromFolder } = await import(pathToFileURL(path.join(HERE, '../tools/terrain_lib.mjs')).href);
const { makeTerrainWorld, terrGround, terrSolid, terrRay, terrWind } = await imp('terrain.js'), { groundWalk, pushOut, rayHit } = await imp('world.js'), THREE = await import('three');
const V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => v.toFixed(2);
const NAME = E.MAP || 'rock', J = NAME === 'scan' ? (await import(pathToFileURL(path.join(HERE, '../tools/scan_map.mjs')).href)).scanMap() : NAME === 'natrock' ? (await imp('natrock.js')).natRock(+(E.SEED || 1)) : terrainFromFolder(path.join(HERE, '../docs/자연지형', NAME)).out, world = makeTerrainWorld(J), T = world.terrain;
let fail = 0; const ok = (c, msg) => { console.log(`${c ? '통과' : '실패'} ${msg}`); if (!c) fail++; };
console.log(`${J.title} ${J.revision} · 삼각형 ${T.n} · 칸 ${T.cells.size} · 손 턱 ${world.boxes.length - 1}/${J.holds.length}(손 자리 없어 뺌 ${world.terrainInfo.dropped})`);
// ① 값
// 시작 자리 땅: 자료 면(시험 바위는 바닥 상자 — floorGround)
{ const g = J.floorGround ? (gw => ({ y: typeof gw === "number" ? gw : gw.y }))(groundWalk(world, J.spawn[0], J.spawn[2], 0.5)) : terrGround(T, J.spawn[0], J.spawn[2], 5); ok(g && Math.abs(g.y - J.spawn[1]) < 0.02, `시작 자리 땅 높이 ${g ? f2(g.y) : '없음'} (자료 ${f2(J.spawn[1])})`);
  const rnd0 = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(3), tops = []; for (let k = 0; k < 400; k++) { const x = -15 + rnd0() * 30, z = -20 + rnd0() * 20, g2 = terrGround(T, x, z, 40, -1); if (g2) tops.push([x, g2.y, z]); }
  // 점이 바위 안인가(위로 쏜 감김 수)를 아래로 쏜 감김 수와 견줌(닫힌 면이면 같다 — 두께와 상관없는 검사) · 맨 윗면 위 1cm는 밖
  let wBad = 0, outBad = 0, nIn = 0; const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);
  for (let k = 0; k < 4000; k++) { const p = V(-15 + rnd() * 30, rnd() * 22, -20 + rnd() * 20), up = terrWind(T, p) > 0, dn = terrWind(T, p, true) > 0; if (up !== dn && !J.openBottom) wBad++; if (!!terrSolid(T, p) !== up) wBad++; if (up) nIn++; }
  for (const [x, y, z] of tops) if (terrSolid(T, V(x, y + 0.01, z))) outBad++;
  ok(wBad === 0 && outBad === 0, `바위 안 판정: ${J.openBottom ? '(밑면 열림 — 위로 쏜 감김만) ' : ''}위·아래 감김 수가 같음 (4000곳 중 안 ${nIn} · 틀림 ${wBad}) · 맨 윗면 위 1cm는 밖 (${tops.length}곳 · 틀림 ${outBad})`);
  let rayBad = 0; for (const [x, y, z] of tops.slice(0, 200)) { const t = terrRay(T, V(x, y + 3, z), V(x, y - 3, z)); if (Math.abs(t - 0.5) > 0.002) rayBad++; } ok(rayBad === 0, `위에서 아래로 쏜 선이 윗면에 닿음 (틀림 ${rayBad}/200)`);
  const ms = (fn, n) => { const t0 = performance.now(); for (let k = 0; k < n; k++) fn(k); return ((performance.now() - t0) / n * 1000).toFixed(1); };
  const P = tops.map(([x, y, z]) => V(x, y + 0.3, z)), Q = tops.map(([x, y, z]) => V(x + 2, y + 1.5, z - 2));
  console.log(`   걸리는 시간(µs/번): 땅 ${ms(k => groundWalk(world, P[k % P.length].x, P[k % P.length].z, P[k % P.length].y), 4000)} · 안 ${ms(k => terrSolid(T, P[k % P.length], 0.1), 4000)} · 선 2.5m ${ms(k => rayHit(world, P[k % P.length], Q[k % Q.length]), 4000)} · 밀기 ${ms(k => pushOut(world, P[k % P.length].clone(), 0.25, P[k % P.length].y - 0.3, P[k % P.length].y + 1.5, 0.32), 4000)}`); }
// ③④ 게임: 공터를 걸어 바위 앞으로 → 가장 가까운 낮은 턱을 누름
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json'))) { console.log('받은 동작 자료 없음 — 걷기·잡기 건너뜀'); process.exit(fail ? 1 : 0); }
const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js');
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const sim = makeSim(buildCharacter(), world, CLIPS, ACTS); sim.reset(world.spawn); Object.assign(sim.opt, { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true });
let K = sim.climb; const seen = [], mode = () => (K.act ? (K.act.kind === 'cc' ? K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground');
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { sim.step({ mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd: inp.cmd && i === 0 ? inp.cmd : [] }); for (const e of K.events) if (e.type === 'cc' || e.type === 'mantle' || e.type === 'exit') seen.push(`${(e.k / 120).toFixed(2)} [${e.type}] ${e.why}`); } };
const where = () => { const b = sim.body.pos; return `${f2(b.x)},${f2(b.y)},${f2(b.z)}`; };
run(60); ok(sim.body.onGround && Math.abs(sim.body.pos.y - J.spawn[1]) < 0.05, `시작 자리에 섬 (${where()})`);
// 가장 낮은 손 턱 가운데 시작 자리에서 가까운 것(높이 1.3~2.0m · 앞쪽 땅이 걷는 면)
//   바닥 상자가 있는 맵(floorGround — 시험 바위)은 서는 높이를 바닥·바위 둘 다에서(groundWalk) — 바위 면만 보면 땅 밑에 묻힌 치마(−0.4m)에 세워 바닥 상자 안에서 떨어졌다
const holds = world.boxes.filter(b => b.terrHold !== undefined).map(b => { const R = b.arenaRotation, p = R.origin.clone().addScaledVector(R.v, R.half.y).addScaledVector(R.normal, R.half.z), n = R.normal, gx = p.x + n.x * 0.5, gz = p.z + n.z * 0.5, g = J.floorGround ? (gw => gw == null ? null : { y: typeof gw === 'number' ? gw : gw.y })(groundWalk(world, gx, gz, p.y)) : terrGround(T, gx, gz, p.y);
  return { b, p, n, fy: g ? g.y : -9, len: R.half.x * 2 }; }).filter(h => h.p.y - h.fy > 1.3 && h.p.y - h.fy < 2.0 && h.fy > -0.5);
// 붙기는 두 손이 다 잡아야 한다(한 손 = 누른 턱 · 다른 손 = 어깨너비쯤 옆의 잡을 곳): 길이 0.55m 넘는 턱이거나 옆 0.25~0.7m·높이 ±0.25m 안에 같은 쪽을 보는 턱이 있는 것
//   누르는 손 = 짝이 오른쪽(벽을 볼 때)이면 왼손(0) · 왼쪽이면 오른손(1) — 붙기는 다른 손을 누른 손의 바깥쪽에서 찾는다
const right = n => V(-n.x, 0, -n.z).cross(V(0, 1, 0)), pair = h => { if (h.len >= 0.55) return (h.i = 0, true);
  const o = holds0.find(o => o !== h && Math.abs(o.p.y - h.p.y) < 0.25 && o.n.dot(h.n) > 0.7 && Math.abs(o.p.clone().sub(h.p).dot(h.n)) < 0.25 && Math.hypot(o.p.x - h.p.x, o.p.z - h.p.z) > 0.3 && Math.hypot(o.p.x - h.p.x, o.p.z - h.p.z) < 0.7);
  if (!o) return false; h.i = o.p.clone().sub(h.p).dot(right(h.n)) > 0 ? 0 : 1; return true; };
const holds0 = holds, sp2 = h => Math.hypot(h.p.x - J.spawn[0], h.p.z - J.spawn[2]); holds.splice(0, holds.length, ...holds0.filter(pair).sort((a, c) => sp2(a) - sp2(c)));
ok(holds.length > 0, `땅에서 손 닿는 높이(1.3~2.0m) · 두 손 자리가 있는 턱 ${holds.length}개`);
const walkTo0 = (x, z, tol = 0.08) => { let best = 1e9, still = 0; for (let t = 0; t < 3600; t++) { const b = sim.body.pos, dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < tol || mode() !== 'ground') return true;
  if (d < best - 0.01) { best = d; still = 0; } else if (++still > 180) return false; const k = Math.min(1, d / 0.4 + 0.25); run(1, { mx: dx / d * k, mz: dz / d * k }); } return false; };
// ③ 걷기: 시작 자리에서 바위 쪽(−z)으로 곧장 걸음 → 바위 앞에서 막히고(가파른 면을 걸어 오르지 않음) 몸이 바위 안에 들지 않음
{ sim.reset(world.spawn); K = sim.climb; run(30); let maxY = 0, inR = 0; for (let t = 0; t < 600; t++) { run(1, { mx: 0, mz: -1 }); const b = sim.body.pos; maxY = Math.max(maxY, b.y); if (terrSolid(T, V(b.x, b.y + 0.9, b.z))) inR++; }
  ok(inR === 0 && maxY < 0.6, `바위 쪽으로 5초 걷기: 몸 ${where()} · 가장 높이 ${f2(maxY)}m · 몸이 바위 안 ${inR}걸음`); }
// ④ 턱 앞(바깥 0.5m · 땅)에 서서 그 턱을 누름 → 붙어 매달림
let got = 0; const N = Math.min(holds.length, +(E.N || 6));
for (const h of holds.slice(0, N)) { const st = h.p.clone().addScaledVector(h.n, 0.5); sim.reset({ pos: [st.x, h.fy, st.z], yaw: Math.atan2(-h.n.x, -h.n.z) }); K = sim.climb; run(30);
  const n0 = seen.length; run(1, { look: h.p.toArray(), cmd: [{ type: 'hand', i: h.i, p: h.p.toArray(), hold: true }] });
  for (let k = 0; k < 600 && mode() === 'ground'; k++) run(1, { look: h.p.toArray() }); for (let k = 0; k < 600 && mode() !== 'idle' && mode() !== 'ground'; k++) run(1); run(60);
  const L = K.log.slice(-12).filter(e => e.k === undefined || e.k >= 0).map(e => `${e.type} ${e.why || ''}`), hang = mode() === 'idle', bp = sim.body.pos, inRock = terrSolid(T, V(bp.x, bp.y + 1.0, bp.z)); if (hang) got++; if (inRock) fail++;
  console.log(`   ${h.b.name}(${h.i ? '오른손' : '왼손'}) 높이 ${f2(h.p.y)} · 몸 ${where()}${inRock ? ' · 몸이 바위 안!' : ''} · ${mode()}${E.VERB ? '\n      ' + L.join('\n      ') : ' · ' + (L.find(l => /못|없음|닿지/.test(l)) || L[L.length - 1] || '')}`); }
ok(got > 0, `낮은 턱을 눌러 매달림 ${got}/${N}`);
process.exit(fail ? 1 : 0);
