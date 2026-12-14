// p3d-0.24.0 하켄 판 시험(스크립트 입력 — 사람 손 아님): 아래 크랙 띠를 오름 → 민벽 A에서 F 타이밍으로 하켄 박기 → 박힌 하켄을 잡고 오름 → 두 손 놓고 떨어짐 → 로프가 잡음 → 매달린 채 다시 잡기.
//   빠르게 볼 것: 박기 결과(딱/약하게/헛침/휨) · 박힌 하켄 = 손 턱 · 로프가 잡은 높이(떨어진 거리) · 땅에 닿지 않음.
//   사용: [VERB=1] [MISS=1 (일부러 헛침 셋 — 휨)] node test/piton_run.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const THREE = await import('three'); const { buildCharacter, DIM } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeTerrainWorld } = await imp('terrain.js'), { pitonWall } = await imp('pitonwall.js'), { PT, pitAnchor, harness } = await imp('piton.js');
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json'))) { console.log('받은 동작 자료 없음'); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const J = pitonWall(), world = makeTerrainWorld(J), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
const OPT = { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true };
sim.reset(world.spawn); Object.assign(sim.opt, OPT);
const K = () => sim.climb, P = () => sim.pit, f2 = v => (+v).toFixed(2);
const mode = () => { const k = K(); return k.act ? (k.act.kind === 'cc' ? k.act.mode : k.act.kind) : k.on ? 'wall' : 'ground'; };
let evs = [], pev = [], steps = 0, minY = 99, ground = 0;
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { steps++; const cmd = inp.cmd && i === 0 ? inp.cmd : [], x = { mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd }; sim.step(x);
  for (const e of K().events) if (e.type === 'cc' || e.why) evs.push(e.why || e.type); for (const e of P().ev) pev.push(e); P().ev.length = 0; } };
const settle = () => { let w = 0; while (mode() !== 'idle' && mode() !== 'ground' && w < 900) { run(1); w++; } run(6); };
const log = (...a) => console.log(...a); const vb = E.VERB ? log : () => {};
const lastWhy = () => evs.slice(-2).join(' / ');
const hand = (i, p) => { const n0 = evs.length; run(1, { cmd: [{ type: 'hand', i, p, hold: true }] }); for (let w = 0; w < 240 && mode() === 'ground'; w++) run(1); settle(); vb(`  손${i} → ${p.map(f2)} : ${evs.slice(n0).join(' / ')}`); const A = K().act; return !!(A && A.hw[i] && A.hw[i].distanceTo(new THREE.Vector3(...p)) < 0.2); };
const foot = (i, p) => { const n0 = evs.length; run(1, { cmd: [{ type: 'foot', i, p }] }); settle(); vb(`  발${i} → ${p.map(f2)} : ${evs.slice(n0).join(' / ')}`); const A = K().act; return !!(A && A.fb[i]); };
const body = (cy, sec) => { run(Math.round(sec * 120), { cy }); settle(); vb(`  몸 ${cy > 0 ? '위' : '아래'} ${sec}초 : ${state()}`); };
const state = () => { const A = K().act; return A ? `손 ${A.hw.map(p => (p ? p.toArray().map(f2).join(',') : '-')).join(' | ')} 발 ${A.fb.map(p => (p ? f2(p.y) : '-')).join(' | ')} 몸 ${f2(sim.body.pos.y)}` : `${mode()} 몸 ${sim.body.pos.toArray().map(f2)}`; };
const lip = (x, y) => [x, y, 0.0];
const walkTo = (x, z, tol = 0.1) => { let best = 1e9, still = 0; for (let t = 0; t < 2400; t++) { const b = sim.body.pos, dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < tol || mode() !== 'ground') break;
    if (d < best - 0.01) { best = d; still = 0; } else if (++still > 180) return false; const k = Math.min(1, d / 0.4 + 0.25); run(1, { mx: dx / d * k, mz: dz / d * k }); } run(30); return mode() === 'ground'; };
const fails = []; const check = (ok, what) => { log(`${ok ? '  ✓' : '  ✗'} ${what}`); if (!ok) fails.push(what); return ok; };
// 박기: F → 게이지가 SWEET일 때 F(HITS번) — 걸음 단위로 게이지를 읽는다(사람은 화면 게이지를 보고 누름)
function drive(aim, plan = ['good', 'good', 'good']) { const n0 = pev.length; run(1, { cmd: [{ type: 'piton', p: aim }] }); const H0 = P().ham; if (!H0) { log(`  F 거부: ${P().msg}`); return null; }
  for (const want of plan) { let w = 0; while (w++ < 600) { const H = P().ham; if (!H) break; if (H.wait > 0 || H.strikeT > 0) { run(1); continue; }
      const off = want === 'good' ? 0 : want === 'ok' ? 0.11 : -0.4, tgt = PT.SWEET + off; if (H.ph + 1 / 120 / H.cyc > tgt - 1e-9 && H.ph <= tgt + 1e-9) { run(1, { cmd: [{ type: 'piton' }] }); break; } run(1); } }
  for (let w = 0; w < 120 && P().ham; w++) run(1); settle(); const out = pev.slice(n0); vb('  ' + out.map(e => e.type + (e.res ? ':' + e.res : '') + (e.ph != null ? '@' + e.ph : '')).join(' ')); return out; }
log(`하켄 판 시험 · 실금 ${J.seams.length} · 하켄 ${P().left} · 손 턱 ${J.holds.length}`);
// 1) 땅 → 아래 크랙 띠
walkTo(-0.2, 0.55);
let ok = hand(0, lip(-0.5, 1.53)); check(ok, `첫 손(1.5m 크랙) ${ok ? '' : lastWhy()}`);
hand(1, lip(0.1, 1.63)); foot(0, [-0.3, 0.45, 0]); foot(1, [0.2, 0.5, 0]); vb(state());
// 손 하나 올리기: 바로 안 닿으면 발을 올리고(낮은 손 − 1.05m 둘레 · 바위 면 아무 데나) 몸을 올린 뒤 다시
const handsY = () => { const A = K().act; return A ? A.hw.filter(Boolean).map(p => p.y) : [0]; };
const feetUp = (y) => { y = Math.min(y, Math.min(...handsY()) - 0.45); for (const [i, x] of [[0, -0.35], [1, 0.3]]) { const A = K().act; if (A && A.fb[i] && A.fb[i].y > y - 0.08) continue; foot(i, [x, y, 0]); } };
const reach = (i, p) => { for (let t = 0; t < 4; t++) { if (hand(i, p)) return true; if (t === 0) body(1, 1.2); else { feetUp(p[1] - (t === 1 ? 1.6 : 1.45)); body(1, 1.5); } } return false; };
ok = reach(1, lip(0.75, 2.12)) && reach(0, lip(-0.2, 2.46)) && reach(1, lip(0.5, 3.23)) && (reach(0, lip(0.0, 3.18)) || true);
log(`  아래 띠: ${state()}`); check(ok && K().act && Math.max(...K().act.hw.filter(Boolean).map(p => p.y)) > 3.1, '아래 크랙 띠 끝(3.2m)까지 오름');
// 2) 민벽 A: 하켄 박기(자동 자리 = 닿는 가장 높은 실금)
feetUp(Math.min(...handsY()) - 1.0); body(1, 1.5);
let out = drive(null); const placed = () => P().list.filter(p => p.done);
check(out && out.some(e => e.type === 'placed'), `첫 하켄 박힘(딱 셋) ${out ? out.map(e => e.type + (e.res ? ':' + e.res : '')).join(' ') : ''}`);
const pt0 = placed()[0]; if (pt0) log(`  하켄 1 자리 y ${f2(pt0.p[1])} x ${f2(pt0.p[0])} · ${state()}`);
check(pt0 && K().act && K().act.hw.some(p => p && p.distanceTo(new THREE.Vector3(...pt0.p)) < 0.12), '박은 손이 그 하켄을 잡음');
check(!!pt0 && world.boxes.some(b => b.piton === pt0.id), '박힌 하켄 = 지형 손 턱 상자');
// 약하게(약하게 ×3 = 1.2 → 모자람) · 헛침
if (E.MISS) { out = drive(null, ['miss', 'miss', 'miss']); check(out && out.some(e => e.type === 'bent'), `헛침 셋 = 휨 ${out ? out.map(e => e.type).join(' ') : ''}`); }
// 3) 하켄을 따라 오름: 발 올리기 → 몸 위로 → 다음 하켄 → 잡기 (민벽 끝 6.75m 크랙까지)
// 민벽 하나를 하켄으로: 발 올리기 → 몸 위로 → (끝 크랙이 닿으면 잡고 끝) → 박기(박으면 그 하켄을 잡음)
function blank(endLip, endY) { feetUp(Math.min(...handsY()) - 1.0); for (let k = 0; k < 18; k++) { const A = K().act; if (!A) break; const top = Math.max(...A.hw.filter(Boolean).map(p => p.y)); if (top > endY - 0.15) break;
  feetUp(top - 0.95); body(1, 1.5);
  if (top > endY - 1.2 && (hand(A.hw[0] ? 1 : 0, endLip) || hand(0, endLip) || hand(1, endLip))) { log(`  끝 크랙 잡음 (${k})`); break; }
  { const B = K().act; const fe = B && [0, 1].find(e => !B.hw[e]); if (fe != null) { const pp = placed().filter(q => q.p[1] > top - 0.6).sort((a, b) => b.p[1] - a.p[1])[0]; if (pp) reach(fe, [pp.p[0], pp.p[1], PT.EYE]); } }
  { const B = K().act; if (B && B.hw[0] && B.hw[1]) { const lo = B.hw[0].y <= B.hw[1].y ? 0 : 1, hy = B.hw[1 - lo].y; if (hy - B.hw[lo].y > 0.45) { const pp = placed().filter(q => q.p[1] < hy - 0.15 && q.p[1] > B.hw[lo].y + 0.1).sort((a, b) => b.p[1] - a.p[1])[0]; if (pp) { const r = reach(lo, [pp.p[0], pp.p[1], PT.EYE]); vb(`  낮은 손 → 하켄 ${f2(pp.p[1])} ${r ? '잡음' : '못 잡음'}`); if (r) { feetUp(top - 0.95); body(1, 1.5); } } } } }
  out = drive(null); if (!out) { const B = K().act, hi = B && B.hw.filter(Boolean).sort((a, b) => b.y - a.y)[0]; if (hi) { vb(`  자동 자리 없음 → 겨눔 ${f2(hi.x)},${f2(hi.y + 0.35)}`); out = drive([hi.x, hi.y + 0.35, 0]); } }
  const r = out ? out.map(e => e.type + (e.res ? ':' + e.res : '')).join(' ') : P().msg; log(`  하켄 ${placed().length} · ${r} · ${state()}`); if (!out || !out.some(e => e.type === 'placed')) break; } }
blank(lip(-0.1, 6.83), 6.75);
const topNow = () => { const A = K().act; return A ? Math.max(...A.hw.filter(Boolean).map(p => p.y)) : -1; };
check(topNow() > 6.6, `민벽 A를 하켄으로 넘음(손 ${f2(topNow())}m · 하켄 ${placed().length} · 남은 ${P().left})`);
// 가운데 띠(두 손을 6.8m 크랙에 → 7.45 → 8.0)
const band = () => { const A = K().act; if (!A) return false; const hi = A.hw[0] && A.hw[0].y > 6.7 ? 0 : 1; if (!(A.hw[1 - hi] && A.hw[1 - hi].y > 6.7)) reach(1 - hi, lip(1 - hi ? 0.3 : -0.55, 6.8)); return reach(1, lip(0.38, 7.41)) && reach(0, lip(-0.42, 8.04)) && (reach(1, lip(-0.08, 8.09)) || true); };
// 가운데 띠를 올라 확보점(맨 위 하켄) 위로
ok = band(); feetUp(Math.min(...handsY()) - 1.0); body(1, 1.5); log(`  가운데 띠: ${state()}`); check(ok, '가운데 크랙 띠(8m)까지 오름');
// 4) 떨어짐: 두 손 놓기 → 로프가 잡음 (앞서 상태를 저장 — 떨어진 뒤 시험이 끝나면 되돌려 민벽 B를 이어 간다 · sim.save/load가 박힌 하켄 상자도 맞추는지 함께 봄)
const snap = sim.save(), nBox = world.boxes.length;
const an = pitAnchor(P()), h0 = harness(sim).y; log(`  확보점 y ${an ? f2(an.y) : '-'} · 안전벨트 y ${f2(h0)} · 로프 ${f2(P().rope.L)}`);
run(1, { cmd: [{ type: 'release', limb: 'hand', i: 0 }, { type: 'release', limb: 'hand', i: 1 }] }); for (let w = 0; w < 60 && K().on; w++) run(1);
let lowest = 99, touched = false; for (let w = 0; w < 600; w++) { run(1); const y = harness(sim).y; lowest = Math.min(lowest, y); if (sim.body.onGround) touched = true; }
const cat = pev.find(e => e.type === 'catch'); log(`  잡힘 ${cat ? JSON.stringify(cat) : '없음'} · 가장 낮은 안전벨트 ${f2(lowest)} (떨어진 ${f2(h0 - lowest)}m) · 지금 ${f2(harness(sim).y)} · 매달림 ${P().rope.hang}`);
check(!!cat && !touched && lowest > 1.0 && h0 > an.y, `로프가 잡음(확보점 위 ${f2(h0 - an.y)}m에서 떨어져 ${f2(h0 - lowest)}m · 땅에 닿지 않음)`);
check(P().rope.hang && Math.abs(sim.body.vel.length()) < 0.3, `매달려 멈춤(빠르기 ${f2(sim.body.vel.length())})`);
// 5) 매달린 채 가까운 하켄을 잡음(공중 잡기)
{ const hy = harness(sim), cand = placed().map(p => new THREE.Vector3(...p.p).add(new THREE.Vector3(0, 0, PT.EYE))).sort((a, b) => a.distanceTo(hy) - b.distanceTo(hy) + 0)[0];
  const tgts = placed().map(p => new THREE.Vector3(...p.p).add(new THREE.Vector3(0, 0, PT.EYE))).filter(p => p.y > hy.y + 0.2).sort((a, b) => a.y - b.y);
  const ti = (p) => (p.x > sim.body.pos.x ? 1 : 0), sh = i => { const v = new THREE.Vector3(); rig.bones[`upperArm.${i ? 'R' : 'L'}`].getWorldPosition(v); return v; }; tgts.sort((a, b) => a.distanceTo(sh(ti(a))) - b.distanceTo(sh(ti(b)))); const t = tgts[0] || cand; { const B = rig.bones, w = o => { const v = new THREE.Vector3(); o.getWorldPosition(v); return v.toArray().map(f2).join(','); }; vb(`  매달림: 몸 ${sim.body.pos.toArray().map(f2)} yaw ${f2(sim.body.yaw)} 왼어깨 ${w(B['upperArm.L'])} 오른어깨 ${w(B['upperArm.R'])} 머리 ${w(B.head)} · 하켄 ${tgts.map(p => p.toArray().map(f2).join(',')).join(' ')}`); } if (!t) { check(false, '매달린 채 하켄을 다시 잡음'); } else { run(1, { cmd: [{ type: 'hand', i: ti(t), p: t.toArray() }] }); for (let w = 0; w < 240 && !K().on; w++) run(1); settle();
  log(`  다시 잡기 → ${t.toArray().map(f2)} : ${state()} · ${lastWhy()}`); check(K().on && K().act && K().act.hw.some(Boolean), '매달린 채 하켄을 다시 잡음'); } }
// 6) 다시 가운데 띠 → 민벽 B → 꼭대기
if (!E.SHORT) { sim.load(snap); run(1); check(world.boxes.length === nBox && K().on, `저장한 자세로 되돌림(상자 ${world.boxes.length}/${nBox})`);
  blank(lip(0, 12), 11.9); log(`  민벽 B 끝: ${state()} · 하켄 ${placed().length} · 남은 ${P().left}`); check(topNow() > 11.8, `민벽 B를 하켄으로 넘어 꼭대기 모서리(손 ${f2(topNow())}m · 하켄 ${placed().length} · 남은 ${P().left})`);
  { const A = K().act, lo = A && A.hw[0] && A.hw[1] ? (A.hw[0].y <= A.hw[1].y ? 0 : 1) : null; if (lo != null && A.hw[lo].y < 11.8) vb(`  다른 손 꼭대기: ${reach(lo, lip(lo ? 0.35 : -0.35, 12)) ? '잡음' : '못 잡음'}`); feetUp(11.0); body(1, 1.5); vb(`  꼭대기 앞: ${state()}`); }
  for (let t = 0; t < 4 && K().on; t++) { run(Math.round(1.5 * 120), { cy: 1 }); settle(); for (let w = 0; w < 900 && K().on; w++) run(1); vb(`  W ${t}: ${state()} · ${lastWhy()}`); }
  run(60); check(!K().on && sim.body.onGround && sim.body.pos.y > 11.9, `꼭대기에 올라섬(몸 y ${f2(sim.body.pos.y)})`); }
// DUMP=<파일>: 박힌 하켄 자리(그림·GPT 요청 자료용)
if (E.DUMP) fs.writeFileSync(E.DUMP, JSON.stringify({ pitons: P().list.filter(p => p.done).map(p => p.p.map(v => +v.toFixed(3))), left: P().left }));
log(`\n걸음 ${steps}(${f2(steps / 120)}초) · 실패 ${fails.length}${fails.length ? ' — ' + fails.join(' · ') : ''}`);
process.exit(fails.length ? 1 : 0);
