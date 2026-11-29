// 몸 쓰기 보조의 켬·끔을 **오르는 중간의 상태**(발이 홀드를 디딘 채)에서 실제 명령으로 맞댄다(p3d-0.16.1). 스크립트 입력(사람 손 아님).
// body_use.mjs의 상태는 시작 홀드 근처(발이 바닥)뿐이었다 — 사용자 녹화(2026-11-29)의 "몸 쓰기가 나서자 디디고 있던 다른 발이 떨어짐"이 그 시험에는 들어 있지 않았다.
// 상태 = gym_bot이 남긴 입력(REC)을 처음부터 다시 틀어, 두 손이 붙고 발 하나 이상이 홀드를 디디고 몸이 거의 멈춘 때(검문 자리)들. 표본 = 그 자리에서 지금 판정이 거부하는 발 목표(거리 25cm 넘게 모자란 것은 뺀다) × 두 발.
// 결과: 닿음, 명령 전에 붙어 있던 다른 손·발을 잃음(이름·까닭), 떨어짐, 몸이 저절로 오른 높이(명령 뒤 2.5초 동안의 최댓값 — 사용자 녹화 1의 "발을 디디자 몸이 튀어 오름")
// 사용: [MODE=clip] REC=입력.json [MAXCP=8] [OUT=파일.jsonl] [SW=…(켬 쪽에 더할 스위치는 환경으로: SOFTGRIP=1 등)] node test/body_use_mid.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter } = await imp('rig.js'), { makeGym } = await imp('world.js'), { makeSim } = await imp('sim.js'), { probeFoot } = await imp('climb.js'), THREE = await import('three');
const E = process.env, CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter(), world = makeGym();
const R = JSON.parse(fs.readFileSync(E.REC, 'utf8')), I = R.inputs, MAXCP = +(E.MAXCP || 8);
console.log(provLine(prov()), `· 코스 ${R.course} · 입력 ${I.length}걸음 · 스크립트 입력(사람 손 아님)`);
const mk = () => { const sim = makeSim(rig, world, CLIPS); sim.reset({ pos: R.startPos, yaw: R.startYaw }); Object.assign(sim.opt, { wallRest: false, footAssist: true, grabAssist: true, poseAssist: true, posture: 'fb', easy: !!R.easy, press: true, autoBody: true, keepHold: false, linkPose: true, planReach: true, autoGuard: true, bodyUse: false }); return sim; };
const quiet = K => K.on && K.hands.every(h => h.st === 'hold') && K.feet.some(f => f.st === 'plant' && f.box && f.box.kind !== 'floor') && K.feet.every(f => f.st !== 'move');
// 검문 자리 찾기(한 번 다시 틀며)
const cps = []; { const sim = mk(), K = sim.climb; let last = -999; for (let t = 0; t < I.length; t++) { sim.step(I[t]); if (t - last >= 300 && quiet(K) && sim.body.vel.length() < 0.12 && !(I[t].cmd || []).length && !I[t].cy && !I[t].cx) { cps.push(t + 1); last = t; } } }
const pick = cps.length > MAXCP ? Array.from({ length: MAXCP }, (_, k) => cps[Math.round(k * (cps.length - 1) / (MAXCP - 1))]) : cps;
console.log(`검문 자리 ${cps.length}곳 가운데 ${pick.length}곳: ${pick.map(t => (t / 120).toFixed(1) + '초').join(' ')}`);
const key = K => [...K.hands.map(h => (h.st === 'hold' && h.edge ? h.edge.box.name : '-')), ...K.feet.map(f => (f.st === 'plant' && f.box ? f.box.name : '-'))];
const at = (T, use) => { const sim = mk(); for (let t = 0; t < T; t++) sim.step(I[t]); sim.opt.bodyUse = use; sim.opt.footAssist = false; if (use && !globalThis.__optLine) console.log(globalThis.__optLine = provOptLine(sim)); return sim; };
function run(T, i, b, use) { const sim = at(T, use), K = sim.climb, p = b.min.clone().add(b.max).multiplyScalar(0.5).setY(b.max.y), k0 = key(K), n0 = K.log.length, y0 = sim.body.pos.y; let ymax = y0;
  const step = (k, cmd = []) => { for (let j = 0; j < k; j++) { sim.step({ mx: 0, mz: 0, cxSign: 1, look: p.toArray(), cmd: j ? [] : cmd }); ymax = Math.max(ymax, sim.body.pos.y); } };
  step(24); step(1, [{ type: 'foot', i, p: p.toArray() }]); step(300);
  const F = K.feet[i], got = F.st === 'plant' && F.box === b, k1 = key(K), me = 2 + i, lostL = k0.map((v, j) => (j !== me && v !== '-' && k1[j] !== v ? ['왼손', '오른손', '왼발', '오른발'][j] + ':' + v : null)).filter(Boolean), ev = K.log.slice(n0);
  return { got, lostL, lost: lostL.filter(x => !/:바닥$/.test(x)).length, fell: !K.on, rise: +(ymax - y0).toFixed(3), why: (ev.filter(e => e.type === 'reject' && e.limb === 'foot').pop() || {}).why || '', used: (ev.find(e => e.type === 'use') || {}).why || '', lw: ev.filter(e => (e.type === 'lift' || e.type === 'slip') && !(e.limb === 'foot' && e.i === i)).map(e => `${e.name || ''} ${e.why || ''}`) }; }
const rows = [];
for (const T of pick) { const S0 = at(T, false), K = S0.climb, hip = S0.body.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), chestY = S0.body.pos.y + 1.3;
  const cand = world.boxes.filter(b => !b.stair && !b.hidden && b.kind !== 'floor' && b.kind !== 'wall' && b.max.y - b.min.y < 0.3 && b.max.y < chestY && b.min.clone().add(b.max).multiplyScalar(0.5).setY(b.max.y).distanceTo(hip) < 1.05);
  for (const b of cand) for (const i of [0, 1]) { const F = K.feet[i]; if (F.st === 'plant' && F.box === b) continue; const pr = probeFoot(S0, i, b.min.clone().add(b.max).multiplyScalar(0.5).setY(b.max.y));
    if (pr.ok || /아님$/.test(pr.why || '') || (pr.short || 0) > 0.25) continue;
    rows.push({ course: R.course, T, i, box: b.name, st: key(K), probe: pr.why, off: run(T, i, b, false), on: run(T, i, b, true) }); } }
if (E.OUT) fs.writeFileSync(E.OUT, rows.map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
const n = f => rows.filter(f).length;
console.log(`표본(지금 판정이 거부하는 발) ${rows.length} · 닿음: 끔 ${n(r => r.off.got)} → 켬 ${n(r => r.on.got)}(얻음 ${n(r => !r.off.got && r.on.got)} · 잃음 ${n(r => r.off.got && !r.on.got)})`);
console.log(`  다른 손·발(바닥 빼고)을 잃은 표본: 끔 ${n(r => r.off.lost)} → 켬 ${n(r => r.on.lost)}(새로 생김 ${n(r => !r.off.lost && r.on.lost)}) · 떨어짐: 끔 ${n(r => r.off.fell)} → 켬 ${n(r => r.on.fell)}`);
const us = rows.filter(r => r.on.used); console.log(`  몸 쓰기가 나선 표본 ${us.length}: 닿음 ${us.filter(r => r.on.got).length} · 다른 손·발을 잃음 ${us.filter(r => r.on.lost).length}(닿지도 못하고 잃기만 ${us.filter(r => r.on.lost && !r.on.got).length}) · 떨어짐 ${us.filter(r => r.on.fell).length}`);
console.log(`  몸이 저절로 15cm 넘게 오른 표본: 끔 ${n(r => r.off.rise > 0.15)} → 켬 ${n(r => r.on.rise > 0.15)} · 켬의 가장 큰 값 ${Math.max(0, ...rows.map(r => r.on.rise)).toFixed(2)}m`);
for (const r of rows.filter(r => (!r.off.lost && r.on.lost) || r.on.rise > 0.15).slice(0, 12)) console.log(`    ${(r.T / 120).toFixed(1)}초 ${r.i ? '오른발' : '왼발'} → ${r.box} | 끔: ${r.off.got ? '디딤' : r.off.why} | 켬: ${r.on.got ? '디딤' : r.on.why || '-'} · ${r.on.used} · 잃음 ${r.on.lostL.join(',') || '-'} [${r.on.lw.join(' / ')}] · 오름 ${r.on.rise}m`);
