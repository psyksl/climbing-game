// p3d-0.22.9 계산 상태 저장·되돌리기(맵 검사기 — 시험 도구만 쓴다. 게임은 부르지 않는다).
//   S의 바뀌는 칸(몸·벽·지상 모션·받은 동작 상태·점프·배관 …)을 깊이 복사한다. 지형·뼈대·동작 자료처럼 바뀌지 않고 같은 물건이어야 하는 것은 복사하지 않고 같은 것을 가리킨다.
//   뼈와 뼈대 뿌리의 자세(위치·회전·크기)도 함께 — 다음 걸음이 뼈에서 읽는 값이 있다. 같은 걸음에 같은 입력이면 끊김 없이 돌린 것과 같은 결과(시험 map_check SNAPTEST).
import * as THREE from 'three';
const SKIP = new Set(['rig', 'world', 'worldAll', 'clipSet', 'acts', 'reset', 'step', 'onPose', 'effect', 'save', 'load']);
function markShared(S) { const sh = new Set(), st = [S.rig, S.worldAll, S.world, S.clipSet, S.acts];
  while (st.length) { const o = st.pop(); if (!o || typeof o !== 'object' || sh.has(o) || ArrayBuffer.isView(o)) continue; sh.add(o);
    if (o instanceof THREE.Object3D) continue; if (o instanceof Map) { for (const [k, v] of o) st.push(k, v); continue; } if (o instanceof Set) { for (const v of o) st.push(v); continue; }
    if (Array.isArray(o)) { if (o.length && typeof o[0] === 'number') continue; for (const v of o) st.push(v); } else for (const k of Object.keys(o)) st.push(o[k]); }
  return sh; }
function deep(v, sh, memo) { if (v === null || typeof v !== 'object') return v; if (sh.has(v) || v instanceof THREE.Object3D) return v; let c = memo.get(v); if (c) return c;
  if (ArrayBuffer.isView(v)) c = v.slice(); else if (Array.isArray(v)) { c = new Array(v.length); memo.set(v, c); for (let i = 0; i < v.length; i++) c[i] = deep(v[i], sh, memo); return c; }
  else if (v instanceof Map) { c = new Map(); memo.set(v, c); for (const [k, x] of v) c.set(deep(k, sh, memo), deep(x, sh, memo)); return c; }
  else if (v instanceof Set) { c = new Set(); memo.set(v, c); for (const x of v) c.add(deep(x, sh, memo)); return c; }
  else { c = Object.create(Object.getPrototypeOf(v)); memo.set(v, c); for (const k of Object.keys(v)) c[k] = deep(v[k], sh, memo); return c; }
  memo.set(v, c); return c; }
// extra = sim.js가 넘기는 닫힌 값(시야 상자 목록 등)
export function snapSave(S, extra) { const sh = S._shared || (S._shared = markShared(S)), memo = new Map(), f = {};
  for (const k of Object.keys(S)) if (!SKIP.has(k) && k !== '_shared' && k !== '_objs' && typeof S[k] !== 'function') f[k] = deep(S[k], sh, memo);
  const objs = S._objs || (S._objs = (() => { const L = []; S.rig.root.traverse(o => L.push(o)); for (const b of S.rig.list) if (!L.includes(b)) L.push(b); return L; })()), bones = objs.map(b => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  return { f, bones, extra: deep(extra, sh, memo) }; }
export function snapLoad(S, s) { const sh = S._shared, memo = new Map(), f = deep(s.f, sh, memo);
  for (const k of Object.keys(S)) if (!SKIP.has(k) && k !== '_shared' && k !== '_objs' && typeof S[k] !== 'function' && !(k in f)) delete S[k];
  Object.assign(S, f); S._objs.forEach((b, i) => { b.position.copy(s.bones[i][0]); b.quaternion.copy(s.bones[i][1]); b.scale.copy(s.bones[i][2]); });
  S.rig.root.updateMatrixWorld(true);
  return deep(s.extra, sh, memo); }
