// 관절 범위 검사(2026-12-06 — 사용자 "몸 관련해서는 관절 동작이 가동 범위를 넘어서지 않게"): 걸음마다 그려진 제어 뼈의 팔·다리가 anat.js의 범위를 넘었는지 센다.
//   팔 = armExcess(어깨 방향 · 위팔 비틀림 — 팔꿈치 뒤로 꺾임 포함), 다리 = legExcess(넓적다리 방향 · 다리 선 · 정강이 · 넓적다리 비틀림 — 무릎이 발끝 반대로 감 포함).
//   틀 = 골반·가슴 뼈의 세계 회전(쉬는 자세에서 앞 +Z · 왼쪽 +X — anat.js와 같은 틀). 물리 등반의 판정은 골반 틀과 몸 방향 틀 가운데 작은 쪽(+허용)을 쓰지만 여기서는 골반 틀 하나로 잰다.
//   손목·손가락·발목은 재지 않는다. src를 고치지 않는다 — 시험이 sim.step을 감싸서 걸음마다 부른다.
// 사용: 시험 안에서 attachJoint(sim, rig, 선택) 를 부른다 — cc_pick · cc_alley · gym_bot에 JOINT 환경 변수로 걸어 둠
//   JOINTDUMP=초,초 JOINTOUT=파일 = 그 걸음의 뼈 자리를 JSON으로(tools/joint_stick.mjs가 막대 그림으로) · JOINT=1 = 끝에 표 · JOINT=2 = 넘은 걸음마다 한 줄 · JOINTMIN=도(기본 0 — 이보다 크게 넘은 것만 셈)
import { pathToFileURL, fileURLToPath } from 'url'; import path from 'path'; import fs from 'fs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const THREE = await import('three'); const { shoulderExcess, humerusTwist, ANAT, legParts } = await import(pathToFileURL(path.join(HERE, '../src/anat.js')).href);
const D = 180 / Math.PI, LIMBS = ['왼팔', '오른팔', '왼다리', '오른다리'], R = { ticks: 0, by: {} }; let reported = false; const PREV = new WeakMap(); // 팔꿈치·무릎 빠르기 — 상태가 바뀌는 걸음도 바뀐 뒤 상태로 센다
 // 여러 몸(봇의 판마다 새 sim)을 한 표로 모은다
export function attachJoint(sim, rig, o = {}) {
  const B = rig.bones, q = new THREE.Quaternion(), wp = n => B[n].getWorldPosition(new THREE.Vector3()).toArray(), wq = n => B[n].getWorldQuaternion(q).toArray();
  const MIN = +(process.env.JOINTMIN || 0) / D, VJ = +(process.env.JOINTVJ || 3), VERB = process.env.JOINT === '2', mode = o.mode || (() => (sim.climb.on ? 'wall' : 'ground'));
  const L = LIMBS;
  const rec = (m, k, part, ex) => { const key = `${m}`; const r = (R.by[key] ||= { ticks: 0, over: 0, limb: [0, 0, 0, 0], part: {}, max: 0, at: '' }); if (ex <= MIN) return false; r.limb[k]++; r.part[`${L[k]}·${part}`] = (r.part[`${L[k]}·${part}`] || 0) + 1; if (ex > r.max) { r.max = ex; r.at = `${L[k]}·${part} ${(ex * D).toFixed(1)}° @${(sim.tick / 120).toFixed(2)}s`; } return true; };
  const check = () => {
    rig.root.updateMatrixWorld(true); const m = mode(); R.ticks++; const r = (R.by[m] ||= { ticks: 0, over: 0, limb: [0, 0, 0, 0], part: {}, max: 0, at: '', vmax: [], vat: [] }); r.ticks++;
    const qC = wq('chest'), qH = wq('hips'); let any = false; const line = [];
    for (const [k, s, sx] of [[0, 'L', 1], [1, 'R', -1]]) { const sh = wp(`upperArm.${s}`), el = wp(`foreArm.${s}`), tw = humerusTwist(qC, sh, el, wp(`hand.${s}`)), parts = { 어깨: shoulderExcess(qC, sh, el, sx), '위팔 비틀림(팔꿈치 방향)': tw === null ? -1 : tw - ANAT.ARM_TWIST };
      const [nm, ex] = Object.entries(parts).sort((a, b) => b[1] - a[1])[0]; if (ex > MIN) line.push(`${L[k]} ${nm} ${(ex * D).toFixed(1)}`); any = rec(m, k, nm, ex) || any;
      // 손이 낮은데 팔꿈치가 높음(p3d-0.18.3 — 사용자 기록의 "손이 머리 뒤"·닭 날개): 손 − 어깨 ≤ 15cm인데 팔꿈치 − 어깨 > 10cm. 범위 넘침과 따로 센다
      // p3d-0.23.9 뒤로 든 팔(사용자 사진 — 엎드려 팔·다리를 등 뒤로 최대로 든 모습): 위팔이 가슴 뒤쪽(방위 135° 넘게)으로 아래에서 든 각의 최대
      { const t = new THREE.Vector3(el[0] - sh[0], el[1] - sh[1], el[2] - sh[2]).normalize(), Q4 = new THREE.Quaternion(...qC), Lx = new THREE.Vector3(1, 0, 0).applyQuaternion(Q4), Uy = new THREE.Vector3(0, 1, 0).applyQuaternion(Q4), Fz = new THREE.Vector3(0, 0, 1).applyQuaternion(Q4), az = Math.atan2(t.dot(Lx) * sx, t.dot(Fz)) * D, ev = Math.acos(Math.max(-1, Math.min(1, -t.dot(Uy)))) * D;
        if (VERB && parts.어깨 > MIN) line.push(`(${L[k]} 방위 ${az.toFixed(0)}° 든 각 ${ev.toFixed(0)}°)`);
        if (Math.abs(az) > 135 && ev > (r.armBack || 0)) { r.armBack = ev; r.armBackAt = `${L[k]} ${ev.toFixed(0)}° @${(sim.tick / 120).toFixed(2)}s`; } }
      { const hh = wp(`hand.${s}`)[1] - sh[1], eh = el[1] - sh[1]; if (hh <= 0.15) { r.lowH = (r.lowH || 0) + 1; if (eh > 0.10) { r.ew = (r.ew || 0) + 1; if (eh > (r.ewMax || 0)) { r.ewMax = eh; r.ewAt = `${L[k]} 손 ${(hh * 100).toFixed(0)} · 팔꿈치 ${(eh * 100).toFixed(0)}cm @${(sim.tick / 120).toFixed(2)}s`; } } } } }
    for (const [k, s, sx] of [[2, 'L', 1], [3, 'R', -1]]) { const p = legParts(qH, wp(`upLeg.${s}`), wp(`leg.${s}`), wp(`foot.${s}`), sx), parts = { 넓적다리: p.hip, '다리 선': p.line, 정강이: p.shin, 비틀림: p.tw };
      const [nm, ex] = Object.entries(parts).sort((a, b) => b[1] - a[1])[0]; if (ex > MIN) line.push(`${L[k]} ${nm} ${(ex * D).toFixed(1)}`); any = rec(m, k, nm, ex) || any;
      // p3d-0.23.9 뒤로 든 다리: 넓적다리가 골반의 옆면(좌우·위아래 면)보다 뒤(−Z)로 나간 각의 최대
      { const hj = wp(`upLeg.${s}`), kn = wp(`leg.${s}`), Q4 = new THREE.Quaternion(...qH), t = new THREE.Vector3(kn[0] - hj[0], kn[1] - hj[1], kn[2] - hj[2]).normalize(), Uy = new THREE.Vector3(0, 1, 0).applyQuaternion(Q4), Fz = new THREE.Vector3(0, 0, 1).applyQuaternion(Q4), bk = Math.asin(Math.max(-1, Math.min(1, -t.dot(Fz)))) * D;
        if (bk > (r.legBack || 0)) { r.legBack = bk; r.legBackAt = `${L[k]} ${bk.toFixed(0)}° @${(sim.tick / 120).toFixed(2)}s`; } } }
    if (DUMP && DUMP.some(t => Math.abs(sim.tick / 120 - t) < 0.5 / 120)) { const pts = {}; for (const n of ['hips', 'spine', 'chest', 'neck', 'head', 'upperArm.L', 'foreArm.L', 'hand.L', 'upperArm.R', 'foreArm.R', 'hand.R', 'upLeg.L', 'leg.L', 'foot.L', 'toe.L', 'upLeg.R', 'leg.R', 'foot.R', 'toe.R']) pts[n] = wp(n); DUMPS.push({ t: +(sim.tick / 120).toFixed(3), mode: m, note: line.join(' · '), pts, yaw: sim.body.yaw }); }
    { const cur = ['foreArm.L', 'foreArm.R', 'leg.L', 'leg.R'].map(wp); const pv = PREV.get(sim); if (pv && pv.t === sim.tick - 1) cur.forEach((c, i) => { const v = Math.hypot(c[0] - pv.p[i][0], c[1] - pv.p[i][1], c[2] - pv.p[i][2]) * 120; if (v > (r.vmax[i] || 0)) { r.vmax[i] = v; r.vat[i] = (sim.tick / 120).toFixed(2); } if (v > VJ) { r.vj = (r.vj || 0) + 1; if (process.env.JOINTV) console.log(`  [튐] ${(sim.tick / 120).toFixed(3)} ${m} ${['왼팔꿈치', '오른팔꿈치', '왼무릎', '오른무릎'][i]} ${v.toFixed(1)}m/s`); } }); PREV.set(sim, { p: cur, t: sim.tick }); }
    if (any) { r.over++; if (VERB) console.log(`  [관절] ${(sim.tick / 120).toFixed(3)} ${m} · ${line.join(' · ')}`); }
  };
  const DUMP = process.env.JOINTDUMP ? process.env.JOINTDUMP.split(',').map(Number) : null, DUMPS = [];
  if (DUMP) process.on('exit', () => fs.writeFileSync(process.env.JOINTOUT || 'joint_dump.json', JSON.stringify(DUMPS)));
  const step0 = sim.step.bind(sim); sim.step = (...a) => { const v = step0(...a); check(); return v; };
  if (reported) return { R }; reported = true;
  const report = () => { console.log(`\n[관절 범위] 잰 걸음 ${R.ticks} (넘침 문턱 ${(MIN * D).toFixed(0)}° · 골반·가슴 틀 · 손목 안 잼)`);
    for (const [m, r] of Object.entries(R.by)) { if (!r.ticks) continue; const top = Object.entries(r.part).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${v}`).join(' · ');
      console.log(`  ${m.padEnd(10)} 걸음 ${String(r.ticks).padStart(5)} · 넘은 걸음 ${String(r.over).padStart(5)} (${(100 * r.over / r.ticks).toFixed(1)}%) · 팔다리별 ${r.limb.join('/')} · 최대 ${r.at || '-'}${top ? '\n             ' + top : ''}${r.vmax && r.vmax.length ? '\n             가장 빠른 걸음(m/s) 팔꿈치 ' + [0, 1].map(i => (r.vmax[i] || 0).toFixed(1) + '@' + r.vat[i]).join(' · ') + ' · 무릎 ' + [2, 3].map(i => (r.vmax[i] || 0).toFixed(1) + '@' + r.vat[i]).join(' · ') + ` · ${VJ}m/s 넘은 팔다리-걸음 ${r.vj || 0}` : ''}${r.lowH ? `\n             손이 낮은데(어깨 +15cm 아래) 팔꿈치가 어깨 10cm 넘게 위: ${r.ew || 0}/${r.lowH} 팔-걸음 (${(100 * (r.ew || 0) / r.lowH).toFixed(1)}%) · 최대 ${r.ewAt || '-'}` : ''}${r.armBack || r.legBack ? `\n             뒤로 든 팔(위팔 · 가슴 뒤쪽) 최대 ${r.armBackAt || '-'} · 뒤로 든 다리(넓적다리) 최대 ${r.legBackAt || '-'}` : ''}`); } };
  process.on('exit', report); return { report, R };
}
