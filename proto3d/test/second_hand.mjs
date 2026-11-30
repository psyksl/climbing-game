// 두 번째 손을 잡을 때 디딘 발이 떨어지는가(p3d-0.17.3 — GPT 통합 전달문 3절: 경사면에서 두 손이 잡히면 한쪽 발이 떨어짐 · '디딤 ↔ 닿아만 있음' 깜빡임). 명령 수준의 장면이다(스크립트 입력 — 사람 손 아님).
// 같은 발판 둘을 디디고 왼손 하나로 잡은 뒤(W를 조금) 오른손을 보낸다. 오른손이 잡히기 전 0.5초와 잡힌 뒤 1.5초 동안 걸음마다 두 발의 상태·발판·하중(load·loadS)·발바닥 방향·골반의 움직임을 적고,
//   발이 떨어지면 그 걸음과 까닭을, 화면의 '디딤(▲) ↔ 닿아만 있음(△)'(main.js: loadS 0.05 문턱)이 바뀐 횟수를 센다.
// 조합: 발판 쌍(FEET=1,3,5 — 왼발 = 그 번호, 오른발 = 다음 번호) × 오른손의 목표(HOLDS=0,1,2 — 0 = 시작 홀드의 오른쪽, n = n번째 위 홀드) · 왼손은 시작 홀드의 왼쪽
// 사용: WALL=벽.json [COURSE=recover_feet] [FEET=1,3,5] [HOLDS=0,1,2] [HI=n | TOP=1] [WUP=30] [MODE=clip] [드리는 설정의 스위치들] [VERB=1] [OUT=결과.json] node test/second_hand.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter } = await imp('rig.js'), { makeGymData } = await imp('world.js'), { makeSim } = await imp('sim.js'), THREE = await import('three');
const E = process.env, CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter();
const world = makeGymData(JSON.parse(fs.readFileSync(E.WALL, 'utf8'))), C = world.courses.find(c => c.id === (E.COURSE || 'recover_feet')), sim = makeSim(rig, world, CLIPS, null);
const V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => (+v).toFixed(2), n = V(...C.frame.n);
const front = b => { const c = b.min.clone().add(b.max).multiplyScalar(0.5); return c.addScaledVector(n, (Math.abs(n.x) * (b.max.x - b.min.x) + Math.abs(n.z) * (b.max.z - b.min.z)) / 2).setY(b.max.y); };
const start = C.holds.find(h => h.role === 'start') || C.holds[0], ups = C.holds.filter(h => h !== start).sort((a, b) => a.max.y - b.max.y);
const OPTS = { wallRest: false, footAssist: E.FOOT === '1', grabAssist: true, poseAssist: true, posture: 'fb', easy: true, press: true, autoBody: true, linkPose: E.LINK === '1' };
console.log(provLine(prov()));
let inp = {}, first = true; const out = [];
const step = (k, cmd = []) => { for (let i = 0; i < k; i++) sim.step({ mx: 0, mz: 0, cxSign: 1, ...inp, cmd: i ? [] : cmd }); };
const until = (f, max = 480) => { for (let k = 0; k < max && !f(); k++) step(1); return f(); };
const hand = (i, b, du) => ({ type: 'hand', i, p: front(b).add(V(du, 0, 0)).toArray() }), footC = (i, b) => ({ type: 'foot', i, p: front(b).add(V(0, -0.012, 0)).toArray() });
const fb = k => C.footholds[k - 1], K = () => sim.climb, hip = () => rig.bones.hips.getWorldPosition(V(0, 0, 0));
const sole = i => { const q = rig.bones[`foot.${i ? 'R' : 'L'}`].getWorldQuaternion(new THREE.Quaternion()); return V(0, -1, 0).applyQuaternion(q).y; }; // 발바닥이 아래를 보는 정도(1 = 똑바로 아래)
// 높은 자리(HI=n: 왼손 = n번째 위 홀드, TOP=1: 두 손 모두 벽 꼭대기 모서리 — 기운 벽이면 가장 높은 계단 조각)에서는 보이지 않는 시험 발판 위에서 잡고 발을 올린 뒤 발판을 치운다
const tmpBox = o => { for (const w of [world, sim.world]) { const j = w.boxes.findIndex(b => b.name === '시험 발판'); if (j >= 0) w.boxes.splice(j, 1); if (o) w.boxes.push({ name: '시험 발판', min: V(...o.min), max: V(...o.max), kind: 'floor' }); w.edges = null; w.edgesN = -1; } };
const LIP = (() => { const st = world.boxes.filter(b => b.stair && Math.abs((b.min.x + b.max.x) / 2 - C.startPos[0]) < 1.5).sort((a, b) => b.max.y - a.max.y)[0]; return st || world.boxes.filter(b => b.kind === 'wall' && Math.abs((b.min.x + b.max.x) / 2 - C.startPos[0]) < 2).sort((a, b) => b.max.y - a.max.y)[0]; })();
const HIH = E.TOP === '1' ? LIP : E.HI ? ups[+E.HI - 1] : null;
for (const fk of (E.FEET || '1,3,5').split(',').map(Number)) for (const hk of (E.HOLDS || '0,1,2').split(',').map(Number)) {
  const FL = fb(fk), FR = fb(fk + 1), TG = E.TOP === '1' ? LIP : hk ? ups[hk - 1] : start, H0 = HIH || start; if (!FL || !FR || !TG) continue;
  const lipX = E.TOP === '1' ? C.startPos[0] : null, hp0 = b => (E.TOP === '1' ? V(lipX, b.max.y, front(b).z) : front(b));
  const handT = (i, b, du) => ({ type: 'hand', i, p: hp0(b).add(V(du, 0, 0)).toArray() });
  if (HIH) { const plat = H0.max.y - 1.75, x0 = E.TOP === '1' ? lipX : (H0.min.x + H0.max.x) / 2, z = front(H0).z; tmpBox({ min: [x0 - 0.9, 0, z], max: [x0 + 0.9, plat, z + 1.6] }); sim.reset({ pos: [x0, plat, z + 0.42], yaw: C.startYaw }); }
  else { tmpBox(null); sim.reset({ pos: C.startPos, yaw: C.startYaw }); }
  Object.assign(sim.opt, OPTS); if (first) { console.log(provOptLine(sim)); first = false; } inp = {};
  step(30); step(1, [handT(0, H0, -0.12)]); const okL = until(() => K().hands[0].st === 'hold'); step(30);
  step(1, [footC(0, FL)]); const okF0 = until(() => K().feet[0].st === 'plant' && K().feet[0].box && K().feet[0].box.name === FL.name, 360); step(30);
  step(1, [footC(1, FR)]); const okF1 = until(() => K().feet[1].st === 'plant' && K().feet[1].box && K().feet[1].box.name === FR.name, 360); step(30);
  if (HIH) { tmpBox(null); step(90); } else { inp = { cy: 1 }; step(+(E.WUP || 30)); inp = {}; step(60); }
  const pre = `손 ${K().hands.map(h => h.st[0]).join('')} 발 ${K().feet.map(f => (f.st === 'plant' ? f.box.name.replace(C.name + ' ', '') : f.st)).join('/')}`;
  if (!(okL && okF0 && okF1 && K().feet.every(f => f.st === 'plant'))) { console.log(`[발${fk}·${fk + 1} → ${hk ? TG.name.replace(C.name + ' ', '') : '시작 오른쪽'}] 준비 안 됨 · ${pre}`); continue; }
  const k0 = K().log.length, t0 = sim.tick, rows = []; let grabAt = -1, hp = hip(), flick = [0, 0], prevShow = K().feet.map(f => (f.loadS || 0) > 0.05), lifts = [];
  step(1, [handT(1, TG, E.TOP === '1' ? 0.12 : hk ? 0 : 0.12)]);
  for (let k = 1; k < 360; k++) { step(1); const L = K(); if (grabAt < 0 && L.hands[1].st === 'hold') grabAt = k; const h = hip();
    L.feet.forEach((f, i) => { const show = f.st === 'plant' && (f.loadS || 0) > 0.05; if (f.st === 'plant' && show !== prevShow[i]) flick[i]++; prevShow[i] = show; });
    rows.push({ k, y: +sim.body.pos.y.toFixed(3), z: +sim.body.pos.z.toFixed(3), ref: K().ref ? K().ref.toArray().map(v => +v.toFixed(3)) : null, 손: L.hands.map(x => x.st[0]).join(''), 발: L.feet.map((f, i) => ({ st: f.st, box: f.box ? f.box.name.replace(C.name + ' ', '') : '', load: +(f.load || 0).toFixed(2), loadS: +(f.loadS || 0).toFixed(2), sole: +sole(i).toFixed(2) })), 골반cm: +(h.distanceTo(hp) * 100).toFixed(1) }); hp = h;
    if (grabAt >= 0 && k - grabAt > 180) break; }
  for (const e of K().log.slice(k0)) if (e.limb === 'foot' && (e.type === 'lift' || e.type === 'step')) lifts.push(`${Math.round(e.t * 120) - t0}:${e.type}/${e.i ? '오른발' : '왼발'} ${e.why || ''}`);
  const after = rows.filter(r => grabAt >= 0 && r.k >= grabAt), drop = [0, 1].map(i => after.some(r => r.발[i].st !== 'plant')), endS = rows[rows.length - 1];
  const r = { 발판: `${FL.name}·${FR.name}`, 목표: TG.name, 준비: pre, 잡음: grabAt, 잡은뒤_발잃음: drop, 깜빡임: flick, 발기록: lifts, 잡기전후_하중: [-1, 0, 6, 30, 90].map(d => { const x = rows.find(q => q.k === grabAt + d); return x ? x.발.map(f => `${f.st[0]}${f.loadS}`).join('/') : '-'; }), 끝: endS ? `손 ${endS.손} 발 ${endS.발.map(f => f.st[0] + (f.box ? ':' + f.box : '')).join('/')}` : '' };
  out.push(r);
  console.log(`[발${fk}·${fk + 1} → ${hk ? TG.name.replace(C.name + ' ', '') : '시작 오른쪽'}] ${pre} · 오른손 ${grabAt >= 0 ? grabAt + '걸음에 잡음' : '못 잡음'} · 잡은 뒤 발을 잃음 왼 ${drop[0] ? 'O' : '-'} 오른 ${drop[1] ? 'O' : '-'} · 깜빡임 ${flick.join('/')} · 하중(잡기 −1·0·+6·+30·+90걸음) ${r.잡기전후_하중.join(' | ')} · 끝 ${r.끝}`);
  if (E.VERB) console.log('    ' + lifts.join(' | '));
  if (E.VERB === '2') for (const x of rows.filter(q => grabAt >= 0 && q.k >= grabAt - 6 && q.k <= grabAt + 40)) console.log(`      ${x.k} 몸 y ${x.y} z ${x.z} 기준 ${x.ref} 손 ${x.손} ${x.발.map(f => `${f.st}:${f.box} 하중 ${f.load}/${f.loadS} 발바닥 ${f.sole}`).join(' · ')} 골반 ${x.골반cm}cm`); }
if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify(out, null, 1));
const nd = out.filter(r => r.잡은뒤_발잃음.some(Boolean)).length;
console.log(`[요약] 조합 ${out.length} · 두 번째 손을 잡은 뒤 발을 잃은 조합 ${nd} · 깜빡임 합 ${out.reduce((s, r) => s + r.깜빡임[0] + r.깜빡임[1], 0)} · 코스 ${C.name} · 스크립트 입력(사람 손 아님)`);
