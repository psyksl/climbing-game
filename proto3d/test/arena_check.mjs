// 능선 컵(p3d-0.17.26) 돌린 홀드의 접촉 기하 검사 — 계산만(몸 없음). 사용: node test/arena_check.mjs
//   ① 손 모서리가 돌린 상자의 앞 윗모서리 위에 있고 방향이 u와 나란한가 ② 상자 가운데는 안 · 감싸는 상자의 모서리 쪽(돌린 상자 밖)은 밖으로 보는가
//   ③ 발 윗면 점이 돌린 윗면 위인가 ④ 반직선이 돌린 앞면에 닿는 비율 ⑤ 홀드끼리·볼륨과 겹침(GPT 검증의 7,381쌍과 같은 뜻 — 돌린 꼭짓점이 다른 상자 안에 든 깊이)
import { prov, provLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
console.log(provLine(prov()));
const THREE = await import('three'), { makeGymData, rayHit } = await imp('world.js'), { gripEdges, resolveFoot } = await imp('climb.js'), A = await imp('arena.js');
const D = JSON.parse(fs.readFileSync(path.join(HERE, '../docs/벽_능선컵_GPT_p3d-0.17.26.json'), 'utf8')), W = makeGymData(D), V = (x, y, z) => new THREE.Vector3(x, y, z);
const rot = W.boxes.filter(b => b.arenaRotation), pad = W.boxes.filter(b => b.arenaPad !== undefined), fo = W.boxes.filter(b => b.arenaFootOnly);
console.log(`상자 ${W.boxes.length} · 돌린 것 ${rot.length} · 손 테두리 줄인 것 ${pad.length} · 손 모서리 없는 발판 ${fo.length} · 코스 ${W.courses.length}`);
let fail = 0; const ok = (c, s) => { if (!c) { fail++; console.log('FAIL ' + s); } };
const E = gripEdges(W); let e1 = 0, e1max = 0, par = 0;
for (const b of rot) { const es = E.filter(e => e.box === b); if (!es.length) continue; e1++; const f = b.arenaRotation;
  for (const e of es) { for (const p of [e.a, e.b]) { const l = A.arenaLocal(b, p); e1max = Math.max(e1max, Math.abs(l.y - f.half.y), Math.abs(l.z - f.half.z) * (b.volume ? 0 : 1)); }
    par = Math.max(par, e.b.clone().sub(e.a).normalize().angleTo(f.u) * 180 / Math.PI); ok(Math.abs(e.up.dot(f.v) - 1) < 1e-9, `${b.name} edge.up ≠ v`); } }
console.log(`① 손 모서리 ${e1}개 상자: 돌린 앞 윗모서리에서 벗어남 최대 ${(e1max * 1000).toFixed(3)}mm · u와 어긋난 각 최대 ${par.toFixed(4)}°`); ok(e1max < 1e-6 && par < 1e-3, '① 손 모서리');
let in1 = 0, out1 = 0, outN = 0;
for (const b of rot) { const f = b.arenaRotation; if (A.arenaInside(b, f.origin.clone().addScaledVector(f.v, -0.001))) in1++;
  const c = V(b.max.x, b.max.y, b.max.z); for (const q of [V(b.min.x, b.max.y, b.min.z), V(b.max.x, b.max.y, b.min.z), V(b.min.x, b.max.y, b.max.z), c]) { outN++; if (!A.arenaInside(b, q)) out1++; } }
console.log(`② 원점 아래 1mm가 안: ${in1}/${rot.length} · 감싸는 상자 윗모서리 넷이 밖: ${out1}/${outN}`); ok(in1 === rot.length, '② 안');
const feet = W.courses.flatMap(C => C.footholds).filter(b => b.arenaRotation); let fOk = 0, fMax = 0, fN = 0;
for (const b of feet) { const f = b.arenaRotation; if (f.v.y < 0.66) continue; fN++; const q = f.origin.clone().addScaledVector(f.v, f.half.y + 0.02).addScaledVector(f.normal, f.half.z * 0.9), r = resolveFoot(W, q, Math.atan2(-f.normal.x, -f.normal.z));
  if (r && r.box === b) { fOk++; const l = A.arenaLocal(b, r.p); fMax = Math.max(fMax, Math.abs(l.y - f.half.y)); } }
console.log(`③ 돌린 발판(윗면 48° 안) ${fN}개의 앞쪽 윗면 2cm 위를 겨누면 그 발판 윗면을 고름 ${fOk} · 윗면에서 벗어남 최대 ${(fMax * 1000).toFixed(3)}mm`);
let rN = 0, rMax = 0; for (const b of rot.filter(x => x.kind === 'ledge')) { const f = b.arenaRotation, tgt = f.origin.clone().addScaledVector(f.v, -f.half.y * 0.5).addScaledVector(f.normal, f.half.z), st = tgt.clone().addScaledVector(f.normal, 0.5), k = rayHit(W, st, tgt.clone().addScaledVector(f.normal, -0.1));
  const hit = st.clone().lerp(tgt.clone().addScaledVector(f.normal, -0.1), k); rN++; rMax = Math.max(rMax, Math.abs(A.arenaLocal(b, hit).z - f.half.z)); }
console.log(`④ 앞에서 쏜 반직선 ${rN}개: 돌린 앞면에서 벗어남 최대 ${(rMax * 1000).toFixed(2)}mm(앞에 다른 상자가 있으면 그쪽)`);
const solid = W.boxes.filter(b => (b.kind === 'ledge' || b.kind === 'foothold' || b.volume)), corners = b => { if (!b.arenaRotation) return [0, 1].flatMap(i => [0, 1].flatMap(j => [0, 1].map(k => V(i ? b.max.x : b.min.x, j ? b.max.y : b.min.y, k ? b.max.z : b.min.z)))); const f = b.arenaRotation, h = f.half; return [-1, 1].flatMap(i => [-1, 1].flatMap(j => [-1, 1].map(k => f.origin.clone().addScaledVector(f.u, i * h.x).addScaledVector(f.v, j * h.y).addScaledVector(f.normal, k * h.z)))); };
let pairs = 0, worst = 0, worstN = ''; for (let i = 0; i < solid.length; i++) for (let j = 0; j < solid.length; j++) { if (i === j) continue; const a = solid[i], b = solid[j]; if (a.max.x < b.min.x || b.max.x < a.min.x || a.max.y < b.min.y || b.max.y < a.min.y || a.max.z < b.min.z || b.max.z < a.min.z) continue; pairs++;
  for (const p of corners(a)) { const d = b.arenaRotation ? (() => { const l = A.arenaLocal(b, p), h = b.arenaRotation.half; return Math.min(h.x - Math.abs(l.x), h.y - Math.abs(l.y), h.z - Math.abs(l.z)); })() : Math.min(p.x - b.min.x, b.max.x - p.x, p.y - b.min.y, b.max.y - p.y, p.z - b.min.z, b.max.z - p.z); if (d > worst) { worst = d; worstN = `${a.name} → ${b.name}`; } } }
console.log(`⑤ 감싸는 상자가 겹치는 쌍 ${pairs} · 꼭짓점이 다른 상자 안에 든 깊이 최대 ${(worst * 1000).toFixed(2)}mm ${worstN}(꼭짓점만 — 모서리끼리의 교차는 재지 않음)`);
console.log(fail ? `실패 ${fail}` : '통과');
process.exitCode = fail ? 1 : 0;
