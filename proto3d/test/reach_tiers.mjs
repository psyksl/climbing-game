// p3d-0.22.8 닿는 범위 단계표 — 스크립트 입력(사람 손 아님).
//   한 자세(같은 입력을 다시 틀어 만든다)에서 둘레의 손 턱마다, 왼손·오른손 각각 단계를 매긴다. 게임의 클릭·공중 잡기와 같은 함수(climb.js reachProbe → clipclimb.js ccReach·ccAirReach).
//     그냥 = 클릭 한 번 · 몸이 PK.DIRECT(15cm) 안으로 따라감 · 몸 = 클릭 한 번 · 몸이 0.8m까지 따라가거나 디딘 발을 떼고 당겨 뻗음
//     먼저 옮김 = 몸을 WASD로 먼저 옮기면 닿음 · 점프 = 위 셋은 안 되고, 매달려 뛰어(방향 5 × 세기 3) 나는 동안 그 손으로 잡히는 때가 있음 · 안 됨
//   점프 판정은 '공중 잡기 조건을 넘는 때가 있음'까지다(잡은 뒤 매달림까지는 표본 몇 개만 실제로 눌러 본다 — JCHECK).
// 사용: [COURSE=green] [AT=4] [R=2.6] [JCHECK=4] [VERB=1] [OUT=파일.json] node test/reach_tiers.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const THREE = await import('three'); const { buildCharacter, DIM } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeGym } = await imp('world.js'), { reachProbe } = await imp('climb.js'), { PK } = await imp('clipclimb.js');
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json'))) { console.log('받은 동작 자료 없음'); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const world = makeGym(), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
const OPT = { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true };
const V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => v.toFixed(2), cm = v => `${Math.round(v * 100)}cm`, ARM = DIM.upperArm + DIM.foreArm;
let K = sim.climb; const seen = [];
const mode = () => (K.act ? (K.act.kind === 'cc' ? K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground');
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { const cmd = inp.cmd && i === 0 ? inp.cmd : [], x = { mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd }; sim.step(x); for (const e of K.events) if (e.type === 'cc' || e.why) seen.push(`[${e.type}] ${e.why || ''}`); } };
const settle = () => { let w = 0; while (mode() !== 'idle' && mode() !== 'ground' && w < 900) { run(1); w++; } run(6); };
const grabPt = b => { const c = b.min.clone().add(b.max).multiplyScalar(0.5), n = b.face || V(0, 0, 1); return [c.x + n.x * (b.max.x - b.min.x) / 2 * 0.8, b.max.y, c.z + n.z * (b.max.z - b.min.z) / 2 * 0.8]; };
const stepPt = b => { const c = b.min.clone().add(b.max).multiplyScalar(0.5), n = b.face || V(0, 0, 1); return [c.x + n.x * (b.max.x - b.min.x) / 2 * 0.3, b.max.y, c.z + n.z * (b.max.z - b.min.z) / 2 * 0.3]; };
const cmd = (type, i, p) => { const n0 = seen.length; run(1, { look: p, cmd: [{ type, i, p, hold: true }] }); run(type === 'hand' && mode() === 'ground' ? 200 : 1); settle(); return seen.slice(n0); };
// 자세: 클라이밍장 코스를 AT걸음(손 AT번 · 그 사이 발)
const C = world.courses.find(c => c.id === (E.COURSE || 'green')), AT = +(E.AT || 4);
const seq = (() => { const st = C.holds.filter(h => h.role === 'start').sort((a, b) => a.min.x - b.min.x), hs = C.holds.filter(h => h.role === 'hand').sort((a, b) => a.seq - b.seq).slice(0, AT), ft = C.footholds.slice().sort((a, b) => a.max.y - b.max.y), out = [['hand', 0, grabPt(st[0])], ['hand', 1, grabPt(st[st.length - 1])]];
  let fi = 0, k = 0; for (const h of hs) { const f = ft[fi]; if (f && f.max.y < h.max.y - 1.0) { out.push(['foot', k % 2, stepPt(f)]); fi++; } out.push(['hand', k % 2, grabPt(h)]); k++; } return out; })();
const setup = () => { sim.reset({ pos: C.startPos, yaw: C.startYaw }); K = sim.climb; Object.assign(sim.opt, OPT); run(30); for (const [t, i, p] of seq) cmd(t, i, p); seen.length = 0; };
const t0 = Date.now(); setup(); const tSetup = (Date.now() - t0) / 1000;
if (mode() !== 'idle') { console.log('준비 자세에 못 감', mode()); process.exit(1); }
const A0 = K.act, n = A0.n.clone(), sh = ['L', 'R'].map(s => rig.bones[`upperArm.${s}`].getWorldPosition(V(0, 0, 0)));
console.log(`자세: ${C.name} ${AT}걸음 · 손 ${A0.hw.map(p => (p ? p.toArray().map(f2).join(',') : '-')).join(' | ')} · 발 ${A0.fb.map(p => (p ? p.toArray().map(f2).join(',') : '뜸')).join(' | ')} · 팔 길이 ${f2(ARM)}m · 다시 만드는 데 ${tSetup.toFixed(1)}초`);
// 후보: 같은 쪽을 보는 손 모서리 — 손마다 어깨에 가장 가까운 점 · 상자 하나에 한 줄 · 지금 잡은 상자는 뺌
const R = +(E.R || 2.6), heldBox = new Set(A0.g.filter(Boolean).map(g => g.edge.box)), cands = [];
for (const e of reachProbe.edges(sim)) { if (e.n.dot(n) < 0.7 || heldBox.has(e.box)) continue; const ab = e.b.clone().sub(e.a), L = ab.length(); if (L < 0.08) continue;
  for (const i of [0, 1]) { const m = Math.min(0.06, L / 2) / L, t = THREE.MathUtils.clamp(sh[i].clone().sub(e.a).dot(ab) / (L * L), m, 1 - m), p = e.a.clone().addScaledVector(ab, t), d = p.distanceTo(sh[i]); if (d > R) continue;
    const old = cands.find(c => c.box === e.box && c.i === i); if (old && old.d <= d) continue; if (old) cands.splice(cands.indexOf(old), 1); cands.push({ box: e.box, name: e.box.name || '턱', i, p, d, dy: p.y - sh[i].y }); } }
// 읽기만 하는지: 탐침 앞뒤로 상태 비교
const snap = () => JSON.stringify([sim.body.pos, sim.body.vel, K.act.hw, K.act.fb, K.act.O, K.act.mode, K.act.f, K.tick, K.hands.map(h => h.st)]);
const s0 = snap(), t1 = Date.now();
for (const c of cands) { const r = reachProbe.limb(sim, c.i, c.p); c.tier = r.tier; c.why = r.why || ''; c.mv = r.mv; c.cut = r.cut; }
const tProbe = (Date.now() - t1) / cands.length; if (snap() !== s0) { console.log('탐침이 상태를 바꿨음 — 실패'); process.exit(1); }
// 점프: 방향 5 × 세기 3. 나는 동안 걸음마다 남은 후보(먼저 옮김·안 됨)를 그 손의 공중 잡기 조건으로 본다(누르지는 않음 — 끝까지 떨어짐)
const DIRS = [['위', 0, 1], ['왼쪽 위', -1, 1], ['오른쪽 위', 1, 1], ['왼쪽', -1, 0], ['오른쪽', 1, 0]], HOLD = [['짧게', 0.05], ['반', 0.5], ['최대', 0.9]];
const rest = cands.filter(c => c.tier === 'wasd' || c.tier === 'none'), cache = new Map(); for (const c of rest) cache.set(c, {});
const t2 = Date.now();
for (const [dn, cx, cy] of DIRS) for (const [hn, ht] of HOLD) { setup(); const nh = Math.max(1, Math.round(ht * 120)); for (let s = 0; s < nh; s++) run(1, { jump: true, cx, cy }); run(1, { jump: false, cx, cy });
  for (let s = 0; s < 240; s++) { run(1); const air = !sim.body.onGround && !(K.act && K.act.kind === 'cc' && K.act.mode === 'idle');
    if (air) for (const c of rest) { if (c.jump) continue; const g = reachProbe.air(sim, c.i, c.p, cache.get(c)); if (typeof g !== 'string') { c.jump = `${dn} ${hn}`; c.jv = [cx, cy, ht]; } else if (g === '닿지 않음' || g === '너무 빨라서 못 잡음') c.jwhy = g; else c.jwhy = c.jwhy || g; }
    if (sim.body.onGround && s > 20) break; } }
const tJump = (Date.now() - t2) / 1000;
for (const c of rest) if (c.jump) c.tier = 'jump';
// 표본 검증: 점프로 판정한 것 몇 개를 실제로 뛰며 눌러 잡히는지
const JC = +(E.JCHECK ?? 4), jc = rest.filter(c => c.jump).sort((a, b) => a.d - b.d).filter((c, j, a) => j % Math.max(1, Math.floor(a.length / JC)) === 0).slice(0, JC); let jok = 0;
for (const c of jc) { const [cx, cy, ht] = c.jv; setup();
  for (let s = 0; s < Math.max(1, Math.round(ht * 120)); s++) run(1, { jump: true, cx, cy }); run(1, { jump: false, cx, cy });
  let caught = false; for (let s = 0; s < 240 && !caught; s++) { run(1, s === 2 ? { cmd: [{ type: 'hand', i: c.i, p: c.p.toArray(), hold: true }] } : {}); caught = !!(K.act && K.act.kind === 'cc' && K.act.hw[c.i] && K.act.hw[c.i].distanceTo(c.p) < 0.2); if (sim.body.onGround && s > 20) break; }
  c.jcheck = caught; if (caught) jok++; else if (E.VERB) console.log(`  [표본 못 잡음] ${c.i ? '오른' : '왼'}손 ${c.name} ${c.jump} · ${seen.slice(-6).join(' | ')}`); }
// 표
const TW = { direct: '그냥', body: '몸', wasd: '먼저 옮김', jump: '점프', none: '안 됨', held: '잡고 있음' }, order = ['direct', 'body', 'wasd', 'jump', 'none'];
if (E.VERB) for (const c of cands.sort((a, b) => a.d - b.d)) console.log(`  ${(TW[c.tier] || c.tier).padEnd(5)} ${c.i ? '오른' : '왼'}손 ${c.name.padEnd(10)} 어깨에서 ${f2(c.d)} (위 ${f2(c.dy)}) · ${c.tier === 'direct' || c.tier === 'body' ? `몸 ${cm(c.mv)}${c.cut ? ' · 발 뗌' : ''}` : c.tier === 'jump' ? `${c.jump}${c.jcheck !== undefined ? (c.jcheck ? ' · 실제로 잡힘' : ' · 실제로는 못 잡음') : ''} (뛰기 전: ${c.why})` : c.why + (c.jwhy ? ` · 점프: ${c.jwhy}` : '')}`);
const band = [[0, ARM, '팔 길이 안'], [ARM, ARM + 0.4, '팔 + 0.4m'], [ARM + 0.4, ARM + 0.8, '팔 + 0.8m'], [ARM + 0.8, ARM + 1.2, '팔 + 1.2m'], [ARM + 1.2, 9, '그보다 멂']];
console.log(`\n거리(어깨에서)  ${order.map(t => TW[t].padStart(6)).join('')}   (손 하나 × 턱 하나 = 한 칸)`);
for (const [a, b, nm] of band) { const R2 = cands.filter(c => c.d >= a && c.d < b && c.tier !== 'held'); console.log(`${nm.padEnd(10)}${order.map(t => String(R2.filter(c => c.tier === t).length).padStart(7)).join('')}`); }
const why = {}; for (const c of cands.filter(c => c.tier === 'none' && c.d < ARM + 0.8)) { const k = c.why.replace(/\(\d+cm\)|\d+cm/g, '').replace(/^(왼|오른)(손|발)\S* /, '').slice(0, 40) + (c.jwhy ? ` / 점프 ${c.jwhy}` : ''); why[k] = (why[k] || 0) + 1; }
if (Object.keys(why).length) console.log(`팔 + 0.8m 안 '안 됨'의 까닭: ${Object.entries(why).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
{ const J = cands.filter(c => c.tier === 'jump'), dn = J.filter(c => c.dy < -0.2).length, near = J.filter(c => c.d < ARM + 0.4); console.log(`점프 칸 ${J.length} 가운데 어깨보다 20cm 넘게 낮은 것(놓고 떨어지며 잡기) ${dn} · 팔 + 0.4m 안인데 점프만 되는 것 ${near.length}${near.length ? ': ' + near.map(c => `${c.i ? '오른' : '왼'}손 ${c.name}(${c.why.replace(/^(왼|오른)손이 닿지 않음 — /, '')})`).join(', ') : ''}`); }
console.log(`점프 표본 검증: ${jok}/${jc.length} 실제로 잡힘 · 탐침 ${tProbe.toFixed(1)}ms/칸 · 점프 15가지 ${tJump.toFixed(0)}초 · 후보 ${cands.length}칸`);
if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify({ course: C.id, at: AT, rows: cands.map(c => ({ name: c.name, hand: c.i, p: c.p.toArray().map(v => +v.toFixed(3)), d: +c.d.toFixed(3), dy: +c.dy.toFixed(3), tier: c.tier, mv: c.mv != null ? +c.mv.toFixed(3) : null, why: c.why, jump: c.jump || null, jcheck: c.jcheck ?? null })) }, null, 1));
process.exit(jc.length && jok < jc.length ? 1 : 0);
