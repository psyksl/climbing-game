// IWER(Meta, MIT)의 손 자세 설정을 읽어 src/hand_iwer.json으로 옮긴다(p3d-0.17.7).
//   node tools/iwer_hand.mjs <IWER의 packages/iwer/src/device/configs/hand 폴더> [<LICENSE 파일>]
// 받은 소스는 실행하지 않는다 — 글자로 읽어 숫자만 꺼낸다(relaxed.ts·pinch.ts의 관절 행렬, library.ts의 handPoseAngles).
// 남기는 것: 두 뼈대(relaxed·pinch)의 관절마다 부모·지역 자리·쉬는 회전(yaw·pitch·roll, 도) + 자세 각(도) + pinch를 각으로 푼 것.
// 실행 때의 자세 만들기(builder.ts의 buildHandPose와 같은 셈)는 src/handpose.js가 한다.
import fs from 'fs';
import path from 'path';
import * as THREE from 'three';

const dir = process.argv[2], lic = process.argv[3];
if (!dir) { console.error('쓰기: node tools/iwer_hand.mjs <hand 설정 폴더> [LICENSE]'); process.exit(1); }
const read = f => fs.readFileSync(path.join(dir, f), 'utf8');

// 관절 행렬(열 우선 16개)을 글자에서 꺼낸다
function skeleton(txt) {
  const out = {}, re = /'?([a-z-]+)'?\s*:\s*\{\s*offsetMatrix\s*:\s*\[([^\]]*)\]\s*,\s*radius\s*:\s*([-\d.eE]+)/g;
  let m; while ((m = re.exec(txt))) { const a = m[2].split(',').map(s => s.trim()).filter(Boolean).map(Number); if (a.length !== 16 || a.some(x => !Number.isFinite(x))) throw new Error('행렬 아님 ' + m[1]); out[m[1]] = { M: a, r: Number(m[3]) }; }
  return out;
}
// handPoseAngles 객체 글자 → JSON(키에 따옴표, 주석·끝 쉼표 없앰). eval하지 않는다
function angles(txt) {
  const s = txt.indexOf('handPoseAngles: Record<string, HandPoseAngles> = {'); if (s < 0) throw new Error('handPoseAngles 없음');
  const from = txt.indexOf('{', s); let depth = 0, end = -1;
  for (let i = from; i < txt.length; i++) { if (txt[i] === '{') depth++; else if (txt[i] === '}') { depth--; if (!depth) { end = i; break; } } }
  let body = txt.slice(from, end + 1).replace(/\/\/[^\n]*/g, '').replace(/'([a-z-]+)'\s*:/g, '"$1":').replace(/([{,\s])([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":').replace(/,(\s*[}\]])/g, '$1');
  if (/[^\s\d{}[\]":,.\-a-zA-Z_eE]/.test(body)) throw new Error('예상 밖 글자');
  return JSON.parse(body);
}

const THUMB = ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'];
const LONG = Object.fromEntries(['index', 'middle', 'ring', 'pinky'].map(f => [f, ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(k => `${f}-finger-${k}`)]));
const parentOf = j => { for (const ch of [THUMB, ...Object.values(LONG)]) { const i = ch.indexOf(j); if (i >= 0) return i === 0 ? 'wrist' : ch[i - 1]; } throw new Error('부모 없음 ' + j); };
const R2D = 180 / Math.PI;
// builder.ts의 localTransform과 같은 셈(지역 행렬 → 자리, 내재 Y-X-Z 분해)
function local(sk, j) {
  const P = new THREE.Matrix4().fromArray(sk[parentOf(j)].M).invert(), L = P.multiply(new THREE.Matrix4().fromArray(sk[j].M)), e = L.elements;
  const m23 = e[9], pitch = Math.asin(-Math.min(Math.max(m23, -1), 1)), gimbal = Math.abs(m23) >= 0.9999999;
  return { t: [e[12], e[13], e[14]], yaw: (gimbal ? Math.atan2(-e[2], e[0]) : Math.atan2(e[8], e[10])) * R2D, pitch: pitch * R2D, roll: gimbal ? 0 : Math.atan2(e[1], e[5]) * R2D };
}
const r5 = x => Math.round(x * 1e5) / 1e5, r3 = x => Math.round(x * 1e3) / 1e3;
const pack = sk => Object.fromEntries(Object.keys(sk).filter(j => j !== 'wrist').map(j => { const l = local(sk, j); return [j, { p: parentOf(j), t: l.t.map(r5), ypr: [l.yaw, l.pitch, l.roll].map(r3) }]; }));

const relaxed = skeleton(read('relaxed.ts')), pinch = skeleton(read('pinch.ts')), lib = angles(read('library.ts'));
for (const sk of [relaxed, pinch]) if (Object.keys(sk).length !== 25) throw new Error('관절 25개가 아님');
const R = pack(relaxed), Pn = pack(pinch);
// pinch(잡은 자세 그대로)를 각으로 푼다 — relaxed 뼈대 위에 shift 1로 다시 만들면 같은 꼴이 되게(builder의 부호 규칙을 거꾸로)
const pAng = { thumb: { cmc: Pn['thumb-metacarpal'].ypr, shift: 1, mcp: -Pn['thumb-phalanx-proximal'].ypr[1], mcpYaw: Pn['thumb-phalanx-proximal'].ypr[0], mcpRoll: Pn['thumb-phalanx-proximal'].ypr[2], ip: -Pn['thumb-phalanx-distal'].ypr[1], ipYaw: Pn['thumb-phalanx-distal'].ypr[0], ipRoll: Pn['thumb-phalanx-distal'].ypr[2] } };
for (const [f, ch] of Object.entries(LONG)) { const straight = f === 'pinky' ? R[ch[1]].ypr[1] : 0; pAng[f] = { mcp: r3(straight - Pn[ch[1]].ypr[1]), yaw: Pn[ch[1]].ypr[0], roll: Pn[ch[1]].ypr[2], pip: r3(-Pn[ch[2]].ypr[1]), pipYaw: Pn[ch[2]].ypr[0], pipRoll: Pn[ch[2]].ypr[2], dip: r3(-Pn[ch[3]].ypr[1]) }; }
lib['pinch-captured'] = pAng;

const notice = lic ? fs.readFileSync(lic, 'utf8').trim() : 'MIT License — Copyright (c) Meta Platforms, Inc. and affiliates.';
if (!/MIT License/.test(notice) || !/Meta Platforms/.test(notice)) throw new Error('LICENSE가 예상과 다름');
const out = { source: 'immersive-web-emulation-runtime (IWER) packages/iwer/src/device/configs/hand — relaxed.ts · pinch.ts · library.ts(handPoseAngles). 숫자를 옮긴 것(수정함: 관절 행렬을 지역 자리·회전으로 풂, pinch를 각으로 풂)', license: notice, skeleton: { relaxed: R, pinch: Pn }, poses: lib };
const dst = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'src', 'hand_iwer.json');
fs.writeFileSync(dst, JSON.stringify(out) + '\n');
console.log('→', dst, fs.statSync(dst).size, 'bytes · 자세', Object.keys(lib).length, Object.keys(lib).join(' '));
