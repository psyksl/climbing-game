// p3d-0.24.1 GPT 화강암 하켄 암벽 R1(docs/자연지형/piton) 시험 — 스크립트 입력(사람 손 아님).
//   ① 맵 자료: 민벽 높이의 손 턱 0 · 실금 점이 충돌 면 위 · 바깥 방향 · 확보점
//   ② 땅 → 시작 크랙 → 민벽 1(하켄) → 쉼터·크랙 띠 → 민벽 2(하켄 · 비끼는 실금) → 런아웃 크랙 → 정상
//   ③ 두 손 놓기(저장한 자세에서 갈래): 민벽 1 위 · 가운데 띠(쉼터 위) · 런아웃 꼭대기 — 로프가 잡는지, 땅·쉼터에 닿는지, 떨어진 거리
//   ④ 매달린 채 가까운 하켄 다시 잡기
//   사용: [VERB=1] [SEAM=a|b (민벽마다 그 실금에만 겨눠 박기 — 없으면 닿는 가장 높은 곳)] [DUMP=<파일>] node test/granite_piton_run.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const THREE = await import('three'); const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeTerrainWorld, terrRay, terrNearest, terrGround } = await imp('terrain.js'), { PT, pitAnchor, harness } = await imp('piton.js');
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
const stop = id => J.route[0].stops.find(s => s.id === id).p;
const state = () => { const A = K().act; return A ? `손 ${A.hw.map(p => (p ? p.toArray().map(f2).join(',') : '-')).join(' | ')} 발 ${A.fb.map(p => (p ? f2(p.y) : '-')).join(' | ')} 몸 ${f2(sim.body.pos.y)}` : `${mode()} 몸 ${sim.body.pos.toArray().map(f2)}`; };

// ① 맵 자료
log(`화강암 하켄 암벽 · ${J.title} R${J.revision} · 삼각형 ${J.tris.length / 3} · 손 턱 선 ${J.holds.length} · 상자 손 턱 ${world.boxes.filter(b => b.terrHold != null).length} · 실금 ${J.seams.length} · 하켄 ${P().left} · 확보점 ${J.piton.belay.map(f2)}`);
for (const c of J.piton.sections) { const n = J.holds.filter(h => Math.max(h.a[1], h.b[1]) >= c.y0 && Math.min(h.a[1], h.b[1]) <= c.y1).length, nb = world.boxes.filter(b => b.terrHold != null && b.max.y >= c.y0 && b.min.y <= c.y1).length;
  check(n === 0 && nb === 0, `${c.id} ${c.y0}~${c.y1}m 손 턱 ${n} · 손 턱 상자 ${nb}`); }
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
const feetUp = (y) => { y = Math.min(y, Math.min(...handsY()) - 0.45); const cx = handsX(); for (const [i, dx] of [[0, -0.33], [1, 0.3]]) { const A = K().act; if (A && A.fb[i] && A.fb[i].y > y - 0.08) continue; const p = surf(cx + dx, y); if (p) foot(i, p); } };
const reach = (i, p) => { for (let t = 0; t < 4; t++) { if (hand(i, p)) return true; if (t === 0) body(1, 1.2); else { feetUp(p[1] - (t === 1 ? 1.6 : 1.45)); body(1, 1.5); } } return false; };
// 크랙 손 자리: 그 크랙(맵 손 턱 선)에서 x를 dx만큼 옮긴 곳 — 왼손은 왼쪽, 오른손은 오른쪽
const lipAt = (p, dx) => { const x = p[0] + dx; for (const h of J.holds) { if (Math.abs((h.a[1] + h.b[1]) / 2 - p[1]) > 0.12 || Math.abs((h.a[2] + h.b[2]) / 2 - p[2]) > 0.3) continue; const [a, b] = h.a[0] <= h.b[0] ? [h.a, h.b] : [h.b, h.a]; if (x < a[0] || x > b[0]) continue; const t = (x - a[0]) / (b[0] - a[0] || 1); return a.map((v, k) => v + (b[k] - v) * t); } return p; };
// 지금 손 위(0.25 ~ up m)의 가장 가까운 손 턱(상자가 있는 것) — 길의 x(routeX)와 손의 x 사이를 좋아함
const liveHold = new Set(world.boxes.filter(b => b.terrHold != null).map(b => b.terrHold));
const routeX = y => { const st = J.route[0].stops.filter(s => s.kind === 'hand'); let best = st[0]; for (const s of st) if (Math.abs(s.p[1] - y) < Math.abs(best.p[1] - y)) best = s; return best.p[0]; };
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
function blank(sec) { const endY = sec.y1 + 0.12, ss = J.seams.filter(s => s.section === sec.id), one = E.SEAM ? ss[E.SEAM === 'b' ? 1 : 0] : null;
  feetUp(Math.min(...handsY()) - 1.0);
  for (let k = 0; k < 24; k++) { const A = K().act; if (!A) break; const top = topNow(); if (top > endY - 0.12) break;
    feetUp(top - 0.95); body(1, 1.5);
    { const q = nextLip() && grabUp(2); if (q) { log(`  민벽 위 크랙 잡음 ${q.map(f2)} (${k})`); break; } }
    // 빈손 → 가장 높은 하켄 · 두 손이 멀면 낮은 손을 그 사이 하켄으로
    { const B = K().act, fe = B && [0, 1].find(e => !B.hw[e]); if (fe != null) { const pp = placed().filter(q => q.p[1] > top - 0.6).sort((a, b) => b.p[1] - a.p[1])[0]; if (pp) reach(fe, eyeP(pp)); } }
    { const B = K().act; if (B && B.hw[0] && B.hw[1]) { const lo = B.hw[0].y <= B.hw[1].y ? 0 : 1, hy = B.hw[1 - lo].y; if (hy - B.hw[lo].y > 0.45) { const pp = placed().filter(q => q.p[1] < hy - 0.15 && q.p[1] > B.hw[lo].y + 0.1).sort((a, b) => b.p[1] - a.p[1])[0]; if (pp) { const r = reach(lo, eyeP(pp)); vb(`  낮은 손 → 하켄 ${f2(pp.p[1])} ${r ? '잡음' : '못 잡음'}`); if (r) { feetUp(topNow() - 0.95); body(1, 1.5); } } } } }
    let out = null; const hi = () => { const B = K().act; return B && B.hw.filter(Boolean).sort((a, b) => b.y - a.y)[0]; };
    if (one) { for (const dy of [0.4, 0.3, 0.2, 0.5]) { const h = hi(), q = h && seamAt(one, h.y + dy); if (q && (out = drive(q))) break; } }
    else { out = drive(null); if (!out) { const h = hi(); if (h) { const q = surf(h.x, h.y + 0.35); vb(`  자동 자리 없음 → 겨눔 ${q ? q.map(f2) : '-'}`); if (q) out = drive(q); } } }
    const pl = out && out.find(e => e.type === 'placed'), r = out ? out.map(e => e.type + (e.res ? ':' + e.res : '')).join(' ') : P().msg;
    if (pl) { const s = ss.map(s => ({ s, d: Math.min(...s.pts.map(q => Math.hypot(q[0] - pl.p[0], q[1] - pl.p[1]))) })).sort((a, b) => a.d - b.d)[0]; if (s) seamUse[s.s.id] = (seamUse[s.s.id] || 0) + 1; }
    log(`  하켄 ${placed().length} · ${r} · ${state()}`); if (!pl) break; } }
const sec = id => J.piton.sections.find(c => c.id === id);
const fallTest = (label, ground) => { const S0 = sim.save(), an = pitAnchor(P()), h0 = harness(sim).y; if (!an) { check(false, `${label}: 확보점 없음`); return; }
  run(1, { cmd: [{ type: 'release', limb: 'hand', i: 0 }, { type: 'release', limb: 'hand', i: 1 }] }); for (let w = 0; w < 60 && K().on; w++) run(1);
  let lowest = 99, touched = null; const n0 = pev.length; for (let w = 0; w < 720; w++) { run(1); const y = harness(sim).y; lowest = Math.min(lowest, y); if (sim.body.onGround && !touched) touched = f2(sim.body.pos.y); if (K().on && !touched) touched = '벽'; }
  const cat = pev.slice(n0).find(e => e.type === 'catch');
  log(`  ${label}: 확보점 ${f2(an.y)} · 안전벨트 ${f2(h0)}(위 ${f2(h0 - an.y)}m) · 가장 낮은 ${f2(lowest)} · 떨어진 ${f2(h0 - lowest)}m · 잡힘 ${cat ? `v ${cat.v}` : '없음'} · 닿음 ${touched ?? '없음'} · 매달림 ${P().rope.hang} · 빠르기 ${f2(sim.body.vel.length())}`);
  check(!!cat && !touched && P().rope.hang, `${label} 두 손 놓기 → 로프가 잡음(${f2(h0 - an.y)}m 위에서 ${f2(h0 - lowest)}m · 땅·턱에 안 닿음)`);
  // 매달린 채 가까운 하켄 잡기
  if (cat && !touched) { const hy = harness(sim), sh = i => { const v = new THREE.Vector3(); rig.bones[`upperArm.${i ? 'R' : 'L'}`].getWorldPosition(v); return v; };
    const tg = placed().map(p => V3(...eyeP(p))).filter(p => p.y > hy.y + 0.2).map(p => ({ p, i: p.x > sim.body.pos.x ? 1 : 0 })).sort((a, b) => a.p.distanceTo(sh(a.i)) - b.p.distanceTo(sh(b.i)))[0];
    if (tg) { run(1, { cmd: [{ type: 'hand', i: tg.i, p: tg.p.toArray() }] }); for (let w = 0; w < 240 && !K().on; w++) run(1); settle(); check(K().on && K().act && K().act.hw.some(Boolean), `${label} 매달린 채 하켄 다시 잡음(${tg.p.toArray().map(f2)} · ${lastWhy()})`); }
    else check(false, `${label} 매달린 채 닿는 하켄 없음`); }
  sim.load(S0); run(1); };

// 땅 → 시작 크랙
const s1 = stop('S1'); walkTo(s1[0], s1[2] + 0.55);
let ok = hand(0, s1); check(ok, `첫 손 S1(${f2(s1[1])}m) ${ok ? '' : lastWhy()}`);
crack(stop('S2')); { const A = K().act; if (A && !A.fb[0]) { foot(0, surf(-0.3, 0.45)); foot(1, surf(0.25, 0.5)); } } vb(state());
ok = crack(stop('S2')) && crack(stop('S3')) && crack(stop('S4')); crack(stop('S4'));
log(`  시작 띠: ${state()}`); check(ok && topNow() > 3.5, `시작 크랙 띠 끝(S4 ${f2(stop('S4')[1])}m)까지 오름`);
// 민벽 1
feetUp(Math.min(...handsY()) - 1.0); body(1, 1.5);
blank(sec('blank1'));
const nB1 = placed().length; check(topNow() > sec('blank1').y1, `민벽 1을 하켄으로 넘음(손 ${f2(topNow())}m · 하켄 ${nB1} · 남은 ${P().left})`);
// 쉼터·가운데 크랙 띠(민벽 안에서는 안전벨트가 늘 맨 위 하켄 아래 — 두 손 놓기는 크랙 띠로 올라선 뒤)
// M1 → 쉬는 턱 모서리(손) → 발을 쉬는 턱 위로 → M2
const shelf = stop('rest_shelf'), shelfLip = [shelf[0], shelf[1], lipAt([shelf[0], shelf[1], -0.66], 0)[2]], onShelf = dx => [shelf[0] + dx, shelf[1] + 0.01, shelfLip[2] - 0.12];
ok = crack(stop('M1')); crack(stop('M1')); feetUp(Math.min(...handsY()) - 1.0); body(1, 1.5); ok = ok && crack(shelfLip); crack(shelfLip); vb(`  쉬는 턱 손: ${state()}`);
feetUp(shelf[1] - 1.0); body(1, 1.5); feetUp(shelf[1] - 0.6); body(1, 1.5);
ok = ok && crack(stop('M2')); vb(`  M2 한 손: ${state()}`); for (const [i, dx] of [[0, -0.2], [1, 0.2]]) foot(i, onShelf(dx)); body(1, 1.5); crack(stop('M2'));
feetUp(Math.min(...handsY()) - 1.0); body(1, 1.5);
log(`  M2: ${state()}`); check(ok, `가운데 띠 M2(${f2(stop('M2')[1])}m) 두 손`);
fallTest('민벽 1 위 M2(쉼터 둘레)');
ok = crack(stop('M3')); crack(stop('M3'));
log(`  가운데 띠: ${state()}`); check(ok && topNow() > 9.4, `가운데 크랙 띠(M3 ${f2(stop('M3')[1])}m)까지 오름`);
feetUp(Math.min(...handsY()) - 1.0); body(1, 1.5);
fallTest('가운데 띠 꼭대기 M3(쉼터 8.45m 위)');
// 민벽 2(비끼는 실금)
blank(sec('blank2'));
check(topNow() > sec('blank2').y1, `민벽 2를 하켄으로 넘음(손 ${f2(topNow())}m · 하켄 ${placed().length - nB1} · 남은 ${P().left})`);
// 런아웃 크랙 → 정상 모서리
ok = band(stop('F4')[1] - 0.05, '런아웃'); crack(nextLip(0.4) || stop('F4'));
log(`  런아웃: ${state()}`); check(ok && topNow() > 17.0, `런아웃 크랙(F4 ${f2(stop('F4')[1])}m)까지 오름`);
feetUp(Math.min(...handsY()) - 1.0); body(1, 1.5);
fallTest('런아웃 꼭대기(F4)');
{ const rim = stop('summit_rim'); ok = crack([rim[0] - 0.3, rim[1], rim[2]]); crack([rim[0] + 0.3, rim[1], rim[2]]); vb(`  정상 모서리: ${state()}`); feetUp(16.9); body(1, 1.5);
  for (let t = 0; t < 4 && K().on; t++) { run(Math.round(1.5 * 120), { cy: 1 }); settle(); for (let w = 0; w < 900 && K().on; w++) run(1); vb(`  W ${t}: ${state()} · ${lastWhy()}`); }
  run(60); check(!K().on && sim.body.onGround && sim.body.pos.y > 17.7, `정상에 올라섬(몸 ${sim.body.pos.toArray().map(f2)})`); }
log(`  실금별 하켄: ${JSON.stringify(seamUse)} · 남은 ${P().left}`);
if (E.DUMP) fs.writeFileSync(E.DUMP, JSON.stringify({ pitons: P().list.filter(p => p.done).map(p => p.p.map(v => +v.toFixed(3))), left: P().left, seamUse }));
log(`\n걸음 ${steps}(${f2(steps / 120)}초) · 실패 ${fails.length}${fails.length ? ' — ' + fails.join(' · ') : ''}`);
process.exit(fails.length ? 1 : 0);
