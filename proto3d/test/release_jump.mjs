// 두 손 놓기·벽 도약·지상 점프의 입력 순서(p3d-0.17.3 — GPT 통합 전달문 3절). 명령 수준의 장면이다(스크립트 입력 — 사람 손 아님).
// 지지 상태(SUP) × 입력 순서(ORD)마다 같은 준비에서 새로 시작해, 입력 뒤 0.8초 동안 무엇이 일어났는지 센다:
//   도약 힘주기(push)가 시작됐나 · 몸의 가장 큰 위 속도 · 0.8초 뒤의 자리 변화 · 끝의 상태(벽·땅·공중) · 놓은 손이 다시 잡혔나/예약됐나 · 지상 점프가 났나 · 골반이 한 걸음에 크게 옮겨 갔나
// 지지 상태: hf2 = 두 손 + 두 발(발판) · hf1 = 두 손 + 한 발 · h = 두 손 + 발은 바닥(낮은 벽이라 발을 떼도 바닥에 닿는다) · hang = 높은 홀드에 두 손만(발이 뜸) · floor = 바닥에 선 채 두 손
//   land = 바닥에 선 채 놓은 뒤 · fall = 높은 홀드에서 놓아 떨어진 뒤 착지하고 LAND걸음 뒤
// 입력 순서: jumpLate = Space → 0.1초 뒤 왼손 놓기 → 0.07초 뒤 오른손 놓기(실제 키 이벤트에서 본 순서) · same = 두 손 놓기와 Space를 같은 걸음 · relThen = 두 손 놓기 → 다음 걸음 Space · jumpThen = Space → 다음 걸음 두 손 놓기 · jump = Space만 · rel = 두 손 놓기만 · back = S+Space(벽을 차고 뒤로)
// 사용: WALL=벽.json [WAIT0=30(첫 손을 보내기 전에 서 있는 걸음 — 준비의 두 손이 W 뒤에 풀리는지가 이 값에 갈린다: 0.17.17·0.17.18 모두 16가지 가운데 2)] [COURSE=first_steps] [SUP=hf2,hf1,h,hang,floor,land,fall] [LAND=0] [ORD=same,relThen,jumpThen,jump,rel] [MODE=clip] [드리는 설정의 스위치들] [VERB=1] node test/release_jump.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter } = await imp('rig.js'), { makeGymData } = await imp('world.js'), { makeSim } = await imp('sim.js'), { limbState } = await imp('climb.js'), THREE = await import('three');
const E = process.env, CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter();
const world = makeGymData(JSON.parse(fs.readFileSync(E.WALL, 'utf8'))), C = world.courses.find(c => c.id === (E.COURSE || 'first_steps')), sim = makeSim(rig, world, CLIPS, null);
const SUPS = (E.SUP || 'hf2,hf1,h,hang,floor,fall').split(','), ORDS = (E.ORD || 'same,relThen,jumpThen,jump,rel,back').split(','), V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => (+v).toFixed(2);
const n = V(...C.frame.n), front = b => { const c = b.min.clone().add(b.max).multiplyScalar(0.5); return c.addScaledVector(n, (Math.abs(n.x) * (b.max.x - b.min.x) + Math.abs(n.z) * (b.max.z - b.min.z)) / 2).setY(b.max.y); };
const start = C.holds.find(h => h.role === 'start') || C.holds[0], sx = C.startPos[0];
// 몸의 왼쪽(−x) · 오른쪽(+x)의 가장 낮은 발판
const FL = C.footholds.filter(b => (b.min.x + b.max.x) / 2 < sx).sort((a, b) => a.max.y - b.max.y)[0], FR = C.footholds.filter(b => (b.min.x + b.max.x) / 2 > sx).sort((a, b) => a.max.y - b.max.y)[0];
console.log(provLine(prov())); if (E.VERB) console.log(`발판 왼쪽 ${FL.name} 윗면 ${f2(FL.max.y)}m x ${f2((FL.min.x + FL.max.x) / 2)} · 오른쪽 ${FR.name} ${f2(FR.max.y)}m x ${f2((FR.min.x + FR.max.x) / 2)} · 시작 x ${f2(sx)}`);
let inp = {}, first = true; const out = [];
const hip = () => rig.bones.hips.getWorldPosition(V(0, 0, 0));
const step = (k, cmd = []) => { for (let i = 0; i < k; i++) sim.step({ mx: 0, mz: 0, cxSign: 1, ...inp, cmd: i ? [] : cmd }); };
const until = (f, max = 480) => { for (let k = 0; k < max && !f(); k++) step(1); return f(); };
const hand = (i, du) => ({ type: 'hand', i, p: front(start).add(V(du, 0, 0)).toArray() }), foot = (i, b) => ({ type: 'foot', i, p: front(b).add(V(0, -0.012, 0)).toArray() }), rel = (limb, i) => ({ type: 'release', limb, i });
const sig = () => { const L = limbState(sim.climb); return `${sim.climb.on ? '벽' : sim.body.onGround ? '땅' : '공중'} 손 ${L.hands.map(h => h.st[0]).join('')} 발 ${L.feet.map(f => (f.st === 'plant' ? (f.box === '바닥' ? 'b' : 'p') : f.st[0])).join('')}`; };
// 시험 발판(보이지 않는 바닥 상자 — main.js의 tmpBox와 같다): 높은 홀드에 두 손으로 매달린 상태를 만들 때 그 아래에 놓았다가 치운다
const tmpBox = o => { for (const w of [world, sim.world]) { const j = w.boxes.findIndex(b => b.name === '시험 발판'); if (j >= 0) w.boxes.splice(j, 1); if (o) w.boxes.push({ name: '시험 발판', min: V(...o.min), max: V(...o.max), kind: 'floor' }); w.edges = null; w.edgesN = -1; } };
const HI = C.holds.filter(h => h.max.y > start.max.y + 0.6).sort((a, b) => a.max.y - b.max.y)[0];
function prepHang(sup) { const plat = HI.max.y - 1.75, x0 = (HI.min.x + HI.max.x) / 2, z = front(HI).z;
  tmpBox({ min: [x0 - 0.9, 0, z], max: [x0 + 0.9, plat, z + 1.6] }); sim.reset({ pos: [x0, plat, z + 0.42], yaw: C.startYaw }); Object.assign(sim.opt, OPTS); inp = {}; step(30);
  const hh = (i, du) => ({ type: 'hand', i, p: front(HI).add(V(du, 0, 0)).toArray() }); step(1, [hh(0, -0.12)]); until(() => sim.climb.hands[0].st === 'hold'); step(1, [hh(1, 0.12)]); until(() => sim.climb.hands[1].st === 'hold'); step(30);
  tmpBox(null); step(1, [rel('foot', 0), rel('foot', 1)]); step(150);
  if (sup === 'fall') { step(1, [rel('hand', 0), rel('hand', 1)]); until(() => !sim.climb.on && sim.body.onGround, 480); step(+(E.LAND || 0)); }
  return sig(); }
const OPTS = { wallRest: false, footAssist: E.FOOT === '1', grabAssist: true, poseAssist: true, posture: 'fb', easy: true, press: true, autoBody: true, linkPose: E.LINK === '1' };
function prep(sup) { if (sup === 'hang' || sup === 'fall') return prepHang(sup);
  sim.reset({ pos: C.startPos, yaw: C.startYaw }); Object.assign(sim.opt, OPTS); if (first) { console.log(provOptLine(sim)); first = false; }
  inp = {}; step(+(E.WAIT0 || 30)); step(1, [hand(0, -0.12)]); until(() => sim.climb.hands[0].st === 'hold'); step(1, [hand(1, 0.12)]); until(() => sim.climb.hands[1].st === 'hold'); step(60);
  if (sup === 'floor') return sig();
  const kL = sim.climb.log.length; step(1, [foot(0, FL)]); until(() => sim.climb.feet[0].st === 'plant' && sim.climb.feet[0].box && sim.climb.feet[0].box.name === FL.name, 360); step(30); step(1, [foot(1, FR)]); until(() => sim.climb.feet[1].st === 'plant' && sim.climb.feet[1].box && sim.climb.feet[1].box.name === FR.name, 360); step(30); if (E.VERB === '4') console.log('   준비 기록(손·몸): ' + sim.climb.log.filter(e => e.limb !== 'foot').map(e => `${e.k ?? ''} ${e.type}/${e.limb || ''}${e.i ?? ''} ${e.name || ''} ${e.why || ''}`).join(' | ').slice(0, 1500)); if (E.VERB === '3') console.log('   준비 기록: ' + sim.climb.log.slice(kL).filter(e => e.limb === 'foot').map(e => `${e.type}/${e.i} ${e.name || ''} ${e.why || ''}`).join(' | '));
  inp = { cy: 1 }; step(+(E.WUP || 30)); inp = {}; step(60); if (E.VERB === '3') console.log('   W 뒤 기록: ' + sim.climb.log.slice(kL).filter(e => e.limb === 'foot' && e.type !== 'try').map(e => `${Math.round(e.t * 120)}:${e.type}/${e.i} ${e.name || ''} ${e.why || ''}`).join(' | ') + ' · ' + sig());
  if (E.VERB === '4') console.log('   W 뒤 기록(손·몸): ' + sim.climb.log.slice(kL).filter(e => e.limb !== 'foot').map(e => `${e.k ?? ''} ${e.type}/${e.limb || ''}${e.i ?? ''} ${e.name || ''} ${e.why || ''}`).join(' | ').slice(0, 1500) + ' · ' + sig());
  if (sup === 'hf1') { step(1, [rel('foot', 1)]); step(90); }
  if (sup === 'h' || sup === 'land') { step(1, [rel('foot', 0), rel('foot', 1)]); step(150); }
  if (sup === 'land') { step(1, [rel('hand', 0), rel('hand', 1)]); until(() => !sim.climb.on && sim.body.onGround, 360); step(+(E.LAND || 0)); }
  return sig(); }
for (const sup of SUPS) for (const ord of ORDS) { if ((sup === 'land' || sup === 'fall') && /rel|jumpThen|same/.test(ord)) continue;
  const s0 = prep(sup), K = sim.climb, k0 = K.log.length, p0 = sim.body.pos.clone(), t0 = sim.tick; let vyMax = -9, hopMax = 0, hp = hip(), pushAt = -1, rjAt = -1, gJump = -1, regrab = 0, reArm = 0;
  const relBoth = [rel('hand', 0), rel('hand', 1)], J = ord === 'back' ? { jump: true, cy: -1 } : { jump: true };
  // 첫 걸음
  if (ord === 'same') { inp = J; step(1, relBoth); } else if (ord === 'relThen' || ord === 'rel') { inp = {}; step(1, relBoth); if (ord === 'relThen') { inp = J; step(1); } } else if (ord === 'jumpThen') { inp = J; step(1); step(1, relBoth); } else if (ord === 'jumpLate') { inp = J; step(12); step(1, [rel('hand', 0)]); step(7); step(1, [rel('hand', 1)]); } else { inp = J; step(1); }
  // Space는 0.25초 누르고 있다가 뗀다(벽 도약은 누르는 동안 힘을 준다)
  for (let k = sim.tick - t0; k < 96; k++) { if (k >= 30) inp = {}; step(1); const h = hip(); hopMax = Math.max(hopMax, h.distanceTo(hp)); if (E.VERB === '2' && k < 40) { const b = sim.body; console.log(`      ${k} 골반 ${f2(h.y)} Δ${(h.distanceTo(hp) * 100).toFixed(1)}cm 몸 ${f2(b.pos.y)} vy ${f2(b.vel.y)} ${K.on ? '벽' : b.onGround ? '땅' : '공중'} push ${b.push ? f2(b.push.t) : '-'} crouch ${f2(b.crouch ?? 0)} land ${f2(b.landT ?? 0)} ${sim.clip && sim.clip.act ? `act ${sim.clip.act.kind} w ${f2(sim.clip.act.w)} tt ${f2(sim.clip.act.tt)} tt0 ${f2(sim.clip.act.tt0)} xf ${f2(sim.clip.act.xf)} drop ${f2(sim.clip.drop ?? 0)} hipW ${f2(sim.clip.hipW ?? 0)} lim ${f2(sim.clip.lim ?? 0)}` : ''}`); } hp = h; vyMax = Math.max(vyMax, sim.body.vel.y);
    if (gJump < 0 && !K.on && sim.body.push) gJump = sim.tick - t0; }
  for (const e of K.log.slice(k0)) { if (e.type === 'push' && pushAt < 0) pushAt = Math.round(e.t * 120) - t0; if (e.type === 'rjump' && rjAt < 0) rjAt = Math.round(e.t * 120) - t0; if (e.type === 'grab' && e.limb === 'hand') regrab++; if (e.type === 'arm' || (e.type === 'hand' && e.limb === 'hand')) reArm++; }
  const ev = K.log.slice(k0).filter(e => !/^(try|bump|plan|guard|blk)$/.test(e.type)).map(e => `${Math.round(e.t * 120) - t0}:${e.type}${e.limb ? '/' + e.limb + (e.i ?? '') : ''}${e.why ? ' ' + e.why : ''}`);
  const r = { 지지: sup, 순서: ord, 시작: s0, 도약힘주기: pushAt, 발로뛰기: rjAt, 지상점프: gJump, 위속도최대: +vyMax.toFixed(2), 옮겨감: +sim.body.pos.distanceTo(p0).toFixed(2), 높이변화: +(sim.body.pos.y - p0.y).toFixed(2), 끝: sig(), 다시잡음: regrab, 다시보냄: reArm, 골반한걸음최대cm: +(hopMax * 100).toFixed(1), 기록: ev };
  out.push(r); console.log(`[${sup} · ${ord}] ${s0} → ${r.끝} · 도약 힘주기 ${pushAt >= 0 ? pushAt + '걸음' : '없음'} · 발로 뛰기 ${rjAt >= 0 ? rjAt + '걸음' : '없음'} · 지상 점프 ${gJump >= 0 ? gJump + '걸음' : '없음'} · 위 속도 최대 ${r.위속도최대} · 옮겨 감 ${r.옮겨감}m(높이 ${r.높이변화}) · 다시 잡음 ${regrab} · 골반 한 걸음 최대 ${r.골반한걸음최대cm}cm`);
  if (E.VERB) console.log('    ' + ev.slice(0, 14).join(' | ')); }
if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify(out, null, 1));
console.log(`[실제 설정] 코스 ${C.name} · 발판 ${FL.name}·${FR.name} · 스크립트 입력(사람 손 아님)`);
