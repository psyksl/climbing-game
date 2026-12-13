// p3d-0.23.9 면 지형 관통·관절 시험(스크립트 입력 — 사람 손 아님): 사용자 협곡 R5 플레이("벽을 관통해" · 팔 관절).
//   땅에서 손 닿는 턱(1.3~2.5m)마다: 턱 앞 0.5m에 서서 그 턱을 누름 → 붙어 매달림 → 위쪽 턱(0.3~0.9m 위) 몇 개를 차례로 눌러 봄.
//   걸음마다 뼈 공이 바위에 든 깊이(test/pen_mon.mjs)와 팔·다리 관절 넘침(test/joint_mon.mjs)을 잰다.
// 사용: [MAP=gorge] [N=12(턱 수)] [UP=3(위 턱 시도)] [PEN=1] [JOINT=1] node test/terr_pen.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const { terrainFromFolder } = await import(pathToFileURL(path.join(HERE, '../tools/terrain_lib.mjs')).href);
const { makeTerrainWorld, terrGround } = await imp('terrain.js'), THREE = await import('three');
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json'))) { console.log('받은 동작 자료 없음'); process.exit(0); }
const NAME = E.MAP || 'gorge', J = terrainFromFolder(path.join(HERE, '../docs/자연지형', NAME)).out, world = makeTerrainWorld(J), T = world.terrain;
const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js');
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS); sim.reset(world.spawn); Object.assign(sim.opt, { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true });
const K = () => sim.climb, mode = () => { const k = K(); return k.act ? (k.act.kind === 'cc' ? k.act.mode : k.act.kind) : k.on ? 'wall' : 'ground'; };
const ccMode = () => { const k = K(); return k.act ? (k.act.kind === 'cc' ? 'cc·' + k.act.mode : k.act.kind) : k.on ? 'wall' : 'ground'; };
const { attachPen, penReport } = await import('./pen_mon.mjs'), PR = attachPen(sim, rig, T, { mode: ccMode }), penSum = () => Object.entries(PR.by).reduce((o, [m, r]) => (o[m] = r.over, o), {});
const { attachJoint } = await import('./joint_mon.mjs'); attachJoint(sim, rig, { mode: ccMode });
// 손이 머리 곁(HEADR 안 · 기본 0.22m)에 있는 걸음(사용자 "팔 관절이 이상해졌다" — 영상의 손을 귀에 댄 모양) · 모드별
const HEADR = +(E.HEADR || 0.22), HN = {}, wp = b => { b.updateWorldMatrix(true, false); return new THREE.Vector3().setFromMatrixPosition(b.matrixWorld); };
const HMIN = {}, headNear = () => { const hd = wp(rig.bones.head), d = Math.min(...[0, 1].map(e => wp(rig.bones[`hand.${e ? 'R' : 'L'}`]).distanceTo(hd))), m = ccMode(); HMIN[m] = Math.min(HMIN[m] ?? 9, d); return d < HEADR; };
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { sim.step({ mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd: inp.cmd && i === 0 ? inp.cmd : [] }); if (headNear()) { const m = ccMode(); HN[m] = (HN[m] || 0) + 1; } } };
const settle = () => { for (let w = 0; w < 900 && mode() !== 'idle' && mode() !== 'ground'; w++) run(1); run(30); };
const V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => v.toFixed(2);
const H = world.boxes.filter(b => b.terrHold !== undefined).map(b => { const R = b.arenaRotation, p = R.origin.clone().addScaledVector(R.v, R.half.y).addScaledVector(R.normal, R.half.z), n = R.normal, g = terrGround(T, p.x + n.x * 0.5, p.z + n.z * 0.5, p.y);
  return { b, p, n, fy: g ? g.y : -9, len: R.half.x * 2 }; });
const right = n => V(-n.x, 0, -n.z).cross(V(0, 1, 0));
const LO = +(E.LO || 1.3), HI = +(E.HI || 2.5), low = H.filter(h => h.p.y - h.fy > LO && h.p.y - h.fy < HI && h.fy > -0.5).sort((a, c) => Math.hypot(a.p.x - J.spawn[0], a.p.z - J.spawn[2]) - Math.hypot(c.p.x - J.spawn[0], c.p.z - J.spawn[2]));
let hung = 0, moved = 0, tried = 0; const N = Math.min(low.length, +(E.N || 12)), UPN = +(E.UP || 3);
// 서는 자리: 턱 앞 DIST(기본 0.5 · 0.25 — 사용자 영상은 바위 밑동에 붙어 서서 누름) · 긴 턱(0.55m 넘게)은 가운데와 양 끝 쪽 0.3m 자리도 누름
const DISTS = (E.DIST || '0.5,0.25').split(',').map(Number);
const cases = low.slice(0, N).flatMap(h => { const R = h.b.arenaRotation, u = R.u || R.v.clone().cross(R.normal).normalize(), pts = [h.p, ...(h.len >= 0.55 ? [-1, 1].map(s => h.p.clone().addScaledVector(u, s * Math.min(0.3, h.len / 2 - 0.1))) : [])];
  return DISTS.flatMap(d => pts.map(q => ({ h, q, d }))); });
// 사람처럼: 턱 앞 1.2m에 서서 그 자리(앞 d)로 걸어감(막히면 거기서) → 누름
const walkTo = (x, z) => { let best = 1e9, still = 0; for (let t = 0; t < 480; t++) { const b = sim.body.pos, dx = x - b.x, dz = z - b.z, dd = Math.hypot(dx, dz); if (dd < 0.05 || mode() !== 'ground') break; if (dd < best - 0.005) { best = dd; still = 0; } else if (++still > 40) break; const k = Math.min(1, dd / 0.4 + 0.2); run(1, { mx: dx / dd * k, mz: dz / dd * k }); } run(20); };
let startIn = 0;
for (const { h, q, d } of cases) { const st = q.clone().addScaledVector(h.n, d), s0 = q.clone().addScaledVector(h.n, 1.2), g0 = terrGround(T, s0.x, s0.z, q.y); if (!g0) continue; sim.reset({ pos: [s0.x, g0.y, s0.z], yaw: Math.atan2(-h.n.x, -h.n.z) }); run(30); if (mode() !== 'ground') continue;
  { const b = sim.body.pos; if ((await import('./pen_mon.mjs')).penDepth(T, V(b.x, b.y + 1.0, b.z), 0.12) > 0.03) { startIn++; continue; } } walkTo(st.x, st.z); if (mode() !== 'ground') continue;
  const pen0 = penSum(); const i = h.len >= 0.55 ? 0 : 1; run(1, { look: q.toArray(), cmd: [{ type: 'hand', i, p: q.toArray(), hold: true }] }); for (let k = 0; k < 600 && mode() === 'ground'; k++) run(1, { look: q.toArray() }); settle();
  const ok = mode() === 'idle'; if (ok) hung++; let mv = 0;
  if (ok) { const ups = H.filter(o => o !== h && o.p.y - h.p.y > 0.3 && o.p.y - h.p.y < 0.9 && Math.hypot(o.p.x - h.p.x, o.p.z - h.p.z) < 0.8 && o.n.dot(h.n) > 0.3).slice(0, UPN);
    for (const [j, o] of ups.entries()) { tried++; const s0 = sim.save(), hi = o.p.clone().sub(h.p).dot(right(h.n)) > 0 ? 1 : 0; run(1, { look: o.p.toArray(), cmd: [{ type: 'hand', i: hi, p: o.p.toArray(), hold: true }] }); settle(); const g = K().hands?.[hi]; if (g && g.edge && g.grip.distanceTo(o.p) < 0.3) { mv++; moved++; } if (j < ups.length - 1) sim.load(s0); } }
  const bp = sim.body.pos; console.log(`  턱 ${h.b.name} 높이 ${f2(q.y - h.fy)}m · 앞 ${d}m · ${ok ? '매달림' : '못 붙음 ' + (K().log.slice(-1)[0]?.why || '')} · 위 손 ${mv} · 몸 ${f2(bp.x)},${f2(bp.y)},${f2(bp.z)} · 관통 ${Object.entries(penSum()).map(([m, n]) => [m, n - (pen0[m] || 0)]).filter(x => x[1]).map(x => x.join(' ')).join(' · ') || '0'}`); }
console.log(`(시작 자리가 바위 안이라 뺀 것 ${startIn}) 매달림 ${hung}/${cases.length} · 위 손 잡음 ${moved}/${tried} · 손이 머리 ${HEADR}m 안 걸음 ${JSON.stringify(HN)} · 모드별 가장 가까운 손–머리 ${Object.entries(HMIN).map(([m, d]) => m + ' ' + d.toFixed(2)).join(' · ')}`);
