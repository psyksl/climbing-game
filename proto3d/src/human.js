// 사람형 몸(p3d-0.10.0): Quaternius UAL2 남성 마네킹(CC0)의 메시·65개 뼈를 읽어, 제어 뼈대(rig.js의 21개 뼈)의 자세를 그대로 옮겨 그린다.
// 물리·접촉·자세 계산은 제어 뼈대가 한다(climb.js·motion.js). 이 파일은 그 확정된 자세를 새 몸에 옮기기만 한다 — 계산 상태를 바꾸지 않는다.
//   ① 몸통·쇄골·머리: 제어 뼈의 세계 회전 × 쉬는 자세의 차이(C). 쉬는 자세에서 두 뼈대의 관절 자리가 같도록 rig.js의 BODY_HUMAN 치수를 쟀다
//   ② 팔·다리: 제어 뼈대의 손목·발목 자리로 두 마디 IK(새 몸의 길이). 비틀림(팔꿈치·무릎이 향하는 쪽)은 제어 뼈의 앞(+z) 축을 따른다
//   ③ 손·발: 제어 뼈의 회전을 옮긴다(손 = 손가락 쪽 −y·손바닥 +z, 발 = 발볼 쪽·위). 손목의 비틀림은 아래팔과 절반씩 나눈다
//   ④ 손가락: 제어 뼈대에 없다. sim이 계산 걸음마다 정하는 굽힘 값(S.fing)을 읽어 굽힌다
import * as THREE from 'three';
import DATA from './human_data.json' with { type: 'json' };
import { makeArmResolver } from './armresolve.js';
import { makeArmTorso } from './armtorso.js';
import { armExcess } from './anat.js';
import { DIM } from './rig.js';
import { makeHandFit, EDGE_D } from './handfit.js';
import { palmHandDir, CL } from './climb.js';
import { arenaPosePenetration, arenaPoseDistance } from './arena.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const UP = V(0, 1, 0), FWD = V(0, 0, 1);
const dec = b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
// 임시 색(그래픽은 GPT 담당): 몸 = 밝은 회색, 관절 = 짙은 회색, 왼손·왼발 = 붉은 쪽, 오른손·오른발 = 푸른 쪽(누가 어느 쪽인지 보이게. 지난 몸과 같은 뜻)
const COL = { main: new THREE.Color('#c9c3b8'), joint: new THREE.Color('#5d636b'), L: new THREE.Color('#e0705c'), R: new THREE.Color('#4f9be0') };
const SIDE_OF = n => /_(l)$|_l$/.test(n) ? 'L' : /_(r)$|_r$/.test(n) ? 'R' : '';
const TINT = /^(hand|index|middle|ring|pinky|thumb|foot|ball)/;

export function buildHuman() {
  const bones = {}, list = [];
  for (const d of DATA.bones) { const b = new THREE.Bone(); b.name = d.name; b.position.fromArray(d.t); b.quaternion.fromArray(d.q); b.scale.fromArray(d.s); bones[d.name] = b; list.push(b); }
  const root = new THREE.Group(); root.name = 'human';
  for (const d of DATA.bones) (d.parent ? bones[d.parent] : root).add(bones[d.name]);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list), meshes = [];
  for (const m of DATA.meshes) {
    const g = new THREE.BufferGeometry(), qp = new Uint16Array(dec(m.pos)), qn = new Int8Array(dec(m.nor)), n = m.n, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    for (let k = 0; k < n * 3; k++) { pos[k] = m.lo[k % 3] + qp[k] / 65535 * m.sz[k % 3]; nor[k] = qn[k] / 127; }
    const si = new Uint8Array(dec(m.si)), sw = new Uint8Array(dec(m.sw)), w = new Float32Array(n * 4); for (let k = 0; k < n * 4; k++) w[k] = sw[k] / 255;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    if (m.idx) g.setIndex(new THREE.BufferAttribute(m.idx32 ? new Uint32Array(dec(m.idx)) : new Uint16Array(dec(m.idx)), 1));
    const joint = m.mat === 'M_Joints', col = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { let bi = 0, bw = -1; for (let j = 0; j < 4; j++) if (w[k * 4 + j] > bw) { bw = w[k * 4 + j]; bi = si[k * 4 + j]; }
      const nm = list[bi].name, s = SIDE_OF(nm), c = s && TINT.test(nm) ? COL[s] : joint ? COL.joint : COL.main; col.set([c.r, c.g, c.b], k * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }));
    mesh.castShadow = true; mesh.frustumCulled = false; mesh.name = m.name; root.add(mesh); mesh.bind(skeleton, new THREE.Matrix4()); meshes.push(mesh);
  }
  // 쉬는 자세(= bind 자세)의 세계 회전·자리
  const bindQ = {}, bindP = {}, bindL = {};
  for (const b of list) { bindQ[b.name] = b.getWorldQuaternion(Q()); bindP[b.name] = b.getWorldPosition(V()); bindL[b.name] = b.quaternion.clone(); }
  return { root, meshes, skeleton, bones, list, bindQ, bindP, bindL, clips: DATA.clips.map(decodeClip), source: DATA.source };
}
// 어깨 둘레의 국소 무게 편집(p3d-0.10.2 실험, 기본 끔 — test/shoulder_check.mjs가 견준다): 쇄골·위팔·가슴(spine_03) 무게가 섞인 정점에서 그 세 뼈의 무게만 메시 이웃(같은 자리 정점 포함)의 평균 쪽으로 n번 끌어온다.
//   세 뼈 무게의 합과 다른 뼈의 무게는 그대로. 0.10.1의 SHOULDER=1(팔 축을 따라 다시 나눔)과 다른 방법이다
export function smoothShoulder(H, n = 3, k = 0.5) { for (const m of H.meshes) { const g = m.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, N = si.count, idx = g.index.array, P = g.attributes.position;
  for (const s of ['l', 'r']) { const ids = [`clavicle_${s}`, `upperarm_${s}`, 'spine_03'].map(nm => H.list.findIndex(b => b.name === nm)), W = new Float32Array(N * 3), mix = new Uint8Array(N);
    for (let v = 0; v < N; v++) { let c = 0; for (let j = 0; j < 4; j++) { const t = ids.indexOf(si.getComponent(v, j)); if (t >= 0) { W[v * 3 + t] = sw.getComponent(v, j); if (sw.getComponent(v, j) > 0.05) c++; } } if (c >= 2) mix[v] = 1; }
    const nb = Array.from({ length: N }, () => new Set()); for (let t = 0; t < idx.length; t += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) nb[idx[t + a]].add(idx[t + b]);
    const key = v => `${P.getX(v).toFixed(4)},${P.getY(v).toFixed(4)},${P.getZ(v).toFixed(4)}`, same = new Map(); for (let v = 0; v < N; v++) { if (!mix[v]) continue; const kk = key(v); if (!same.has(kk)) same.set(kk, []); same.get(kk).push(v); }
    for (const grp of same.values()) for (const v of grp) for (const u of grp) if (u !== v) nb[v].add(u);
    for (let it = 0; it < n; it++) { const W2 = W.slice(); for (let v = 0; v < N; v++) { if (!mix[v]) continue; const tot = W[v * 3] + W[v * 3 + 1] + W[v * 3 + 2]; if (tot < 1e-6) continue; const av = [0, 0, 0]; let c = 0;
        for (const u of nb[v]) { const tu = W[u * 3] + W[u * 3 + 1] + W[u * 3 + 2]; if (tu < 1e-6) continue; for (let t = 0; t < 3; t++) av[t] += W[u * 3 + t] / tu; c++; } if (!c) continue;
        for (let t = 0; t < 3; t++) W2[v * 3 + t] = tot * ((1 - k) * W[v * 3 + t] / tot + k * av[t] / c); } W.set(W2); }
    for (let v = 0; v < N; v++) { if (!mix[v]) continue; for (let t = 0; t < 3; t++) { let j = -1; for (let q = 0; q < 4; q++) if (si.getComponent(v, q) === ids[t]) j = q; if (j < 0 && W[v * 3 + t] > 1e-4) { for (let q = 0; q < 4; q++) if (sw.getComponent(v, q) < 1e-4) { j = q; si.setComponent(v, q, ids[t]); break; } } if (j >= 0) sw.setComponent(v, j, W[v * 3 + t]); } }
  } si.needsUpdate = true; sw.needsUpdate = true; } }
function decodeClip(c) { const r = new Int16Array(dec(c.rot)), nb = DATA.bones.length; return { ...c, nb, q: (f, i, out) => out.set(r[(f * nb + i) * 4] / 32767, r[(f * nb + i) * 4 + 1] / 32767, r[(f * nb + i) * 4 + 2] / 32767, r[(f * nb + i) * 4 + 3] / 32767).normalize() }; }

// 원본 동작을 새 몸에 그대로 튼다(비교용, 물리 없음). t = 초. 뿌리·골반의 자리도 원본 그대로(RM 동작이면 몸이 원본 이동만큼 간다)
export function playClip(H, clip, t, at = V(), yaw = 0) {
  const ff = Math.min(clip.nf - 1, Math.max(0, t * clip.fps)), f0 = Math.floor(ff), f1 = Math.min(clip.nf - 1, f0 + 1), a = ff - f0, q0 = Q(), q1 = Q();
  H.list.forEach((b, i) => { clip.q(f0, i, q0); clip.q(f1, i, q1); b.quaternion.copy(q0).slerp(q1, a); });
  for (const k of ['pelvis', 'root']) { const p = clip.pos[k], b = H.bones[k]; b.position.set(p[f0 * 3] + (p[f1 * 3] - p[f0 * 3]) * a, p[f0 * 3 + 1] + (p[f1 * 3 + 1] - p[f0 * 3 + 1]) * a, p[f0 * 3 + 2] + (p[f1 * 3 + 2] - p[f0 * 3 + 2]) * a); }
  H.root.position.copy(at); H.root.quaternion.setFromAxisAngle(UP, yaw); H.root.updateMatrixWorld(true);
}
export function restPose(H) { for (const b of H.list) { const d = DATA.bones.find(x => x.name === b.name); b.position.fromArray(d.t); b.quaternion.fromArray(d.q); } H.root.position.set(0, 0, 0); H.root.quaternion.identity(); H.root.updateMatrixWorld(true); }

// 축 둘(주축 a, 보조 s)을 맞추는 회전: R·aL = aW, R·sL ≈ sW
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
function basis(a, s, m) { const x = a.clone().normalize(), y = s.clone().addScaledVector(x, -s.dot(x)); if (y.lengthSq() < 1e-10) y.copy(Math.abs(x.y) < 0.9 ? UP : FWD).addScaledVector(x, -(Math.abs(x.y) < 0.9 ? x.y : x.z)); y.normalize(); const z = x.clone().cross(y); return m.makeBasis(x, y, z); }
function alignQ(aL, sL, aW, sW) { basis(aW, sW, _m1); basis(aL, sL, _m2); return Q().setFromRotationMatrix(_m1.multiply(_m2.transpose())); }
function setWorld(b, q, p = null) { const pq = b.parent.getWorldQuaternion(Q()); b.quaternion.copy(pq.invert().multiply(q)); if (p) b.position.copy(b.parent.worldToLocal(p.clone())); b.updateMatrixWorld(true); }
const wq = b => b.getWorldQuaternion(Q()), wp = b => b.getWorldPosition(V());
// p3d-0.19.1: 이미 계산된 세계 행렬에서 자리만 읽는다(손가락 고르기 안 — setF가 그 손가락 사슬을 갱신하고 손 뼈는 고르기 전에 갱신됨: 값은 wp와 같고 부모 사슬을 다시 계산하지 않는다)
const wpm = b => V().setFromMatrixPosition(b.matrixWorld);

// 제어 뼈대 → 새 몸 연결표. [제어 뼈, 새 뼈, 제어 뼈의 주축·보조축(지역), 새 뼈의 주축·보조축(쉬는 자세의 세계 방향 또는 자식 뼈 쪽)]
const MAP = [];
const T = (o, h) => MAP.push({ o, h, aO: UP, sO: FWD, aH: 'up', sH: 'fwd' });
T('hips', 'pelvis'); T('spine', 'spine_01'); T('chest', 'spine_03'); T('neck', 'neck_01'); T('head', 'Head');
for (const [s, h] of [['L', 'l'], ['R', 'r']]) {
  T(`shoulder.${s}`, `clavicle_${h}`);
  MAP.push({ o: `upperArm.${s}`, h: `upperarm_${h}`, aO: V(0, -1, 0), sO: FWD, aH: `lowerarm_${h}`, sH: 'fwd', limb: 'arm', side: s });
  MAP.push({ o: `foreArm.${s}`, h: `lowerarm_${h}`, aO: V(0, -1, 0), sO: FWD, aH: `hand_${h}`, sH: 'fwd' });
  MAP.push({ o: `hand.${s}`, h: `hand_${h}`, aO: V(0, -1, 0), sO: FWD, aH: `middle_01_${h}`, sH: 'down' }); // 손바닥: 새 몸의 쉬는 자세(T자)에서 손바닥은 아래(−y)
  MAP.push({ o: `upLeg.${s}`, h: `thigh_${h}`, aO: V(0, -1, 0), sO: FWD, aH: `calf_${h}`, sH: 'fwd', limb: 'leg', side: s });
  MAP.push({ o: `leg.${s}`, h: `calf_${h}`, aO: V(0, -1, 0), sO: FWD, aH: `foot_${h}`, sH: 'fwd' });
  MAP.push({ o: `foot.${s}`, h: `foot_${h}`, aO: 'toe', sO: UP, aH: `ball_${h}`, sH: 'up' });
  MAP.push({ o: `toe.${s}`, h: `ball_${h}`, aO: FWD, sO: UP, aH: `ball_leaf_${h}`, sH: 'up' });
}
// HAND_TILT = 잡은 손의 기울기: 물리의 손목 자리와 같은 접촉 틀(rig.js DIM.grip)
// 뗀 손(올라서기)의 손가락: 뿌리·가운데·끝 마디의 굽힘(실험값 — 힘을 뺀 손)
const AIR_CURL = [22, 30, 20].map(x => x * Math.PI / 180);
// 올라서기에서 놓은 손이 잡던 방향을 거두는 구간(K.act.hw의 줄어든 몫 — clipact.js의 ACT.REL_HW와 같은 값을 쓴다)
const ACT_REL = 0.5;
const FING_T = 1.5, FINGERS = ['index', 'middle', 'ring', 'pinky'], WRIST_MAX = (DIM.grip && DIM.grip.wristMax ? DIM.grip.wristMax : 70) * Math.PI / 180, HAND_TILT = (DIM.grip ? DIM.grip.tilt : 14) * Math.PI / 180, FINGER_R = 0.009, FINGER_RH = 0.012, SH_R = 0.075, PRON = 80 * Math.PI / 180, PRON_MAX = 85 * Math.PI / 180, SCAP_UP = 28 * Math.PI / 180, SCAP_FWD = 10 * Math.PI / 180;

// 충돌 뒤 같은 접점을 계속 잡는 동안에는 손 틀을 다시 고르지 않는다.
function impactHandFrame(Hd,K,i){const f=Hd?.impactFrame;if(!f?.owner.active||Hd.st!=='hold'||Hd.edge!==f.edge||Hd.grip.distanceToSquared(f.grip)>1e-6||Hd.goal.distanceToSquared(f.wrist)>4e-6)return null;if(Hd.palmS>.001||(K?.act?.palm?.[i]||0)>.01||(K?.act?.over?.[i]||0)>.01||(K?.act?.pre?.[i]||0)>.01)return null;return f;}

// 연결기를 만든다. ctrl = rig.js의 제어 뼈대(쉬는 자세에서 만들어야 한다 — 모든 뼈의 쉬는 회전이 단위 회전)
export function makeRetarget(ctrl, H) {
  const dirW = (spec, name) => spec === 'up' ? UP.clone() : spec === 'fwd' ? FWD.clone() : spec === 'down' ? V(0, -1, 0) : H.bindP[spec].clone().sub(H.bindP[name]).normalize();
  for (const m of MAP) {
    const qi = H.bindQ[m.h].clone().invert();
    m.aHL = dirW(m.aH, m.h).applyQuaternion(qi); m.sHL = dirW(m.sH, m.h).applyQuaternion(qi);
    m.aOL = m.aO === 'toe' ? ctrl.bones[m.o].children[0].position.clone().normalize() : m.aO.clone(); m.sOL = m.sO.clone();
    m.len = m.limb ? [H.bindP[m.aH].distanceTo(H.bindP[m.h]), H.bindP[m.limb === 'arm' ? `hand_${m.h.slice(-1)}` : `foot_${m.h.slice(-1)}`].distanceTo(H.bindP[m.aH])] : null;
  }
  const by = Object.fromEntries(MAP.map(m => [m.h, m]));
  // 손가락의 굽는 축(지역): 손가락 방향 × 손바닥 쪽(쉬는 자세의 세계) → 각 마디의 지역 축
  const fingerAxis = {};
  for (const h of ['l', 'r']) for (const f of [...FINGERS, 'thumb']) for (let j = 1; j <= 3; j++) { const n = `${f}_0${j}_${h}`, c = `${f}_0${j + 1}${j === 3 ? '_leaf' : ''}_${h}`;
    const dir = H.bindP[c].clone().sub(H.bindP[n]).normalize(), palm = V(0, -1, 0), ax = f === 'thumb' ? dir.clone().cross(V(h === 'l' ? 0.6 : -0.6, -0.8, 0).normalize()) : dir.clone().cross(palm);
    fingerAxis[n] = ax.normalize().applyQuaternion(H.bindQ[n].clone().invert()); }
  // p3d-0.17.7: 손 자세(IWER, MIT)를 마네킹 손가락에 옮겨 잡은 손·짚는 손을 그린다(handfit.js). 사람형 몸(접촉 틀)에서만. OLDHANDPOSE = 전처럼(굽힘 격자·엄지 겨눔)
  const HF = DIM.grip ? makeHandFit(H, fingerAxis) : null;
  const PRD = { l: null, r: null }; // 손바닥 겉 비키기 기록(넘어가는 손 — 시험이 handDbg의 hp.palmRot로 읽음)
  const spine2Fix = H.bindQ.spine_01.clone().slerp(H.bindQ.spine_03, 0.5).invert().multiply(H.bindQ.spine_02);
  const tmp = { maxIKGap: 0 }, armPos0 = Object.fromEntries(['upperarm_l', 'upperarm_r'].map(n => [n, H.bones[n].position.clone()])); // 팔을 곧게 펴려고 옮긴 어깨 자리는 매번 원래 자리에서 다시 시작한다
  // 위팔·아래팔의 표면 표본은 모델마다 한 번 고른다. 어깨 연결부는 검사에서 제외한다.
  const armSamples = Object.fromEntries(['l', 'r'].map(side => {
    const samples = [];
    for (const mesh of H.meshes) {
      const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i += 2) {
        let slot = 0;
        for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, slot)) slot = k;
        const name = mesh.skeleton.bones[skinIndex.getComponent(i, slot)].name;
        if ([`upperarm_${side}`, `lowerarm_${side}`].includes(name) && skinWeight.getComponent(i, slot) > 0.8)
          samples.push({ mesh, index: i, upper: name.startsWith('upper') });
      }
    }
    return [side, samples];
  }));
  const resolveArm = makeArmResolver();
  const torsoShape = makeArmTorso(H);
  let boundSim = null, boundStop = null, cached = null, dirty = false, flushFn = null; const surfaceHistory = new Map();
  // 그림 잇기(blend)의 자세 두 장 — 뼈 목록 순서. PV = 골반(순간이동 판정)
  const BN = H.list, PV = Math.max(0, BN.findIndex(b => b.name === 'pelvis')); let snapA = null, snapB = null, blended = false;
  const takeSnap = (S, tick) => { S = S || { p: BN.map(() => V()), q: BN.map(() => Q()), s: BN.map(() => V()) }; S.tick = tick; BN.forEach((b, i) => { S.p[i].copy(b.position); S.q[i].copy(b.quaternion); S.s[i].copy(b.scale); }); return S; };
  const putSnap = S => BN.forEach((b, i) => { b.position.copy(S.p[i]); b.quaternion.copy(S.q[i]); b.scale.copy(S.s[i]); });
  // 원본(T자)에서 자세를 구성하고, 마지막 팔 보정은 계산 틱의 이전 방향과 제약을 함께 확인한다.
  function apply(fing = [0.3, 0.3], pron = [0, 0], K = null, world = null, gwv = null, clock = boundSim?.tick ?? K?.tick) {
    if (Number.isFinite(clock) && cached?.owner === K && cached.tick === clock) return tmp;
    tmp.arms = {}; tmp.surface = {};
    ctrl.root.updateMatrixWorld(true);
    for (const b of H.list) b.quaternion.copy(H.bindL[b.name]);
    for (const n in armPos0) H.bones[n].position.copy(armPos0[n]);
    H.root.position.set(0, 0, 0); H.root.quaternion.identity(); H.root.updateMatrixWorld(true);
    const qO = n => wq(ctrl.bones[n]), mapQ = m => qO(m.o).multiply(alignQ(m.aHL, m.sHL, m.aOL, m.sOL));
    // ① 골반(자리 + 회전), 척추, 쇄골, 목·머리
    const hipsW = wp(ctrl.bones.hips);
    setWorld(H.bones.pelvis, mapQ(by.pelvis), hipsW); // 새 몸의 골반 = 제어 뼈대의 hips 자리
    setWorld(H.bones.spine_01, mapQ(by.spine_01));
    { const mid = mapQ(by.spine_01).slerp(mapQ(by.spine_03), 0.5); setWorld(H.bones.spine_02, mid.multiply(spine2Fix)); } // spine_02 = 둘의 가운데(쉬는 자세에서 원래 회전이 되도록 고친 값을 곱한다)
    setWorld(H.bones.spine_03, mapQ(by.spine_03)); setWorld(H.bones.neck_01, mapQ(by.neck_01)); setWorld(H.bones.Head, mapQ(by.Head));
    let gap = 0;
    for (const h of ['l', 'r']) {
      setWorld(H.bones[`clavicle_${h}`], mapQ(by[`clavicle_${h}`]));
      // 어깨뼈 리듬(그림만): 팔을 70°보다 높이 들면 쇄골의 바깥 끝을 들어 올린다(머리 위 180°에서 28°), 앞으로 뻗으면 조금 앞으로. 사람은 팔을 들 때 어깨뼈가 함께 돈다 — 없으면 머리 위로 든 팔에서 어깨가 구겨진다.
      //   어깨 관절의 자리가 제어 뼈대보다 몇 cm 올라가지만, 손목은 아래의 IK가 제어 뼈대의 손목 자리에 그대로 맞춘다(접촉은 바뀌지 않는다)
      { const s = h === 'l' ? 'L' : 'R', sx = h === 'l' ? 1 : -1, qc = qO('chest'), qi = qc.clone().invert(), ua = wp(ctrl.bones[`foreArm.${s}`]).sub(wp(ctrl.bones[`upperArm.${s}`])).normalize().applyQuaternion(qi);
        const e = Math.acos(THREE.MathUtils.clamp(-ua.y, -1, 1)) * 180 / Math.PI, up = THREE.MathUtils.clamp((e - 70) / 110, 0, 1) * SCAP_UP, fw = THREE.MathUtils.clamp(ua.z, 0, 1) * SCAP_FWD;
        if (up || fw) { const B = H.bones[`clavicle_${h}`], q0 = wq(B), put = k => setWorld(B, Q().setFromAxisAngle(V(0, 0, 1).applyQuaternion(qc), sx * up * k).multiply(Q().setFromAxisAngle(V(0, 1, 0).applyQuaternion(qc), -sx * fw * k)).multiply(q0));
          // 들린 어깨(어깨 관절 둘레 반지름 7.5cm)가 벽·턱에 들면 덜 든다(p3d-0.10.1, GPT 지적 "표시 쪽 쇄골 보정 뒤의 팔 형상도 충돌 검증에"): 1 → 0.66 → 0.33 → 0 가운데 들지 않는 가장 큰 것
          // p3d-0.11.2(사용자 지적: 한 손으로 매달린 팔이 "편 것도 굽힌 것도 아닌" 꺾인 모양): 어깨를 든 만큼 마네킹의 어깨–손목 거리가 짧아져, 계산 쪽 팔은 거의 다 폈는데(166~169°) 마네킹 팔은 117~139°로 굽고
          //   굽는 쪽의 기준이 없어 팔꿈치가 1초 사이에 바깥 → 반대쪽으로 넘어갔다. 마네킹 팔이 계산 쪽 팔보다 더 굽지 않는 만큼만 든다(펴진 비율이 계산 쪽보다 0.5% 넘게 작아지지 않는 가장 큰 들기. 2%로 두었을 때는 마네킹 팔이 155°로 아직 굽어 보였다)
          const ext = () => { if (globalThis.OLDSCAP) return true; const t = wp(ctrl.bones[`hand.${s}`]), [l1, l2] = by[`upperarm_${h}`].len, rc = wp(ctrl.bones[`upperArm.${s}`]).distanceTo(t) / (DIM.upperArm + DIM.foreArm); return wp(H.bones[`upperarm_${h}`]).distanceTo(t) / (l1 + l2) >= Math.min(rc, 0.995) - 0.005; };
          let kk = 1; put(1); for (let j = 9; j >= 0; j--) { if (ext()) break; kk = j / 10; put(kk); }
          if (world) { const nb = world.boxes.filter(bx => bx.kind !== 'floor'), hit = () => { const p = wp(H.bones[`upperarm_${h}`]); return nb.some(bx => inBox(p, bx, SH_R) > 0); };
            for (const k of [0.66, 0.33, 0].filter(k => k < kk)) { if (!hit()) break; put(k); } } } }
      // ② 팔: 어깨 → 제어 뼈대의 손목 자리로 IK. 굽는 쪽 = 제어 뼈대의 팔꿈치 쪽(팔이 거의 펴지면 제어 뼈의 앞 축이 정하는 쪽)
      for (const [up, lo, end] of [[`upperarm_${h}`, `lowerarm_${h}`, `hand_${h}`], [`thigh_${h}`, `calf_${h}`, `foot_${h}`]]) {
        const mU = by[up], mL = by[lo], s = mU.side, arm = mU.limb === 'arm', oU = ctrl.bones[mU.o], oL = ctrl.bones[mL.o], oE = ctrl.bones[arm ? `hand.${s}` : `foot.${s}`];
        // 잡기 전환에서 어깨를 옆으로 조금 열고, 손이 닿는 범위와 지형 여유를 검사한다.
        if (arm && K?.act?.plan?.brace && !globalThis.OLDCCREACHSTART) {
          const shoulder = H.bones[up], origin = wp(shoulder), target = wp(oE);
          const outward = V(h === 'l' ? 1 : -1, 0, 0).applyQuaternion(qO('chest'));
          const u = THREE.MathUtils.clamp(K.act.f / (K.act.P.c.n - 1), 0, 1);
          const shift = 0.04 * THREE.MathUtils.smoothstep(u, 0, 0.18) * (1 - THREE.MathUtils.smoothstep(u, 0.60, 1));
          for (const scale of [1, 0.5]) {
            const candidate = origin.clone().addScaledVector(outward, shift * scale);
            // 발보다 안쪽으로 뻗는 턱은 어깨도 턱 쪽으로 전진시켜 가슴 옆의 팔 여유를 만든다.
            const feetDepth = K.act.plan.fb1.reduce((sum, point) => sum + point.dot(K.act.n), 0) * 0.5;
            const handDepth = K.act.plan.hw1.reduce((sum, point) => sum + point.dot(K.act.n), 0) * 0.5;
            if (!globalThis.OLDCCREACHSHOULDER && feetDepth - handDepth > 0.20) {
              candidate.addScaledVector(K.act.n, -shift * scale);
            }
            if (candidate.distanceTo(target) > (mU.len[0] + mU.len[1]) * 0.995) continue;
            if (world?.boxes.some(box => box.kind !== 'floor' && inBox(candidate, box, SH_R) > 0)) continue;
            setWorld(shoulder, wq(shoulder), candidate);
            break;
          }
        }
        const a = wp(H.bones[up]), t = wp(oE), [l1, l2] = mU.len, d0 = t.clone().sub(a), dist = d0.length(), u = d0.clone().normalize();
        const midO = wp(oL), pole = midO.clone().sub(wp(oU)); pole.addScaledVector(u, -pole.dot(u));
        const qU = mapQ(mU), fold = V().copy(mU.aHL).applyQuaternion(qU); // 회전만 옮겼을 때 위 마디가 향하는 쪽
        if (pole.lengthSq() < 1e-6) pole.copy(fold).addScaledVector(u, -fold.dot(u));
        if (pole.lengthSq() < 1e-8) pole.copy(V(0, 0, 1).applyQuaternion(qU)).addScaledVector(u, -V(0, 0, 1).applyQuaternion(qU).dot(u));
        pole.normalize();
        // p3d-0.11.2: 계산 쪽 팔이 98% 넘게 펴졌으면(매달린 팔) 그림에서는 곧게 편다 — 물리의 팔 길이 한계가 뼈 길이의 99.5%라 다 편 팔도 168°로 12° 굽어 보였다.
        //   손목 자리는 그대로 두고 마네킹 어깨를 팔을 따라 손목 쪽으로 모자란 만큼(최대 약 8mm) 옮긴다. 다리는 그대로(디딘 다리는 굽어 있는 것이 보통이다)
        if (arm && !globalThis.OLDSTRAIGHT) { const rc = wp(oU).distanceTo(t) / (DIM.upperArm + DIM.foreArm), w = THREE.MathUtils.clamp((rc - 0.98) / 0.015, 0, 1), want = (l1 + l2) * 0.9999;
          if (w > 0 && dist < want) { const shf = Math.min(want - dist, 0.012) * w; a.addScaledVector(u, -shf); H.bones[up].parent.updateMatrixWorld(true); setWorld(H.bones[up], wq(H.bones[up]), a); } }
        const d1 = t.clone().sub(a).length();
        const dd = THREE.MathUtils.clamp(d1, Math.abs(l1 - l2) + 1e-4, (l1 + l2) * 0.9999), ca = THREE.MathUtils.clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1);
        const mid = a.clone().addScaledVector(u, l1 * ca).addScaledVector(pole, l1 * Math.sqrt(1 - ca * ca)), endP = a.clone().addScaledVector(u, dd);
        gap = Math.max(gap, Math.max(0, d1 - dd));
        setWorld(H.bones[up], alignQ(mU.aHL, mU.sHL, mid.clone().sub(a), V().copy(mU.sOL).applyQuaternion(qO(mU.o))));
        setWorld(H.bones[lo], alignQ(mL.aHL, mL.sHL, endP.clone().sub(mid), V().copy(mL.sOL).applyQuaternion(qO(mL.o))));
        // ③ 손·발: 제어 뼈의 회전을 옮긴다
        setWorld(H.bones[end], mapQ(by[end]));
        if (arm) { // 손목의 비틀림을 아래팔과 절반씩: 아래팔을 제 축으로 돌린다(손은 세계에서 그대로)
          // 잡은 손(p3d-0.10.1): 손바닥이 턱 앞면을 보게 세운다(손가락 쪽 = 위, 앞면을 따라). 손목은 아래팔에서 70°까지만 꺾는다. 0.10.0은 제어 뼈의 손(손목 → 턱 모서리 쪽)을 그대로 옮겨 두꺼운 손바닥이 턱에 3.5cm 들어갔다
          const Hd = K ? K.hands[h === 'l' ? 0 : 1] : null;
          const pin=impactHandFrame(Hd,K,h==='l'?0:1);if(pin)setWorld(H.bones[end],pin.q.clone().multiply(alignQ(by[end].aHL,by[end].sHL,by[end].aOL,by[end].sOL)));
          // p3d-0.10.2: 놓은 손도(턱을 기억하고 세움 값이 남아 있으면) 같은 틀로 세운다 — 세움 값(S.gw)은 계산 걸음에서 턱과의 거리로 줄어든다
          if (!pin && Hd && Hd.edge && (Hd.st === 'hold' || Hd.st === 'reach' || (DIM.grip && gwv && gwv[h === 'l' ? 0 : 1] > 0.01))) { const n = Hd.n.clone().setY(0).normalize(), up = UP.clone().addScaledVector(n, -UP.dot(n)).normalize().multiplyScalar(Math.cos(HAND_TILT)).addScaledVector(n, -Math.sin(HAND_TILT)).normalize(), fa = V().copy(mL.aHL).applyQuaternion(wq(H.bones[lo])).normalize();
            let fd = up.clone(); const a = fd.angleTo(fa); if (a > WRIST_MAX) fd = fa.clone().lerp(fd, WRIST_MAX / a).normalize();
            // 세우는 정도는 손가락 굽힘 값(S.fing — 계산 걸음에서 0 → 1로 0.1초쯤에 오른다)을 따라간다. 한 걸음에 세우면 잡는 걸음에 아래팔이 크게 돌았다(6,674°/s — human_check로 찾음)
            const gw = gwv ? gwv[h === 'l' ? 0 : 1] : THREE.MathUtils.clamp((fing[h === 'l' ? 0 : 1] - 0.3) / 0.7, 0, 1); // p3d-0.17.12(OLDACTSEAM = 전처럼): 올라서기에서 모서리를 놓은 손은 세움 값이 남아 있는 0.4초 동안 잡던 방향(손바닥이 벽 쪽)과 동작의 손(150° 떨어진 방향) 사이에서 두 번 뒤집혔다(0.03초에 100°).
            //   ① 손목이 윗면 위로 올라온 몫(K.act.over — clipact가 그 손을 윗면을 짚는 쪽으로 둔다)만큼, ② 놓은 몫(K.act.hw가 1 → 0.5로 줄어드는 0.2초쯤)만큼 잡던 방향을 거둔다 — 그 사이 제어 뼈의 손은 짚는 방향으로 미리 돈다(clipact의 pre)
            const actS = K && K.act && K.act.pl && K.act.hw && !globalThis.OLDACTSEAM, relA = !actS ? 0 : Math.max(K.act.over ? K.act.over[h === 'l' ? 0 : 1] : 0, Hd.st !== 'hold' ? THREE.MathUtils.smoothstep(1 - (K.act.hw[h === 'l' ? 0 : 1] || 0), 0, ACT_REL) : 0);
            setWorld(H.bones[end], wq(H.bones[end]).slerp(alignQ(by[end].aHL, by[end].sHL, fd, n.clone().negate()), gw * gw * (3 - 2 * gw) * (1 - relA))); }
          // p3d-0.17.8 손바닥 누르기(물리 palmTick의 h.palmS · 고른 손가락 쪽 h.palmGeo.f — 읽기만): 손바닥이 아래, 손가락이 그쪽을 보게 옮겨 간 몫만큼 돌린다. 아래팔 비틀림 나누기 앞에서(손목에 몰리지 않게)
          //   첫 토막(손목이 앞면 밖 경유점까지 오름 — 몸 자리 · 누르기의 처음): 잡은 손을 모서리 축 둘레로 넘긴다(climb.js palmHandDir와 같은 몫·각). 둘째 토막: 손바닥이 아래, 손가락이 고른 쪽
          //   첫 토막의 끝 = 손바닥이 아래, 손가락이 벽 쪽(수평) — 잡은 손의 방향에서 그 방향으로 섞는다(잡은 손은 손목 한계로 이미 덜 세워져 있을 수 있어 일정한 각만큼 돌리면 손바닥이 기울어 턱에 3cm 들었다)
          if (Hd && Hd.st === 'hold' && Hd.palmS > 0.001 && Hd.palmGeo) { const G = Hd.palmGeo, P = palmHandDir(Hd, V(0, 1, 0)), mjk = P.m1;
            // 첫 토막 끝의 손가락 쪽 = 아래팔의 수평 방향(벽 쪽과 60° 안으로 모음) — 늘 벽 정면으로 돌리면 팔꿈치가 옆에 있는 손의 손목이 옆으로 55~74° 꺾였다(오른손, palm_press 드릴 설정). OLDPALMDEV = 벽 정면
            let f1 = G.n.clone().negate(); if (!globalThis.OLDPALMDEV) { const fh = wp(H.bones[end]).sub(wp(H.bones[lo])).setY(0); if (fh.lengthSq() > 1e-6) { fh.normalize(); const a = fh.angleTo(f1), amax = 60 * Math.PI / 180; f1 = a > amax ? f1.clone().lerp(fh, amax / a).normalize() : fh; } }
            const qA = wq(H.bones[end]).slerp(alignQ(by[end].aHL, by[end].sHL, f1, V(0, -1, 0)), mjk); setWorld(H.bones[end], P.k > 0 && G.f ? qA.slerp(alignQ(by[end].aHL, by[end].sHL, G.f, V(0, -1, 0)), P.k) : qA);
            // 그림만(p3d-0.17.8): 손바닥 겉(handfit palmPts)이 턱에 2mm 넘게 들면 모서리 축 둘레로 ±2°씩 돌려 들지 않는 가장 가까운 각(손목 한계 안, 40°까지) — 잡은 손의 기울기 그대로 손목이 올라가면
            //   손바닥 윗부분이 윗면에 7.9mm 들었다(palm_press 드릴 설정, 첫 토막의 처음). 물리의 손목 자리는 그대로. OLDPALMCLEAR = 돌리지 않음
            PRD[h] = null; if (HF && world && !globalThis.OLDPALMCLEAR) { const pw0 = wp(H.bones[end]), nb = world.boxes.filter(bx => bx.kind !== 'floor' && inBox(pw0, bx, 0.30) > 0), q0 = wq(H.bones[end]), fa0 = pw0.clone().sub(wp(H.bones[lo])).normalize();
              if (nb.length && HF.palmPen(h, nb, pw0, q0) > 0.002) { let qb = null; const wa0 = HF.S[h].fingF.clone().applyQuaternion(q0).angleTo(fa0); for (let d = 2; d <= 40 && !qb; d += 2) for (const sg of [1, -1]) { const q = Q().setFromAxisAngle(G.t, sg * d * Math.PI / 180).multiply(q0); if (HF.S[h].fingF.clone().applyQuaternion(q).angleTo(fa0) > Math.max(WRIST_MAX, wa0 + 1e-3)) continue; if (HF.palmPen(h, nb, pw0, q) <= 0.002) { qb = q; break; } }
                PRD[h] = { pen0: +(HF.palmPen(h, nb, pw0, q0) * 1000).toFixed(1), wa0: +(wa0 * 180 / Math.PI).toFixed(0), ok: !!qb }; if (qb) setWorld(H.bones[end], qb); } } }
          const B = H.bones[lo], ax = V().copy(mL.aHL).applyQuaternion(wq(B)).normalize(), handQ = wq(H.bones[end]);
          const rel = wq(B).invert().multiply(handQ).multiply(H.bindQ[lo].clone().invert().multiply(H.bindQ[end]).invert()), tw = twistAbout(rel, mL.aHL); if (globalThis.__HTW) globalThis.__HTW.push([h, tw * 180 / Math.PI]);
          // p3d-0.11.8: 비틀림이 ±180°를 넘나들면 반으로 나눈 아래팔 몫이 한 걸음에 180° 건너뛰었다(아래팔 21,500°/s, human_check fb·캡처 reach4·h5). 150°를 넘으면 아래팔 몫을 0으로 줄여 간다(손은 세계에서 그대로). OLDTWSPLIT = 전처럼
          // p3d-0.17.9 손바닥으로 짚은·누르는 손은 비틀림을 아래팔이 다 가져간다(짚는 무게만큼 0.5 → 1): 손목이 90° 가까이 젖혀지면 아래팔 축이 손바닥에 서므로, 손목에 남긴 절반의 비틀림이 손에서는 옆 꺾임으로 보였다
          //   (정상 a05 오른손: 아래팔이 손에 대해 옆으로 기운 각은 1~8°인데 손목 각의 꺾임은 28~58°로 읽힘). 사람의 손목은 비틀리지 않는다 — 아래팔이 돈다. 손의 자리·방향은 그대로(그림만). OLDTWPALM = 전처럼 절반
          const iH = h === 'l' ? 0 : 1, HdT = K ? K.hands[iH] : null, twP = globalThis.OLDTWPALM || !HF ? 0 : Math.max(K && K.act && K.act.palm && !globalThis.OLDACTPALM ? HF.sm((K.act.palm[iH] - 0.1) / 0.4) : 0, HdT && HdT.st === 'hold' && HdT.palmS > 0.001 && HdT.palmGeo && HdT.palmGeo.f ? palmHandDir(HdT, V(0, 1, 0)).k : 0);
          const twK = (globalThis.OLDTWSPLIT ? 0.5 : 0.5 * THREE.MathUtils.clamp((Math.PI - Math.abs(tw)) / (Math.PI / 6), 0, 1)) * (1 + twP);
          // 아래팔이 위팔에 대해 돈 각(쉬는 자세에서)이 PRON_MAX를 넘지 않는 데까지만 더 가져간다(절반 몫보다 줄이지는 않는다 — 전과 같게)
          let twA = tw * twK; if (twP > 0) { const un = `upperarm_${h}`, tF0 = twistAbout(H.bindQ[un].clone().invert().multiply(H.bindQ[lo]).invert().multiply(wq(H.bones[un]).invert().multiply(wq(B))), mL.aHL), half = tw * twK / (1 + twP), lim = THREE.MathUtils.clamp(tF0 + twA, -PRON_MAX, PRON_MAX) - tF0; twA = Math.abs(lim) < Math.abs(half) || lim * half < 0 ? half : lim; }
          setWorld(B, Q().setFromAxisAngle(ax, twA).multiply(wq(B))); setWorld(H.bones[end], handQ);
          // 놓인 손: 손바닥이 몸 쪽을 보게 아래팔째 돌린다(PRON). 손목 = 아래팔과 같은 만큼 → 비틀림이 손목에 몰리지 않는다
          let pr = pron[h === 'l' ? 0 : 1] * PRON * (h === 'l' ? 1 : -1);
          // 지상 빈손은 이미 클립에서 자연스럽게 돌아 있을 수 있다. 고정 80°를 더하지 않고 현재 손바닥과 몸 안쪽 사이의 회전만 쓴다.
          const restHand = K && !K.on && !K.act && Hd?.st === 'free' && !globalThis.OLDGROUNDHAND;
          if (restHand) {
            const palm = by[end].sHL.clone().applyQuaternion(handQ), inward = wp(H.bones.pelvis).sub(wp(H.bones[end]));
            // p3d-0.19.2(사용자: 벽 앞에서 뛸 때 손바닥이 벽 반대쪽): 두 손을 위로 뻗고 뛰는 동안(body.reach — 그림은 읽기만)은 몸 안쪽 대신 몸 앞(벽 쪽)을 보게 — 머리 위 손에서 '몸 안쪽'은 벽 반대쪽이었다
            inward.y = 0; const rB = boundSim && boundSim.body && boundSim.body.reach ? THREE.MathUtils.clamp(boundSim.clip ? boundSim.clip.reachW || 0 : 1, 0, 1) : 0;
            if (rB > 0 && inward.lengthSq() > 1e-8) { const yw = boundSim.body.yaw; inward.normalize().lerp(V(Math.sin(yw), 0, Math.cos(yw)), rB); }
            palm.addScaledVector(ax, -palm.dot(ax)); inward.addScaledVector(ax, -inward.dot(ax));
            pr = palm.lengthSq() > 1e-6 && inward.lengthSq() > 1e-6 ? Math.atan2(ax.dot(palm.clone().cross(inward)), palm.dot(inward)) : 0;
            pr = THREE.MathUtils.clamp(pr, -PRON, PRON) * pron[h === 'l' ? 0 : 1];
          }
          if (pr) { const tq = Q().setFromAxisAngle(ax, pr * (restHand ? 1 : 0.6)); setWorld(B, tq.clone().multiply(wq(B))); setWorld(H.bones[end], Q().setFromAxisAngle(ax, pr).multiply(handQ)); }
        } else setWorld(H.bones[`ball_${h}`], mapQ(by[`ball_${h}`]));
      }
      // ④ 손가락
      const c = fing[h === 'l' ? 0 : 1], k = [70, 25, 12].map(x => x * Math.PI / 180), rel = [15, 22, 14].map(x => x * Math.PI / 180), open = [4, 6, 4].map(x => x * Math.PI / 180);
      const newHP = !!(HF && world && !globalThis.OLDHANDPOSE), Hd = K ? K.hands[h === 'l' ? 0 : 1] : null, box = Hd && Hd.st === 'hold' && Hd.edge && !newHP ? Hd.edge.box : null; // 새 손 자세는 아래 고리를 놓인 손처럼 돌린 뒤(잡기 전·놓은 뒤의 모양) 그 위에 섞는다
      const setF = (f, a1, a2, a3) => { [a1, a2, a3].forEach((ang, j) => { const n = `${f}_0${j + 1}_${h}`; H.bones[n].quaternion.copy(H.bindL[n]).multiply(Q().setFromAxisAngle(fingerAxis[n], ang)); }); H.bones[`${f}_01_${h}`].updateMatrixWorld(true); };
      for (const f of [...FINGERS, 'thumb']) {
        const ang = j => (c >= 0.3 ? rel[j] + (k[j] - rel[j]) * (c - 0.3) / 0.7 : open[j] + (rel[j] - open[j]) * c / 0.3) * (f === 'thumb' ? 0.5 : 1);
        if (!world) { setF(f, ang(0), ang(1), ang(2)); continue; }
        // 잡은 손의 엄지(p3d-0.17.7, 사용자 "손가락 모양 이상함" — 주먹에서 엄지만 곧게 손 밖으로 뻗어 높은 턱에서는 위로, 낮은 턱에서는 아래로 솟았다):
        //   쉬는 자세의 엄지는 손가락 쪽으로 뻗으며 손바닥 쪽과 옆으로 45° 벌어져 있어(잰 것) 굽힘만으로는 손 밖에 남는다. 엄지 뿌리를 굽힌 검지 가운데 마디의 바깥(손바닥 가운데에서 1.2cm 밖)으로 겨누고,
        //   남는 길이만큼 둘째·끝마디를 굽힌다(5°마다, 두 번 다시 겨눔). 턱·벽에 들면 옛 길로. 잡는 무게(gw)로 섞는다. OLDTHUMB = 전처럼
        if (box && f === 'thumb' && world && !globalThis.OLDTHUMB) {
          const T1 = H.bones[`thumb_01_${h}`], nb = world.boxes.filter(bx => bx.kind !== 'floor' && inBox(wp(H.bones[`hand_${h}`]), bx, 0.30) > 0);
          const mid = wp(H.bones[`index_02_${h}`]).lerp(wp(H.bones[`index_03_${h}`]), 0.5).lerp(wp(H.bones[`middle_02_${h}`]).lerp(wp(H.bones[`middle_03_${h}`]), 0.5), 0.35), pc = wp(H.bones[`middle_01_${h}`]).lerp(wp(H.bones[`hand_${h}`]), 0.5), tgt = mid.clone().addScaledVector(mid.clone().sub(pc).normalize(), 0.012);
          const aim = () => { T1.updateMatrixWorld(true); const b0 = wp(T1), tip = wp(H.bones[`thumb_04_leaf_${h}`]), d0 = tip.sub(b0).normalize(), d1 = tgt.clone().sub(b0).normalize(); setWorld(T1, Q().setFromUnitVectors(d0, d1).multiply(wq(T1))); T1.updateMatrixWorld(true); };
          const curl = c => { for (const [b, k] of [['thumb_02', 1], ['thumb_03', 0.7]]) { const n = `${b}_${h}`; H.bones[n].quaternion.copy(H.bindL[n]).multiply(Q().setFromAxisAngle(fingerAxis[n], c * k)); } };
          const wG = gwv ? gwv[h === 'l' ? 0 : 1] : THREE.MathUtils.clamp((c - 0.3) / 0.7, 0, 1), q0 = T1.quaternion.clone();
          setF(f, ang(0), ang(1), ang(2)); const qa = T1.quaternion.clone(), qb2 = H.bones[`thumb_02_${h}`].quaternion.clone(), qb3 = H.bones[`thumb_03_${h}`].quaternion.clone();
          let bC = 0, bD = 9; for (let a = 0; a <= 90; a += 5) { T1.quaternion.copy(qa); curl(a * Math.PI / 180); aim(); aim(); const dd = wp(H.bones[`thumb_04_leaf_${h}`]).distanceTo(tgt); if (dd < bD) { bD = dd; bC = a; } }
          T1.quaternion.copy(qa); curl(bC * Math.PI / 180); aim(); aim();
          const pts = ['thumb_02', 'thumb_03', 'thumb_04_leaf'].map(k => wp(H.bones[`${k}_${h}`])), pen = Math.max(0, ...pts.flatMap(p => nb.map(bx => inBox(p, bx, FINGER_R))));
          if (pen > 0.004) { T1.quaternion.copy(qa); H.bones[`thumb_02_${h}`].quaternion.copy(qb2); H.bones[`thumb_03_${h}`].quaternion.copy(qb3); T1.updateMatrixWorld(true); }
          else if (wG < 1) { T1.quaternion.copy(qa.clone().slerp(T1.quaternion, wG)); H.bones[`thumb_02_${h}`].quaternion.copy(qb2.clone().slerp(H.bones[`thumb_02_${h}`].quaternion, wG)); H.bones[`thumb_03_${h}`].quaternion.copy(qb3.clone().slerp(H.bones[`thumb_03_${h}`].quaternion, wG)); T1.updateMatrixWorld(true); }
          if (globalThis.THUMBDBG) globalThis.THUMBDBG.push({ h, d: bD, c: bC, pen, wG });
          continue; }
        if (!box || f === 'thumb') { // 엄지는 잡은 손에서도 이 길(정한 굽힘에 가깝게, 들면 덜 드는 쪽) // 놓인·뻗는 손(p3d-0.10.1): 새 몸의 손이 제어 뼈대보다 6cm 길어 손가락이 벽에 들었다(9.9cm) → 정한 굽힘에서 들면 덜 드는 굽힘 가운데 정한 값에 가장 가까운 것
          const hw0 = wp(H.bones[`hand_${h}`]); setF(f, ang(0), ang(1), ang(2)); const nb = world.boxes.filter(bx => bx.kind !== 'floor' && inBox(hw0, bx, 0.30) > 0); if (!nb.length) continue;
          const pts = () => [`${f}_02_${h}`, `${f}_03_${h}`, `${f}_04_leaf_${h}`].map(nm => wpm(H.bones[nm])).concat(DIM.grip && f === 'thumb' ? [wpm(H.bones[`${f}_01_${h}`]).lerp(wpm(H.bones[`${f}_02_${h}`]), 0.5)] : []); // p3d-0.10.2: 엄지는 뿌리 마디(01) 가운데도 본다 — 잡은 손의 엄지 뿌리가 턱 앞면에 11mm 들었다(grip_check)
          const penAt = () => Math.max(0, ...pts().flatMap(p => nb.map(bx => inBox(p, bx, FINGER_R))));
          if (penAt() <= 1e-4) continue; const base = ang(0); let bst = null;
          // p3d-0.11.7(자세 정리 ⑪): 잡지 않은 손(뻗는 손·놓인 손·땅의 손)은 편 손가락이 든 깊이에 비례해 굽힌다(1.5cm에 110°까지 — 3cm·45°는 잡기 직전 손이 턱에 11~25mm, 2cm·90°는 놓은 뒤 10mm·다시 잡기 직전 20mm 들었다) — "들지 않는 가장 가까운 굽힘"은 손이 움직이면 답이 10° ↔ 120° 사이를 걸음마다 오가 손가락이 떨었다(reach1 5.48~5.53초, 0.1초에 오간 길 493°; 땅에서 늘어뜨린 손 u9 9.08초 453°). 깊이는 손 자리에 따라 이어서 바뀌므로 튀지 않는다. OLDFINGSM = 전처럼
          // p3d-0.17.3: 손바닥으로 윗면을 짚는 손(올라서기의 K.act.palm)은 묻힌 만큼 굽히지 않고 편다(묻히지 않을 때까지 2°씩, −25°까지) — 굽히면 짚은 손이 주먹이 됐다. 짚기 무게로 섞는다. OLDACTPALM = 전처럼
          const pal = K && K.act && K.act.palm && !globalThis.OLDACTPALM ? K.act.palm[h === 'l' ? 0 : 1] : 0;
          if (!globalThis.OLDFINGSM && !(Hd && Hd.st === 'hold')) { const p0 = penAt(); let rP = base + Math.min(1, p0 / (globalThis.FING_PG ?? 0.015)) * (globalThis.FING_PMAX ?? 110) * Math.PI / 180;
            let rFl = base; if (pal > 0.1) { let rB = base; for (let r = base; r >= -25.5 * Math.PI / 180; r -= 2 * Math.PI / 180) { rB = r; setF(f, r, r * 0.35, r * 0.2); if (penAt() <= 0.001) break; } const k = Math.min(1, (pal - 0.1) / 0.4), ks = k * k * (3 - 2 * k); rP += (rB - rP) * ks; rFl = base + (rB - base) * ks; }
            // p3d-0.17.12(GPT 0.17.9 검토 ②, OLDACTSEAM = 전처럼): 올라서기에서 짚었다 뗀 손(K.act.pl의 ka)은 묻힌 만큼 굽히지 않고 네 손가락을 함께 가볍게 굽힌 모양(AIR_CURL)으로 — 뜬 손의 손가락이 주먹처럼 접혔다가(굽힘 합 190°)
            //   손이 돌면서 하나씩 펴졌다(오른손 2.66~2.73초 검지부터 · 왼손 3.0~3.3초 새끼부터 — "검지만 펴지는 컷"). 손끝이 윗면에 닿지 않게 하는 것은 손의 자리·숙인 각이 한다(clipact의 HAND_LM)
            const air = K && K.act && K.act.pl && !globalThis.OLDACTSEAM ? HF.sm(K.act.pl[h === 'l' ? 0 : 1].ka || 0) : 0;
            //   떼는 동안에는 묻힌 만큼 굽히는 몫(rP)을 쓰지 않고 편 손(rFl)에서 곧장 간다 — 짚는 무게가 먼저 빠지며 굽힘 합이 24° → 101° → 75°로 한 번 솟았다
            if (air > 0) { const tk = f === 'thumb' ? 0.5 : 1, A3 = [rFl, rFl * 0.35, rFl * 0.2].map((v, j) => v + (AIR_CURL[j] * tk - v) * air); setF(f, A3[0], A3[1], A3[2]); continue; }
            setF(f, rP, rP * 0.35, rP * 0.2); continue; }
          if (!globalThis.OLDFINGAV) { // p3d-0.11.6: 정한 굽힘에서 가장 조금 바꾼 들지 않는 굽힘(2°마다, 굽히는 쪽을 먼저. 턱으로 뻗는 손은 굽히는 쪽만 — 펴는 쪽과 번갈아 고르면 걸음마다 앞뒤로 떤다). 0.11.5까지는 10° 격자에서 "덜 듦 + 바꾼 양"의 값으로 골라 들기 직전의 두 끝(−20°와 110°)이 걸음마다 바뀌었다 — 뻗는 손의 손가락이 14,580°/s로 떨었다(test/hand_flip.mjs)
            const lo = -20 * Math.PI / 180, hi = 110 * Math.PI / 180, stp = 2 * Math.PI / 180;
            for (let dd = stp; dd <= hi - lo + 1e-6 && !bst; dd += stp) for (const r of (Hd && Hd.st === 'reach' && Hd.edge ? [base + dd] : [base + dd, base - dd])) { if (r < lo || r > hi) continue; setF(f, r, r * 0.35, r * 0.2); const pn = penAt(); if (pn <= 0.001) { bst = { r }; break; } if (!bst || pn < (bst.pn ?? 9)) bst = { r, pn, miss: true }; }
            if (bst && bst.miss) { let b2 = null; for (let a = -20; a <= 110; a += 2) { const r = a * Math.PI / 180; setF(f, r, r * 0.35, r * 0.2); const pn = penAt(), sc = pn * 1000 + Math.abs(r - base) * 2; if (!b2 || sc < b2.sc) b2 = { r, sc }; } bst = b2; } }
          else for (let a = -20; a <= 110; a += 10) { const r = a * Math.PI / 180; setF(f, r, r * 0.35, r * 0.2); const pn = penAt(), sc = pn * 1000 + Math.abs(r - base) * 2; if (!bst || sc < bst.sc) bst = { r, sc }; }
          setF(f, bst.r, bst.r * 0.35, bst.r * 0.2); continue; }
        // 잡은 손가락(p3d-0.10.1): 첫 마디를 0~110°(가운데·끝 마디는 0.35·0.2배)로 놓아 보고, 마디 자리가 턱 상자(손가락 굵기만큼 부풀림)에 들지 않는 가장 큰 굽힘을 고른다 — 손가락이 턱 윗면을 덮는다.
        //   모두 들면 가장 덜 드는 것. 0.10.0은 정해진 각(70°·25°·12°)으로 굽혀 손가락이 턱에 들었다
        let best = null; const hw = wp(H.bones[`hand_${h}`]), near = world ? world.boxes.filter(bx => bx.kind !== 'floor' && inBox(hw, bx, 0.30) > 0) : [box]; // 손목 30cm 안의 상자 모두(잡은 턱 뒤의 벽도)
        let cand = null;
        if (DIM.grip) { // p3d-0.10.2(사람형 몸, 접촉 틀): 첫 마디 굽힘(0~110°)과 가운데·끝 마디의 비(0~0.6)를 함께 찾아, 마디가 턱에 들지 않으면서 끝 마디 가운데(패드)가 잡은 턱의 겉에 가장 가까운 것을 고른다.
          //   0.10.1은 비를 0.35·0.2로 묶어 "들지 않는 가장 큰 굽힘"을 골랐다 — 첫 마디가 윗면 가까이 오면 끝 마디가 먼저 윗면에 닿아 손가락이 서 있는 채로 멈췄다(틈 6~24mm)
          //   마디 자리뿐 아니라 마디 사이의 가운데도 본다(마디 사이 메시가 윗면에 9mm 들었다). 마네킹 손가락의 굵기에 맞춰 반지름 FINGER_RH
          for (const rr of [0, 0.15, 0.3, 0.45, 0.6]) for (let a = 0; a <= 110; a += 5) { const r = a * Math.PI / 180; setF(f, r, r * rr, r * rr * 0.6); let pen = 0;
            const J = [`${f}_01_${h}`, `${f}_02_${h}`, `${f}_03_${h}`, `${f}_04_leaf_${h}`].map(nm => wpm(H.bones[nm])), pts = [J[1], J[2], J[3], J[0].clone().lerp(J[1], 0.5), J[1].clone().lerp(J[2], 0.5), J[2].clone().lerp(J[3], 0.5)];
            for (const p of pts) for (const bx of near) pen = Math.max(pen, inBox(p, bx, FINGER_RH));
            const pad = wpm(H.bones[`${f}_03_${h}`]).lerp(wpm(H.bones[`${f}_04_leaf_${h}`]), 0.5), gap = (box.arenaRotation ? arenaPoseDistance(box, pad) : Math.sqrt(Math.max(box.min.x - pad.x, 0, pad.x - box.max.x) ** 2 + Math.max(box.min.y - pad.y, 0, pad.y - box.max.y) ** 2 + Math.max(box.min.z - pad.z, 0, pad.z - box.max.z) ** 2)) - FINGER_RH;
            const sc = pen * 4000 + Math.abs(gap - 0.003) * 1000 + Math.abs(rr - 0.3) * 2; if (!best || sc < best.sc) best = { a, rr, sc }; (cand || (cand = [])).push([a, rr, sc]); }
          // p3d-0.11.7(⑪): 격자의 가장 좋은 칸 하나가 아니라 가장 좋은 칸 둘레(값 차이 FING_T 안)의 무게 평균 — 손이 조금씩 움직일 때 가장 좋은 칸이 이웃 칸과 번갈아 바뀌어 손가락이 떨었다(h3 5.4초, 0.1초에 오간 길 83°). OLDFINGSM = 전처럼
          if (!globalThis.OLDFINGSM && !globalThis.NOFINGSOFT && cand) { let wS = 0, aS = 0, rS = 0; for (const [a, rr, sc] of cand) { const w = Math.exp(-(sc - best.sc) / FING_T); wS += w; aS += w * a; rS += w * rr; } best = { a: aS / wS, rr: rS / wS, sc: best.sc }; }
          // p3d-0.11.7(⑪): 잡는 순간 고른 굽힘으로 한 걸음에 가지 않고, 손을 세우는 값(S.gw — 계산 걸음에서 정함, 없으면 S.fing)을 따라 편 굽힘에서 옮겨 간다(처음에 S.fing을 따랐더니 손은 다 섰는데 손가락은 아직 펴져 끝이 턱에서 127mm — human_check, 0.11.7에서 놓침)(잡는 걸음에 첫 마디가 110° 튀었다, u7 0.608초). OLDFINGSM = 전처럼
          const r = best.a * Math.PI / 180, wG = globalThis.OLDFINGSM || globalThis.NOFINGBLEND ? 1 : gwv ? gwv[h === 'l' ? 0 : 1] : THREE.MathUtils.clamp((c - 0.3) / 0.7, 0, 1), r0 = ang(0); setF(f, r0 + (r - r0) * wG, r0 * 0.35 + (r * best.rr - r0 * 0.35) * wG, r0 * 0.2 + (r * best.rr * 0.6 - r0 * 0.2) * wG); continue; }
        for (let a = 0; a <= 110; a += 10) { const r = a * Math.PI / 180; setF(f, r, r * 0.35, r * 0.2); let pen = 0;
          for (const nm of [`${f}_02_${h}`, `${f}_03_${h}`, `${f}_04_leaf_${h}`]) { const p = wp(H.bones[nm]); for (const bx of near) pen = Math.max(pen, inBox(p, bx, FINGER_R)); }
          if (!best || (pen <= 1e-4 && a >= best.a) || (best.pen > 1e-4 && pen < best.pen)) best = { a, pen }; }
        const r = best.a * Math.PI / 180; setF(f, r, r * 0.35, r * 0.2); }
      if (newHP) handPose(h, Hd, c, gwv, K, world);
    }
    H.root.updateMatrixWorld(true);
    // 최종 손목 비틀림을 적용한 표면에서 가슴 겹침을 잰다. 손목 축 둘레로 팔 전체를 돌리므로 접점은 유지된다.
    const legacyArms = !globalThis.POSE_ARM_EXPERIMENT || globalThis.OLDARMPIPELINE || globalThis.OLDPOSEPIPELINE;
    const armContext = K?.act?.kind === 'cc' || (!legacyArms && (K?.on || K?.out));
    const entryTorso = armContext && !globalThis.OLDCCENTRYARM && K?.act?.mode === 'enter' && torsoShape.refit();
    if (armContext && !globalThis.OLDCCSKINROOM) for (const side of ['l', 'r']) {
      const upper = H.bones[`upperarm_${side}`], lower = H.bones[`lowerarm_${side}`], hand = H.bones[`hand_${side}`];
      const root = wp(upper), wrist = wp(hand), axis = wrist.clone().sub(root).normalize();
      const upperQ = wq(upper), lowerQ = wq(lower), handQ = wq(hand);
      const chest = ctrl.bones.chest, center = wp(chest), inverse = wq(chest).invert();
      const nearby = world ? world.boxes.filter(box => box.kind !== 'floor' && root.x > box.min.x - 0.7 && root.x < box.max.x + 0.7 && root.y > box.min.y - 0.7 && root.y < box.max.y + 0.7 && root.z > box.min.z - 0.7 && root.z < box.max.z + 0.7) : [];
      const measurements = new Map();
      let currentAngle = 0;
      const put = angle => {
        currentAngle = angle;
        const rotation = Q().setFromAxisAngle(axis, angle);
        setWorld(upper, rotation.clone().multiply(upperQ));
        setWorld(lower, rotation.clone().multiply(lowerQ));
        setWorld(hand, handQ);
      };
      const score = () => {
        if (measurements.has(currentAngle)) return measurements.get(currentAngle);
        let overlap = 0, wall = 0;
        for (const sample of armSamples[side]) {
          const p = sample.mesh.getVertexPosition(sample.index, V()).applyMatrix4(sample.mesh.matrixWorld);
          if (sample.upper && p.distanceTo(root) < 0.105) continue;
          const local = p.clone().sub(center).applyQuaternion(inverse);
          overlap = Math.max(overlap, entryTorso ? torsoShape.depth(p) : Math.min(...DIM.boxChest.h.map((half, k) => half - Math.abs(local.getComponent(k) - DIM.boxChest.c[k]))));
          for (const box of nearby) wall = Math.max(wall,inBox(p, box, 0));
        }
        const result = { overlap: Math.max(0, overlap), wall: Math.max(0, wall) };
        measurements.set(currentAngle, result); return result;
      };
      // 화면 표면 보정도 잡기 전환의 낮은 팔꿈치 방향을 다시 올리지 않는다.
      const loweringRoom = !globalThis.OLDCCREACHELBOW && wrist.y >= root.y - by[`upperarm_${side}`].len[0] * 0.85;
      const lowGrip = !globalThis.OLDCCLOWELBOW && (K.act?.mode !== 'enter' || loweringRoom) && K.act?.groundChest !== undefined && wrist.y <= Math.max(root.y + 0.20, K.act.groundChest + 0.15);
      const initialElbowY = wp(lower).y;
      const initialDetail = score();
      const scoreValue = () => { const s = score(); return s.overlap + s.wall * 4; };
      const initial = initialDetail.overlap + initialDetail.wall * 4;
      let preferred = 0, proposed = 0, proposedScore = 0;
      const angles = [0];
      if (initial > 0.005) {
        let best = initial;
        const candidates = [{ angle: 0, cost: initial }];
        for (let degrees = 10; degrees <= 60; degrees += 10) for (const sign of [1, -1]) {
          const angle = sign * degrees * Math.PI / 180;
          put(angle);
          const high = lowGrip ? Math.max(0, wp(lower).y - wrist.y) : 0;
          const cost = scoreValue() + degrees * 0.00002 + high * 10;
          candidates.push({ angle, cost }); angles.push(angle);
          best = Math.min(best, cost);
        }
        // 후보들의 가중 평균으로 작은 자세 변화에 따른 팔꿈치 방향 변화를 줄인다.
        let sum = 0, weight = 0;
        for (const candidate of candidates) {
          const w = Math.exp(-(candidate.cost - best) / 0.012);
          sum += candidate.angle * w;
          weight += w;
        }
        const activation = THREE.MathUtils.smoothstep(initial, 0.005, 0.03);
        // 반대 방향의 후보를 평균하면 몸통을 지나는 중간 자세가 될 수 있다.
        const selected = candidates.reduce((a, b) => a.cost <= b.cost ? a : b);
        const blended = (entryTorso ? selected.angle : sum / weight) * activation;
        put(blended); proposed = blended; proposedScore = scoreValue();
        const acceptable = () => scoreValue() <= initial + 1e-7 && !(lowGrip && initialElbowY <= wrist.y && wp(lower).y > wrist.y);
        if (!acceptable()) put(0);
        else preferred = blended;
      }
      let surfaceEscape = false;
      if (!globalThis.OLDARMSURFACEPATH && legacyArms && Number.isFinite(clock)) {
        const prior = surfaceHistory.get(side), same = prior?.owner === K.act && prior.tick <= clock;
        const previous = same ? prior.angle : 0, limit = 3 * Math.PI / 180 * (same ? Math.max(1, clock - prior.tick) : 1);
        const entering = K.act?.mode === 'enter' && !globalThis.OLDCCENTRYARM ? THREE.MathUtils.smoothstep(K.act.w, 0, 1) : 1;
        const desired = proposed * entering;
        const target = same ? previous + THREE.MathUtils.clamp(desired - previous, -limit, limit) : desired;
        const acceptable = angle => { put(angle); const d = score(); return d.wall <= initialDetail.wall + .0002 && d.overlap <= initialDetail.overlap + .0015 && (!lowGrip || wp(lower).y <= Math.max(wrist.y, initialElbowY) + .001); };
        if (acceptable(target)) preferred = target;
        else {
          let found = null;
          for (let i = 1; i <= 24; i++) { const candidate = target * (1 - i / 24); if (acceptable(candidate)) { found = candidate; break; } }
          preferred = found ?? 0; surfaceEscape = Math.abs(preferred - previous) > limit + 1e-6;
        }
        surfaceHistory.set(side, { owner: K.act, tick: clock, angle: preferred }); put(preferred);
      }
      tmp.surface[side] = { preferred, proposed, proposedScore, initial, initialElbowY, lowGrip, loweringRoom, surfaceEscape, root: root.toArray(), wrist: wrist.toArray() };
      if (!legacyArms) {
        put(0);
        const initialWrist = HF ? wristAng(side) : null;
        const initialAnatomy = armExcess(wq(chest).toArray(), root.toArray(), wp(lower).toArray(), wrist.toArray(), side === 'l' ? 1 : -1);
        const pole = wp(lower).sub(root); pole.addScaledVector(axis, -pole.dot(axis)).normalize();
        const evaluate = angle => {
          put(angle);
          const d = score(), wa = HF ? wristAng(side) : null;
          const anatomy = armExcess(wq(chest).toArray(), root.toArray(), wp(lower).toArray(), wrist.toArray(), side === 'l' ? 1 : -1);
          const bending = a => a ? Math.hypot(a.flex, a.dev) : 0;
          const valid = d.wall <= Math.max(initialDetail.wall, .001) + 1e-6
            && d.overlap <= initialDetail.overlap + .001
            && bending(wa) <= Math.max(WRIST_MAX * 180 / Math.PI, bending(initialWrist)) + .15
            && anatomy <= Math.max(0, initialAnatomy) + .02
            && (!lowGrip || wp(lower).y <= Math.max(wrist.y, initialElbowY) + .001);
          return { ...d, wrist: wa, anatomy, valid, elbow: wp(lower), cost: d.overlap + d.wall * 4 + (lowGrip ? Math.max(0, wp(lower).y - wrist.y) * 10 : 0) };
        };
        const result = resolveArm(side, { identity: K, tick: clock, root, axis, pole, preferred, candidates: angles, evaluate, put });
        (tmp.arms || (tmp.arms = {}))[side] = result;
      }
      tmp.surface[side].final = score();
    }
    if (!armContext && Number.isFinite(clock)) for (const side of ['l', 'r']) {
      resolveArm.observe(side, K, clock, wp(H.bones[`lowerarm_${side}`]));
    }
    // 최종 팔 보정 뒤의 손목 각도를 보고한다. 앞 단계의 값을 재사용하지 않는다.
    if (!globalThis.OLDPOSEPIPELINE && HF && tmp.hp) for (const side of ['l', 'r']) if (tmp.hp[side]) tmp.hp[side].wa = wristAng(side);
    if (Number.isFinite(clock)) cached = { owner: K, tick: clock };
    tmp.maxIKGap = gap; return tmp;
  }
  // 잡은 손(저그 감싸 쥐기 · 얇은 턱 걸기)과 짚는 손(손바닥)을 위의 모양 위에 섞는다.
  //   잡기 무게 = 손을 세우는 값(S.gw)과 손가락 굽힘 값(S.fing: 잡으면 0.1초쯤에 1, 놓으면 0.3초쯤에 0.3)의 작은 쪽 — 잡을 때·놓을 때 모두 부드럽게(놓은 뒤에는 기억한 턱으로 편다).
  //   짚기 무게 = 받은 동작이 정한 손바닥 짚기(K.act.palm). 둘 다면 짚기가 위
  const GRIPMEMO = { l: null, r: null };
  function handPose(h, Hd, c, gwv, K, world) {
    if(impactHandFrame(Hd,K,h==='l'?0:1)){(tmp.hp||={})[h]={contactLocked:true,wa:wristAng(h)};return;}
    const i = h === 'l' ? 0 : 1, hb = H.bones[`hand_${h}`], pw = wp(hb), qw = wq(hb), near = world.boxes.filter(bx => bx.kind !== 'floor' && inBox(pw, bx, 0.30) > 0), edge = Hd && Hd.edge;
    // 무게: 잡은 손 = 세우는 값(S.gw — 물리의 잡기와 함께 오른다. 잡는 걸음에 손가락이 턱에 닿아 있어야 한다: 손가락 굽힘 값을 기다리게 했더니 0.1초 동안 편 손이 턱에서 11.6cm — human_check reach6)
    //   뻗는 손 = 가려는 턱의 기본 쥔 모양을 세우는 값만큼 미리(턱에 맞추지 않음 — 맞추면 떠나는 턱·지나가는 홀드에 따라 한 걸음에 110° 바뀌었다), 놓은 손 = 기억한 턱에 맞춘 모양을 세우는 값과 손가락 굽힘 값의 작은 쪽만큼
    const st = Hd ? Hd.st : 'free', gw = gwv ? gwv[i] : 1, wR = st === 'reach' && edge && edge.box ? HF.sm(gw) : 0;
    const wF = st !== 'reach' && edge && edge.box ? HF.sm(st === 'hold' ? gw : Math.min(gw, (c - 0.3) / 0.7)) : 0, pal = K && K.act && K.act.palm && !globalThis.OLDACTPALM ? K.act.palm[i] : 0, wP = HF.sm((pal - 0.1) / 0.4), dbg = { wF, wP };
    // p3d-0.17.12(OLDACTSEAM = 전처럼): 손목이 윗면 위로 올라온 붙은 손(K.act.over)은 그 몫만큼 쥔 손가락을 거두고 짚는 손가락(편 손)을 얹는다 — 손목 맞춤(손바닥을 바로 아래로)은 하지 않는다(손끝으로 짚고 손목은 들려 있다)
    //   놓은 뒤 짚으러 가는 동안(K.act.pre — 제어 뼈의 손이 짚는 방향으로 미리 도는 몫)도 같다: 쥔 손가락이 세움 값(0.4초)만큼 남아 편 손 → 주먹 → 편 손으로 보였다. 놓은 몫(relG)만큼 쥔 모양을 거둔다
    const actS = K && K.act && K.act.over && !globalThis.OLDACTSEAM, ovr = actS ? Math.max(K.act.over[i] || 0, K.act.pre ? K.act.pre[i] || 0 : 0) : 0, relG = actS && st !== 'hold' && K.act.hw ? THREE.MathUtils.smoothstep(1 - (K.act.hw[i] || 0), 0, ACT_REL) : 0, offG = Math.max(ovr, relG); if (ovr > 0) dbg.over = +ovr.toFixed(2);
    // p3d-0.17.8 손바닥 누르기의 무게(물리의 h.palmS — 위의 손목 돌림과 같은 값): 잡은 손가락 위에 짚는 손가락을 섞는다. 손목 숙임(잡은 손)은 그만큼 줄인다
    const wPP = st === 'hold' && Hd.palmS > 0.001 && Hd.palmGeo && Hd.palmGeo.f ? palmHandDir(Hd, V(0, 1, 0)).k : 0; if (st === 'hold' && Hd.palmS > 0.001) { dbg.pS = +(Hd.palmS).toFixed(3); dbg.pK = +wPP.toFixed(3); }
    // p3d-0.18.7 놓은 손(st 'free')은 힘을 뺀 손 모양(HF.relaxCanon) — 마네킹 바인드의 부채처럼 벌린 손가락을 첫 마디 15°만 굽혀 두던 것(사용자 "저 손 자체가 정상이 아니야").
    //   그 위에 기억한 턱의 쥔 모양(wF)이 섞여 놓는 동안은 부드럽게 바뀐다. 손가락 마디가 상자에 1mm 넘게 들면 쓰지 않는다(위 고리의 들지 않는 굽힘 그대로). 올라서기의 짚기·뜬 손(K.act.pl)은 그대로. OLDFREEHAND = 전처럼
    if (st === 'free' && !globalThis.OLDFREEHAND && HF.relaxCanon && wP < 0.001 && ovr < 0.001 && !(K && K.act && K.act.pl)) { const nm = [...FINGERS, 'thumb'].flatMap(f => [1, 2, 3].map(j => `${f}_0${j}_${h}`)), sv = nm.map(n2 => H.bones[n2].quaternion.clone());
      HF.put(H, h, HF.relaxCanon(h), 1); hb.updateMatrixWorld(true); let pen = 0; for (const f of [...FINGERS, 'thumb']) for (const n2 of [`${f}_02_${h}`, `${f}_03_${h}`, `${f}_04_leaf_${h}`]) { const p2 = wp(H.bones[n2]); for (const bx of near) pen = Math.max(pen, inBox(p2, bx, FINGER_R)); }
      if (pen > 0.001) { nm.forEach((n2, j) => H.bones[n2].quaternion.copy(sv[j])); hb.updateMatrixWorld(true); dbg.relax = 'pen'; } else dbg.relax = 1; }
    if (wR > 0.001) { const n = edge.n, ex = edge.box.max.clone().sub(edge.box.min), d = Math.abs(n.x) * ex.x + Math.abs(n.y) * ex.y + Math.abs(n.z) * ex.z, kind = globalThis.HANDKIND === 2 ? 'edge' : globalThis.HANDKIND === 1 ? 'jug' : d <= EDGE_D ? 'edge' : 'jug'; HF.put(H, h, HF.gripCanon(h, kind), wR); dbg.wR = wR; dbg.kind = kind; }
    if (wF > 0.001) { const n = edge.n, ex = edge.box.max.clone().sub(edge.box.min), d = Math.abs(n.x) * ex.x + Math.abs(n.y) * ex.y + Math.abs(n.z) * ex.z, kind = globalThis.HANDKIND === 2 ? 'edge' : globalThis.HANDKIND === 1 ? 'jug' : d <= EDGE_D ? 'edge' : 'jug';
      // 손목을 벽 쪽으로 더 숙여 본다(그림만 — 손목 자리는 물리 그대로, 0·4·8·12·16°): 손바닥 겉이 턱에 4mm 넘게 들지 않고 손목이 아래팔에서 WRIST_MAX를 넘지 않는 것 가운데 손가락이 가장 잘 맞는 쪽(무게 평균)
      const nh = n.clone().setY(0); if (nh.lengthSq() < 1e-6) nh.set(0, 0, 1); nh.normalize(); const k = nh.cross(UP).normalize(), fa = pw.clone().sub(wp(H.bones[`lowerarm_${h}`])).normalize(), cand = [];
      // p3d-0.19.1 손가락 맞춤 다시 쓰기(사용자 "매우 끊겨" — 매달려 가만히 있어도 걸음마다 손마다 격자 고르기 6번 = 계산의 약 40%): 손 자리 0.5mm · 손 방향 0.3° · 홀드·종류·손바닥 넘김이 같으면 앞 걸음의 답을 그대로(그림만 — 물리는 그대로)
      const mk = `${kind}|${edge.box.name || ''}|${edge.box.min.x},${edge.box.min.y},${edge.box.min.z}|${Hd.palmS > 0.001 ? 1 : 0}`, mm = GRIPMEMO[h];
      if (mm && mm.key === mk && mm.pw.distanceToSquared(pw) < 2.5e-7 && mm.qw.angleTo(qw) < 0.0052) { const qT = Q().setFromAxisAngle(k, mm.dg * Math.PI / 180).multiply(qw); setWorld(hb, qw.clone().slerp(qT, wF * (1 - wPP) * (1 - offG))); HF.put(H, h, mm.P, wF * (1 - offG)); Object.assign(dbg, mm.dbg); dbg.memo = 1; }
      else {
      // p3d-0.17.8 좁은 턱: 모서리 양 끝(잡은 모서리 — 물리의 gripEdges)을 넘기면 끝 밖의 손가락은 얹지 않는다. OLDFINGEROFF = 늘 넷 다
      const eX = edge.a && edge.b && !globalThis.OLDFINGEROFF ? (() => { const tt = edge.b.clone().sub(edge.a).normalize(), a1 = edge.a.dot(tt), b1 = edge.b.dot(tt); return { t: tt, lo: Math.min(a1, b1), hi: Math.max(a1, b1) }; })() : null;
      // 무게 평균의 폭은 손가락보다 넓게(6) — 손 전체가 걸음마다 흔들리지 않게
      for (const dg of globalThis.OLDHANDTILT ? [0] : [0, 4, 8, 12, 16]) { const q = Q().setFromAxisAngle(k, dg * Math.PI / 180).multiply(qw), fd = HF.S[h].fingF.clone().applyQuaternion(q); if (dg && fd.angleTo(fa) > WRIST_MAX) continue;
        const pp = HF.palmPen(h, near, pw, q);
        // p3d-0.17.8: 손바닥 쪽으로 넘어가는 손(palmS > 0)은 숙여서 손바닥 겉이 더 드는 각을 쓰지 않는다(4mm까지 허용하던 무게 평균이 넘어가는 손을 턱에 7.9mm 넣었다). OLDPALMCLEAR = 전처럼
        if (dg && Hd.palmS > 0.001 && !globalThis.OLDPALMCLEAR && pp > Math.max(0.002, cand.length ? cand[0].pp : 0)) continue;
        const P = HF.grip(h, kind, edge.box, near, pw, q, 0.012, eX, d < CL.SHALLOW_FRAME); cand.push({ dg, pp, sc: Object.values(P.f).reduce((s2, v) => s2 + v.sc, 0) + Math.max(0, pp - 0.004) * 4000 + dg * 0.15 }); }
      const ct = HF.soft(cand, e => e.sc, ['dg'], 6), qT = Q().setFromAxisAngle(k, ct.dg * Math.PI / 180).multiply(qw), P = HF.grip(h, kind, edge.box, near, pw, qT, 0.012, eX, d < CL.SHALLOW_FRAME); dbg.on = P.on;
      setWorld(hb, qw.clone().slerp(qT, wF * (1 - wPP) * (1 - offG))); HF.put(H, h, P, wF * (1 - offG));
      dbg.kind = kind; dbg.depth = d; dbg.tilt = ct.dg; dbg.cand = cand.map(e => [e.dg, +e.sc.toFixed(1), +(e.pp * 100).toFixed(1)]); dbg.f = Object.fromEntries(Object.entries(P.f).map(([k2, v]) => [k2, { a: v.a, b: v.b, t: v.t, u: v.u, pen: v.pen, gap: v.gap, off: v.off, pb: v.pen > 0 ? v.pb : null }]));
      GRIPMEMO[h] = { key: mk, pw: pw.clone(), qw: qw.clone(), dg: ct.dg, P, dbg: { ...dbg } }; } }
    // 짚는 손의 손목 맞춤(GPT 요청 "손바닥이 윗면을 향하도록 손목도"): 손바닥 쪽을 바로 아래로 돌린다(그림만 — 손목 자리는 그대로, 짚기 무게만큼). 손바닥 겉이 지금보다 2mm 넘게(그리고 4mm 넘게) 더 들면 덜 돌리고(1 · 0.75 · 0.5 · 0.25), 아래팔에서 WRIST_MAX를 넘지 않게. OLDPALMWRIST = 전처럼
    let qP = qw; if (wP > 0.001 && !globalThis.OLDPALMWRIST) { const pn = HF.S[h].palmN.clone().applyQuaternion(qw), full = Q().setFromUnitVectors(pn, V(0, -1, 0)), fa = pw.clone().sub(wp(H.bones[`lowerarm_${h}`])).normalize(); dbg.palmTilt = pn.angleTo(V(0, -1, 0)) * 180 / Math.PI;
      // 짚은 손바닥은 이미 윗면에 닿아 있다 — 지금보다 2mm 넘게 더 들지 않으면 된다. 손목은 WRIST_MAX 안이거나 지금보다 더 꺾지 않으면 된다(받은 동작의 가득 짚는 동안 손목이 이미 117~133° — 몸이 짚은 손 위·앞으로 지나감)
      const pen0 = HF.palmPen(h, near, pw, qw), wa0 = HF.S[h].fingF.clone().applyQuaternion(qw).angleTo(fa);
      // p3d-0.17.12(OLDACTSEAM = 전처럼): 돌리는 몫을 네 칸(1 · 0.75 · 0.5 · 0.25)에서 고르지 않고 되는 가장 큰 몫을 반씩 좁혀 찾는다(1/32까지) — 칸이 0.75 → 0.25로 바뀐 걸음에 손이 그만큼 한 번에 돌았다(왼손 2.68초)
      const okK = k => { const q = Q().slerp(full, k).multiply(qw), fd = HF.S[h].fingF.clone().applyQuaternion(q), wa = fd.angleTo(fa), pp = HF.palmPen(h, near, pw, q), bad = wa > Math.max(WRIST_MAX, wa0 + 1e-3) || pp > Math.max(0.004, pen0 + 0.002); if (bad && k === 1) dbg.palmWhy = `손목 ${(wa * 180 / Math.PI).toFixed(0)}° · 손바닥 ${(pp * 1000).toFixed(0)}mm(지금 ${(pen0 * 1000).toFixed(0)})`; return bad ? null : q; };
      if (!globalThis.OLDACTSEAM) { let kk = 1, q = okK(1); if (!q) { let lo = 0, hi = 1; for (let it = 0; it < 5; it++) { const m = (lo + hi) / 2; if (okK(m)) lo = m; else hi = m; } kk = lo; q = lo > 0 ? okK(lo) : null; } if (q) { qP = qw.clone().slerp(q, wP); dbg.palmK = +kk.toFixed(3); } }
      else for (const k of [1, 0.75, 0.5, 0.25]) { const q = okK(k); if (!q) continue; qP = qw.clone().slerp(q, wP); dbg.palmK = k; break; }
      if (qP !== qw) setWorld(hb, qP); }
    if (Math.max(wP, ovr) > 0.001) { const top = edge && edge.box ? edge.box : near.filter(bx => bx.max.y <= pw.y + 0.02).sort((a, b) => b.max.y - a.max.y)[0], P = HF.palm(h, top, near, pw, qP);
      HF.put(H, h, P, Math.max(wP, ovr)); dbg.palm = Object.fromEntries(Object.entries(P.f).map(([k, v]) => [k, { m: v.m, t: v.t, pen: v.pen, gap: v.gap }])); }
    // p3d-0.17.12(GPT 0.17.9 검토 ③, OLDHALFPOSE = 전처럼 쥔 모양): 손가락으로 누르는 손(물리가 손바닥까지 넘기지 않기로 한 손 — palmGeo.half)은 첫 토막을 간 몫(k1 0.4 → 1)만큼 쥔 손가락 위에 누르는 손가락(HF.press)을 얹는다.
    //   전에는 저그를 감싸 쥔 모양 그대로라 위에서 잡은 손처럼 보였다(GPT). dbg.halfPads = 패드의 자리(진단 화면이 접촉점으로 그린다)
    if (st === 'hold' && Hd.palmS > 0.001 && Hd.palmGeo && Hd.palmGeo.half && !globalThis.OLDHALFPOSE) { const wH = HF.sm((palmHandDir(Hd, V(0, 1, 0)).k1 - 0.4) / 0.6); if (wH > 0.001) { const P = HF.press(h, edge.box, near, pw, wq(hb)); HF.put(H, h, P, wH); dbg.half = +wH.toFixed(2); dbg.halfPads = P.pads.map(v => v.toArray()); dbg.halfF = Object.fromEntries(Object.entries(P.f).map(([k, v]) => [k, { m: v.m, t: v.t, pen: v.pen, gap: v.gap }])); } }
    if (wPP > 0.001) { const P = HF.palm(h, edge.box, near, pw, wq(hb)); HF.put(H, h, P, wPP); dbg.press = Object.fromEntries(Object.entries(P.f).map(([k, v]) => [k, { m: v.m, t: v.t, pen: v.pen, gap: v.gap }])); dbg.palmPen = HF.palmPen(h, near, pw, wq(hb)); }
    if (st === 'hold' && Hd.palmS > 0.001 && dbg.palmPen === undefined) dbg.palmPen = HF.palmPen(h, near, pw, wq(hb));
    if (st === 'hold' || wP > 0.001) dbg.wa = wristAng(h);
    if (PRD[h]) dbg.palmRot = PRD[h];
    (tmp.hp || (tmp.hp = {}))[h] = dbg;
  }
  // 손목 각(p3d-0.17.8, GPT "좌우 손의 모델 기준 자세를 0°로 보정하고 손목 굽힘·폄, 좌우 꺾임, 아래팔 비틀림을 구분"): 마네킹의 쉬는 자세(바인드)의 아래팔–손 관계를 0으로 두고,
  //   손 틀(손가락 쪽 F · 엄지 쪽 A · 손바닥 쪽 N — handfit.js와 같은 값)에서 비틀림(F 둘레, 손목 몫)을 떼어 낸 나머지 굽음을 굽힘(+ 손바닥 쪽 = 굽힘 · − = 폄)과 꺾임(+ 엄지 쪽 = 요측 · − = 척측)으로 나눈다.
  //   아래팔 비틀림 = 아래팔 뼈가 위팔에 대해 쉬는 자세에서 돈 각(아래팔 축 둘레) — 그림이 비틀림을 손목·아래팔에 나눠 두므로 둘의 합이 손이 아래팔 축 둘레로 돈 전체다. 그림에서 잰 값(읽기만)
  function wristAng(h) { const lo = `lowerarm_${h}`, hn = `hand_${h}`, un = `upperarm_${h}`, F = HF.S[h].fingF, A = HF.S[h].side, N = HF.S[h].palmN;
    const R = wq(H.bones[lo]).invert().multiply(wq(H.bones[hn])), R0 = H.bindQ[lo].clone().invert().multiply(H.bindQ[hn]), D = R0.clone().invert().multiply(R), tw = twistAbout(D, F);
    // 굽음(비틀림을 뗀 나머지)을 회전 벡터로: F×N 둘레 = 굽힘(+ 손바닥 쪽), F×A 둘레 = 꺾임(+ 엄지 쪽) — 90° 넘게 젖혀져도 이어지는 값(atan2로 나누면 90° 넘는 폄에서 꺾임이 145°로 뒤집혀 보였다)
    const sw = D.clone().multiply(Q().setFromAxisAngle(F, tw).invert()); if (sw.w < 0) sw.set(-sw.x, -sw.y, -sw.z, -sw.w); const sa = 2 * Math.acos(Math.min(1, sw.w)), sv = V(sw.x, sw.y, sw.z), sl = sv.length(), rv = sl > 1e-9 ? sv.multiplyScalar(sa / sl) : V(), dg = 180 / Math.PI;
    const RF = wq(H.bones[un]).invert().multiply(wq(H.bones[lo])), RF0 = H.bindQ[un].clone().invert().multiply(H.bindQ[lo]), DF = RF0.clone().invert().multiply(RF), fax = H.bones[hn].position.clone().normalize();
    return { flex: +(rv.dot(F.clone().cross(N).normalize()) * dg).toFixed(1), dev: +(rv.dot(F.clone().cross(A).normalize()) * dg).toFixed(1), twW: +(tw * dg).toFixed(1), twF: +(twistAbout(DF, fax) * dg).toFixed(1) }; }
  return { apply, info: tmp, wristAngles: h => HF ? wristAng(h) : null,
    // p3d-0.22.5 (끊김): lazy = 걸음마다 맞추지 않고 표시만 해 두었다가 flush()(그리기 앞·뼈를 읽기 앞)에서 지금 걸음으로 한 번 맞춘다.
    //   그려지는 것은 마지막 걸음뿐이라 화면 결과는 같은 함수 · 같은 값. 기록(팔 이음·면 기록)은 걸음 차이를 세어 받는다. 시험은 전처럼 걸음마다(lazy 끔).
    bind(sim, o = {}) {
      if (boundStop) boundStop();
      boundSim = sim; cached = null; resolveArm.reset(); surfaceHistory.clear(); dirty = false; snapA = snapB = null; blended = false;
      const now = () => apply(sim.fing, sim.pron, sim.climb, sim.world, sim.gw, sim.tick);
      const stop = sim.onPose(o.lazy ? () => { dirty = true; } : now);
      flushFn = o.lazy ? now : null;
      boundStop = () => { stop(); if (boundSim === sim) { boundSim = null; cached = null; boundStop = null; flushFn = null; dirty = false; } };
      return boundStop;
    },
    // p3d-0.22.6 (끊김 2 — 사용자 "지금도 많이 끊겨"): 계산은 1/120초 걸음, 화면은 모니터 주기 → 프레임마다 걸음 수가 1·2·3으로 흔들려 마네킹이 툭툭 끊겨 보였다.
    //   flush가 맞춘 자세를 걸음 번호와 함께 두 장(앞·뒤) 담아 두고, 그릴 때만 그리는 시각(걸음 번호, 소수)에서 두 장 사이를 잇는다(blend).
    //   잇는 것은 그림뿐 — 뼈를 읽는 쪽(flush 부름)은 언제나 마지막 걸음의 자세 그대로를 받는다. 순간이동(골반 1m 넘게)·12걸음 넘는 틈은 잇지 않는다.
    flush() { if (blended) { putSnap(snapB); blended = false; } if (dirty && flushFn) { dirty = false; flushFn(); const t = snapA; snapA = snapB; snapB = takeSnap(t, boundSim.tick); } },
    blend(rt) { this.flush(); const A = snapA, B = snapB; if (!A || !B) return; const span = B.tick - A.tick, a = (rt - A.tick) / Math.max(1e-9, span);
      if (span <= 0 || span > 12 || !(a < 1 - 1e-4) || A.p[PV].distanceToSquared(B.p[PV]) > 1) return; const w = Math.max(0, a);
      for (let i = 0; i < BN.length; i++) { const b = BN[i]; b.position.lerpVectors(A.p[i], B.p[i], w); b.quaternion.slerpQuaternions(A.q[i], B.q[i], w); b.scale.lerpVectors(A.s[i], B.s[i], w); }
      blended = true; },
  };
}
// 점이 상자(r만큼 부풀림) 안에 든 깊이(가장 얕은 면까지). 밖이면 0
// p3d-0.17.26: 돌린 홀드(arena.js)는 돌린 틀 안에서
function inBox(p, b, r) { if (b.arenaRotation) return arenaPosePenetration(b, p, r); const d = Math.min(p.x - (b.min.x - r), b.max.x + r - p.x, p.y - (b.min.y - r), b.max.y + r - p.y, p.z - (b.min.z - r), b.max.z + r - p.z); return Math.max(0, d); }
// 회전 q(지역)를 축 a 둘레의 비틀림 각으로(스윙-트위스트 분해)
function twistAbout(q, a) { const n = a.clone().normalize(), p = V(q.x, q.y, q.z).dot(n), t = new THREE.Quaternion(n.x * p, n.y * p, n.z * p, q.w); if (t.lengthSq() < 1e-12) return 0; t.normalize(); let ang = 2 * Math.acos(THREE.MathUtils.clamp(t.w, -1, 1)); if (V(t.x, t.y, t.z).dot(n) < 0) ang = -ang; if (ang > Math.PI) ang -= 2 * Math.PI; if (ang < -Math.PI) ang += 2 * Math.PI; return ang; }
// 새 몸의 손바닥 자리(제어 뼈대의 CL.PALM과 같은 거리를 손가락 쪽으로)와 발볼·발끝 — 접촉 오차를 잴 때
export function humanPoints(H, palm = 0.08) {
  const out = {};
  for (const [s, h] of [['L', 'l'], ['R', 'r']]) { const w = wp(H.bones[`hand_${h}`]), m = wp(H.bones[`middle_01_${h}`]); out[`palm.${s}`] = w.clone().addScaledVector(m.sub(w).normalize(), palm); out[`ankle.${s}`] = wp(H.bones[`foot_${h}`]); out[`ball.${s}`] = wp(H.bones[`ball_${h}`]); }
  return out;
}
