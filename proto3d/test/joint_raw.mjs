// 받은 동작(UTA)을 아무 보정 없이 그대로 틀었을 때 관절 범위 검사(test/joint_mon.mjs와 같은 식)가 얼마나 넘침을 세는가 — 검사 자체가 사람의 실제 동작을 "넘침"으로 읽는지 보는 대조.
// 사용: [ACTSF=assets_local/uta/acts_merged.json] [MATCH=Wall_Climb] node test/joint_raw.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const THREE = await import('three'); const { buildCharacter } = await imp('rig.js'), { poseRaw } = await imp('clipmotion.js'), { shoulderExcess, humerusTwist, ANAT, legParts } = await imp('anat.js');
const E = process.env, ACTSF = path.resolve(E.ACTSF || path.join(HERE, '../assets_local/uta/acts_merged.json')); if (!fs.existsSync(ACTSF)) { console.log('받은 동작 자료 없음'); process.exit(0); }
const G = JSON.parse(fs.readFileSync(ACTSF, 'utf8')), rig = buildCharacter(), B = rig.bones, q = new THREE.Quaternion(), D = 180 / Math.PI, re = new RegExp(E.MATCH || 'Wall_Climb|Climb_End|Climb_Start');
const wp = n => B[n].getWorldPosition(new THREE.Vector3()).toArray(), wq = n => B[n].getWorldQuaternion(q).toArray();
let tot = 0, over = 0; const part = {}, rows = [];
for (const [name, c] of Object.entries(G.clips)) { if (!re.test(name)) continue; let n = 0, o = 0, mx = 0, at = '';
  for (let f = 0; f < c.n; f++) { poseRaw(rig, G.bones, c, f / c.fps, new THREE.Vector3(), 0); rig.root.updateMatrixWorld(true); const qC = wq('chest'), qH = wq('hips'); let worst = -9, wn = '';
    for (const [s, sx] of [['L', 1], ['R', -1]]) { const sh = wp(`upperArm.${s}`), el = wp(`foreArm.${s}`), tw = humerusTwist(qC, sh, el, wp(`hand.${s}`)); for (const [k, v] of Object.entries({ 어깨: shoulderExcess(qC, sh, el, sx), 팔꿈치방향: tw === null ? -1 : tw - ANAT.ARM_TWIST })) if (v > worst) { worst = v; wn = `${s}팔·${k}`; }
      const p = legParts(qH, wp(`upLeg.${s}`), wp(`leg.${s}`), wp(`foot.${s}`), sx); for (const [k, v] of Object.entries({ 넓적다리: p.hip, '다리 선': p.line, 정강이: p.shin, 비틀림: p.tw })) if (v > worst) { worst = v; wn = `${s}다리·${k}`; } }
    n++; if (worst > (+(E.JOINTMIN || 0)) / D) { o++; part[wn] = (part[wn] || 0) + 1; } if (worst > mx) { mx = worst; at = `${wn} ${(worst * D).toFixed(1)}° f${f}`; } }
  tot += n; over += o; rows.push(`${name.padEnd(42)} 장면 ${String(n).padStart(4)} · 넘침 ${String(o).padStart(4)} (${(100 * o / n).toFixed(0)}%) · 최대 ${at || '-'}`); }
console.log(rows.join('\n')); console.log(`\n합: 장면 ${tot} · 넘침 ${over} (${(100 * over / tot).toFixed(1)}%) · ${Object.entries(part).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
