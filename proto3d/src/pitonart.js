// p3d-0.24.0 하켄 판 그림(읽기만 — 계산 상태를 바꾸지 않는다): 바위 벽 · 실금 · 박힌·박는 중인 하켄 · 로프 · 망치 · 박기 게이지
//   치수는 piton.js(PT)와 pitonwall.js(PWALL·PSEAMS)에서 읽는다. 그림 모양·색·문구는 임시(M4에서 GPT)
import * as THREE from 'three';
import { PT, pitAnchor, harness, pitBelay } from './piton.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
// wall = 벽·실금을 그림(시험 벽 — GPT 맵은 보이는 모델 GLB에 벽·실금이 있으므로 끔)
export function makePitonArt(scene, J, { wall = true } = {}) {
  const grp = new THREE.Group(); grp.name = '하켄 판'; scene.add(grp);
  const belay = pitBelay(J.piton);
  // 벽: 면 자료 그대로(물리와 같은 면) · 화강암 비슷한 색에 아주 옅은 얼룩(정점 색)
  if (wall) { const g = new THREE.BufferGeometry(), n = J.verts.length / 3, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const x = J.verts[3 * i], y = J.verts[3 * i + 1], k = 0.86 + 0.08 * Math.sin(x * 2.1 + y * 1.3) * Math.cos(y * 0.7 - x * 0.4); col[3 * i] = 0.55 * k; col[3 * i + 1] = 0.53 * k; col[3 * i + 2] = 0.50 * k; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(J.verts, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(J.tris); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true })); m.castShadow = m.receiveShadow = true; grp.add(m); }
  // 실금: 면 바로 앞의 가는 검은 띠
  if (wall) { const mat = new THREE.MeshBasicMaterial({ color: '#1d1b19' });
    for (const s of J.seams || []) for (let i = 0; i + 1 < s.pts.length; i++) { const a = V(...s.pts[i]), b = V(...s.pts[i + 1]), d = b.clone().sub(a), L = d.length();
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.014, L + 0.01, 0.004), mat); m.position.copy(a).add(b).multiplyScalar(0.5).addScaledVector(V(...s.n), 0.002); m.quaternion.setFromUnitVectors(UP, d.normalize()); grp.add(m); } }
  // 하켄(날 + 고리) · 로프 마디 · 망치 — 모아 두고 다시 씀
  const metal = new THREE.MeshStandardMaterial({ color: '#b9bec4', metalness: 0.8, roughness: 0.35 }), part = new THREE.MeshStandardMaterial({ color: '#8f8a7e', metalness: 0.6, roughness: 0.5 });
  const pitPool = [], pitMesh = i => { if (pitPool[i]) return pitPool[i]; const o = new THREE.Group(), blade = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.012, 0.11), metal), eye = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 14), metal);
    blade.position.z = -0.03; eye.position.z = PT.EYE; o.add(blade, eye); o.userData = { blade, eye }; grp.add(o); return (pitPool[i] = o); };
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#e0662b', roughness: 0.8 }), ropePool = [], ropeSeg = i => { if (ropePool[i]) return ropePool[i]; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1, 6), ropeMat); m.castShadow = true; grp.add(m); return (ropePool[i] = m); };
  const ham = new THREE.Group(); { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.30, 8), new THREE.MeshStandardMaterial({ color: '#6b4a2b', roughness: 0.8 })), head = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.13), part);
    h.position.y = 0.13; head.position.y = 0.27; ham.add(h, head); ham.visible = false; grp.add(ham); }
  // 박기 게이지(화면): 막대 · 초록 = 딱 · 노랑 = 약하게 · 흰 금 = 지금
  const hud = document.createElement('div'); Object.assign(hud.style, { position: 'fixed', left: '50%', bottom: '120px', transform: 'translateX(-50%)', color: '#fff', font: '600 14px/1.4 system-ui, sans-serif', textAlign: 'center', zIndex: 30, pointerEvents: 'none', textShadow: '0 1px 2px #000' });
  const bar = document.createElement('div'), ok = document.createElement('div'), good = document.createElement('div'), mark = document.createElement('div'), txt = document.createElement('div'), msg = document.createElement('div');
  Object.assign(bar.style, { position: 'relative', width: '260px', height: '16px', margin: '4px auto', background: 'rgba(20,24,30,0.75)', borderRadius: '4px', overflow: 'hidden' });
  const zone = (el, c, w) => Object.assign(el.style, { position: 'absolute', top: 0, bottom: 0, left: `${(PT.SWEET - w) * 100}%`, width: `${2 * w * 100}%`, background: c });
  zone(ok, 'rgba(230,200,60,0.7)', PT.OK); zone(good, 'rgba(70,210,90,0.95)', PT.GOOD); Object.assign(mark.style, { position: 'absolute', top: '-2px', bottom: '-2px', width: '3px', background: '#fff' });
  bar.append(ok, good, mark); hud.append(txt, bar, msg); document.body.appendChild(hud);
  let lastKey = '';
  function update(S, rig) { const P = S.pit; if (!P) { hud.style.display = 'none'; return; } const K = S.climb, A = K.act;
    // 하켄
    let k = 0; for (const p of P.list) { const o = pitMesh(k++), n = V(...p.n), out = (1 - Math.min(1, p.prog / PT.HITS)) * 0.06; o.visible = true; o.position.set(...p.p).addScaledVector(n, out); o.quaternion.setFromUnitVectors(V(0, 0, 1), n); o.userData.blade.scale.set(1, 1, 1); }
    for (; k < pitPool.length; k++) pitPool[k].visible = false;
    // 로프: 확보점 → 박힌 하켄(박은 차례) → 안전벨트
    const pts = [belay.clone()]; for (const p of P.list) if (p.done) pts.push(V(...p.p).addScaledVector(V(...p.n), PT.EYE)); pts.push(harness(S));
    let s = 0; if (pts.length > 2 || pitAnchor(P)) for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], d = b.clone().sub(a), L = d.length(); if (L < 1e-3) continue; const m = ropeSeg(s++); m.visible = true; m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / L)); }
    for (; s < ropePool.length; s++) ropePool[s].visible = false;
    // 망치: 박는 손에 · 머리는 하켄 쪽, 들어 올린 만큼(H.w) 위로
    const H = P.ham; ham.visible = !!(H && A && !A.hw[H.e] && !(H.wait > 0)); if (ham.visible) { const pt = P.list.find(q => q.id === H.pid), hand = new THREE.Vector3(); rig.bones[`hand.${H.e ? 'R' : 'L'}`].getWorldPosition(hand);
      const to = pt ? V(...pt.p).sub(hand).normalize() : V(0, 0, -1), dir = to.clone().lerp(UP, 0.35 + 0.5 * (H.w || 0)).normalize(); ham.position.copy(hand); ham.quaternion.setFromUnitVectors(UP, dir); }
    // 화면 글
    const onWall = !!(K.on && A), key = `${!!H}${P.left}${P.msgT > 0 ? P.msg : ''}${onWall}${P.rope.hang}`;
    hud.style.display = 'block'; bar.style.display = H ? 'block' : 'none';
    if (H) { const pt = P.list.find(q => q.id === H.pid); mark.style.left = `calc(${(H.ph * 100).toFixed(1)}% - 1px)`; txt.textContent = `하켄 박는 중 ${pt ? Math.min(PT.HITS, Math.floor(pt.prog + 1e-6)) : 0}/${PT.HITS} · 초록일 때 F${pt && pt.miss ? ` · 헛침 ${pt.miss}/${PT.BENT}` : ''}`; }
    else if (key !== lastKey) txt.textContent = P.rope.hang ? `로프에 매달림 · 하켄을 클릭해 잡기 · S = 내려 주기` : `하켄 ${P.left}개 남음${onWall ? ' · F = 실금에 하켄 박기' : ''}`;
    if (key !== lastKey || H) msg.textContent = P.msgT > 0 ? P.msg : ''; lastKey = key; }
  return { update, hud };
}
