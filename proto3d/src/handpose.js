// 손 자세 자료(p3d-0.17.7): IWER(immersive-web-emulation-runtime)의 손 뼈대·자세 각으로 손 관절의 자리·회전을 만든다.
//   자료 = hand_iwer.json(tools/iwer_hand.mjs가 IWER의 relaxed.ts·pinch.ts·library.ts에서 옮긴 숫자 — 수정함).
//   셈은 IWER builder.ts의 buildHandPose와 같다: 손가락 길이·뿌리 자리는 relaxed 뼈대, 엄지 뿌리만 thumb.shift만큼 pinch 뼈대 쪽으로.
//   틀 = IWER 손목 관절의 지역(왼손 규칙). 각은 도 — 굽힘은 손바닥 쪽이 +, yaw는 엄지 쪽이 −, roll은 제 축 둘레.
// ---- 아래 자료의 저작권 고지(MIT) ----
// MIT License
// Copyright (c) Meta Platforms, Inc. and affiliates.
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
// The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import * as THREE from 'three';
import D from './hand_iwer.json' with { type: 'json' };

export const HAND_SRC = { source: D.source, license: D.license };
export const POSES = D.poses;
export const THUMB = ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'];
export const LONG = Object.fromEntries(['index', 'middle', 'ring', 'pinky'].map(f => [f, ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(k => `${f}-finger-${k}`)]));
const ORDER = [...THUMB, ...Object.values(LONG).flat()]; // 부모가 먼저 오는 차례
const D2R = Math.PI / 180, AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const _qy = new THREE.Quaternion(), _qx = new THREE.Quaternion(), _qz = new THREE.Quaternion();
const ypr = (y, p, r, out = new THREE.Quaternion()) => out.copy(_qy.setFromAxisAngle(AX.y, y * D2R)).multiply(_qx.setFromAxisAngle(AX.x, p * D2R)).multiply(_qz.setFromAxisAngle(AX.z, r * D2R));

// 각(HandPoseAngles 꼴)으로 관절마다 { p: 자리, q: 회전 }(손목 틀)을 만든다. only = 만들 손가락 이름들(없으면 다섯 모두 — 한 손가락만 고를 때 빠르게)
export function buildHand(a = {}, only = null, rest = D.skeleton.relaxed, opp = D.skeleton.pinch) {
  const loc = {}, R = j => rest[j], th = a.thumb || {}, want = f => !only || only.includes(f);
  if (want('thumb')) {
    { const j = THUMB[0], r = R(j), c = th.cmc || r.ypr, s = th.shift || 0; loc[j] = { q: ypr(c[0], c[1], c[2]), t: new THREE.Vector3().fromArray(r.t).lerp(new THREE.Vector3().fromArray(opp[j].t), s) }; }
    { const j = THUMB[1], r = R(j).ypr; loc[j] = { q: ypr(th.mcpYaw ?? r[0], th.mcp !== undefined ? -th.mcp : r[1], th.mcpRoll ?? r[2]) }; }
    { const j = THUMB[2], r = R(j).ypr; loc[j] = { q: ypr(th.ipYaw ?? r[0], th.ip !== undefined ? -th.ip : r[1], th.ipRoll ?? r[2]) }; }
    loc[THUMB[3]] = { q: ypr(...R(THUMB[3]).ypr) };
  }
  for (const [f, ch] of Object.entries(LONG)) {
    if (!want(f)) continue;
    const g = a[f] || {}, straight = f === 'pinky' ? R(ch[1]).ypr[1] : 0;
    loc[ch[0]] = { q: ypr(...R(ch[0]).ypr) };
    { const r = R(ch[1]).ypr; loc[ch[1]] = { q: ypr(g.yaw ?? r[0], g.mcp !== undefined ? straight - g.mcp : r[1], g.roll ?? r[2]) }; }
    { const r = R(ch[2]).ypr; loc[ch[2]] = { q: ypr(g.pipYaw ?? r[0], g.pip !== undefined ? -g.pip : r[1], g.pipRoll ?? r[2]) }; }
    { const r = R(ch[3]).ypr; loc[ch[3]] = { q: ypr(r[0], g.dip !== undefined ? -g.dip : r[1], r[2]) }; }
    loc[ch[4]] = { q: ypr(...R(ch[4]).ypr) };
  }
  const out = { wrist: { p: new THREE.Vector3(), q: new THREE.Quaternion() } };
  for (const j of ORDER) { const L = loc[j]; if (!L) continue; const P = out[R(j).p], t = L.t || new THREE.Vector3().fromArray(R(j).t);
    out[j] = { p: t.clone().applyQuaternion(P.q).add(P.p), q: P.q.clone().multiply(L.q) }; }
  return out;
}

// 빠진 각을 쉬는 뼈대의 값으로 채운다(섞기 전에 — 한쪽에만 있는 값을 다른 쪽 값으로 메우지 않게)
export function fullAngles(a = {}, rest = D.skeleton.relaxed) {
  const th = a.thumb || {}, r1 = rest[THUMB[1]].ypr, r2 = rest[THUMB[2]].ypr;
  const out = { thumb: { cmc: (th.cmc || rest[THUMB[0]].ypr).slice(), shift: th.shift || 0, mcp: th.mcp ?? -r1[1], mcpYaw: th.mcpYaw ?? r1[0], mcpRoll: th.mcpRoll ?? r1[2], ip: th.ip ?? -r2[1], ipYaw: th.ipYaw ?? r2[0], ipRoll: th.ipRoll ?? r2[2] } };
  for (const [f, ch] of Object.entries(LONG)) { const g = a[f] || {}, p = rest[ch[1]].ypr, i = rest[ch[2]].ypr, d = rest[ch[3]].ypr, straight = f === 'pinky' ? p[1] : 0;
    out[f] = { mcp: g.mcp ?? straight - p[1], yaw: g.yaw ?? p[0], roll: g.roll ?? p[2], pip: g.pip ?? -i[1], pipYaw: g.pipYaw ?? i[0], pipRoll: g.pipRoll ?? i[2], dip: g.dip ?? -d[1] }; }
  return out;
}
// 두 각 묶음(fullAngles로 채운 것)을 섞는다 — 자세 사이를 부드럽게 옮길 때
export function mixAngles(A, B, t) {
  const out = {};
  for (const k of Object.keys(A)) { const a = A[k], b = B[k], o = {}; for (const n of Object.keys(a)) o[n] = Array.isArray(a[n]) ? a[n].map((v, i) => v + (b[n][i] - v) * t) : a[n] + (b[n] - a[n]) * t; out[k] = o; }
  return out;
}
