// 파워 점프(p3d-0.17.17) — 명령 수준의 장면(스크립트 입력 — 사람 손 아님).
// 지지 상태(SUP)마다 같은 준비에서 새로 시작해 Space를 HOLD걸음 누르고 떼어, 앉은 깊이·뜨는 속도·오른 높이를 잰다.
//   hf2 = 두 손 + 두 발(발판) · hf1 = 두 손 + 한 발 · h = 두 손 + 발은 바닥 · hang = 높은 홀드에 두 손만(발이 뜸) · floor = 바닥에 선 채 두 손 · ground = 벽 없이 바닥에 서서(지상)
// 사용: WALL=벽.json [SUP=…] [HOLD=6,24,60,…(걸음)] [DIR=up|left|right|back] [EXPLORE=1(S로 내려 보기 — 옛 규칙의 바탕 재기)] [MODE=clip] [POWERJUMP=1] node test/power_jump.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter, DIM } = await imp('rig.js'), { makeGymData } = await imp('world.js'), { makeSim } = await imp('sim.js'), { limbState } = await imp('climb.js'), THREE = await import('three');
const E = process.env, CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter();
const world = makeGymData(JSON.parse(fs.readFileSync(E.WALL || path.join(HERE, '../docs/벽_설계_p3d-0.17.1_GPT_수직수정.json'), 'utf8'))), C = world.courses.find(c => c.id === (E.COURSE || 'first_steps')), sim = makeSim(rig, world, CLIPS, null);
const SUPS = (E.SUP || 'hf2,hf1,h,hang,floor,ground').split(','), HOLDS = (E.HOLD || '6,24,60').split(',').map(Number), V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => (+v).toFixed(2), deg = 180 / Math.PI;
const n = V(...C.frame.n), front = b => { const c = b.min.clone().add(b.max).multiplyScalar(0.5); return c.addScaledVector(n, (Math.abs(n.x) * (b.max.x - b.min.x) + Math.abs(n.z) * (b.max.z - b.min.z)) / 2).setY(b.max.y); };
const start = C.holds.find(h => h.role === 'start') || C.holds[0], sx = C.startPos[0];
const FL = C.footholds.filter(b => (b.min.x + b.max.x) / 2 < sx).sort((a, b) => a.max.y - b.max.y)[0], FR = C.footholds.filter(b => (b.min.x + b.max.x) / 2 > sx).sort((a, b) => a.max.y - b.max.y)[0];
console.log(provLine(prov()));
let inp = {}, first = true; const out = [];
const step = (k, cmd = []) => { for (let i = 0; i < k; i++) sim.step({ mx: 0, mz: 0, cxSign: 1, ...inp, cmd: i ? [] : cmd }); };
const until = (f, max = 480) => { for (let k = 0; k < max && !f(); k++) step(1); return f(); };
const hand = (i, du) => ({ type: 'hand', i, p: front(start).add(V(du, 0, 0)).toArray() }), foot = (i, b) => ({ type: 'foot', i, p: front(b).add(V(0, -0.012, 0)).toArray() }), rel = (limb, i) => ({ type: 'release', limb, i });
const sig = () => { const L = limbState(sim.climb); return `${sim.climb.on ? '벽' : sim.body.onGround ? '땅' : '공중'} 손 ${L.hands.map(h => h.st[0]).join('')} 발 ${L.feet.map(f => (f.st === 'plant' ? (f.box === '바닥' ? 'b' : 'p') : f.st[0])).join('')}`; };
const tmpBox = o => { for (const w of [world, sim.world]) { const j = w.boxes.findIndex(b => b.name === '시험 발판'); if (j >= 0) w.boxes.splice(j, 1); if (o) w.boxes.push({ name: '시험 발판', min: V(...o.min), max: V(...o.max), kind: 'floor' }); w.edges = null; w.edgesN = -1; } };
const HI = C.holds.filter(h => h.max.y > start.max.y + 0.6).sort((a, b) => a.max.y - b.max.y)[0];
// 드리는 파일의 설정(tools/training_build.mjs의 OFF)과 같게 — 주소의 옵션을 sim.opt로
const OPTS = { wallRest: false, footAssist: false, grabAssist: true, poseAssist: true, posture: 'fb', easy: true, press: true, autoBody: true, linkPose: true, planReach: true, autoGuard: true, bodyUse: true, bodyKeys: true, softGrip: true, bodyPass: true, sideStep: true, pickBack: true, kneeRoom: true, topClip: true, relJump: true, powerJump: E.POWERJUMP === '1' };
if (!E.KNEE_OUT_MAX) globalThis.KNEE_OUT_MAX = 0.36;
function prep(sup) {
  if (sup === 'ground') { sim.reset({ pos: [sx, 0, C.startPos[2] + 2.5], yaw: C.startYaw }); Object.assign(sim.opt, OPTS); inp = {}; step(60); return sig(); }
  if (sup === 'hang') { const plat = HI.max.y - 1.75, x0 = (HI.min.x + HI.max.x) / 2, z = front(HI).z;
    tmpBox({ min: [x0 - 0.9, 0, z], max: [x0 + 0.9, plat, z + 1.6] }); sim.reset({ pos: [x0, plat, z + 0.42], yaw: C.startYaw }); Object.assign(sim.opt, OPTS); inp = {}; step(30);
    const hh = (i, du) => ({ type: 'hand', i, p: front(HI).add(V(du, 0, 0)).toArray() }); step(1, [hh(0, -0.12)]); until(() => sim.climb.hands[0].st === 'hold'); step(1, [hh(1, 0.12)]); until(() => sim.climb.hands[1].st === 'hold'); step(30);
    tmpBox(null); step(1, [rel('foot', 0), rel('foot', 1)]); step(150); return sig(); }
  sim.reset({ pos: C.startPos, yaw: C.startYaw }); Object.assign(sim.opt, OPTS); if (first) { console.log(provOptLine(sim)); first = false; }
  inp = {}; step(30); step(1, [hand(0, -0.12)]); until(() => sim.climb.hands[0].st === 'hold'); step(1, [hand(1, 0.12)]); until(() => sim.climb.hands[1].st === 'hold'); step(60);
  if (sup === 'floor') return sig();
  step(1, [foot(0, FL)]); until(() => sim.climb.feet[0].st === 'plant' && sim.climb.feet[0].box && sim.climb.feet[0].box.name === FL.name, 360); step(30); step(1, [foot(1, FR)]); until(() => sim.climb.feet[1].st === 'plant' && sim.climb.feet[1].box && sim.climb.feet[1].box.name === FR.name, 360); step(30);
  inp = { cy: 1 }; step(+(E.WUP || 30)); inp = {}; step(60);
  if (sup === 'hf1') { step(1, [rel('foot', 1)]); step(90); }
  if (sup === 'h') { step(1, [rel('foot', 0), rel('foot', 1)]); step(150); }
  return sig(); }
const DIRS = { up: {}, left: { cx: -1 }, right: { cx: 1 }, back: { cy: -1 } }, dirI = DIRS[E.DIR || 'up'];
// 자세 재기: 무릎 굽힘(180° = 다 폄) · 고관절–발목 거리 / 다리 길이 · 어깨–손 거리 / 팔 길이
const B = rig.bones, wp = b => b.getWorldPosition(V(0, 0, 0));
const knee = s => { const h = wp(B[`upLeg.${s}`]), k = wp(B[`leg.${s}`]), a = wp(B[`foot.${s}`]); return Math.acos(THREE.MathUtils.clamp(h.clone().sub(k).normalize().dot(a.clone().sub(k).normalize()), -1, 1)) * deg; };
const legR = s => wp(B[`upLeg.${s}`]).distanceTo(wp(B[`foot.${s}`])) / (DIM.thigh + DIM.shin), armR = s => wp(B[`upperArm.${s}`]).distanceTo(wp(B[`hand.${s}`])) / (DIM.upperArm + DIM.foreArm);
const pose = () => `무릎 ${Math.round(knee('L'))}°/${Math.round(knee('R'))}° · 다리 ${f2(legR('L'))}/${f2(legR('R'))} · 팔 ${f2(armR('L'))}/${f2(armR('R'))}`;
// RJ=1: 두 손 놓고 발로 뛰기(파워 점프 켬에서는 Space를 떼는 순간) — 두 손 + 두 발에서 Space를 HOLD걸음 누른 뒤, 손 놓기와 떼기의 차례를 바꿔 본다
//   same = 같은 걸음 · relThen = 손 놓기 → 6걸음 뒤 떼기 · upThen = 떼기 → 6걸음 뒤 손 놓기 · late = 손 놓기 → 30걸음 뒤 떼기(RJ_WIN 밖) · upOnly = 떼기만(벽 도약)
if (E.RJ) { for (const hold of HOLDS) for (const ord of (E.ORD || 'same,relThen,upThen,late,upOnly').split(',')) { prep('hf2'); const K = sim.climb, b = sim.body, y0 = b.pos.y, k0 = K.log.length, relBoth = [rel('hand', 0), rel('hand', 1)]; let vy = -9, top = -9;
    inp = { jump: true }; step(hold); const g = K.pj ? K.pj.g : null;
    if (ord === 'same') { inp = {}; step(1, relBoth); } else if (ord === 'relThen') { step(1, relBoth); step(5); inp = {}; step(1); } else if (ord === 'upThen') { inp = {}; step(6); step(1, relBoth); } else if (ord === 'late') { step(1, relBoth); step(29); inp = {}; step(1); } else { inp = {}; step(1); }
    let hop = 0, hp = wp(B.hips), hopAt = -1; for (let k = 0; k < 200; k++) { step(1); vy = Math.max(vy, b.vel.y); top = Math.max(top, b.pos.y); const h = wp(B.hips), d = h.distanceTo(hp); if (d > hop) { hop = d; hopAt = k; } hp = h; }
    const lg = K.log.slice(k0), rj = lg.find(e => e.type === 'rjump'), ps = lg.find(e => e.type === 'push');
    console.log(`[발로 뛰기 · 누름 ${hold}걸음 · ${ord}] 게이지 ${g === null || g === undefined ? '없음' : f2(g)} → ${rj ? '발로 뜀: ' + rj.why : ps ? '벽 도약: ' + ps.why : '뜀 없음'} · 위 속도 최대 ${f2(vy)} · 오른 높이 ${f2(top - y0)}m · 골반 한 걸음 최대 ${(hop * 100).toFixed(1)}cm(${hopAt}걸음째) · 끝 ${sig()}`); }
  process.exit(0); }
// CANCEL=1(p3d-0.17.35 입력 소유권): Space를 HOLD걸음 누른 채 메뉴·일시정지가 입력을 가져감 = 같은 걸음에 jumpCancel 명령 + Space 뗌 → 240걸음 동안 뜨지 않는가 · 손·발이 그대로인가 · 앉은 높이에서 돌아오는가
if (E.CANCEL) { for (const sup of SUPS) for (const hold of HOLDS) { const s0 = prep(sup), K = sim.climb, b = sim.body, y0 = b.pos.y, k0 = K.log.length, ev0 = b.events.length; let vy = -9, top = -9;
    inp = { jump: true }; step(hold); const sat = y0 - b.pos.y, pjAt = K.on ? !!K.pj : !!b.pj; inp = {}; step(1, [{ type: 'jumpCancel' }]);
    for (let k = 0; k < 240; k++) { step(1); vy = Math.max(vy, b.vel.y); top = Math.max(top, b.pos.y); }
    const lg = K.log.slice(k0).filter(e => E.CANCEL === '2' ? !/^(try|bump|plan|guard|blk)$/.test(e.type) : /^(push|rjump|cancel|slip|release)$/.test(e.type)).map(e => `${e.type}${e.why ? ' ' + e.why : ''}`), tk = b.events.slice(ev0).filter(e => /takeoff|push/.test(e.type)).length;
    const kept = (a, b2) => [...a].every((c, i) => c === 'f' || c === b2[i]), m0 = s0.match(/손 (\S+) 발 (\S+)/), m1 = sig().match(/손 (\S+) 발 (\S+)/), okc = vy < 0.5 && tk === 0 && !lg.some(x => /^(push|rjump)/.test(x)) && kept(m0[1], m1[1]) && kept(m0[2], m1[2]); // 있던 잡기·디딤을 잃지 않음(빈 손발이 새로 닿는 것은 셈하지 않음)
    console.log(`[취소 · ${sup} · 누름 ${hold}걸음] ${okc ? '통과' : '실패'} · ${s0} → ${sig()} · 모으던 중 ${pjAt} · 앉음 ${f2(sat)}m · 위 속도 최대 ${f2(vy)} · 뛴 사건 ${tk} · 끝 높이 처음에서 ${f2(b.pos.y - y0)}m · 기록 ${lg.join(' | ') || '없음'}`); }
  process.exit(0); }
for (const sup of SUPS) {
  if (E.EXPLORE) { // 바탕: S로 1.5초 내려 본다(어디까지 내려가고 무엇이 막는가) → 그 자세에서 옛 점프
    for (const pre of [0, 60, 180]) { const s0 = prep(sup); if (sup === 'ground') continue; const K = sim.climb, y0 = sim.body.pos.y, p0 = pose(); inp = { cy: -1 }; step(pre); inp = {}; step(pre ? 30 : 0); const y1 = sim.body.pos.y, p1 = pose(), s1 = sig(); let vy = -9, top = -9; inp = { jump: true }; for (let k = 0; k < 150; k++) { if (k === 30) inp = {}; step(1); vy = Math.max(vy, sim.body.vel.y); top = Math.max(top, sim.body.pos.y); }
      const pe = K.log.filter(e => e.type === 'pushEnd').pop();
      console.log(`[${sup} · S ${pre}걸음] ${s0} → 내려감 ${f2(y0 - y1)}m(${s1}) · 앞 ${p0} · 뒤 ${p1} → 옛 점프: 위 속도 최대 ${f2(vy)} · 오른 높이 ${f2(top - y1)}m(처음 자리에서 ${f2(top - y0)}) · 끝 ${sig()}${pe && pe.dv !== undefined ? ' · 힘주기 dv ' + pe.dv : ''}`); }
    continue; }
  for (const hold of HOLDS) { const s0 = prep(sup), K = sim.climb, b = sim.body, y0 = b.pos.y, hy0 = wp(B.hips).y, p0 = pose(), k0 = K.log.length; let vy = -9, top = -9, low = 9, hipLow = 9, tJ = -1, gauge = null, hop = 0, hp = wp(B.hips), kn = [180, 180];
    inp = { jump: true, ...dirI }; for (let k = 0; k < hold + 240; k++) { if (k === hold) { gauge = K.on ? (K.pj ? K.pj.g : null) : (b.pj ? b.pj.g : null); inp = { ...dirI }; } if (k === hold + 40) inp = {}; step(1); const h = wp(B.hips); hop = Math.max(hop, h.distanceTo(hp)); hp = h;
      if (k < hold + 1) { low = Math.min(low, b.pos.y); hipLow = Math.min(hipLow, h.y); kn = [Math.min(kn[0], knee('L')), Math.min(kn[1], knee('R'))]; } vy = Math.max(vy, b.vel.y); top = Math.max(top, b.pos.y);
      if (tJ < 0 && (b.vel.y > 0.5)) tJ = k - hold; if (E.VERB === '2' && k < hold + 50) console.log(`      ${k} 몸 ${f2(b.pos.y)} 골반 ${f2(h.y)} vy ${f2(b.vel.y)} ${sig()} ${pose()} g ${K.on ? (K.pj ? f2(K.pj.g ?? -1) : '-') : (b.pj ? f2(b.pj.g ?? -1) : '-')}`); }
    const ev = K.log.slice(k0).filter(e => !/^(try|bump|plan|guard|blk)$/.test(e.type)).map(e => `${Math.round(e.t * 120) - (sim.tick - hold - 240)}:${e.type}${e.limb ? '/' + e.limb + (e.i ?? '') : ''}${e.why ? ' ' + e.why : ''}`);
    const r = { 지지: sup, 누름: hold, 시작: s0, 게이지: gauge, 앉음_몸: +(y0 - low).toFixed(3), 앉음_골반: +(hy0 - hipLow).toFixed(3), 무릎최소: kn.map(Math.round), 위속도최대: +vy.toFixed(2), 오른높이: +(top - y0).toFixed(2), 뜨기까지: tJ, 골반한걸음최대cm: +(hop * 100).toFixed(1), 끝: sig() }; out.push(r);
    console.log(`[${sup} · 누름 ${hold}걸음(${f2(hold / 120)}초)] ${s0} · 게이지 ${gauge === null || gauge === undefined ? '없음' : f2(gauge)} · 앉음 몸 ${f2(r.앉음_몸)}m 골반 ${f2(r.앉음_골반)}m · 무릎 최소 ${r.무릎최소.join('/')}° → 위 속도 최대 ${r.위속도최대} · 오른 높이 ${r.오른높이}m · 뗀 뒤 ${tJ}걸음에 뜸 · 골반 한 걸음 최대 ${r.골반한걸음최대cm}cm · 끝 ${r.끝}`);
    if (E.VERB) console.log('    ' + ev.slice(0, 12).join(' | ')); } }
if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify(out, null, 1));
console.log(`[실제 설정] 코스 ${C.name} · 발판 ${FL.name}·${FR.name} · 방향 ${E.DIR || 'up'} · 스크립트 입력(사람 손 아님)`);
