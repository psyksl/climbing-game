// 몸 쓰기 보조의 켬·끔을 **같은 표본끼리** 실제 명령으로 맞댄다(p3d-0.16.0). 스크립트 입력(사람 손 아님). 표본 = body_try와 같다(상태 × 둘레의 모든 홀드·윗면 × 두 손·두 발).
// 결과: 닿음(그 홀드를 잡음·디딤)과 "다른 손발을 잃음"(명령 전에 붙어 있던 접촉이 2.5초 뒤 없어짐)을 끔·켬으로 적는다. 끔에서 되던 것이 켬에서 안 되는 것이 0인가를 본다.
// 사용: [MODE=clip] [DEPTH=3] [COURSES=..] [LIMB=foot|hand] [OUT=파일.jsonl] node test/body_use.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter } = await imp('rig.js'), { makeGym } = await imp('world.js'), { makeSim } = await imp('sim.js'), THREE = await import('three');
const E = process.env, CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter();
const world = makeGym(), DEPTH = +(E.DEPTH || 3), R = +(E.R || 1.15), LIMBS = (E.LIMB || 'foot,hand').split(',');
// PICK=1 = 손 명령을 손 조작 2의 "붙은 손을 떼어 보낸 명령"(c.pick)으로 넣는다 — 사용자가 쓰는 조작(쉬운 조작 켬 EASY=1과 함께)
const PICK = E.PICK === '1';
console.log(provLine(prov()), `· 깊이 ${DEPTH} · 둘레 ${R}m · 손 명령 ${PICK ? '손 조작 2의 떼어 보내기(pick)' : '눌러 보내기'} · 쉬운 조작 ${E.EASY === '1' ? '켬' : '끔'} · 스크립트 입력(사람 손 아님)`);
const IDS = (E.COURSES || world.courses.map(c => c.id).join(',')).split(',');
const front = (b, n) => { const c = b.min.clone().add(b.max).multiplyScalar(0.5), half = Math.abs(n.x) * (b.max.x - b.min.x) / 2 + Math.abs(n.z) * (b.max.z - b.min.z) / 2; return c.addScaledVector(n, half).setY(b.max.y); };
function state(C, d, use) { const sim = makeSim(rig, world, CLIPS), n = new THREE.Vector3(...C.frame.n), holds = world.boxes.filter(b => b.course === C.id && b.role !== 'foot').sort((a, b) => a.seq - b.seq);
  sim.reset({ pos: C.startPos, yaw: C.startYaw }); Object.assign(sim.opt, { posture: 'fb', grabAssist: true, poseAssist: true, easy: E.EASY === '1', press: true, footAssist: true, wallRest: false, linkPose: true, planReach: true, autoGuard: true, bodyUse: false });
  let look = null; const step = (k, cmd = []) => { for (let i = 0; i < k; i++) sim.step({ mx: 0, mz: 0, cxSign: 1, ...(look ? { look } : {}), cmd: i ? [] : cmd }); };
  step(12); for (let j = 0; j < 2 + d; j++) { if (j >= holds.length) return null; const p = front(holds[j], n), i = j % 2; look = p.toArray(); if (j >= 2) step(30); step(j < 2 ? 90 : 150, [{ type: 'hand', i, p: p.toArray() }]); const h = sim.climb.hands[i]; if (!(h.st === 'hold' && h.edge && h.edge.box === holds[j])) return null; }
  step(60); sim.opt.bodyUse = use; sim.opt.footAssist = false; if (use && !globalThis.__optLine) console.log(globalThis.__optLine = provOptLine(sim)); return { sim, n, step, setLook: p => { look = p; } }; }
const key = K => [...K.hands.map(h => (h.st === 'hold' && h.edge ? h.edge.box.name : '-')), ...K.feet.map(f => (f.st === 'plant' && f.box ? f.box.name : '-'))];
function run(C, d, limb, i, b, use) { const S = state(C, d, use), sim = S.sim, K = sim.climb, p = limb === 'hand' ? front(b, S.n) : b.min.clone().add(b.max).multiplyScalar(0.5).setY(b.max.y), k0 = key(K), n0 = K.log.length; let ms = 0;
  S.setLook(p.toArray()); S.step(24); const t0 = performance.now(); S.step(1, [{ type: limb, i, p: p.toArray(), ...(PICK && limb === 'hand' ? { pick: true } : {}) }]); ms = performance.now() - t0; S.step(300);
  const L = limb === 'hand' ? K.hands[i] : K.feet[i], got = limb === 'hand' ? (L.st === 'hold' && L.edge && L.edge.box === b) : (L.st === 'plant' && L.box === b), k1 = key(K), me = limb === 'hand' ? i : 2 + i;
  const lostL = k0.map((v, j) => (j !== me && v !== '-' && k1[j] !== v ? ['왼손', '오른손', '왼발', '오른발'][j] + ':' + v : null)).filter(Boolean), lost = lostL.filter(x => !/:바닥$/.test(x)).length, lostFloor = lostL.length - lost, ev = K.log.slice(n0), why = (ev.filter(e => e.type === 'reject' && e.limb === limb).pop() || {}).why || '', usedE = ev.find(e => e.type === 'use');
  const lw = ev.filter(e => (e.type === 'lift' || e.type === 'slip' || (e.type === 'release' && !/옮기려고/.test(e.why || ''))) && !(e.limb === limb && e.i === i)).map(e => `${e.name || ''} ${e.why || ''}`);
  const hintE = ev.find(e => e.type === 'hint');
  // self0·self1 = 보낸 그 손·발이 명령 전·2.5초 뒤에 붙어 있던 자리('-' = 빈손·뜬 발). 손 조작 2는 "닿지 않으면 손을 떼지 않는다"가 약속이라, 못 닿았을 때 제자리에 남았는지(stay)를 따로 센다
  return { got, lost, lostFloor, lostL, lw, why, used: usedE ? usedE.why : '', hint: hintE ? hintE.why : '', ms, fell: !K.on, self0: k0[me], self1: k1[me], stay: k1[me] === k0[me], whys: ev.filter(e => (e.type === 'reject' || e.type === 'arm' || e.type === 'slip' || e.type === 'release' || e.type === 'guard') && e.limb === limb && e.i === i).map(e => `${e.type} ${e.why || ''}`).slice(0, 6) }; }
const rows = [];
for (const id of IDS) { const C = world.courses.find(c => c.id === id); if (!C) continue;
  for (let d = +(E.D0 || 0); d <= DEPTH; d++) { const S0 = state(C, d, false); if (!S0) break; const K = S0.sim.climb, b0 = S0.sim.body.pos, chest = b0.clone().add(new THREE.Vector3(0, 1.3, 0)), hip = b0.clone().add(new THREE.Vector3(0, 0.9, 0));
    const cand = world.boxes.filter(b => !b.stair && !b.hidden && b.kind !== 'floor' && b.kind !== 'wall' && b.max.y - b.min.y < 0.3), list = [];
    if (LIMBS.includes('hand')) for (const b of cand.filter(b => front(b, S0.n).distanceTo(chest) < R)) for (const i of [0, 1]) list.push(['hand', i, b]);
    if (LIMBS.includes('foot')) for (const b of cand.filter(b => front(b, S0.n).distanceTo(hip) < 1.05 && b.max.y < chest.y)) for (const i of [0, 1]) list.push(['foot', i, b]);
    for (const [limb, i, b] of list) { const L = limb === 'hand' ? K.hands[i] : K.feet[i]; if (limb === 'hand' ? (L.st === 'hold' && L.edge && L.edge.box === b) : (L.st === 'plant' && L.box === b)) continue;
      const a = run(C, d, limb, i, b, false), u = run(C, d, limb, i, b, true); rows.push({ course: id, d, limb, i, box: b.name, off: a, on: u }); } } }
if (E.OUT) fs.writeFileSync(E.OUT, rows.map(r => JSON.stringify(r)).join('\n') + '\n');
for (const limb of LIMBS) { const rs = rows.filter(r => r.limb === limb); if (!rs.length) continue; const nm = limb === 'hand' ? '손' : '발';
  console.log(`\n[${nm}] 표본 ${rs.length} · 닿음: 끔 ${rs.filter(r => r.off.got).length} → 켬 ${rs.filter(r => r.on.got).length} · 같은 표본끼리: 얻음 ${rs.filter(r => !r.off.got && r.on.got).length} · 잃음 ${rs.filter(r => r.off.got && !r.on.got).length}`);
  console.log(`  다른 손발을 잃은 표본: 끔 ${rs.filter(r => r.off.lost).length} → 켬 ${rs.filter(r => r.on.lost).length}(새로 생김 ${rs.filter(r => !r.off.lost && r.on.lost).length} · 없어짐 ${rs.filter(r => r.off.lost && !r.on.lost).length}) · 떨어짐: 끔 ${rs.filter(r => r.off.fell).length} → 켬 ${rs.filter(r => r.on.fell).length}`);
  console.log('  (바닥을 디딘 발이 떨어진 것은 따로: 끔 ' + rs.filter(r => r.off.lostFloor).length + ' → 켬 ' + rs.filter(r => r.on.lostFloor).length + ') · 새로 잃은 것: ' + (rs.filter(r => !r.off.lost && r.on.lost).map(r => `${r.course}${r.d} ${r.i ? '오' : '왼'} ${r.box} → ${r.on.lostL.join(',')} [${r.on.lw.join(' / ')}]`).join(' · ') || '없음'));
  const us = rs.filter(r => r.on.used); console.log(`  몸 쓰기가 나선 표본 ${us.length}: 닿음 ${us.filter(r => r.on.got).length} · 못 닿음 ${us.filter(r => !r.on.got).length}(까닭: ${Object.entries(us.filter(r => !r.on.got).reduce((o, r) => { o[r.on.why || '-'] = (o[r.on.why || '-'] || 0) + 1; return o; }, {})).map(([k, v]) => `${k} ${v}`).join(' · ') || '-'}) · 다른 손발 잃음 ${us.filter(r => r.on.lost).length}`);
  { const nh = rs.filter(r => !r.on.got), hs = nh.filter(r => r.on.hint), hb = {}; for (const r of hs) hb[r.on.hint] = (hb[r.on.hint] || 0) + 1; console.log(`  켬에서 못 닿은 ${nh.length} 가운데 "몸을 옮기면 닿을 수 있어요" 알림이 뜬 것 ${hs.length}: ` + Object.entries(hb).map(([k, v]) => `${k} ${v}`).join(' · ')); }
  const by = {}; for (const r of us) { const k = r.on.used.replace(/[0-9]+(cm|mm|°)/g, '').replace(/\(.*\)/, '').trim(); (by[k] = by[k] || [0, 0])[r.on.got ? 0 : 1]++; } console.log('  쓴 몸 쓰기(닿음/못 닿음): ' + Object.entries(by).sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1]).map(([k, v]) => `${k} ${v[0]}/${v[1]}`).join(' · '));
  const ms = rs.map(r => r.on.ms).sort((a, b) => a - b); console.log(`  명령 걸음의 계산 시간(켬): 가운데 ${ms[ms.length >> 1].toFixed(1)}ms · 가장 긴 ${ms[ms.length - 1].toFixed(0)}ms`);
  console.log(`  못 닿았을 때 보낸 ${nm}이 제자리에 남지 않은 표본(빈손·뜬 발이 됨): 끔 ${rs.filter(r => !r.off.got && r.off.self0 !== '-' && !r.off.stay).length} → 켬 ${rs.filter(r => !r.on.got && r.on.self0 !== '-' && !r.on.stay).length}(몸 쓰기가 나선 것 가운데 ${us.filter(r => !r.on.got && r.on.self0 !== '-' && !r.on.stay).length})`);
  console.log('  잃은 것: ' + (rs.filter(r => r.off.got && !r.on.got).map(r => `${r.course}${r.d} ${r.i ? '오' : '왼'} ${r.box}(${r.on.why})`).join(' · ') || '없음')); }
