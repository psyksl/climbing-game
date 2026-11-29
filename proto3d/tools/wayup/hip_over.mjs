// 한 발로 설 때 골반이 그 발에서 옆으로 얼마나 벗어나 있나(스크립트 입력 — 사람 손 아님): 봇 입력(REC)을 다시 틀어, 손이 붙고 **발 하나만** 홀드를 디딘 채 멈춘 상태마다 발 보조를 끄고 1.5초 가만히 → 골반 가운데와 디딘 발목의 옆 거리(키 183cm에 대한 %), 풀이의 골반 옆 값. SRC=… REC=… [OPT=json] [SW=…] [OUT=…]
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const E = process.env, ROOT = E.SRC, imp = f => import(pathToFileURL(path.join(ROOT, 'src', f)).href);
for (const k of (E.SW || '').split(',').filter(Boolean)) globalThis[k.split('=')[0]] = k.includes('=') ? +k.split('=')[1] : 1;
const { buildCharacter } = await imp('rig.js'), { makeGym } = await imp('world.js'), { makeSim } = await imp('sim.js'), THREE = await import(pathToFileURL(path.join(ROOT, 'node_modules/three/build/three.module.js')).href);
const CLIPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets_local/clips.json'), 'utf8')), world = makeGym(), R = JSON.parse(fs.readFileSync(E.REC, 'utf8')), I = R.inputs, OPT = E.OPT ? JSON.parse(E.OPT) : {};
const C = world.courses.find(c => c.id === R.course), N = new THREE.Vector3(...C.frame.n), Tn = new THREE.Vector3(0, 1, 0).cross(N).normalize();
const mk = () => { const sim = makeSim(buildCharacter(), world, CLIPS); sim.reset({ pos: R.startPos, yaw: R.startYaw }); Object.assign(sim.opt, { wallRest: false, footAssist: true, grabAssist: true, poseAssist: true, posture: 'fb', easy: !!R.easy, press: true, autoBody: true, keepHold: false, linkPose: true, planReach: true, autoGuard: true, bodyUse: false }); return sim; };
const one = K => K.on && K.hands.some(h => h.st === 'hold') && !K.hands.some(h => h.st === 'reach') && K.feet.filter(f => f.st === 'plant' && f.box && f.box.kind !== 'floor').length === 1 && K.feet.filter(f => f.st === 'free').length === 1;
const Ts = []; { const sim = mk(), K = sim.climb; let last = -1e9; for (let t = 0; t < I.length; t++) { sim.step(I[t]); if (one(K) && sim.body.vel.length() < 0.15 && !I[t].cy && !I[t].cx && t - last >= +(E.GAP || 120)) { Ts.push(t + 1); last = t; } } }
const rows = [];
for (const T of Ts) { const sim = mk(), K = sim.climb; for (let t = 0; t < T; t++) sim.step(I[t]); sim.opt.footAssist = false; Object.assign(sim.opt, OPT); const k0 = K.feet.map(f => f.st).join() + K.hands.map(h => h.st).join(); for (let k = 0; k < 180; k++) sim.step({ mx: 0, mz: 0, cxSign: 1, cmd: [] });
  if (!K.on || K.feet.map(f => f.st).join() + K.hands.map(h => h.st).join() !== k0) { rows.push({ T, changed: true }); continue; }
  const F = K.feet.find(f => f.st === 'plant'), B = sim.rig.bones, w = n => B[n].getWorldPosition(new THREE.Vector3()), hip = w('hips'), an = w(`foot.${F.i ? 'R' : 'L'}`), sx = F.i ? -1 : 1;
  rows.push({ T, foot: F.i, off: 100 * (hip.clone().sub(an).dot(Tn)) / 1.83, com: 100 * (sim.body.pos.clone().sub(an).dot(Tn)) / 1.83, px: K.fb ? K.fb.x[0] * 100 : null, load: F.load || 0, nh: K.hands.filter(h => h.st === 'hold').length }); }
if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify(rows));
const ok = rows.filter(r => !r.changed), pc = (a, q) => { a = a.slice().sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))] : NaN; }, f3 = a => [0.25, 0.5, 0.75].map(q => pc(a, q).toFixed(0)).join(' / ');
console.log(`${R.course}${E.OPT ? ' ' + E.OPT : ''}: 한 발 상태 ${rows.length}(가만히 두는 동안 접촉이 바뀐 것 ${rows.length - ok.length}) · 골반–디딘 발의 옆 거리(키의 %, 절댓값) ${f3(ok.map(r => Math.abs(r.off)))} · 몸의 자리–디딘 발 ${f3(ok.map(r => Math.abs(r.com)))} · 풀이의 골반 옆 값(cm, 절댓값) ${f3(ok.map(r => Math.abs(r.px)))} · 발 하중 ${f3(ok.map(r => 100 * r.load))}%`);
