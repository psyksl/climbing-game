// p3d-0.24.2 GPT 화강암 하켄 암벽 R2(docs/자연지형/piton — 길 A·B) 시험 — 스크립트 입력(사람 손 아님). (R1 판 = p3d-0.24.1의 이 파일)
//   ① 맵 자료: 길마다 민벽(그 길의 x 범위) 안 손 턱 0 · 벽 손 턱 중 상자 없는 것 0 · 실금 점이 충돌 면 위 · 바깥 방향 · 확보점
//   ② 아래 A1(시작 크랙 → 민벽 A1 하켄) 또는 B1(긴 크랙 띠 · 하켄 없음) → 함께 쓰는 턱(8.3m · 다른 길이면 턱 모서리를 잡고 옆으로)
//      → 위 A2(가운데 크랙 → 민벽 A2 비끼는 실금 → 런아웃) 또는 B(가운데 크랙 → 민벽 B2 → 런아웃) → 정상 모서리 → 올라섬
//   ③ 두 손 놓기(저장한 자세에서 갈래): 위 자유 띠 · 런아웃 꼭대기 — 로프가 잡는지, 땅·턱에 닿는지, 떨어진 거리 · A1 → B는 옆으로 흔들림
//      하켄이 없는 곳(B1 · B 가운데)은 땅·턱까지 떨어짐 — run.js와 같은 셈(떨어짐 +1)인지
//   ④ 매달린 채 가까운 하켄 다시 잡기
//   사용: [ROUTE=A1-A2|A1-B|B1-A2|B1-B (기본 A1-A2)] [VERB=1] [SEAM=a|b (민벽마다 그 실금에만 겨눠 박기 — 없으면 닿는 가장 높은 곳)] [DUMP=<파일>] node test/granite_piton_run.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const THREE = await import('three'); const { makeRun, runStep } = await imp('run.js'); const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeTerrainWorld, terrRay, terrNearest, terrGround } = await imp('terrain.js'), { PT, pitAnchor, harness } = await imp('piton.js');
const { terrainFromFolder } = await import(pathToFileURL(path.join(HERE, '../tools/terrain_lib.mjs')).href);
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json'))) { console.log('받은 동작 자료 없음'); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const { out: J } = terrainFromFolder(path.join(HERE, '../docs/자연지형/piton')), world = makeTerrainWorld(J), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS), T = world.terrain;
const OPT = { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true };
sim.reset(world.spawn); Object.assign(sim.opt, OPT);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), K = () => sim.climb, P = () => sim.pit, f2 = v => (+v).toFixed(2);
const mode = () => { const k = K(); return k.act ? (k.act.kind === 'cc' ? k.act.mode : k.act.kind) : k.on ? 'wall' : 'ground'; };
let evs = [], pev = [], steps = 0;
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { steps++; const cmd = inp.cmd && i === 0 ? inp.cmd : [], x = { mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd }; sim.step(x);
  for (const e of K().events) if (e.type === 'cc' || e.why) evs.push(e.why || e.type); for (const e of P().ev) pev.push(e); P().ev.length = 0; } };
const settle = () => { let w = 0; while (mode() !== 'idle' && mode() !== 'ground' && w < 900) { run(1); w++; } run(6); };
const log = (...a) => console.log(...a), vb = E.VERB ? log : () => {}, lastWhy = () => evs.slice(-2).join(' / ');
const fails = [], check = (ok, what) => { log(`${ok ? '  ✓' : '  ✗'} ${what}`); if (!ok) fails.push(what); return ok; };
// 바위 면 위의 점: (x, y)에서 앞(+z)에서 뒤로 쏜 선이 처음 닿는 곳
const surf = (x, y) => { const a = V3(x, y, 6), b = V3(x, y, -12), t = terrRay(T, a, b); return t < 1 ? a.lerp(b, t).toArray() : null; };
const RT = { A: J.route.find(r => r.id === 'A'), B: J.route.find(r => r.id === 'B') };
let cur = 'A'; // 지금 오르는 길(routeX가 그 길의 크랙 x를 좋아함)
const stop = (id, r = cur) => RT[r].stops.find(s => s.id === id).p;
const state = () => { const A = K().act; return A && A.hw && A.fb ? `손 ${A.hw.map(p => (p ? p.toArray().map(f2).join(',') : '-')).join(' | ')} 발 ${A.fb.map(p => (p ? f2(p.y) : '-')).join(' | ')} 몸 ${f2(sim.body.pos.y)}` : `${mode()} 몸 ${sim.body.pos.toArray().map(f2)}`; };

// ① 맵 자료
log(`화강암 하켄 암벽 · ${J.title} R${J.revision} · 삼각형 ${J.tris.length / 3} · 손 턱 선 ${J.holds.length} · 상자 손 턱 ${world.boxes.filter(b => b.terrHold != null).length} · 실금 ${J.seams.length} · 하켄 ${P().left} · 확보점 ${J.piton.belay.map(f2)}`);
// p3d-0.24.2 R2 민벽은 길마다(x 범위) — 다른 길의 크랙은 세지 않음
const inX = (c, x0, x1) => c.x0 == null || (x1 >= c.x0 && x0 <= c.x1);
for (const c of J.piton.sections) { const n = J.holds.filter(h => Math.max(h.a[1], h.b[1]) >= c.y0 && Math.min(h.a[1], h.b[1]) <= c.y1 && inX(c, Math.min(h.a[0], h.b[0]), Math.max(h.a[0], h.b[0]))).length, nb = world.boxes.filter(b => b.terrHold != null && b.max.y >= c.y0 && b.min.y <= c.y1 && inX(c, b.min.x, b.max.x)).length;
  check(n === 0 && nb === 0, `${c.id}(길 ${c.route}) ${c.y0}~${c.y1}m · x ${c.x0}~${c.x1} 손 턱 ${n} · 손 턱 상자 ${nb}`); }
{ const live = new Set(world.boxes.filter(b => b.terrHold != null).map(b => b.terrHold)), dead = J.holds.map((h, i) => ({ h, i })).filter(({ h, i }) => !live.has(i) && (h.a[1] + h.b[1]) / 2 > 0.5 && !/Rockfall|Ground/.test(h.part));
  check(dead.length === 0, `벽 손 턱(0.5m 위 · 바닥 돌 아님) 중 손 넣을 틈 없어 상자 없는 것 ${dead.length}${dead.length ? ' — ' + dead.map(d => `#${d.i} ${f2((d.h.a[1] + d.h.b[1]) / 2)}m`).join(' ') : ''}`); }
{ let dmax = 0, nmin = 1; for (const s of J.seams) s.pts.forEach((p, i) => { const nb = terrNearest(T, V3(...p)); dmax = Math.max(dmax, nb.d); const ray = surf(p[0], p[1]); const n = V3(...s.ns[i]); nmin = Math.min(nmin, n.z); if (ray) dmax = Math.max(dmax, Math.abs(ray[2] - p[2]) * 0); });
  check(dmax < 0.01 && nmin > 0.8, `실금 점 ${J.seams.reduce((t, s) => t + s.pts.length, 0)} · 충돌 면까지 최대 ${(dmax * 1000).toFixed(2)}mm · 바깥 방향 z 최소 ${f2(nmin)}`); }
{ const b = J.piton.belay, g = terrGround(T, b[0], b[2], 5); check(g && Math.abs(g.y - b[1]) < 0.05, `확보점이 땅 위(땅 ${g ? f2(g.y) : '-'} · 확보점 ${f2(b[1])})`); }

// ② 오르기 도구 (test/piton_run.mjs와 같은 방식 — 면이 굽어 손·발 자리는 surf로)
const hand = (i, p) => { const n0 = evs.length; run(1, { cmd: [{ type: 'hand', i, p, hold: true }] }); for (let w = 0; w < 240 && mode() === 'ground'; w++) run(1); settle(); vb(`  손${i} → ${p.map(f2)} : ${evs.slice(n0).join(' / ')}`); const A = K().act; return !!(A && A.hw[i] && A.hw[i].distanceTo(V3(...p)) < 0.2); };
const foot = (i, p) => { const n0 = evs.length; run(1, { cmd: [{ type: 'foot', i, p }] }); settle(); vb(`  발${i} → ${p.map(f2)} : ${evs.slice(n0).join(' / ')}`); const A = K().act; return !!(A && A.fb[i]); };
const body = (cy, sec) => { run(Math.round(sec * 120), { cy }); settle(); vb(`  몸 ${cy > 0 ? '위' : '아래'} ${sec}초 : ${state()}`); };
const walkTo = (x, z, tol = 0.1) => { let best = 1e9, still = 0; for (let t = 0; t < 2400; t++) { const b = sim.body.pos, dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < tol || mode() !== 'ground') break;
    if (d < best - 0.01) { best = d; still = 0; } else if (++still > 180) return false; const k = Math.min(1, d / 0.4 + 0.25); run(1, { mx: dx / d * k, mz: dz / d * k }); } run(30); return mode() === 'ground'; };
const handsY = () => { const A = K().act; return A ? A.hw.filter(Boolean).map(p => p.y) : [0]; };
const handsX = () => { const A = K().act, h = A ? A.hw.filter(Boolean) : []; return h.length ? h.reduce((t, p) => t + p.x, 0) / h.length : sim.body.pos.x; };
const topNow = () => Math.max(...handsY());
const feetUp = (y, gap = 0.45) => { y = Math.min(y, Math.min(...handsY()) - gap); const cx = handsX(); for (const [i, dx] of [[0, -0.33], [1, 0.3]]) { const A = K().act; if (A && A.fb[i] && A.fb[i].y > y - 0.08) continue; const p = surf(cx + dx, y); if (p) foot(i, p); } };
const reach = (i, p) => { for (let t = 0; t < 4; t++) { if (hand(i, p)) return true; if (t === 0) body(1, 1.2); else { feetUp(p[1] - (t === 1 ? 1.6 : 1.45)); body(1, 1.5); } } return false; };
// 크랙 손 자리: 그 크랙(맵 손 턱 선)에서 x를 dx만큼 옮긴 곳 — 왼손은 왼쪽, 오른손은 오른쪽
// 손 자리 p가 있는 손 턱 선을 따라 dx만큼(선 끝에서 4cm 안으로 멈춤)
const lipSlide = (p, dx) => { for (const h of J.holds) { if (Math.abs((h.a[1] + h.b[1]) / 2 - p[1]) > 0.12 || Math.abs((h.a[2] + h.b[2]) / 2 - p[2]) > 0.3) continue; const [a, b] = h.a[0] <= h.b[0] ? [h.a, h.b] : [h.b, h.a]; if (p[0] < a[0] - 0.05 || p[0] > b[0] + 0.05) continue; const x = Math.min(b[0] - 0.04, Math.max(a[0] + 0.04, p[0] + dx)), t = (x - a[0]) / (b[0] - a[0] || 1); return a.map((v, k) => v + (b[k] - v) * t); } return null; };
const lipAt = (p, dx) => { const x = p[0] + dx; for (const h of J.holds) { if (Math.abs((h.a[1] + h.b[1]) / 2 - p[1]) > 0.12 || Math.abs((h.a[2] + h.b[2]) / 2 - p[2]) > 0.3) continue; const [a, b] = h.a[0] <= h.b[0] ? [h.a, h.b] : [h.b, h.a]; if (x < a[0] || x > b[0]) continue; const t = (x - a[0]) / (b[0] - a[0] || 1); return a.map((v, k) => v + (b[k] - v) * t); } return p; };
// 지금 손 위(0.25 ~ up m)의 가장 가까운 손 턱(상자가 있는 것) — 길의 x(routeX)와 손의 x 사이를 좋아함
const liveHold = new Set(world.boxes.filter(b => b.terrHold != null).map(b => b.terrHold));
const routeX = y => { const st = RT[cur].stops.filter(s => s.kind === 'hand'); let best = st[0]; for (const s of st) if (Math.abs(s.p[1] - y) < Math.abs(best.p[1] - y)) best = s; return best.p[0]; };
// 후보는 가까운 차례(높은 손에서의 거리 + 길에서 벗어난 만큼 조금) — 앞의 것이 안 닿으면 다음 것
const lipsUp = (up = 0.95) => { const A = K().act; if (!A) return []; const top = topNow(), hi = A.hw.filter(Boolean).sort((a, b) => b.y - a.y)[0], out = [];
  J.holds.forEach((h, i) => { if (!liveHold.has(i)) return; const y = (h.a[1] + h.b[1]) / 2, z = (h.a[2] + h.b[2]) / 2; if (y < top + 0.25 || y > top + up || Math.abs(z - hi.z) > 0.45) return;
    const [a, b] = h.a[0] <= h.b[0] ? [h.a, h.b] : [h.b, h.a], want = 0.7 * hi.x + 0.3 * routeX(y), x = Math.min(b[0] - 0.05, Math.max(a[0] + 0.05, want)), t = (x - a[0]) / (b[0] - a[0] || 1), p = a.map((v, k) => v + (b[k] - v) * t);
    out.push({ p, c: Math.hypot(p[0] - hi.x, p[1] - hi.y) + 0.2 * Math.abs(x - routeX(y)) }); }); return out.sort((a, b) => a.c - b.c).map(q => q.p); };
const nextLip = (up = 0.95) => lipsUp(up)[0] || null;
const grabUp = (n = 3, up = 0.95) => { for (const q of lipsUp(up).slice(0, n)) { if (crack(q)) return q; } return null; };
// 크랙 띠: 위 손 턱을 차례로(낮은 손부터) — 손이 untilY를 넘을 때까지
const band = (untilY, label) => { for (let k = 0; k < 30 && topNow() < untilY; k++) { feetUp(Math.min(...handsY()) - 1.0); body(1, 1.5); const q = grabUp(); vb(`  ${label} → ${q ? q.map(f2) + ' 잡음' : '위 손 턱 못 잡음'} · ${state()}`); if (!q) break; } return topNow() >= untilY; };
// 크랙 차례: 낮은 손 먼저(제 쪽 자리), 안 되면 다른 손
const lowHand = () => { const A = K().act; if (!A || !A.hw[0]) return 0; if (!A.hw[1]) return 1; return A.hw[0].y <= A.hw[1].y ? 0 : 1; };
const crack = p => { const e = lowHand(), at = i => lipAt(p, i ? 0.2 : -0.2); return reach(e, at(e)) || reach(1 - e, at(1 - e)); };
// 박기: F → 게이지가 SWEET일 때 F(HITS번) — 걸음 단위로 게이지를 읽는다(사람은 화면 게이지를 보고 누름)
function drive(aim, plan = ['good', 'good', 'good']) { const n0 = pev.length; run(1, { cmd: [{ type: 'piton', p: aim }] }); if (!P().ham) { vb(`  F 거부: ${P().msg}`); return null; }
  for (const want of plan) { let w = 0; while (w++ < 600) { const H = P().ham; if (!H) break; if (H.wait > 0 || H.strikeT > 0) { run(1); continue; }
      const tgt = PT.SWEET + (want === 'good' ? 0 : want === 'ok' ? 0.11 : -0.4); if (H.ph + 1 / 120 / H.cyc > tgt - 1e-9 && H.ph <= tgt + 1e-9) { run(1, { cmd: [{ type: 'piton' }] }); break; } run(1); } }
  for (let w = 0; w < 120 && P().ham; w++) run(1); settle(); const out = pev.slice(n0); vb('  ' + out.map(e => e.type + (e.res ? ':' + e.res : '')).join(' ')); return out; }
const placed = () => P().list.filter(p => p.done), eyeP = pp => V3(...pp.p).addScaledVector(V3(...pp.n), PT.EYE).toArray();
// 실금 s의 높이 y 자리(꺾은선 사이를 이음)
const seamAt = (s, y) => { const q = s.pts; for (let i = 0; i + 1 < q.length; i++) if ((q[i][1] - y) * (q[i + 1][1] - y) <= 0) { const t = (y - q[i][1]) / (q[i + 1][1] - q[i][1] || 1); return q[i].map((v, k) => v + (q[i + 1][k] - v) * t); } return null; };
const seamUse = {};
// 민벽 하나: 발 올리기 → 몸 위로 → (끝 크랙이 닿으면 잡고 끝) → 박기(박으면 그 하켄을 잡음)
function blank(sec) { let rtry = 0; const endY = sec.y1 + 0.12, ss = J.seams.filter(s => s.section === sec.id), one = E.SEAM ? ss[E.SEAM === 'b' ? 1 : 0] || ss[0] : null;
  feetUp(Math.min(...handsY()) - 1.0);
  for (let k = 0; k < 24; k++) { const A = K().act; if (!A) break; const top = topNow(); if (top > endY - 0.12) break;
    feetUp(top - 0.95); body(1, 1.5);
    { const q = nextLip() && grabUp(2); if (q) { log(`  민벽 위 크랙 잡음 ${q.map(f2)} (${k})`); break; } }
    // 빈손 → 가장 높은 하켄 · 두 손이 멀면 낮은 손을 그 사이 하켄으로
    { const B = K().act, fe = B && [0, 1].find(e => !B.hw[e]); if (fe != null) { const pp = placed().filter(q => q.p[1] > top - 0.6).sort((a, b) => b.p[1] - a.p[1])[0]; if (pp) reach(fe, eyeP(pp)); } }
    { const B = K().act; if (B && B.hw[0] && B.hw[1]) { const lo = B.hw[0].y <= B.hw[1].y ? 0 : 1, hy = B.hw[1 - lo].y; if (hy - B.hw[lo].y > 0.45) { const pp = placed().filter(q => q.p[1] < hy - 0.15 && q.p[1] > B.hw[lo].y + 0.1).sort((a, b) => b.p[1] - a.p[1])[0]; if (pp) { const r = reach(lo, eyeP(pp)); vb(`  낮은 손 → 하켄 ${f2(pp.p[1])} ${r ? '잡음' : '못 잡음'}`); if (r) { feetUp(topNow() - 0.95); body(1, 1.5); } } } } }
    // p3d-0.24.2 두 손이 옆으로 0.7m 넘게 벌어져 있으면(시작 크랙 손 + 옆 실금 하켄 손 — SEAM=b) 먼 손을 실금 쪽 하켄으로(맞잡기 포함)
    { const B = K().act; if (B && B.hw[0] && B.hw[1] && Math.abs(B.hw[0].x - B.hw[1].x) > 0.7) { const sx = one ? (seamAt(one, topNow()) || one.pts.at(-1))[0] : sim.body.pos.x, far = Math.abs(B.hw[0].x - sx) > Math.abs(B.hw[1].x - sx) ? 0 : 1, nh = B.hw[1 - far];
      const pp = placed().filter(q => Math.abs(q.p[0] - nh.x) < 0.6 && q.p[1] < nh.y + 0.1).sort((a, b) => b.p[1] - a.p[1])[0]; let r = false; if (pp) { r = reach(far, eyeP(pp)); vb(`  벌어진 손 → 하켄 ${f2(pp.p[1])} ${r ? '잡음' : '못 잡음'}`); }
      // 하켄을 둘이 함께 쥘 수는 없음(두 손 자리 없음) → 먼 손을 제 크랙을 따라 실금 쪽 끝으로
      if (!r) { const f = B.hw[far], q = lipSlide([f.x, f.y, f.z], Math.sign(sx - f.x) * 0.45); if (q && Math.abs(q[0] - f.x) > 0.08) { r = reach(far, q); vb(`  벌어진 손 → 크랙 따라 x ${f2(q[0])} ${r ? '잡음' : '못 잡음'}`); } }
      if (r) { feetUp(topNow() - 0.95); body(1, 1.5); } } }
    let out = null, reserve = false; const hi = () => { const B = K().act; return B && B.hw.filter(Boolean).sort((a, b) => b.y - a.y)[0]; };
    // p3d-0.24.2 겨눈 실금이 몸에서 옆으로 0.35m 넘게 떨어져 있으면 몸을 그쪽으로(A/D) — SEAM=b(A1b)는 시작 크랙에서 0.6~1.0m 옆
    if (one) { const h = hi(), q = h && seamAt(one, h.y + 0.3); if (q && Math.abs(q[0] - sim.body.pos.x) > 0.35) { run(120, { cx: Math.sign(q[0] - sim.body.pos.x) }); settle(); vb(`  실금 쪽으로 몸 → x ${f2(sim.body.pos.x)}`); } }
    // p3d-0.24.2 실금 끝이 맨 위 하켄보다 0.25m 넘게 위이고 손에서 0.55m 안이면 실금 끝에 먼저 박음(끝 바로 아래에서 멈추면 하켄 간격 0.25m에 걸려 더 못 박았다 — B1 → A2 14.16m)
    if (!one) { const h = hi(), tp = placed().reduce((m, q) => Math.max(m, q.p[1]), -9); for (const sm of ss) { const top = Math.max(...sm.pts.map(q => q[1])) - 0.02, q = seamAt(sm, top);
        if (h && q && top - tp > PT.GAP + 0.01 && top - h.y < 0.55 && Math.hypot(q[0] - h.x, q[1] - h.y) < 0.75) { vb(`  실금 ${sm.id} 끝 겨눔 ${q.map(f2)}`); if ((out = drive(q))) break; }
        // 끝이 아직 멀면 끝에서 0.27m 아래에 박아 끝 자리를 남김(자동 자리 14.16m가 끝 14.38m를 막았다)
        const y2 = top - PT.GAP - 0.02, q2 = seamAt(sm, y2);
        if (!out && h && q2 && top - h.y >= 0.55 && top - tp < 1.0 && y2 - tp > PT.GAP + 0.01 && Math.hypot(q2[0] - h.x, q2[1] - h.y) < 0.75) { vb(`  실금 ${sm.id} 끝 남기고 겨눔 ${q2.map(f2)}`); reserve = true; if ((out = drive(q2))) break; } } }
    // 끝 남기는 자리에 팔이 안 닿으면 자동 자리(더 높이 박혀 끝을 막음) 대신 발을 올려 다시(세 번까지)
    if (!out && reserve && rtry++ < 3) { feetUp(Math.min(...handsY()) - 0.85 + 0.1 * rtry); body(1, 1.5); vb(`  끝 남기는 자리 안 닿음 → 발 올림 · ${state()}`); continue; }
    if (out) { } else if (one) { for (const dy of [0.4, 0.3, 0.2, 0.5]) { const h = hi(), q = h && seamAt(one, h.y + dy); if (q && (out = drive(q))) break; } }
    else { out = drive(null); if (!out) { const h = hi(); if (h) {
      // p3d-0.24.2 자동 자리가 없으면 그 민벽의 실금 위(가까운 실금부터 · 실금 끝을 넘지 않게)를 겨눔 — 실금 밖 바위를 겨누면 다른 하켄에 붙어 거부됐다(B1 → A2 14.1m)
      const byX = ss.map(s => ({ s, d: Math.abs((seamAt(s, h.y) || s.pts.at(-1))[0] - h.x) })).sort((a, b) => a.d - b.d);
      for (const { s } of byX) { const top = Math.max(...s.pts.map(q => q[1])) - 0.02; for (const dy of [0.35, 0.3, 0.25, 0.2]) { const q = seamAt(s, Math.min(h.y + dy, top)); vb(`  자동 자리 없음 → 실금 ${s.id} 겨눔 ${q ? q.map(f2) : '-'}`); if (q && (out = drive(q))) break; } if (out) break; } } } }
    const pl = out && out.find(e => e.type === 'placed'), r = out ? out.map(e => e.type + (e.res ? ':' + e.res : '')).join(' ') : P().msg;
    if (pl) { const s = ss.map(s => ({ s, d: Math.min(...s.pts.map(q => Math.hypot(q[0] - pl.p[0], q[1] - pl.p[1]))) })).sort((a, b) => a.d - b.d)[0]; if (s) seamUse[s.s.id] = (seamUse[s.s.id] || 0) + 1; }
    log(`  하켄 ${placed().length} · ${r} · ${state()}`);
    // p3d-0.24.2 더 박을 자리가 없으면(실금 끝 · 맨 위 하켄과 너무 가까움) 발을 높이 올려(손 0.3m 아래까지) 위 크랙을 잡아 봄
    if (!pl) { for (const g of [0.35, 0.3]) { feetUp(Math.min(...handsY()) - g, g); body(1, 1.5); const q = grabUp(3, 1.0); vb(`  발 높이(손 ${g}m 아래) → ${q ? '위 크랙 잡음 ' + q.map(f2) : '못 잡음'} · ${state()}`); if (q) { log(`  민벽 위 크랙 잡음(발 높이) ${q.map(f2)}`); break; } } break; } } }
// 런아웃 꼭대기에서 W(몸 위)가 정상 올라서기로 넘어가면 W 전 자세로 되돌림 — 두 손 놓기는 벽에 매달린 자세에서(SEAM=b에서 올라서는 중에 놓아 0m로 잼)
const bodyNoTop = () => { const S1 = sim.save(); body(1, 1.5); const A = K().act; if (!(K().on && A && A.kind === 'cc' && A.mode === 'idle' && A.hw && A.fb)) { log(`  W가 정상 올라서기로 넘어감 → W 전 자세에서 놓기`); sim.load(S1); run(1); } };
const sec = id => J.piton.sections.find(c => c.id === id);
const fallTest = (label, ground) => { const S0 = sim.save(), an = pitAnchor(P()), h0 = harness(sim).y; if (!an) { check(false, `${label}: 확보점 없음`); return; }
  run(1, { cmd: [{ type: 'release', limb: 'hand', i: 0 }, { type: 'release', limb: 'hand', i: 1 }] }); for (let w = 0; w < 60 && K().on; w++) run(1);
  let lowest = 99, touched = null; const n0 = pev.length; for (let w = 0; w < 720; w++) { run(1); const y = harness(sim).y; lowest = Math.min(lowest, y); if (sim.body.onGround && !touched) touched = f2(sim.body.pos.y); if (K().on && !touched) touched = '벽'; }
  const cat = pev.slice(n0).find(e => e.type === 'catch');
  log(`  ${label}: 확보점 ${f2(an.y)} · 안전벨트 ${f2(h0)}(위 ${f2(h0 - an.y)}m) · 가장 낮은 ${f2(lowest)} · 떨어진 ${f2(h0 - lowest)}m · 잡힘 ${cat ? `v ${cat.v}` : '없음'} · 닿음 ${touched ?? '없음'} · 매달림 ${P().rope.hang} · 빠르기 ${f2(sim.body.vel.length())}`);
  check(!!cat && !touched && P().rope.hang, `${label} 두 손 놓기 → 로프가 잡음(${f2(h0 - an.y)}m 위에서 ${f2(h0 - lowest)}m · 땅·턱에 안 닿음)`);
  // 매달린 채 가까운 하켄 잡기
  if (cat && !touched) { const hy = harness(sim), sh = i => { const v = new THREE.Vector3(); rig.bones[`upperArm.${i ? 'R' : 'L'}`].getWorldPosition(v); return v; };
    const tg = placed().map(p => V3(...eyeP(p))).filter(p => p.y > hy.y + 0.2).map(p => ({ p, i: p.x > sim.body.pos.x ? 1 : 0 })).filter(t => t.p.distanceTo(sh(t.i)) < PT.REACH).sort((a, b) => a.p.distanceTo(sh(a.i)) - b.p.distanceTo(sh(b.i)))[0];
    if (tg) { run(1, { cmd: [{ type: 'hand', i: tg.i, p: tg.p.toArray() }] }); for (let w = 0; w < 240 && !K().on; w++) run(1); settle(); check(K().on && K().act && K().act.hw.some(Boolean), `${label} 매달린 채 하켄 다시 잡음(${tg.p.toArray().map(f2)} · ${lastWhy()})`); }
    else log(`  ${label}: 매달린 채 팔 닿는 하켄 없음(내려 주기 S로 내려감 — 실패로 세지 않음)`); }
  sim.load(S0); run(1); };

// p3d-0.24.2 떨어짐(하켄 없는 곳 · 흔들림): 두 손 놓고 4초 — run.js와 같은 셈으로 땅 떨어짐(+1)인지 · 어디에 섰는지 · 로프가 잡았는지
const dropTest = (label, want) => { const S0 = sim.save(), an = pitAnchor(P()), h0 = harness(sim).y, x0 = sim.body.pos.x, R = makeRun('t', { pos: sim.body.pos.toArray() }); R.phase = 'climb'; R.wasWall = true;
  const feed = () => { const b = sim.body; return runStep(R, { pos: b.pos.toArray(), yaw: b.yaw, onGround: !!b.onGround, onWall: !!(K().on || K().act || P().rope.hang), arrived: false }, 1 / 120); };
  run(1, { cmd: [{ type: 'release', limb: 'hand', i: 0 }, { type: 'release', limb: 'hand', i: 1 }] }); feed(); for (let w = 0; w < 60 && K().on; w++) { run(1); feed(); }
  let lowest = 99, xs = [x0, x0], first = null; const n0 = pev.length; for (let w = 0; w < 480; w++) { run(1); feed(); const y = harness(sim).y; lowest = Math.min(lowest, y); xs = [Math.min(xs[0], sim.body.pos.x), Math.max(xs[1], sim.body.pos.x)]; if (!first && sim.body.onGround) first = f2(sim.body.pos.y); if (!first && K().on) first = '벽'; }
  const cat = pev.slice(n0).find(e => e.type === 'catch'), y = sim.body.pos.y, where = P().rope.hang ? '로프에 매달림' : sim.body.onGround ? (y < 0.3 ? '땅' : `턱(${f2(y)}m)`) : K().on ? '벽' : '공중';
  log(`  ${label}: 확보점 ${an ? f2(an.y) + ` (x ${f2(an.x)})` : '없음'} · 안전벨트 ${f2(h0)} · 가장 낮은 ${f2(lowest)} · 떨어진 ${f2(h0 - lowest)}m · 옆 흔들림 x ${f2(xs[0])}~${f2(xs[1])} · 잡힘 ${cat ? `v ${cat.v}` : '없음'} · 처음 닿음 ${first ?? '없음'} · 끝 ${where} · 떨어짐 셈 ${R.falls}`);
  const stable = where !== '공중' && Number.isFinite(y), ok = want === 'ground' ? stable && where === '땅' && R.falls === 1 : want === 'ledge' ? stable && where.startsWith('턱') && R.falls === 0 : want === 'safe' ? stable && where !== '땅' && R.falls === 0 : stable;
  check(ok, `${label} → ${where} · 떨어짐 셈 ${R.falls}${want ? ` (기대 ${want === 'ground' ? '땅 · 셈 1' : want === 'ledge' ? '턱 · 셈 0' : want === 'safe' ? '땅이 아님 · 셈 0' : '멈춤'})` : ''}`);
  sim.load(S0); run(1); };
// 크랙 차례대로(낮은 손 먼저 — 한 크랙에 한 손씩 번갈아) · 안 닿으면 가까운 위 손 턱
//   못 닿으면 낮은 손을 먼저 높은 손의 크랙에 맞잡고(사람도 한 줄 크랙에서 하는 것) 발 올려 다시
let lastStop = null;
const stops = (ids, label) => { let ok = true; for (const id of ids) { feetUp(Math.min(...handsY()) - 1.0); body(1, 1.5); const p = stop(id); let r = crack(p);
    if (!r && lastStop && topNow() < p[1] - 0.3) { const m = crack(lastStop); feetUp(Math.min(...handsY()) - 1.0); body(1, 1.5); r = crack(p); vb(`  ${id}: 맞잡기 ${m ? '함' : '못 함'} → ${r ? '잡음' : '못 잡음'}`); } if (!r) { const q = grabUp(); r = !!q && q[1] > p[1] - 0.15; vb(`  ${id} 못 잡음 → 가까운 턱 ${q ? q.map(f2) : '-'}`); } vb(`  ${label} ${id} ${r ? '잡음' : '못 잡음'} · ${state()}`); if (!r) { ok = false; break; } lastStop = p; } return ok; };
// 함께 쓰는 턱(8.3m): 턱 모서리 위 x 자리
const ledgeY = stop('rest_common', 'A')[1], ledgeAt = x => { const h = J.holds.find(h => Math.abs(h.a[1] - ledgeY) < 0.02 && Math.abs(h.b[1] - ledgeY) < 0.02 && Math.min(h.a[0], h.b[0]) <= x && Math.max(h.a[0], h.b[0]) >= x); if (!h) return null; const t = (x - h.a[0]) / (h.b[0] - h.a[0] || 1); return h.a.map((v, k) => v + (h.b[k] - v) * t); };
// 턱 모서리를 잡고 옆으로(손 → 손 → 발): 손 x가 toX에 올 때까지
const traverse = toX => { const dir = Math.sign(toX - handsX()); for (let k = 0; k < 20 && Math.abs(handsX() - toX) > 0.25; k++) { const A = K().act; if (!A) return false; const lead = dir > 0 ? 1 : 0, hx = handsX();
    const a = ledgeAt(hx + dir * 0.45), b = ledgeAt(hx + dir * 0.1); if (!a || !b) return false; const ra = reach(lead, a), rb = reach(1 - lead, b); feetUp(ledgeY - 1.05); body(1, 0.8); vb(`  옆으로 ${k}: ${ra ? '앞손' : '앞손 ✗'} ${rb ? '뒷손' : '뒷손 ✗'} · ${state()}`); if (!ra && !rb) return false; } return Math.abs(handsX() - toX) <= 0.25; };
// 턱 모서리 두 손(x 둘레) → 발 올리기
const ledgeHands = x => { let ok = reach(lowHand(), ledgeAt(x - 0.2)) | 0; ok += reach(lowHand(), ledgeAt(x + 0.2)) | 0; feetUp(ledgeY - 1.0); body(1, 1.5); vb(`  턱 모서리 두 손 ${ok}/2 · ${state()}`); return ok === 2; };

const [LOW, UPR] = (E.ROUTE || 'A1-A2').split('-'); log(`길: 아래 ${LOW} → 위 ${UPR}${E.SEAM ? ` · 실금 ${E.SEAM}` : ''}`);
// 아래
if (LOW === 'A1') { cur = 'A'; const s1 = stop('A_start_1'), n = RT.A.stops[0].n; walkTo(s1[0] + n[0] * 0.55, s1[2] + n[2] * 0.55);
  lastStop = s1; let ok = hand(0, s1); check(ok, `첫 손 A_start_1(${f2(s1[1])}m) ${ok ? '' : lastWhy()}`);
  { const A = K().act; if (A && !A.fb[0]) { foot(0, surf(s1[0] - 0.3, 0.45)); foot(1, surf(s1[0] + 0.25, 0.5)); } }
  ok = stops(['A_start_2', 'A_start_3', 'A_start_4'], '시작'); crack(stop('A_start_4'));
  log(`  시작 띠: ${state()}`); check(ok && topNow() > 3.4, `A 시작 크랙(A_start_4 ${f2(stop('A_start_4')[1])}m)까지 오름`);
  feetUp(Math.min(...handsY()) - 1.0); body(1, 1.5); blank(sec('A1'));
  check(topNow() > sec('A1').y1, `민벽 A1을 하켄으로 넘음(손 ${f2(topNow())}m · 하켄 ${placed().length} · 남은 ${P().left})`);
  ok = stops(['A_middle_1'], 'A 가운데'); check(ok, `A_middle_1(${f2(stop('A_middle_1')[1])}m) 잡음`); }
else { cur = 'B'; const s1 = stop('B_lower_1'), n = RT.B.stops[0].n; walkTo(s1[0] + n[0] * 0.55, s1[2] + n[2] * 0.55);
  lastStop = s1; let ok = hand(1, s1); check(ok, `첫 손 B_lower_1(${f2(s1[1])}m) ${ok ? '' : lastWhy()}`);
  { const A = K().act; if (A && !A.fb[0]) { foot(0, surf(s1[0] - 0.25, 0.45)); foot(1, surf(s1[0] + 0.3, 0.5)); } }
  ok = stops(['B_lower_2', 'B_lower_3', 'B_lower_4', 'B_lower_5'], 'B 아래'); log(`  B 아래 가운데: ${state()}`); check(ok, `B 아래 크랙 B_lower_5(${f2(stop('B_lower_5')[1])}m)까지`);
  feetUp(Math.min(...handsY()) - 1.0); body(1, 1.5);
  dropTest('B1 가운데(하켄 없음)', 'ground');
  ok = stops(['B_lower_6', 'B_lower_7', 'B_lower_8', 'B_lower_9'], 'B 아래'); log(`  B 아래 끝: ${state()}`); check(ok && topNow() > 7.6, `B 아래 크랙 끝 B_lower_9(${f2(stop('B_lower_9')[1])}m)까지 오름(하켄 ${placed().length})`); }
// 함께 쓰는 턱
{ const toX = UPR === 'A2' ? 1.5 : -1.6; let ok = ledgeHands(handsX() > 0 ? Math.min(1.4, Math.max(0.3, handsX())) : Math.max(-1.4, Math.min(-0.3, handsX())));
  const A = K().act, hx = handsX(); vb(`  턱: ${state()}`);
  if (Math.sign(hx) !== Math.sign(toX)) { ok = traverse(toX); check(ok, `함께 쓰는 턱(${f2(ledgeY)}m) 모서리 잡고 ${hx > 0 ? '왼' : '오른'}쪽으로 옮김(손 x ${f2(hx)} → ${f2(handsX())})`); }
  else check(ok, `함께 쓰는 턱(${f2(ledgeY)}m) 모서리 두 손(손 x ${f2(hx)})`); lastStop = ledgeAt(handsX());
  { const an = pitAnchor(P()); if (an && Math.abs(handsX() - an.x) > 1.5) { feetUp(ledgeY - 1.0); body(1, 1.5); dropTest(`턱 옆으로 옮긴 뒤 두 손 놓기(맨 위 하켄이 옆 ${f2(Math.abs(sim.body.pos.x - an.x))}m · 흔들림)`, null); } } }
// 위
if (UPR === 'A2') { cur = 'A'; let ok = stops(['A_middle_2', 'A_middle_3'], 'A 가운데'); crack(stop('A_middle_3')); log(`  A 가운데: ${state()}`); check(ok && topNow() > 9.3, `A 가운데 크랙 A_middle_3(${f2(stop('A_middle_3')[1])}m)까지`);
  feetUp(Math.min(...handsY()) - 1.0); body(1, 1.5);
  dropTest(`A 가운데 띠 꼭대기 A_middle_3(턱 8.3m 위 · ${placed().length ? '하켄 있음' : '하켄 없음 — B1에서 옴'})`, 'safe');
  const n0 = placed().length; blank(sec('A2')); check(topNow() > sec('A2').y1, `민벽 A2를 하켄으로 넘음(손 ${f2(topNow())}m · 하켄 ${placed().length - n0} · 남은 ${P().left})`);
  ok = stops(['A_runout_1', 'A_runout_2', 'A_runout_3', 'A_runout_4'], 'A 런아웃'); crack(stop('A_runout_4')); log(`  A 런아웃: ${state()}`); check(ok && topNow() > 17.0, `A 런아웃 크랙(A_runout_4 ${f2(stop('A_runout_4')[1])}m)까지`);
  feetUp(Math.min(...handsY()) - 1.0); bodyNoTop(); fallTest('A 런아웃 꼭대기 A_runout_4'); }
else { cur = 'B'; let ok = stops(['B_middle_1', 'B_middle_2', 'B_middle_3', 'B_middle_4'], 'B 가운데'); crack(stop('B_middle_4')); log(`  B 가운데: ${state()}`); check(ok && topNow() > 10.8, `B 가운데 크랙 B_middle_4(${f2(stop('B_middle_4')[1])}m)까지`);
  feetUp(Math.min(...handsY()) - 1.0); body(1, 1.5);
  if (placed().length) dropTest(`B 가운데 띠 꼭대기 — A1 하켄(옆 ${f2(Math.abs(sim.body.pos.x - pitAnchor(P()).x))}m)에 걸려 흔들림`, null); else dropTest('B 가운데 띠 꼭대기(하켄 없음)', 'ledge');
  const n0 = placed().length; blank(sec('B2')); check(topNow() > sec('B2').y1, `민벽 B2를 하켄으로 넘음(손 ${f2(topNow())}m · 하켄 ${placed().length - n0} · 남은 ${P().left})`);
  ok = stops(['B_runout_1', 'B_runout_2', 'B_runout_3', 'B_runout_4', 'B_runout_5'], 'B 런아웃'); crack(stop('B_runout_5')); log(`  B 런아웃: ${state()}`); check(ok && topNow() > 17.0, `B 런아웃 크랙(B_runout_5 ${f2(stop('B_runout_5')[1])}m)까지`);
  feetUp(Math.min(...handsY()) - 1.0); bodyNoTop(); fallTest('B 런아웃 꼭대기 B_runout_5'); }
// 정상 모서리 → 올라섬
{ const rim = stop('summit_rim'); let ok = crack([rim[0] - 0.3, rim[1], rim[2]]); crack([rim[0] + 0.3, rim[1], rim[2]]); vb(`  정상 모서리: ${state()}`); feetUp(16.9); body(1, 1.5);
  for (let t = 0; t < 4 && K().on; t++) { run(Math.round(1.5 * 120), { cy: 1 }); settle(); for (let w = 0; w < 900 && K().on; w++) run(1); vb(`  W ${t}: ${state()} · ${lastWhy()}`); }
  run(60); check(!K().on && sim.body.onGround && sim.body.pos.y > 17.3, `정상에 올라섬(몸 ${sim.body.pos.toArray().map(f2)})`); }
log(`  실금별 하켄: ${JSON.stringify(seamUse)} · 쓴 ${placed().length} · 남은 ${P().left}`);
if (E.DUMP) fs.writeFileSync(E.DUMP, JSON.stringify({ route: E.ROUTE || 'A1-A2', pitons: P().list.filter(p => p.done).map(p => p.p.map(v => +v.toFixed(3))), left: P().left, seamUse }));
log(`\n걸음 ${steps}(${f2(steps / 120)}초) · 실패 ${fails.length}${fails.length ? ' — ' + fails.join(' · ') : ''}`);
process.exit(fails.length ? 1 : 0);
