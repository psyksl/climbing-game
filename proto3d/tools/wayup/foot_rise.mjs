// 직접 보낸 발을 얼마나 높이 올릴 수 있나(스크립트 입력 — 사람 손 아님): 봇 입력(REC)을 다시 틀어, 두 손이 붙고 발이 홀드를 디딘 채 멈춘 상태마다 발 보조를 끄고, 다리 길이 안의 발판들로 발을 직접 보낸다(실제 명령).
//   올리는 높이 = 목표 발판의 윗면 − 다른 발이 디딘 자리의 높이(다른 발이 홀드를 디디고 있을 때만). 키(183cm)에 대한 %로 나눠 디딤/거부를 센다. 사람(실제 등반 영상, 추정 아님 — 주석): 가운데값 21% · 75번째 29% · 90번째 37%
// SRC=… REC=… [OPT=json] [SW=…] [MAXCP=5] [PER=8] [OUT=…]
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const E = process.env, ROOT = E.SRC, imp = f => import(pathToFileURL(path.join(ROOT, 'src', f)).href);
for (const k of (E.SW || '').split(',').filter(Boolean)) globalThis[k.split('=')[0]] = k.includes('=') ? +k.split('=')[1] : 1;
const { buildCharacter } = await imp('rig.js'), { makeGym } = await imp('world.js'), { makeSim } = await imp('sim.js'), THREE = await import(pathToFileURL(path.join(ROOT, 'node_modules/three/build/three.module.js')).href);
const CLIPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets_local/clips.json'), 'utf8')), rig = buildCharacter(), world = makeGym(), R = JSON.parse(fs.readFileSync(E.REC, 'utf8')), I = R.inputs, OPT = E.OPT ? JSON.parse(E.OPT) : {}, MAXCP = +(E.MAXCP || 5), PER = +(E.PER || 8), Hh = 1.83;
const mk = () => { const sim = makeSim(rig, world, CLIPS); sim.reset({ pos: R.startPos, yaw: R.startYaw }); Object.assign(sim.opt, { wallRest: false, footAssist: true, grabAssist: true, poseAssist: true, posture: 'fb', easy: !!R.easy, press: true, autoBody: true, keepHold: false, linkPose: true, planReach: true, autoGuard: true, bodyUse: false }); return sim; };
const quiet = K => K.on && K.hands.every(h => h.st === 'hold') && K.feet.some(f => f.st === 'plant' && f.box && f.box.kind !== 'floor') && K.feet.every(f => f.st !== 'move');
const cps = []; { const sim = mk(), K = sim.climb; let last = -999; for (let t = 0; t < I.length; t++) { sim.step(I[t]); if (t - last >= 300 && quiet(K) && sim.body.vel.length() < 0.12 && !(I[t].cmd || []).length && !I[t].cy && !I[t].cx) { cps.push(t + 1); last = t; } } }
const pick = cps.length > MAXCP ? Array.from({ length: MAXCP }, (_, k) => cps[Math.round(k * (cps.length - 1) / (MAXCP - 1))]) : cps;
const topPt = b => b.min.clone().add(b.max).multiplyScalar(0.5).setY(b.max.y), key = K => [...K.hands.map(h => (h.st === 'hold' && h.edge ? h.edge.box.name : '-')), ...K.feet.map(f => (f.st === 'plant' && f.box ? f.box.name : '-'))];
const at = T => { const sim = mk(); for (let t = 0; t < T; t++) sim.step(I[t]); sim.opt.footAssist = false; Object.assign(sim.opt, OPT); for (let k = 0; k < 120; k++) sim.step({ mx: 0, mz: 0, cxSign: 1, cmd: [] }); return sim; };
const rows = [];
for (const T of pick) { const S0 = at(T), K0 = S0.climb; if (!K0.on) continue; const hipY = S0.body.pos.y + 0.93, hip = S0.body.pos.clone().setY(hipY), handLow = Math.min(...K0.hands.filter(h => h.st === 'hold').map(h => h.goal.y));
  for (const i of [0, 1]) { const O = K0.feet[1 - i]; if (!(O.st === 'plant' && O.box && O.box.kind !== 'floor')) continue; const oy = O.p ? O.p.y : O.box.max.y;
    let cand = world.boxes.filter(b => !b.stair && !b.hidden && b.kind !== 'floor' && b.kind !== 'wall' && b.max.y - b.min.y < 0.3 && b !== O.box && !(K0.feet[i].st === 'plant' && K0.feet[i].box === b) && !K0.hands.some(h => h.edge && h.edge.box === b) && b.max.y < handLow - 0.05 && topPt(b).distanceTo(hip) < 0.95 && b.max.y - oy > 0.05 * Hh && b.max.y - oy < 0.48 * Hh).map(b => ({ b, rise: (b.max.y - oy) / Hh }));
    cand.sort((a, c) => a.rise - c.rise); if (cand.length > PER) cand = Array.from({ length: PER }, (_, k) => cand[Math.round(k * (cand.length - 1) / (PER - 1))]);
    for (const { b, rise } of cand) { const sim = at(T), K = sim.climb, p = topPt(b), k0 = key(K), n0 = K.log.length; const idle = (k, cmd = []) => { for (let j = 0; j < k; j++) sim.step({ mx: 0, mz: 0, cxSign: 1, look: p.toArray(), cmd: j ? [] : cmd }); };
      idle(24); idle(1, [{ type: 'foot', i, p: p.toArray() }]); idle(360); const F = K.feet[i], got = F.st === 'plant' && F.box === b, k1 = key(K), ev = K.log.slice(n0);
      rows.push({ T, i, box: b.name, rise, side: Math.abs(p.clone().sub(hip).setY(0).length()) / Hh, got, fell: !K.on, lost: k0.map((v, j) => (j !== 2 + i && v !== '-' && k1[j] !== v ? j : null)).filter(x => x !== null).length, why: (ev.filter(e => e.type === 'reject' && e.limb === 'foot').pop() || {}).why || '', used: !!ev.find(e => e.type === 'use') }); } } }
if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify(rows));
const B = [[5, 15], [15, 25], [25, 35], [35, 48]];
console.log(`${R.course}${E.OPT ? ' ' + E.OPT : ''}: 표본 ${rows.length} · ` + B.map(([a, c]) => { const L = rows.filter(r => r.rise * 100 >= a && r.rise * 100 < c); return `${a}~${c}%: ${L.filter(r => r.got).length}/${L.length}`; }).join(' · ') + ` · 떨어짐 ${rows.filter(r => r.fell).length} · 다른 손발 잃음 ${rows.filter(r => r.lost).length}`);
