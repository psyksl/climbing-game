// p3d-0.18.5 동작 중심 등반(손발 고르기 ccPick)의 옛 키 옮김을 골목에서 명령 수준으로(스크립트 입력 — 사람 손 아님).
//   ① 땅에서 W로 걸어도 붙지 않음(OLDCCWENTER=1 = 붙음) ② 땅에서 클릭 = 그 손으로 붙기 · 못 닿는 자리는 까닭 · X+클릭(발)
//   ③ Q·E 한 손 놓기 · 두 손 다 놓기(발 디딘 채 = 발로 뛰기 기다림 → 시간이 지나면 내려섬) · Shift+Q·E 발 놓기
//   ④ Space(파워 점프 — 누르면 앉고 떼면 뜀) · 뜬 뒤 클릭한 잡을 곳을 잡으면 다시 동작 중심 등반 ⑤ Q·E + Space = 두 손 놓고 발로 뛰기 ⑥ X·C·1·2 몸 쓰기
//   장면마다 걸음당 빠르기(m/s)의 가장 큰 값(골반·손) · 잡은 손이 잡은 자리에서 떨어진 거리.
// 사용: [SCN=all|walk|click|sill|step|rel|jump|rj|bu] [VERB=1] node test/cc_keys.mjs   (받은 동작 자료 = assets_local/uta/acts_merged.json — 저장소 밖)
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const THREE = await import('three'); const { buildCharacter, DIM } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld } = await imp('alley.js'), { CC, ccInfo } = await imp('clipclimb.js'), { gripEdges, resolveGrip } = await imp('climb.js');
for (const [k, v] of Object.entries(process.env)) if (/^(OLD|CC|NOPOWER|NOREL)[A-Z0-9_]*$/.test(k)) globalThis[k] = isNaN(+v) ? v : +v;
const E = process.env, DIR = path.join(HERE, '../docs/골목_p3d-0.17.38'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const ACTSF = path.resolve(E.ACTSF || path.join(HERE, '../assets_local/uta/acts_merged.json')); if (!fs.existsSync(ACTSF)) { console.log('받은 동작 자료 없음:', ACTSF); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(ACTSF, 'utf8')), CLF = [path.join(HERE, '../assets_local/uta/clips_uta.json'), path.join(HERE, '../assets_local/clips.json')].find(f => fs.existsSync(f)), CLIPS = CLF ? JSON.parse(fs.readFileSync(CLF, 'utf8')) : null;
let world = makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json') }, { gripAll: true }), rig = buildCharacter(); let sim = makeSim(rig, world, CLIPS, ACTS);
const OPT = { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: E.PJ !== '0', relJump: E.RJ !== '0', bodyKeys: true };
let K = sim.climb; const V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => v.toFixed(2), B = rig.bones, wp = n => B[n].getWorldPosition(V(0, 0, 0));
const mode = () => (K.act ? (K.act.kind === 'cc' ? (K.act.hop ? 'hop' : K.act.mode) : K.act.kind) : K.on ? 'wall' : sim.body.onGround ? 'ground' : 'air');
const seen = []; const drain = () => { for (const e of K.events) if (/^(cc|mantle|exit|takeoff|walkoff|note)$/.test(e.type) || e.why) seen.push(`${(sim.tick / 120).toFixed(2)} [${e.type}] ${e.why || ''}`); };
let vMax = {}, gripOff = 0, vPrev = null; const VB = ['hips', 'hand.L', 'hand.R'];
const tick = () => { const cur = VB.map(n => wp(n)); if (vPrev && (K.on || K.act)) VB.forEach((n, i) => { const v = cur[i].distanceTo(vPrev[i]) * 120; if (!vMax[n] || v > vMax[n].v) vMax[n] = { v, at: `${mode()}·${(sim.tick / 120).toFixed(2)}` }; }); vPrev = cur;
  const A = K.act; if (E.HTR) { const [a, b2] = E.HTR.split(',').map(Number), t = sim.tick / 120; if (t >= a && t <= b2) console.log(`    t ${t.toFixed(3)} ${mode()} 골반 ${cur[0].toArray().map(f2).join(',')} · sit ${A && A.sit != null ? A.sit.toFixed(3) : '-'} · pj ${A && A.pj ? A.pj.t.toFixed(2) : '-'} · Ob ${A && A.Ob ? A.Ob.toArray().map(f2).join(',') : '-'} · O ${A && A.O ? A.O.toArray().map(f2).join(',') : '-'} · f ${A && A.f != null ? A.f.toFixed(1) : '-'} · w ${A && A.w != null ? A.w.toFixed(2) : '-'} · hop ${A && A.hop ? A.hop.off.toArray().map(f2).join(',') : '-'} · O0 ${A && A.plan && A.plan.O0 ? A.plan.O0.toArray().map(f2).join(',') : '-'} · bu ${A && A.bu ? JSON.stringify(A.bu) : '-'}`); }
  if (A && A.kind === 'cc' && A.mode === 'idle' && !(A.cat && A.t < 0.15)) for (const e of [0, 1]) if (A.hw && A.hw[e]) { const d = cur[1 + e].distanceTo(A.hw[e]); if (d > gripOff) gripOff = d; } };
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { const cmd = inp.cmd && i === 0 ? inp.cmd : [], x = { mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd }; sim.step(x); drain(); tick(); } };
const settle = (max = 720) => { let w = 0; while (!['idle', 'ground', 'air'].includes(mode()) && w < max) { run(1); w++; } run(6); };
const START = (E.START || '-1.85,0.75').split(',').map(Number);
const reset = () => { sim.reset({ pos: [START[0], 0, START[1]], yaw: Math.PI }); K = sim.climb; Object.assign(sim.opt, OPT); run(30); seen.length = 0; vMax = {}; gripOff = 0; vPrev = null; };
const fwd = () => V(-Math.sin(sim.body.yaw ?? Math.PI), 0, -Math.cos(sim.body.yaw ?? Math.PI));
// 앞쪽 손 모서리 위의 점(바깥 = 몸 쪽) — 높이 [lo, hi] · 몸에서 수평 거리 순
const edgePts = (lo, hi, nTo) => { const out = [], b = sim.body.pos; for (const e of gripEdges(world)) { const ab = e.b.clone().sub(e.a), L = ab.length(); for (let s = 0.05; s < L - 0.04; s += 0.05) { const p = e.a.clone().addScaledVector(ab, s / L), d = V(p.x - b.x, 0, p.z - b.z);
    if (p.y < lo || p.y > hi || d.length() > 2.0 || !resolveGrip(world, p) || (nTo && e.n.dot(nTo) < 0.7) || e.n.dot(d.clone().normalize()) > -0.5) continue; out.push({ p, n: e.n, d: d.length(), lat: Math.abs(d.clone().normalize().cross(V(0, 1, 0)).dot(d)) }); } } return out.sort((a, c) => (a.d + a.lat) - (c.d + c.lat)); };

// 서 있을 자리 찾기: 높이 [lo, hi]의 잡을 곳 앞 dist(바닥 y 0)에 몸이 들어갈 자리(0.1~1.7m가 비어 있음)가 있는 모서리 점 — 위에 hi2 안쪽으로 또 하나의 잡을 곳(옆 0.35 안 · 0.2~0.5 위)이 있으면 pair로
const free = p => !world.boxes.some(b => b.kind !== 'floor' && p.x > b.min.x && p.x < b.max.x && p.y > b.min.y && p.y < b.max.y && p.z > b.min.z && p.z < b.max.z);
const spots = (lo, hi, dist = 0.45) => { const out = []; for (const e of gripEdges(world)) { if (Math.abs(e.n.y) > 0.2) continue; const ab = e.b.clone().sub(e.a), L = ab.length(); for (let s = 0.08; s < L - 0.06; s += 0.08) { const p = e.a.clone().addScaledVector(ab, s / L); if (p.y < lo || p.y > hi || !resolveGrip(world, p)) continue;
    const st = p.clone().addScaledVector(e.n.clone().setY(0).normalize(), dist).setY(0); if (![0.1, 0.5, 0.9, 1.3, 1.7].every(y => free(st.clone().setY(y)))) continue; out.push({ p, n: e.n.clone().setY(0).normalize(), st }); } } return out; };
const standAt = sp => { sim.reset({ pos: [sp.st.x, 0, sp.st.z], yaw: Math.atan2(sp.n.x, sp.n.z) + Math.PI }); K = sim.climb; Object.assign(sim.opt, OPT); run(30); seen.length = 0; vMax = {}; gripOff = 0; vPrev = null; };
const res = []; const ok = (name, cond, info = '') => { res.push([cond ? '통과' : '실패', name, info]); console.log(`${cond ? '통과' : '실패'}  ${name}${info ? ' · ' + info : ''}`); };
const tail = n0 => seen.slice(n0).join(' | ');
const info = () => { const c = ccInfo(K); return c ? `손 ${c.hw.map(p => (p ? p.map(f2).join(',') : '뜸')).join(' | ')} · 발 ${c.fb.map(p => (p ? p.map(f2).join(',') : '뜸')).join(' | ')}` : mode(); };
const vtxt = () => Object.entries(vMax).map(([k, o]) => `${k} ${o.v.toFixed(1)}(${o.at})`).join(' · ');
const SCN = (E.SCN || 'all').split(','), on = s => SCN.includes('all') || SCN.includes(s);
console.log(`[실제 설정] ${JSON.stringify(OPT)} · 스위치 ${Object.keys(globalThis).filter(k => /^(OLD|NO)[A-Z]/.test(k)).join(',') || '없음'} · 시작 ${START}`);
// 벽 앞에 서서 클릭 → 붙음(공통)
const walkTo = sec => run(Math.round(sec * 120), { mz: -1 });
const clickGrab = (lo = 1.2, hi = 2.2, i = 0) => { const C = edgePts(lo, hi); for (const c of C.slice(0, 8)) { const n0 = seen.length; run(1, { cmd: [{ type: 'hand', i, p: c.p.toArray(), hold: true }] }); run(Math.round(120 * 0.2)); settle(); if (K.act && K.act.kind === 'cc') return { c, why: tail(n0) }; if (E.VERB) console.log('   클릭 못 붙음', JSON.stringify(globalThis.__dbg()).slice(0,200), c.p.toArray().map(f2).join(','), tail(n0)); } return null; };
globalThis.__dbg = () => ({ click: K.ccClick, why: K.ccWhy, on: K.on, act: K.act && K.act.mode });
const toWall = () => { reset(); walkTo(0.6); run(60); return clickGrab(); };

if (on('walk')) { reset(); walkTo(3); run(120); ok(`① 땅에서 W 3초 — ${globalThis.OLDCCWENTER ? '붙음(옛)' : '붙지 않음'}`, globalThis.OLDCCWENTER ? !!K.on : !K.on, `${mode()} · 몸 ${sim.body.pos.toArray().map(f2).join(',')}`); }
if (on('click')) {
  reset(); walkTo(0.6); run(60); const C = edgePts(1.2, 2.2); console.log(`   앞 모서리 후보 ${C.length} · 몸 ${sim.body.pos.toArray().map(f2).join(',')}`);
  const g = clickGrab(); ok('② 땅에서 왼손 클릭 → 붙음', !!g, g ? `${info()} · 누른 자리 ${g.c.p.toArray().map(f2).join(',')} · ${g.why.slice(0, 160)}` : tail(0).slice(0, 200));
  if (g) { const hw = ccInfo(K).hw[0]; ok('② 잡은 왼손 = 누른 자리 25cm 안', hw && V(...hw).distanceTo(g.c.p) < 0.25, hw ? `${(V(...hw).distanceTo(g.c.p) * 100).toFixed(1)}cm` : ''); ok('② 붙는 동안 골반·손 빠르기 < 7m/s(걸어 붙기(옛)도 붙는 동작의 왼손 6.0)', Object.values(vMax).every(o => o.v < 7), vtxt()); }
  // 못 닿는 높이
  reset(); walkTo(0.6); run(60); const H = edgePts(3.4, 5.0); if (H.length) { const n0 = seen.length; run(1, { cmd: [{ type: 'hand', i: 0, p: H[0].p.toArray(), hold: true }] }); run(120); ok('② 높은 모서리 클릭 → 붙지 않고 까닭', !K.on && /붙지 못함|높아요|닿/.test(tail(n0)), `${H[0].p.y.toFixed(2)}m · ${tail(n0).slice(0, 160)}`); }
  // p3d-0.18.7: 뛰어야 닿는 높이(2.3~3.0m) — 알아서 뛰어 붙지 않고 "Space로 뛰면서 누르세요"(OLDCCGJUMP = 전처럼 뛰어 붙음)
  { let tried = 0, res = null; for (const c of edgePts(2.3, 3.0).slice(0, 6)) { reset(); walkTo(0.6); run(60); const n0 = seen.length; run(1, { cmd: [{ type: 'hand', i: 0, p: c.p.toArray(), hold: true }] }); run(120); settle(); tried++; const t = tail(n0);
      if (globalThis.OLDCCGJUMP ? K.on : /Space로/.test(t)) { res = `${c.p.toArray().map(f2).join(',')} · ${mode()} · ${t.slice(0, 160)}`; break; } if (E.VERB) console.log('   뛰어야 닿는 높이', c.p.y.toFixed(2), mode(), t.slice(0, 120)); }
    ok(`② 뛰어야 닿는 모서리 클릭 → ${globalThis.OLDCCGJUMP ? '알아서 뛰어 붙음(옛)' : '붙지 않고 "Space로 뛰면서 누르세요"'}`, !!res && (globalThis.OLDCCGJUMP || !K.on), res || `후보 ${tried}개 모두 다름`); }
  // 멀리서 클릭
  reset(); { const C2 = edgePts(1.2, 2.2); if (C2.length) { const n0 = seen.length; { const d = V(sim.body.pos.x - C2[0].p.x, 0, sim.body.pos.z - C2[0].p.z).normalize(); sim.body.pos.addScaledVector(d, 0.8); } run(2); run(1, { cmd: [{ type: 'hand', i: 1, p: C2[0].p.toArray(), hold: true }] }); run(120); ok('② 멀리서 클릭 → 붙지 않고 까닭', !K.on, tail(n0).slice(0, 160)); } }
  // X+클릭 = 발: 벽면의 무릎 높이
  let fOk = null, fWhy = []; for (const fy of [0.15, 0.25, 0.35, 0.45, 0.6]) { reset(); walkTo(0.6); run(60); const b = sim.body.pos, e0 = edgePts(1.2, 2.2)[0], f = e0 ? e0.n.clone().negate().setY(0).normalize() : fwd(); let hit = null; const o = V(b.x, fy, b.z), ray = new THREE.Raycaster(o, f, 0, 2.0); for (const bx of world.boxes) { if (bx.kind === 'floor') continue; const r = ray.ray.intersectBox(bx, V(0, 0, 0)); if (r && (!hit || r.distanceTo(o) < hit.distanceTo(o))) hit = r; }
    if (!hit) { fWhy.push(`${fy}: 앞 벽면 없음`); continue; } const n0 = seen.length; run(1, { cmd: [{ type: 'foot', i: 1, p: hit.toArray() }] }); run(30); settle(); if (K.act && K.act.kind === 'cc') { fOk = `${fy}m · ${info()} · ${tail(n0).slice(0, 120)}`; break; } fWhy.push(`${fy}m: ${tail(n0).slice(0, 80)}`); }
  ok('② 발 클릭(X+클릭) → 붙음(벽면 높이 0.15~0.6m 가운데 처음 되는 것)', !!fOk, fOk || fWhy.join(' / '));
}
if (on('sill') || on('step')) {
  const fullSim = sim;
  if (on('step')) {
    const clips = Object.fromEntries([CC.ENTER[0], CC.IDLE].map(name => [name, ACTS.clips[name]]));
    sim = makeSim(rig, world, CLIPS, { ...ACTS, clips });
  }
  // 골목 출발점에서 받침으로 걸어간 다음 첫 창턱에 좌클릭 명령을 한 번 보낸다.
  const sill = world.boxes.find(b => b.name === 'sill');
  if (!sill) throw new Error('골목 첫 창턱 없음');
  sim.reset(world.spawn);
  K = sim.climb;
  Object.assign(sim.opt, OPT);
  seen.length = 0;
  run(15);
  run(2, { mz: -1 });
  run(22, { mx: Math.SQRT1_2, mz: -Math.SQRT1_2 });
  run(32, { mz: -1 });
  run(60);
  const startFeet = ['toe.L', 'toe.R'].map(wp);
  const standChest = wp('chest').y;
  const target = [-2.423, sill.max.y, sill.max.z];
  let drift = 0;
  run(1, { look: target, cmd: [{ type: 'hand', i: 0, p: target, hold: true }] });
  for (let i = 0; i < 170; i++) {
    run(1, { look: target });
    ['toe.L', 'toe.R'].forEach((n, e) => { drift = Math.max(drift, wp(n).distanceTo(startFeet[e])); });
  }
  if (on('sill') && globalThis.OLDCCBRACEDENTER) {
    ok('첫 창턱 클릭 → 이전 판정은 높이가 낮아 거부', !K.on && /너무 낮아요/.test(tail(0)), tail(0));
  } else if (on('sill')) {
    const holds = K.hands.every(h => h.st === 'hold' && h.edge?.box === sill);
    ok('첫 창턱 클릭 → 같은 창턱에 두 손을 잡고 쉼', mode() === 'idle' && holds, tail(0));
    ok('첫 창턱을 잡는 동안 발끝이 지면에서 2cm 안으로 유지', drift <= 0.02, `최대 ${(drift * 100).toFixed(2)}cm`);
  }
  if (on('step') && !globalThis.OLDCCBRACEDENTER) {
    const stone = world.boxes.find(b => b.name === 'left-base-stone');
    if (!stone) throw new Error('골목 왼쪽 기단 돌 없음');
    const knees = Math.abs(wp('leg.L').x - wp('leg.R').x);
    ok('두 발을 받침에 둔 상태의 좌우 무릎 간격', globalThis.OLDCCGROUNDPOS ? knees > 0.52 : knees < 0.52, `${f2(knees)}m`);
    const chestDrop = standChest - wp('chest').y;
    ok('두 발을 받침에 둔 채 창턱을 잡은 가슴 높이', globalThis.OLDCCBRACEHEIGHT ? chestDrop > 0.14 : chestDrop < 0.08, `내려간 높이 ${(chestDrop * 100).toFixed(1)}cm`);
    const right = wp('toe.R'), hands = ['hand.L', 'hand.R'].map(wp);
    const left = wp('toe.L'), stoneX = -2.40;
    const k0 = seen.length;
    run(1, { cmd: [{ type: 'foot', i: 0, p: [stoneX, stone.max.y - 0.02, stone.max.z] }] });
    let drag = 0, kneeLift = -Infinity, chestDepth = 0;
    for (let i = 0; i < 130; i++) {
      run(1);
      drag = Math.max(drag, wp('toe.R').distanceTo(right), ...['hand.L', 'hand.R'].map((n, e) => wp(n).distanceTo(hands[e])));
      const [shoulder, elbow, wrist] = ['upperArm.L', 'foreArm.L', 'hand.L'].map(wp);
      for (const [from, to, skipShoulder] of [[shoulder, elbow, 0.30], [elbow, wrist, 0]]) {
        for (let t = skipShoulder; t <= 1.001; t += 0.10) {
          const local = B.chest.worldToLocal(from.clone().lerp(to, t)).toArray();
          const depth = Math.min(...DIM.boxChest.h.map((h, j) => h - Math.abs(local[j] - DIM.boxChest.c[j])));
          chestDepth = Math.max(chestDepth, depth);
        }
      }
      if (mode() === 'move' && wp('toe.L').x < (left.x + stoneX) / 2) kneeLift = Math.max(kneeLift, wp('leg.L').y - wp('upLeg.L').y);
    }
    const heel = wp('toe.L'), started = /왼발 옮김 끝/.test(tail(k0));
    if (globalThis.OLDCCFIRSTSTEP) {
      ok('기단 돌 클릭 → 이전에는 이동 클립 없음', !started && /동작 없음/.test(tail(k0)), tail(k0));
    } else {
      const onStone = heel.x > stone.min.x && heel.x < stone.max.x && heel.z > stone.min.z && heel.z < stone.max.z && Math.abs(heel.y - stone.max.y) < 0.04;
      ok('기단 돌 클릭 → 왼발을 실제 윗면에 올림', started && mode() === 'idle' && onStone, tail(k0));
      ok('왼발 이동 중 양손과 오른발 고정', started && drag < 0.02, `최대 ${(drag * 100).toFixed(2)}cm`);
      ok('발을 돌 쪽으로 넘기기 전 무릎을 접어 올림', started && (globalThis.OLDCCKNEELEAD ? kneeLift < 0.10 : kneeLift >= 0.10), `무릎 − 고관절 ${(kneeLift * 100).toFixed(1)}cm`);
      ok('창턱을 잡고 발을 디디는 동안 왼팔 뼈와 가슴', started && (globalThis.OLDCCARMTORSO ? chestDepth > 0.05 : chestDepth < 0.01), `최대 관통 ${(chestDepth * 100).toFixed(1)}cm`);
      if (started) {
        const names = ['hand.L', 'toe.L', 'toe.R'], fixed = names.map(wp), rightX = wp('hand.R').x;
        const targetX = -1.97, first = seen.length;
        run(1, { cmd: [{ type: 'hand', i: 1, p: [targetX, sill.max.y, sill.max.z] }] });
        let drift = 0;
        for (let i = 0; i < 125; i++) {
          run(1);
          drift = Math.max(drift, ...names.map((n, e) => wp(n).distanceTo(fixed[e])));
        }
        if (globalThis.OLDCCBRACEDHAND) {
          ok('첫 디딤 다음 우클릭 → 이전에는 동작 없음', /동작 없음/.test(tail(first)) && Math.abs(wp('hand.R').x - rightX) < 0.01, tail(first));
        } else {
          ok('첫 디딤 다음 우클릭 → 오른손이 창턱의 새 위치를 잡음', /오른손 옮김 끝/.test(tail(first)) && K.hands.every(h => h.st === 'hold') && Math.abs(wp('hand.R').x - targetX) < 0.02, tail(first));
          ok('오른손 이동 중 왼손과 양발의 접촉 유지', drift < 0.02, `최대 ${(drift * 100).toFixed(2)}cm`);
          const same = wp('hand.R');
          run(1, { cmd: [{ type: 'hand', i: 1, p: [-1.10, sill.max.y, sill.max.z] }] });
          run(120);
          ok('먼 곳을 누르면 닿는 곳까지만 잡음', wp('hand.R').distanceTo(same) < 0.02 && K.hands[1].st === 'hold', tail(first));
        }
      }
    }
  }
  sim = fullSim;
  K = sim.climb;
}
if (on('rel')) {
  let g = toWall(); if (!g) ok('③ 붙기 실패', false); else {
    const n0 = seen.length; run(1, { cmd: [{ type: 'release', limb: 'hand', i: 0 }] }); settle(); const c1 = ccInfo(K); ok('③ Q = 왼손 놓기 → 오른손으로 매달림', !!(K.act && c1 && !c1.hw[0] && c1.hw[1]), `${info()} · ${tail(n0).slice(0, 160)}`);
    run(120); ok('③ 한 손으로 1초 — 벽에 남음', !!(K.act && K.act.kind === 'cc'), `${mode()} · 오른손 떨어짐 ${(gripOff * 100).toFixed(1)}cm`);
    const n1 = seen.length; run(1, { cmd: [{ type: 'release', limb: 'hand', i: 1 }] }); run(4); const wait = !!(K.act && K.act.rjWait); run(120); settle(); ok(`③ E = 남은 손 놓기 → ${wait ? '발로 뛰기 기다림 → ' : ''}땅`, !K.on && !K.act, `${mode()} · ${tail(n1).slice(0, 200)}`); }
  // p3d-0.18.6: 실제 키는 Q·E를 함께 누르면 한 걸음의 명령 목록에 둘이 같이 온다(main.js) — 두 손 다 잡은 채 / 한 손을 먼저 놓은 뒤
  g = toWall(); if (g) { const n0 = seen.length; run(1, { cmd: [{ type: 'release', limb: 'hand', i: 0 }, { type: 'release', limb: 'hand', i: 1 }] }); run(4); const wait = !!(K.act && K.act.rjWait); run(120); settle(); ok(`③ Q·E 같은 걸음(두 손 잡음) → 두 손 놓음 → ${wait ? '발로 뛰기 기다림 → ' : ''}땅`, !K.on && !K.act, `${mode()} · ${tail(n0).slice(0, 200)}`); }
  g = toWall(); if (g) { run(1, { cmd: [{ type: 'release', limb: 'hand', i: 1 }] }); settle(); run(60); const n0 = seen.length; run(1, { cmd: [{ type: 'release', limb: 'hand', i: 0 }, { type: 'release', limb: 'hand', i: 1 }] }); run(4); run(120); settle(); ok('③ 오른손 놓은 뒤 Q·E 같은 걸음 → 남은 왼손 놓음 → 땅', !K.on && !K.act, `${mode()} · ${tail(n0).slice(0, 200)}`); }
  g = toWall(); if (g) { const c = ccInfo(K), fi = c.fb[0] ? 0 : 1, n0 = seen.length; run(1, { cmd: [{ type: 'release', limb: 'foot', i: fi }] }); settle(); const c2 = ccInfo(K); ok('③ Shift+Q = 발 놓기', !!(c2 && !c2.fb[fi]), `${info()} · ${tail(n0).slice(0, 160)}`); run(240); ok('③ 발 하나 놓고 2초 — 벽에 남음', !!(K.act && K.act.kind === 'cc'), `${mode()} · 손 떨어짐 ${(gripOff * 100).toFixed(1)}cm`); }
}
if (on('jump')) {
  const g = toWall(); if (!g) ok('④ 붙기 실패', false); else {
    const y0 = wp('hips').y, n0 = seen.length; let minY = y0; for (let i = 0; i < 60; i++) { run(1, { jump: true }); minY = Math.min(minY, wp('hips').y); }
    ok('④ Space 누른 채 0.5초 = 벽에 남아 앉음(가동 범위만큼 — 기록)', !!K.act, `골반 ${f2(y0)} → ${f2(minY)} · 앉은 깊이 ${K.act ? ((K.act.sit || 0) * 100).toFixed(1) : '-'}cm`);
    let maxY = wp('hips').y; run(1, { jump: false }); for (let i = 0; i < 30 && K.on; i++) { run(1); maxY = Math.max(maxY, wp('hips').y); } const left = !K.on, reach = !!sim.body.reach; for (let i = 0; i < 60; i++) { run(1); maxY = Math.max(maxY, wp('hips').y); }
    // p3d-0.19.1 새 규칙(사용자 2026-12-09): 떼면 손발을 모두 놓고 뜬다 · 두 손은 위로 · 아무것도 잡지 않으면 떨어진다
    ok('④ 떼면 손발을 놓고 뜸(두 손 위로)', left && reach && maxY > y0 + 0.1, `골반 최고 ${f2(maxY)}(시작 ${f2(y0)}) · 손 위로 ${reach} · ${tail(n0).slice(0, 200)}`);
    settle(); run(120); ok('④ 잡지 않으면 떨어져 땅', !K.on && sim.body.onGround, mode());
    // 방향: Space와 함께 누른 방향 키(누르는 동안의 마지막) — 뜨는 순간(떼고 다리를 다 편 뒤)의 빠르기를 벽 기준(오른쪽 r · 위)으로 본다
    for (const [nm, cx, cy, chk] of [['A = 왼쪽', -1, 0, (x, y) => x < -1 && y > 0.5], ['D = 오른쪽', 1, 0, (x, y) => x > 1 && y > 0.5], ['W+A = 왼쪽 위', -1, 1, (x, y) => x < -0.8 && y > 1.5 && y > -x], ['S = 아래', 0, -1, (x, y) => Math.abs(x) < 0.1 && y <= 0], ['S+D = 오른쪽 아래', 1, -1, (x, y) => x > 1 && y < 0]]) {
      const g2 = toWall(); if (!g2) { ok(`④ 방향 ${nm} — 붙기 실패`, false); continue; } const n2 = K.act.n.clone(), r2 = n2.clone().negate().cross(V(0, 1, 0)), m2 = seen.length;
      run(1, { jump: true, cx, cy }); for (let i = 0; i < 40; i++) run(1, { jump: true }); run(1, { jump: false }); for (let i = 0; i < 30 && K.on; i++) run(1); const v = sim.body.vel.clone(), x = v.dot(r2), y = v.y;
      ok(`④ 방향 ${nm}`, !K.on && chk(x, y), `옆 ${f2(x)} · 위 ${f2(y)}m/s · ${tail(m2).slice(0, 160)}`); settle(); run(120); }
    // 뜬 뒤 잡기: 낮은 잡을 곳(1.3~1.7m) 앞에 서서 눌러 붙고 → 파워 점프 → 위 0.2~0.5m(옆 0.35m 안)의 잡을 곳을 누름
    const saved = [world, sim]; if (E.JWALL !== 'alley') { const { makeGymData } = await imp('world.js'); world = makeGymData(JSON.parse(fs.readFileSync(E.JWALL || path.join(HERE, '../docs/벽_설계_p3d-0.17.1_GPT_수직수정.json'), 'utf8'))); sim = makeSim(rig, world, CLIPS, ACTS); console.log('   벽에서 뛰어 잡기: 벽 = ' + (E.JWALL || 'GPT 수직 수정벽')); }
    const lowS = spots(+(E.JLO || 1.45), +(E.JHI || 2.0)); let wdone = 0, wtry = 0, wwhy = [];
    for (const sp of lowS) { if (wdone >= 2 || wtry >= 10) break; const r = sp.n.clone().negate().cross(V(0, 1, 0)); const up = (standAt(sp), edgePts(0, 9)).filter(c => c.n.dot(sp.n) > 0.7 && c.p.y > sp.p.y + 0.2 && c.p.y < sp.p.y + 0.5 && Math.abs(c.p.clone().sub(sp.p).dot(r)) < 0.35 && Math.abs(c.p.clone().sub(sp.p).dot(sp.n)) < 0.2);
      if (!up.length) continue; if (!sim.body.onGround) continue; wtry++; if (E.WALKIN) { globalThis.OLDCCWENTER = 1; for (let i = 0; i < 240 && !K.on; i++) run(1, { mz: -1 }); globalThis.OLDCCWENTER = 0; } else run(1, { cmd: [{ type: 'hand', i: 0, p: sp.p.toArray(), hold: true }] }); run(24); settle(); if (!(K.act && K.act.kind === 'cc' && K.act.mode === 'idle')) { wwhy.push('붙지 못함 ' + tail(0).slice(-50)); continue; }
      const top = Math.max(...ccInfo(K).hw.filter(Boolean).map(a => a[1])), tg = up.filter(c => c.p.y > top + 0.12).sort((a, c) => a.p.y - c.p.y)[0]; if (!tg) { wwhy.push('위 홀드가 손보다 낮음'); continue; }
      const n1 = seen.length; vMax = {}; for (let i = 0; i < Math.round(120 * +(E.JHOLD || 1.1)); i++) run(1, { jump: true }); run(1, { jump: false }); for (let i = 0; i < 30 && K.on; i++) run(1); let caught = false, shMin = 9;
      for (let i = 0; i < 100 && !caught; i++) { if (!K.act) shMin = Math.min(shMin, wp('upperArm.R').distanceTo(tg.p)); run(1, i === 6 ? { cmd: [{ type: 'hand', i: 1, p: tg.p.toArray(), hold: true }] } : {}); caught = !!(K.act && K.act.kind === 'cc' && !K.act.hop && i > 6); }
      settle(); wdone++; ok(`④ 벽에서 뛰고 클릭한 모서리 잡기 → 다시 동작 중심 등반 #${wdone}`, !!(K.act && K.act.kind === 'cc' && K.act.hw && K.act.hw[1]) && /공중|뛰어\)/.test(tail(n1)), `목표 손 위 ${f2(tg.p.y - top)}m · 오른 어깨–목표 최소 ${f2(shMin)} · ${info()} · ${tail(n1).slice(0, 700)}`);
      ok(`④ 뛰어 잡는 동안 손·골반 빠르기 < 6m/s #${wdone}`, Object.values(vMax).every(o => o.v < 6), vtxt()); }
    if (!wdone) ok('④ 벽에서 뛰어 잡기 — 맞는 자리 없음 · 시도 ' + wtry, false, wwhy.slice(0, 3).join(' / '));
    // p3d-0.19.1: 뛰려고 앉은 동안(Space 누름) 누른 손 = 예약 → 떼고 뜨면 공중에서 그 턱을 잡으러 감
    { let rdone = 0;
      for (const sp of lowS) { if (rdone) break; const r = sp.n.clone().negate().cross(V(0, 1, 0)); const up = (standAt(sp), edgePts(0, 9)).filter(c => c.n.dot(sp.n) > 0.7 && c.p.y > sp.p.y + 0.25 && c.p.y < sp.p.y + 0.6 && Math.abs(c.p.clone().sub(sp.p).dot(r)) < 0.35 && Math.abs(c.p.clone().sub(sp.p).dot(sp.n)) < 0.2);
        if (!up.length || !sim.body.onGround) continue; run(1, { cmd: [{ type: 'hand', i: 0, p: sp.p.toArray(), hold: true }] }); run(24); settle(); if (!(K.act && K.act.kind === 'cc' && K.act.mode === 'idle')) continue; run(60);
        const top = Math.max(...ccInfo(K).hw.filter(Boolean).map(a => a[1])), tg = up.filter(c => c.p.y > top + 0.25).sort((a, c) => a.p.y - c.p.y)[0]; if (!tg) continue; const n1 = seen.length;
        for (let i = 0; i < 40; i++) run(1, { jump: true }); run(1, { jump: true, cmd: [{ type: 'hand', i: 1, p: tg.p.toArray(), hold: true }] }); const resv = !!(K.act && K.act.resv);
        for (let i = 0; i < 80; i++) run(1, { jump: true }); run(1, { jump: false }); for (let i = 0; i < 30 && K.on; i++) run(1); let caught = false; for (let i = 0; i < 100 && !caught; i++) { run(1); caught = !!(K.act && K.act.kind === 'cc' && i > 4); } settle(); rdone++;
        const c = ccInfo(K); ok('④ 앉은 동안 누른 홀드(예약) → 떼고 뜨면 공중에서 잡음', resv && !!(c && c.hw[1]) && /공중/.test(tail(n1)), `목표 손 위 ${f2(tg.p.y - top)}m · 예약 ${resv} · ${info()} · ${tail(n1).slice(0, 400)}`); }
      if (!rdone) ok('④ 예약 — 맞는 자리 없음', false, ''); }
    [world, sim] = saved; K = sim.climb; }
}
if (on('jump')) { const SP = spots(2.0, 2.35); let done = 0, tried = 0, why = [];
  for (const sp of SP) { if (done >= 2 || tried >= 8) break; standAt(sp); if (Math.abs(sim.body.pos.y) > 0.05 || !sim.body.onGround) continue; tried++; const tgt = sp, n0 = seen.length; run(48, { jump: true }); run(1, { jump: false }); let caught = false, maxY = 0, up = -1;
    for (let i = 0; i < 160 && !caught; i++) { if (up < 0 && !sim.body.onGround) up = i; run(1, up >= 0 && i === up + 3 ? { cmd: [{ type: 'hand', i: 0, p: tgt.p.toArray(), hold: true }] } : {}); maxY = Math.max(maxY, sim.body.pos.y); caught = !!(K.act && K.act.kind === 'cc'); } settle();
    const air = /공중/.test(tail(n0)); if (!air) { why.push(`${tgt.p.toArray().map(f2).join(',')}: ${tail(n0).slice(-60)}`); continue; } done++;
    ok(`④ 땅에서 뛰며 클릭한 모서리 잡기(공중) → 동작 중심 등반 #${done}`, !!(K.act && K.act.kind === 'cc'), `목표 ${tgt.p.toArray().map(f2).join(',')} · 몸 최고 ${f2(maxY)} · ${info()} · ${tail(n0).slice(0, 160)}`);
    if (K.act && K.act.kind === 'cc') { const h0 = V(...ccInfo(K).hw[0]), r = K.act.n.clone().negate().cross(V(0, 1, 0)); const o = edgePts(h0.y - 0.35, h0.y + 0.3, K.act.n.clone()).filter(c => c.p.clone().sub(h0).dot(r) > 0.15 && c.p.distanceTo(h0) < 0.75).sort((a, c) => a.p.distanceTo(h0) - c.p.distanceTo(h0))[0];
      if (o) { const n1 = seen.length; run(1, { cmd: [{ type: 'hand', i: 1, p: o.p.toArray() }] }); settle(); const c = ccInfo(K); ok(`④ 공중에서 잡은 뒤 오른손 클릭 → 두 손 #${done}`, !!(c && c.hw[0] && c.hw[1]), `${info()} · ${tail(n1).slice(0, 160)}`); } }
    run(240); ok(`④ 공중에서 잡은 뒤 2초 — 벽에 남음 #${done}`, !!(K.act && K.act.kind === 'cc'), `${mode()} · ${info()} · 잡은 손 떨어짐 최대 ${(gripOff * 100).toFixed(1)}cm`); }
  if (!done) ok('④ 땅에서 뛰며 공중에서 잡기 — 자리 ' + SP.length + ' · 시도 ' + tried, false, why.slice(0, 4).join(' / ')); }
if (on('rj')) {
  // 짧게 = Q·E 뒤 Space를 톡 · 길게 = Space를 0.8초 누른 채(벽에서 앉음) Q·E 두 손을 놓고 Space를 뗌(놓기와 떼기가 0.15초 안 — 물리 방식 relJump와 같은 규칙)
  // p3d-0.18.6: 실제 키는 Q·E가 한 걸음에 같이 오는 일이 많다 — '같은 걸음' 줄
  const rise = {}; for (const [nm, hold, same] of [['짧게', 0], ['길게 0.8초', 96], ['짧게 · Q·E 같은 걸음', 0, 1], ['길게 0.8초 · Q·E 같은 걸음', 96, 1]]) { const g = toWall(); if (!g) { ok('⑤ 붙기 실패', false); continue; } const nF = ccInfo(K).fb.filter(Boolean).length, n0 = seen.length;
    const y0 = wp('hips').y; if (hold) run(hold, { jump: true }); if (same) { run(1, { jump: !!hold, cmd: [{ type: 'release', limb: 'hand', i: 0 }, { type: 'release', limb: 'hand', i: 1 }] }); run(1, { jump: !!hold }); } else { run(1, { jump: !!hold, cmd: [{ type: 'release', limb: 'hand', i: 0 }] }); run(1, { jump: !!hold, cmd: [{ type: 'release', limb: 'hand', i: 1 }] }); } run(1, { jump: !!hold }); const wait = !!(K.act && K.act.rjWait);
    if (!hold) run(3, { jump: true }); run(1, { jump: false }); let maxY = y0; for (let i = 0; i < 80; i++) { run(1); maxY = Math.max(maxY, wp('hips').y); } rise[nm] = maxY - y0;
    ok(`⑤ ${hold ? 'Space 누른 채 Q·E → 뗌' : 'Q·E → Space'} ${nm} = 발로 뛰기(디딘 발 ${nF})`, wait && /발로 뛰기/.test(tail(n0)), `기다림 ${wait} · 골반 ${f2(y0)} → ${f2(maxY)} · ${tail(n0).slice(0, 200)}`); }
  if (rise['짧게'] != null && rise['길게 0.8초'] != null) ok('⑤ 길게 누르면 더 높이', rise['길게 0.8초'] > rise['짧게'], `짧게 ${f2(rise['짧게'])} · 길게 ${f2(rise['길게 0.8초'])}m`);
}
if (on('bu')) {
  // 붙은 직후는 몸이 아직 자리 잡는 중(골반이 벽 쪽으로 6cm 움직임) — 1초 쉬고 잰다 · 키 없음 = 대조
  const yawOf = () => { const d = wp('upperArm.L').sub(wp('upperArm.R')); return Math.atan2(d.x, d.z) * 180 / Math.PI; };
  for (const [nm, bu] of [['키 없음(대조)', { hip: 0, lean: 0, tw: 0 }], ['X 엉덩이 뒤로', { hip: 1, lean: 0, tw: 0 }], ['C 상체 뒤로', { hip: 0, lean: 1, tw: 0 }], ['1 왼쪽으로 틀기', { hip: 0, lean: 0, tw: -1 }], ['2 오른쪽으로 틀기', { hip: 0, lean: 0, tw: 1 }]]) {
    const g = toWall(); if (!g) { ok(`⑥ ${nm} — 붙기 실패`, false); continue; } run(120);
    const A = K.act, n = A.n.clone(), h0 = wp('hips'), c0 = wp('chest'), y0 = yawOf(); gripOff = 0; vMax = {};
    run(120, { bu }); const h1 = wp('hips'), c1 = wp('chest'), dy = ((yawOf() - y0 + 540) % 360) - 180, dh = h1.clone().sub(h0).dot(n), dc = c1.clone().sub(c0).dot(n);
    run(120); const h2 = wp('hips');
    const eff = bu.hip ? dh > 0.05 : bu.lean ? dc > 0.02 : bu.tw ? dy * bu.tw > 10 : Math.abs(dh) < 0.01 && Math.abs(dy) < 2;
    ok(`⑥ ${nm}`, !!(K.act && K.act.kind === 'cc') && eff && gripOff < 0.02, `골반 벽에서 ${(dh * 100).toFixed(1)}cm · 가슴 ${(dc * 100).toFixed(1)}cm · 어깨선 돌림 ${dy.toFixed(1)}° · 잡은 손 떨어짐 최대 ${(gripOff * 100).toFixed(1)}cm · 떼고 1초 뒤 골반 ${((h2.clone().sub(h0).dot(n)) * 100).toFixed(1)}cm · ${vtxt()}`); }
}
console.log(`\n합계: 통과 ${res.filter(r => r[0] === '통과').length} / ${res.length}`);
