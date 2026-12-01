// 착지 뒤 회복(p3d-0.17.4 뒤, GPT 재답변 순서 2): 같은 시작 자세(시작 홀드 두 손 + 발판 둘)에서 같은 입력을 넣고 두 손 놓고 발로 뛰기 켬·끔(RELJUMP=1 / 없음)을 맞댄다.
// **스크립트 입력이다(사람 손 아님).** 놓은 걸음부터: 뛰었나 · 첫 바닥 접촉 · 안정 지지(땅에 서서 골반 속도 0.1m/s 아래가 0.25초 이어지고 골반이 선 키의 90% 넘게) · 이동 입력이 먹는 때
//   (첫 바닥 접촉부터 벽 바깥쪽으로 걷기를 누르고, 그 방향 속도가 0.5m/s를 넘는 걸음) · 골반의 가장 낮은 높이와 골반 0.5m 아래(주저앉음 높이)에 머문 시간 · 벽에 다시 붙었나.
// 입력 ORD: same = 두 손 놓기 + Space(같은 걸음, 0.25초 누름) · relThen = 놓고 8걸음 뒤 Space · rel = 놓기만. 발판 FEET: low(가장 낮은 둘, 기본) · mid(둘째 줄 — 선 자리에서 바로 보내면 디디지 못해 준비가 안 될 수 있다).
// 사용: WALL=벽.json [COURSE=first_steps,side_shift] [ORD=same,relThen,rel] [FEET=low,mid] [MODE=clip] [RELJUMP=1] [드리는 설정의 스위치] node test/land_recover.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter } = await imp('rig.js'), { makeGymData } = await imp('world.js'), { makeSim } = await imp('sim.js'), THREE = await import('three');
const E = process.env, CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter(), WD = JSON.parse(fs.readFileSync(E.WALL, 'utf8'));
const V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => (+v).toFixed(2);
console.log(provLine(prov()));
function run(courseId, ord, feet) {
  const world = makeGymData(WD), C = world.courses.find(c => c.id === courseId), sim = makeSim(rig, world, CLIPS, null);
  sim.reset({ pos: C.startPos, yaw: C.startYaw }); Object.assign(sim.opt, { wallRest: false, footAssist: false, grabAssist: true, poseAssist: true, posture: 'fb', easy: true, press: true, autoBody: true, linkPose: E.LINK === '1' }); if (!globalThis.__ol) console.log(globalThis.__ol = provOptLine(sim) + ` · 발로 뛰기 ${sim.opt.relJump || globalThis.RELJUMP ? '켬' : '끔'}`);
  const n = V(...C.frame.n), front = b => { const c = b.min.clone().add(b.max).multiplyScalar(0.5); return c.addScaledVector(n, (Math.abs(n.x) * (b.max.x - b.min.x) + Math.abs(n.z) * (b.max.z - b.min.z)) / 2).setY(b.max.y); };
  const floorY = () => { let y = 0; const p = sim.body.pos; for (const b of world.boxes) if (b.kind === 'floor' && p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z) y = Math.max(y, b.max.y); return y; };
  let keys = {}; const step = cmd => sim.step({ mx: 0, mz: 0, cxSign: 1, ...keys, reach: [null, null], cmd: cmd || [] }), hipY = () => rig.bones.hips.getWorldPosition(V(0, 0, 0)).y - floorY();
  for (let k = 0; k < 30; k++) step(); const hip0 = hipY();
  const st = C.holds.filter(h => h.role === 'start'), sx = C.startPos[0];
  for (const i of [0, 1]) { const h = st[Math.min(i, st.length - 1)], p = st.length > 1 ? front(h) : front(h).setX(h.min.x + (h.max.x - h.min.x) * (i ? 0.75 : 0.25)); step([{ type: 'hand', i, p: p.toArray() }]); for (let k = 0; k < 200 && sim.climb.hands[i].st !== 'hold'; k++) step(); }
  const side = s => C.footholds.filter(b => ((b.min.x + b.max.x) / 2 - sx) * s > 0).sort((a, b) => a.max.y - b.max.y)[feet === 'mid' ? 1 : 0], F = [side(-1), side(1)];
  for (const i of [0, 1]) { step([{ type: 'foot', i, p: front(F[i]).add(V(0, -0.012, 0)).toArray() }]); for (let k = 0; k < 200 && sim.climb.feet[i].st !== 'plant'; k++) step(); }
  keys = { cy: 1 }; for (let k = 0; k < 30; k++) step(); keys = {}; for (let k = 0; k < 60; k++) step();
  const K = sim.climb, b = sim.body, ready = K.on && K.hands.every(h => h.st === 'hold') && K.feet.every(f => f.st === 'plant' && f.box && f.box.kind !== 'floor'); if (!ready && E.LOG) console.log('    준비 상태', K.on, K.hands.map(h => h.st).join('/'), K.feet.map(f => f.st + ':' + (f.box ? f.box.kind + ' ' + f.box.name : '-')).join(' / '));
  const R = { course: courseId, ord, feet, ready, 발판: F.map(x => x.name + '@' + f2(x.max.y)).join('·'), 뛰기: false, 첫접촉: null, 안정: null, 이동먹음: null, 골반최저: 9, 낮은시간: 0, 다시벽: false };
  const t0 = sim.tick, logK = K.log.length; let calm = 0, moveOn = false;
  for (let k = 0; k < 4 * 120; k++) { const cmd = [];
    if (k === 0) cmd.push({ type: 'release', limb: 'hand', i: 0 }, { type: 'release', limb: 'hand', i: 1 });
    const jt = ord === 'same' ? 0 : ord === 'relThen' ? 8 : -1; keys = { ...keys, jump: jt >= 0 && k >= jt && k < jt + 30 };
    if (moveOn) { keys.mx = n.x; keys.mz = n.z; }
    step(cmd); const t = (sim.tick - t0) / 120, gnd = !K.on && b.onGround, h = hipY();
    if (K.log.slice(logK).some(e => e.type === 'rjump')) R.뛰기 = true;
    if (R.첫접촉 === null && (gnd || (K.on && K.feet.some(f => f.st === 'plant' && f.box && f.box.kind === 'floor')))) { R.첫접촉 = +t.toFixed(3); R.첫접촉상태 = gnd ? '땅' : '벽(바닥 발)'; moveOn = true; }
    if (R.첫접촉 !== null) { R.골반최저 = Math.min(R.골반최저, h); if (h < 0.5) R.낮은시간 += 1 / 120; if (K.on) R.다시벽 = true; }
    const hv = Math.hypot(b.vel.x, b.vel.y, b.vel.z); calm = gnd && hv < 0.1 && h > 0.9 * hip0 ? calm + 1 : 0; if (R.안정 === null && calm >= 30) R.안정 = +(t - 0.25).toFixed(3);
    if (R.이동먹음 === null && moveOn && gnd && b.vel.x * n.x + b.vel.z * n.z > 0.5) R.이동먹음 = +t.toFixed(3); }
  // 안정은 이동 입력을 누르는 동안엔 속도 때문에 안 잡힌다 → 따로: 같은 장면을 이동 입력 없이(아래 runCalm)
  R.골반최저 = +R.골반최저.toFixed(2); R.낮은시간 = +R.낮은시간.toFixed(2); R.기록 = K.log.slice(logK).filter(e => !/^(try|bump|plan|guard|blk)$/.test(e.type)).slice(0, 8).map(e => `${f2(e.t - t0 / 120)}:${e.type} ${e.why || ''}`.trim());
  return R;
}
function runCalm(courseId, ord, feet) { // 이동 입력 없이: 안정 지지까지
  E.__NOMOVE = '1'; const r = runNoMove(courseId, ord, feet); delete E.__NOMOVE; return r; }
function runNoMove(courseId, ord, feet) {
  const world = makeGymData(WD), C = world.courses.find(c => c.id === courseId), sim = makeSim(rig, world, CLIPS, null);
  sim.reset({ pos: C.startPos, yaw: C.startYaw }); Object.assign(sim.opt, { wallRest: false, footAssist: false, grabAssist: true, poseAssist: true, posture: 'fb', easy: true, press: true, autoBody: true, linkPose: E.LINK === '1' });
  const n = V(...C.frame.n), front = b => { const c = b.min.clone().add(b.max).multiplyScalar(0.5); return c.addScaledVector(n, (Math.abs(n.x) * (b.max.x - b.min.x) + Math.abs(n.z) * (b.max.z - b.min.z)) / 2).setY(b.max.y); };
  const floorY = () => { let y = 0; const p = sim.body.pos; for (const b of world.boxes) if (b.kind === 'floor' && p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z) y = Math.max(y, b.max.y); return y; };
  let keys = {}; const step = cmd => sim.step({ mx: 0, mz: 0, cxSign: 1, ...keys, reach: [null, null], cmd: cmd || [] }), hipY = () => rig.bones.hips.getWorldPosition(V(0, 0, 0)).y - floorY();
  for (let k = 0; k < 30; k++) step(); const hip0 = hipY();
  const st = C.holds.filter(h => h.role === 'start'), sx = C.startPos[0];
  for (const i of [0, 1]) { const h = st[Math.min(i, st.length - 1)], p = st.length > 1 ? front(h) : front(h).setX(h.min.x + (h.max.x - h.min.x) * (i ? 0.75 : 0.25)); step([{ type: 'hand', i, p: p.toArray() }]); for (let k = 0; k < 200 && sim.climb.hands[i].st !== 'hold'; k++) step(); }
  const side = s => C.footholds.filter(b => ((b.min.x + b.max.x) / 2 - sx) * s > 0).sort((a, b) => a.max.y - b.max.y)[feet === 'mid' ? 1 : 0], F = [side(-1), side(1)];
  for (const i of [0, 1]) { step([{ type: 'foot', i, p: front(F[i]).add(V(0, -0.012, 0)).toArray() }]); for (let k = 0; k < 200 && sim.climb.feet[i].st !== 'plant'; k++) step(); }
  keys = { cy: 1 }; for (let k = 0; k < 30; k++) step(); keys = {}; for (let k = 0; k < 60; k++) step();
  const K = sim.climb, b = sim.body, t0 = sim.tick; let calm = 0, first = null, stable = null, lowT = 0, hmin = 9, wall = false;
  for (let k = 0; k < 5 * 120; k++) { const cmd = k === 0 ? [{ type: 'release', limb: 'hand', i: 0 }, { type: 'release', limb: 'hand', i: 1 }] : [];
    const jt = ord === 'same' ? 0 : ord === 'relThen' ? 8 : -1; keys = { jump: jt >= 0 && k >= jt && k < jt + 30 };
    step(cmd); const t = (sim.tick - t0) / 120, gnd = !K.on && b.onGround, h = hipY();
    if (first === null && (gnd || (K.on && K.feet.some(f => f.st === 'plant' && f.box && f.box.kind === 'floor')))) first = t;
    if (first !== null) { hmin = Math.min(hmin, h); if (h < 0.5) lowT += 1 / 120; if (K.on) wall = true; }
    calm = gnd && Math.hypot(b.vel.x, b.vel.y, b.vel.z) < 0.1 && h > 0.9 * hip0 ? calm + 1 : 0; if (stable === null && calm >= 30) stable = t - 0.25; }
  return { 첫접촉: first === null ? null : +first.toFixed(3), 안정: stable === null ? null : +stable.toFixed(3), 골반최저: +hmin.toFixed(2), 낮은시간: +lowT.toFixed(2), 다시벽: wall, 끝: K.on ? '벽' : b.onGround ? '땅' : '공중' };
}
const out = [];
for (const c of (E.COURSE || 'first_steps,side_shift').split(',')) for (const fe of (E.FEET || 'low').split(',')) for (const o of (E.ORD || 'same,relThen,rel').split(',')) {
  const r = run(c, o, fe), q = runCalm(c, o, fe); r.멈춘채 = q; out.push(r);
  console.log(`${c} ${fe}(${r.발판}) ${o}: 준비 ${r.ready ? 'O' : 'X'} · 뜀 ${r.뛰기 ? 'O' : '-'} · 첫 바닥 접촉 ${r.첫접촉 ?? '-'}초(${r.첫접촉상태 || ''}) · 이동 먹음 ${r.이동먹음 ?? '-'}초 · [이동 없이] 첫 접촉 ${q.첫접촉 ?? '-'} · 안정 지지 ${q.안정 ?? '-'}초 · 골반 최저 ${q.골반최저}m · 0.5m 아래 ${q.낮은시간}초 · 다시 벽 ${q.다시벽 ? 'O' : '-'} · 끝 ${q.끝}`);
  if (E.LOG) console.log('    ' + r.기록.join(' / ')); }
if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify(out, null, 1));
console.log('[실제 설정] 스크립트 입력(사람 손 아님) · 발로 뛰기 ' + (globalThis.RELJUMP ? '켬(RELJUMP=1)' : '끔'));
