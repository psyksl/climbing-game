// 게임: 봇이 오른 입력(REC)을 다시 틀어, 벽에 붙어 있는 동안 EVERY걸음마다 관절 자리를 벽 좌표(cm: X 벽을 따라 오른쪽 · Y 위 · Z 벽에서 바깥)로 적는다(스크립트 입력 — 사람 손 아님). SRC=<proto3d> REC=… OUT=….jsonl [SW=이름,…] [USE=1]
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const E = process.env, ROOT = E.SRC, imp = f => import(pathToFileURL(path.join(ROOT, 'src', f)).href);
for (const k of (E.SW || '').split(',').filter(Boolean)) globalThis[k.split('=')[0]] = k.includes('=') ? +k.split('=')[1] : 1;
const { buildCharacter, DIM } = await imp('rig.js'), { makeGym } = await imp('world.js'), { makeSim } = await imp('sim.js'), THREE = await import(pathToFileURL(path.join(ROOT, 'node_modules/three/build/three.module.js')).href);
const CLIPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets_local/clips.json'), 'utf8')), rig = buildCharacter(), world = makeGym(), R = JSON.parse(fs.readFileSync(E.REC, 'utf8')), I = R.inputs, EV = +(E.EVERY || 12);
const C = world.courses.find(c => c.id === R.course), N = new THREE.Vector3(...C.frame.n), Tn = new THREE.Vector3(0, 1, 0).cross(N).normalize(), O = new THREE.Vector3(...R.startPos);
const sim = makeSim(rig, world, CLIPS); sim.reset({ pos: R.startPos, yaw: R.startYaw }); Object.assign(sim.opt, { wallRest: false, footAssist: true, grabAssist: true, poseAssist: true, posture: 'fb', easy: !!R.easy, press: true, autoBody: true, keepHold: false, linkPose: true, planReach: true, autoGuard: true, bodyUse: E.USE === '1' });
const B = sim.rig.bones, wp = n => B[n].getWorldPosition(new THREE.Vector3()), K = sim.climb, out = fs.createWriteStream(E.OUT);
// 벽면의 자리: 코스의 벽이 서 있는 평면 — 잡은 홀드의 앞면이 아니라 벽면(홀드가 붙은 면)을 0으로 둔다. 벽면의 자리는 코스 틀의 d(없으면 가장 뒤의 홀드 뒷면)로
const wallD = (() => { const hb = world.boxes.filter(b => b.course === R.course || (b.name || '').includes(C.name || '###')); const ds = hb.map(b => Math.min(...[b.min, b.max].flatMap(p => [new THREE.Vector3(p.x, 0, p.z).dot(N), new THREE.Vector3(b.min.x, 0, b.max.z).dot(N), new THREE.Vector3(b.max.x, 0, b.min.z).dot(N)]))); return ds.length ? Math.min(...ds) : null; })();
const toW = p => [100 * (p.clone().sub(O).dot(Tn)), 100 * p.y, 100 * (p.dot(N) - (wallD ?? O.dot(N)))];
const head = { course: R.course, wallD, dim: { thigh: DIM.thigh, shin: DIM.shin, upper: DIM.upperArm, fore: DIM.foreArm, hipY: DIM.hipY, ankleY: DIM.ankleY }, sw: E.SW || '', use: E.USE === '1' }; out.write(JSON.stringify({ head }) + '\n');
const sample = (S, t, extra = {}) => { const K = S.climb, B = S.rig.bones, wp = n => B[n].getWorldPosition(new THREE.Vector3());
  const J = {}; for (const [s, Sx] of [['l', 'L'], ['r', 'R']]) { J[s + 'sh'] = toW(wp(`upperArm.${Sx}`)); J[s + 'el'] = toW(wp(`foreArm.${Sx}`)); J[s + 'wr'] = toW(wp(`hand.${Sx}`)); J[s + 'hip'] = toW(wp(`upLeg.${Sx}`)); J[s + 'kn'] = toW(wp(`leg.${Sx}`)); J[s + 'an'] = toW(wp(`foot.${Sx}`)); }
  J.head = toW(wp('head')); J.hips = toW(wp('hips')); J.chest = toW(wp('chest'));
  const con = {}, hold = {}; K.hands.forEach((h, i) => { const k = i ? 'rh' : 'lh'; if (h.st === 'hold') { con[k] = h.edge ? h.edge.box.name : '?'; hold[k] = toW(h.goal || wp(`hand.${i ? 'R' : 'L'}`)); } else if (h.st === 'reach') con[k] = '~'; });
  K.feet.forEach((f, i) => { const k = i ? 'rf' : 'lf'; if (f.st === 'plant') { con[k] = f.box ? (f.box.kind === 'floor' ? '0' : f.box.name) : '?'; if (f.p) hold[k] = toW(f.p); } else if (f.st === 'move') con[k] = '~'; });
  out.write(JSON.stringify({ t, J, con, hold, wout: K.wout || 0, use: K.use ? 1 : 0, ...extra }) + '\n'); };
if (E.RISE) { // W를 RISE걸음 누른 뒤의 자세: 두 손이 잡고 발이 홀드를 디딘 채 가만히 있는 때마다(GAP걸음 넘게 떨어진) 처음부터 다시 틀어 그 상태를 만들고 W만 누른다
  const steady = () => K.on && K.hands.every(h => h.st === 'hold') && K.feet.some(f => f.st === 'plant' && f.box && f.box.kind !== 'floor') && !K.feet.some(f => f.st === 'move' || (f.st === 'plant' && f.box && f.box.kind === 'floor'));
  const Ts = []; let last = -1e9; for (let t = 0; t < I.length; t++) { sim.step(I[t]); if (steady() && t - last >= +(E.GAP || 150)) { Ts.push(t + 1); last = t; } }
  let n = 0, kept = 0, rise = []; for (const T0 of Ts) { const s2 = makeSim(buildCharacter(), world, CLIPS); s2.reset({ pos: R.startPos, yaw: R.startYaw }); Object.assign(s2.opt, sim.opt); for (let t = 0; t < T0; t++) s2.step(I[t]);
    const c0 = [...s2.climb.hands.map(h => h.st === 'hold'), ...s2.climb.feet.map(f => f.st === 'plant')].join(), y0 = s2.body.pos.y; let why = '';
    for (let k = 0; k < +E.RISE; k++) { s2.step({ mx: 0, mz: 0, cxSign: 1, cy: 1, cmd: [] }); why = s2.climb.upWhy || why; }
    for (let k = 0; k < 24; k++) s2.step({ mx: 0, mz: 0, cxSign: 1, cmd: [] });
    const c1 = [...s2.climb.hands.map(h => h.st === 'hold'), ...s2.climb.feet.map(f => f.st === 'plant')].join(); if (c0 === c1) kept++; rise.push(s2.body.pos.y - y0);
    if (s2.climb.on) { sample(s2, T0, { rise: s2.body.pos.y - y0, same: c0 === c1, upWhy: why, upInfo: s2.climb.upInfo ? (s2.climb.upInfo.kind || s2.climb.upInfo) : null }); n++; } }
  rise.sort((a, b) => a - b); console.log(`${R.course}: 가만히 있는 상태 ${Ts.length} · W ${(+E.RISE / 120).toFixed(1)}초 뒤 벽에 남은 표본 ${n} · 손발이 그대로 ${kept} · 오른 높이(m) 가운데 ${rise[rise.length >> 1].toFixed(2)} · 가장 큰 ${rise[rise.length - 1].toFixed(2)}`); await new Promise(r => out.end(r)); process.exit(0); }
let n = 0;
for (let t = 0; t < I.length; t++) { sim.step(I[t]); if (!K.on || t % EV) continue;
  const J = {}; for (const [s, S] of [['l', 'L'], ['r', 'R']]) { J[s + 'sh'] = toW(wp(`upperArm.${S}`)); J[s + 'el'] = toW(wp(`foreArm.${S}`)); J[s + 'wr'] = toW(wp(`hand.${S}`)); J[s + 'hip'] = toW(wp(`upLeg.${S}`)); J[s + 'kn'] = toW(wp(`leg.${S}`)); J[s + 'an'] = toW(wp(`foot.${S}`)); }
  J.head = toW(wp('head')); J.hips = toW(wp('hips')); J.chest = toW(wp('chest'));
  const con = {}, hold = {}; K.hands.forEach((h, i) => { const k = i ? 'rh' : 'lh'; if (h.st === 'hold') { con[k] = h.edge ? h.edge.box.name : '?'; hold[k] = toW(h.goal || wp(`hand.${i ? 'R' : 'L'}`)); } else if (h.st === 'reach') con[k] = '~'; });
  K.feet.forEach((f, i) => { const k = i ? 'rf' : 'lf'; if (f.st === 'plant') { con[k] = f.box ? (f.box.kind === 'floor' ? '0' : f.box.name) : '?'; if (f.p) hold[k] = toW(f.p); } else if (f.st === 'move') con[k] = '~'; });
  out.write(JSON.stringify({ t, J, con, hold, wout: K.wout || 0, use: K.use ? 1 : 0 }) + '\n'); n++; }
out.end(); console.log(`${R.course}: 벽에 붙은 표본 ${n} · 끝 ${K.on ? '벽' : '바닥'} · 벽면 d ${wallD}`);
