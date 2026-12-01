// 꼭대기 올라서기(받은 동작 재생) 동안의 손(p3d-0.17.9, GPT의 0.17.8 검토 4): 제어 뼈에서 0.1초마다 — 짚는 무게 · 상태(none 다가감 / on 짚음 / air 뗌) · 손바닥 뒤쪽을 든 각 · 손목 각(손가락 쪽과 아래팔 사이) ·
//   손목 자리(모서리 안쪽·윗면 위 cm) · 손바닥이 아래를 보는 정도 · 어깨의 자리(손목 기준 안쪽·위 cm). 끝에 요약: 손목 각 최대 · 90° 넘는 걸음 · 짚은 손의 미끄러짐 · 손끝/손목이 윗면 아래로 든 깊이 · 손등이 윗면에 닿은 걸음 ·
//   다른 지지 없이 한계 자세로 버틴 걸음(A.plBad). **스크립트 입력(사람 손 아님)** · 보이는 몸(마네킹)의 손목 각은 브라우저의 scene_repro HANDCAM이 잰다(여기는 제어 뼈).
// 사용: top_out.mjs와 같은 환경 변수(MODE=clip SCN=jwall|over|wall|lead|press [WALL=벽.json] OPT='{"topClip":true}' [SW=OLDACTWRIST]) + [QUIET=1(요약만)] [PENDBG2=1] node test/top_hand.mjs
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z), D = 180 / Math.PI, c1 = x => (x * 100).toFixed(0), E = process.env;
let last = -1; const st = { max: [0, 0], over: [0, 0], slide: [0, 0], pen: [0, 0], back: [0, 0], n: 0, bad: 0, p0: [null, null] };
globalThis.TOPHOOK = (sim, rig, t, T) => { const K = sim.climb, A = K.act; if (!A) return; const k = Math.round(A.t * 10 + (A.kind === 'stand' ? 1000 : 0)), pr = k !== last && !E.QUIET; last = k;
  const B = rig.bones, wp = n => B[n].getWorldPosition(V()), n = A.n, lip = T.max.y, face = T.max.z, out = [`${A.kind === 'stand' ? 'S' : ' '}${A.t.toFixed(1)}`]; st.n++; st.bad = Math.max(st.bad, A.plBad || 0);
  for (const e of [1, 0]) { const s = e ? 'R' : 'L', Hb = B[`hand.${s}`], hq = Hb.getWorldQuaternion(new THREE.Quaternion()), w = wp(`hand.${s}`), el = wp(`foreArm.${s}`), sh = wp(`upperArm.${s}`), fd = V(0, -1, 0).applyQuaternion(hq), pn = V(0, 0, 1).applyQuaternion(hq), fa = w.clone().sub(el).normalize(), ang = fd.angleTo(fa) * D;
    const pw = (A.palm ? A.palm[e] : 0), pl = A.pl ? A.pl[e] : null, pc = Hb.localToWorld(V(0, -0.08, 0)), tip = w.clone().addScaledVector(fd, 0.17), knu = w.clone().addScaledVector(fd, 0.09).addScaledVector(pn, -0.02), inTop = p => face - p.z > 0.005;
    // 통계: 짚는 무게 0.5 넘는 걸음에서 — 손목 각 최대 · 90° 넘는 걸음 · 손바닥 가운데가 옮겨 간 최대(미끄러짐) · 손끝/손목이 윗면 아래로 든 깊이 · 손등 쪽 점이 윗면 아래
    if (pw > 0.5) { st.max[e] = Math.max(st.max[e], ang); if (ang > 90.5) st.over[e]++; if (!st.p0[e]) st.p0[e] = pc.clone(); st.slide[e] = Math.max(st.slide[e], Math.hypot(pc.x - st.p0[e].x, pc.z - st.p0[e].z)); } else st.p0[e] = null;
    for (const p of [tip, w]) if (inTop(p)) { if (lip - p.y > 0.012 && E.PENDBG2) console.log('  듦', s, A.kind, A.t.toFixed(2), p === tip ? '손끝' : '손목', ((lip - p.y) * 1000).toFixed(0), 'mm 안', c1(face - p.z), K.hands[e].st, (A.hw[e] || 0).toFixed(1), pl ? pl.st : ''); st.pen[e] = Math.max(st.pen[e], lip - p.y); } if (inTop(knu) && pn.y > 0.3 && knu.y < lip + 0.03 && w.y > lip - 0.02) { st.back[e]++; if (E.PENDBG2 && st.back[e] % 6 === 1) console.log('  손등', s, A.kind, A.t.toFixed(2), '손목 위', c1(w.y - lip), '안', c1(face - w.z), K.hands[e].st, (A.hw[e] || 0).toFixed(1)); }
    out.push(`${s} 짚${pw.toFixed(2)} ${pl ? pl.st.padEnd(4) + ' 든' + (pl.th * D).toFixed(0).padStart(2) + '°' : ''} ${K.hands[e].st[0]}${(A.hw[e] || 0) >= 1 ? '붙' : ' '} 각${ang.toFixed(0).padStart(3)} 손목(안${c1(face - w.z).padStart(3)} 위${c1(w.y - lip).padStart(3)}) 손바닥↓${(-pn.y).toFixed(2)} 어깨[${c1(face - sh.z - (face - w.z))},${c1(sh.y - w.y)}]`); }
  const hip = wp('hips'); out.push(`골반(안${c1(face - hip.z)} 위${c1(hip.y - lip)}) 발끝 위 ${c1(wp('toe.L').y - lip)}/${c1(wp('toe.R').y - lip)} 안 ${c1(face - wp('toe.L').z)}/${c1(face - wp('toe.R').z)}`);
  if (pr) console.log(out.join(' | ')); };
process.on('exit', () => console.log(`[요약] 손목 각 최대 R ${st.max[1].toFixed(0)}° L ${st.max[0].toFixed(0)}° · 90° 넘는 걸음 R ${st.over[1]} L ${st.over[0]} · 짚은 손 미끄러짐 R ${c1(st.slide[1])}cm L ${c1(st.slide[0])}cm · 손끝·손목이 윗면 아래 R ${(st.pen[1] * 1000).toFixed(0)}mm L ${(st.pen[0] * 1000).toFixed(0)}mm · 손등이 윗면에 R ${st.back[1]} L ${st.back[0]}걸음 · 지지 없이 한계 ${st.bad}걸음`));
process.argv[1] = new URL('./top_out.mjs', import.meta.url).pathname;
await import('./top_out.mjs');
