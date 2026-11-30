// 홀드를 옮겨 가며 오르는 동안(게임의 주된 등반)에 받은 등반 동작이 얼마나 맞는가(p3d-0.17.0). **스크립트 입력(봇의 기록을 다시 튼다 — 사람 손 아님).**
//   봇이 코스를 오른 입력을 다시 틀며, 손을 하나라도 잡고 있는 걸음(0.2초마다)의 손발 배치(골반 기준 손바닥 둘·발목 둘)를
//   받은 동작에서 뽑아 둔 색인(assets_local/ref_index.json — 1,571장면)과 견준다: 가장 가까운 장면까지의 거리(손·발마다), 그 장면의 골반·가슴 각과 게임의 각의 차.
//   가까운 장면이 있어야 그 동작의 몸 모양을 그 자리에서 쓸 수 있다(손발 끝은 IK로 맞추고).
// 사용: node tools/clip_cover.mjs <기록.json …>   (assets_local의 clips.json·ref_index.json이 있어야 한다)
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.resolve(HERE, '../src', f)).href), THREE = await import('three');
const { buildCharacter } = await imp('rig.js'), { makeGym } = await imp('world.js'), { makeSim } = await imp('sim.js'), { featOf, poseMetrics } = await imp('refpose.js');
const AL = path.resolve(HERE, '../assets_local'), CLIPS = JSON.parse(fs.readFileSync(path.join(AL, 'clips.json'), 'utf8')), IDX = JSON.parse(fs.readFileSync(path.join(AL, 'ref_index.json'), 'utf8'));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) * p)] : NaN; }, cm = v => (v * 100).toFixed(0);
const rows = [];
for (const file of process.argv.slice(2)) { const REC = JSON.parse(fs.readFileSync(file, 'utf8')), rig = buildCharacter(), world = makeGym(), sim = makeSim(rig, world, CLIPS); sim.reset({ pos: REC.startPos, yaw: REC.startYaw });
  Object.assign(sim.opt, { posture: 'fb', grabAssist: true, poseAssist: true, easy: !!REC.easy, autoBody: true, press: true, footAssist: true, wallRest: false, linkPose: true, planReach: true, autoGuard: true });
  const K = sim.climb, B = rig.bones; let n = 0;
  for (const x of REC.inputs) { sim.step(x); n++; if (n % 24 || !K.on || !K.hands.some(h => h.st === 'hold')) continue;
    const yaw = sim.body.yaw - Math.PI + Math.PI, pts = [B['hand.L'].localToWorld(V(0, -0.08, 0)), B['hand.R'].localToWorld(V(0, -0.08, 0)), B['foot.L'].getWorldPosition(V()), B['foot.R'].getWorldPosition(V())], hip = B.hips.getWorldPosition(V());
    const feat = featOf(pts, hip, sim.body.yaw), con = [K.hands[0].st === 'hold', K.hands[1].st === 'hold', K.feet[0].st === 'plant', K.feet[1].st === 'plant'], w = con.map(c => (c ? 2 : 1));
    // 가장 가까운 장면: 닿아 있는 손발의 자리를 두 배로 본다(게임의 참고 자세 찾기와 같은 무게). 좌우를 뒤집은 것도 본다(색인에 뒤집은 동작이 들어 있다)
    let best = null; for (const fr of IDX.frames) { let d = 0; for (let e = 0; e < 4; e++) { const a = e * 3; d += w[e] * ((fr.feat[a] - feat[a]) ** 2 + (fr.feat[a + 1] - feat[a + 1]) ** 2 + (fr.feat[a + 2] - feat[a + 2]) ** 2); } if (!best || d < best.d) best = { d, fr }; }
    const dl = [0, 1, 2, 3].map(e => Math.hypot(best.fr.feat[e * 3] - feat[e * 3], best.fr.feat[e * 3 + 1] - feat[e * 3 + 1], best.fr.feat[e * 3 + 2] - feat[e * 3 + 2])), M = poseMetrics(rig, sim.body.yaw);
    rows.push({ file: path.basename(file), con: con.map(Number).join(''), dl, max: Math.max(...dl), maxCon: Math.max(...dl.filter((_, e) => con[e]), 0), clip: best.fr.clip.replace(/ \(\d+\)$/, ''), dPel: ['yaw', 'pitch', 'roll'].map(a => M.pelvis[a] - best.fr.pelvis[a]), dChest: ['yaw', 'pitch', 'roll'].map(a => M.chest[a] - best.fr.chest[a]), handDy: Math.abs(feat[1] - feat[4]) }); void yaw; } }
const N = rows.length, frac = f => `${rows.filter(f).length}/${N}(${(100 * rows.filter(f).length / N).toFixed(0)}%)`;
console.log(`벽에 붙은 걸음 표본 ${N}(0.2초마다 · 기록 ${process.argv.length - 2}편 · 스크립트 입력) · 색인 ${IDX.frames.length}장면`);
console.log(`가장 가까운 받은 장면까지 — 손발 넷 가운데 가장 먼 것: 가운데 ${cm(q(rows.map(r => r.max), 0.5))}cm · 10% ${cm(q(rows.map(r => r.max), 0.1))} · 90% ${cm(q(rows.map(r => r.max), 0.9))}cm`);
console.log(`  닿아 있는 손발만: 가운데 ${cm(q(rows.map(r => r.maxCon), 0.5))}cm · 90% ${cm(q(rows.map(r => r.maxCon), 0.9))}cm`);
for (const lim of [0.10, 0.15, 0.20, 0.30]) console.log(`  넷 모두 ${cm(lim)}cm 안: ${frac(r => r.max < lim)} · 닿아 있는 것만 ${cm(lim)}cm 안: ${frac(r => r.maxCon < lim)}`);
console.log(`손·발마다 가운데 거리: 왼손 ${cm(q(rows.map(r => r.dl[0]), 0.5))} · 오른손 ${cm(q(rows.map(r => r.dl[1]), 0.5))} · 왼발 ${cm(q(rows.map(r => r.dl[2]), 0.5))} · 오른발 ${cm(q(rows.map(r => r.dl[3]), 0.5))}cm`);
console.log(`두 손의 높이 차(게임): 가운데 ${cm(q(rows.map(r => r.handDy), 0.5))}cm · 90% ${cm(q(rows.map(r => r.handDy), 0.9))}cm`);
const near = rows.filter(r => r.maxCon < 0.20), ab = (k, i) => q(near.map(r => Math.abs(r[k][i])), 0.5).toFixed(0);
console.log(`닿은 손발이 20cm 안에서 맞는 표본 ${near.length}에서, 게임의 자세와 그 받은 장면의 자세의 차(가운데, 절댓값): 골반 돌림 ${ab('dPel', 0)}° · 숙임 ${ab('dPel', 1)}° · 옆 기울기 ${ab('dPel', 2)}° | 가슴(골반 기준) 돌림 ${ab('dChest', 0)}° · 숙임 ${ab('dChest', 1)}° · 옆 ${ab('dChest', 2)}°`);
const by = {}; for (const r of rows) by[r.clip] = (by[r.clip] || 0) + 1; console.log('가장 가까운 장면이 나온 동작: ' + Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} ${v}`).join(' · '));
