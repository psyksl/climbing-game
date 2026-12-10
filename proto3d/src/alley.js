// p3d-0.17.38 서원 수리점 골목(GPT 맵 시안 v0.1 — 사용자 "현재 캐릭터로 플레이할 수 있게 별도 HTML 시험 빌드에"):
//   손발 접촉 부위 8개 = alley-map.json의 features(GPT 자료 그대로) · 몸 충돌 = alley-collision.json(tools/alley_collision.mjs — build_alley.py 치수의 상자 어림).
//   보이는 것은 GLB(그림만 — main.js가 붙임). 상자는 그리지 않는다(?boxes=1 = 충돌 상자를 선으로).
//   좌표: 자료는 Blender Z-up (x, y, z) → 게임(Three.js)은 (x, z, -y). 벽 앞면이 +z를 본다(옛 벽과 같은 방향).
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const blenderToGame = p => V(p[0], p[2], -p[1]);
// 접촉 부위의 종류: 손 = 'ledge'(잡는 턱) · 발만 = 'foothold' · 테라스 턱(roof-lip) = 'block'(올라서기가 그 윗면과 이어진 테라스를 본다 — ledge는 올라설 면이 아니다)
const FEATURE_KIND = { curb: 'block', 'left-base-stone': 'foothold', sill: 'ledge', 'arch-impost': 'ledge', 'wall-rest': 'foothold', 'service-bracket': 'foothold', 'masonry-band': 'ledge', 'roof-lip': 'block',
  // p3d-0.20.0 제4양수장(GPT 맵 0.1): 발판 문턱·난간 윗면·섬 턱·옥상 턱·수신동 턱은 윗면에 올라설 수 있는 것(block) · 섬 아래 발 턱은 발만
  'ladder-threshold': 'block', 'cargo-rail': 'block', 'step-lip': 'block', 'step-toe': 'foothold', 'receiver-grab': 'block' };
const NO_FACE = /^(옆 건물|골목 화분|옆 화분|테라스 화분)/;
export const isAlleyData = D => !!(D && D.map && Array.isArray(D.map.features) && D.coll && Array.isArray(D.coll.boxes));
// 맵마다: 이름 · 몸 충돌 상자에 벽 방향을 줄지(골목은 한 면 — 모두 +z. 양수장은 여러 방향이라 주지 않고 벽 방향을 다가온 쪽에서 정한다 — climb.js boxFacing)
const MAP_INFO = { 'seowon-repair-alley': { title: '골목', collFace: true }, 'pump-station-04': { title: '제4양수장', collFace: false }, 'quay-office': { title: '부두 사무동', collFace: false } };
export function makeAlleyWorld(D, opt = {}) {
  const info = MAP_INFO[D.map.id] || { title: D.map.id, collFace: false };
  // 접촉 부위의 벽 방향 = 자료의 route 법선(Blender → 게임) — 없으면 +z(골목)
  const featFace = id => { const r = (D.map.route || []).find(q => q.feature === id && q.normal && Math.abs(q.normal[2]) < 0.5); return r ? blenderToGame(r.normal).normalize() : V(0, 0, 1); };
  const face = V(0, 0, 1), box = (name, a, b, kind, extra = {}) => { const p = blenderToGame(a), q = blenderToGame(b);
    return { name, min: V(Math.min(p.x, q.x), Math.min(p.y, q.y), Math.min(p.z, q.z)), max: V(Math.max(p.x, q.x), Math.max(p.y, q.y), Math.max(p.z, q.z)), kind, hidden: true, ...extra }; };
  const boxes = [{ name: '바닥', min: V(-30, -1, -30), max: V(30, 0, 30), kind: 'floor', hidden: true }];
  // p3d-0.22.0 부두 사무동(tools/r5_map.mjs): 접촉 부위가 종류(kind)·손(hand)·벽 방향(normal)을 자료에 직접 적음
  for (const f of D.map.features) boxes.push(box(f.id, f.min, f.max, f.kind || FEATURE_KIND[f.id] || 'block', { face: f.normal ? blenderToGame(f.normal).normalize() : featFace(f.id), alleyFeature: f.id, material: f.material }));
  // 손 잡기: 접촉 부위 가운데 손이 있는 것(sill·arch-impost·masonry-band·roof-lip)만 — 몸 충돌 상자와 발만 쓰는 부위는 손 모서리를 만들지 않는다(GPT README "창틀·유리·배수관·처마·난간의 잡기 허용은 별도 설정")
  //   gripAll = 몸 충돌 상자도 모두 잡힘(비교용 — ?alleygrip=all). 발은 어디든 디딘다(사용자 결정 2026-12-01 ⑥)
  for (const b of boxes) if (b.alleyFeature) { const f = D.map.features.find(q => q.id === b.alleyFeature), hand = f.hand ?? (D.map.route || []).some(r => r.feature === f.id && r.limbs.includes('hand')); if (!hand && !opt.gripAll) b.noGrip = true; }
  for (const c of D.coll.boxes) boxes.push(box(c.id, c.min, c.max, c.kind, { ...(NO_FACE.test(c.id) || !info.collFace ? {} : { face: face.clone() }), ...(opt.gripAll ? {} : { noGrip: true }) }));
  // p3d-0.21.1 세로 배관의 위 발판(traversal geometry.upper_platform)은 손으로 잡힌다 — 벽 방향 = 배관에 다가오는 쪽(배관 꼭대기에서 건너 잡기 · pole.js)
  for (const t of (D.trav && D.trav.interactions) || []) { const up = t.geometry && t.geometry.upper_platform, x = up && (boxes.find(q => q.name === up && !q.alleyFeature) || boxes.find(q => q.name === up)); if (!x) continue;
    x.noGrip = false; x.face = blenderToGame(t.geometry.approach_normal || [0, -1, 0]).setY(0).normalize(); }
  const L = D.map.landing, a = blenderToGame(L.min), b = blenderToGame(L.max), sp = blenderToGame(D.map.spawn);
  const route = (D.map.route || []).map(r => ({ id: r.id, feature: r.feature, limbs: r.limbs, p: blenderToGame(r.point) }));
  return { boxes, custom: true, alley: { id: D.map.id, rev: D.map.revision, title: info.title, route, trav: D.trav || null, landing: { min: V(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z)), max: V(Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z)) } },
    spawn: { pos: [sp.x, 0, sp.z], yaw: Math.PI } };
}
// 착지(도착) 판정: 벽에서 내려와 테라스 윗면에 서 있고(땅 위 · 떨어지는 중 아님) 발 자리가 착지 범위 안 — 0.5초 이어지면 도착(자료 README "테라스 위에 서서 안정적으로 지지되는 조건")
export function alleyLanded(world, body, onWall) { const L = world.alley && world.alley.landing; if (!L || onWall || !body.onGround) return false; const p = body.pos;
  // p3d-0.23.0 자연 지형: 도착 범위는 도착 점 둘레(가로 ±1.5m) — 바닥이 평평하지 않아 높이는 도착 점에서 0.5m 아래까지
  return p.x >= L.min.x && p.x <= L.max.x && p.z >= L.min.z && p.z <= L.max.z && (world.terrain ? p.y > L.min.y - 0.5 : Math.abs(p.y - L.min.y) < 0.05); }
// 보이는 것: GLB(base64)를 읽어 장면에 넣는다(그림만 — 물리에 쓰지 않는다)
export async function addAlleyArt(scene, b64, Loader) { const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer;
  return new Promise((ok, bad) => new Loader().parse(bin, '', g => { g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(g.scene); ok(g.scene); }, bad)); }
export function addAlleyDebug(scene, world) { const g = new THREE.Group(); for (const b of world.boxes) { if (b.kind === 'floor') continue; const s = new THREE.Vector3().subVectors(b.max, b.min), c = b.min.clone().add(b.max).multiplyScalar(0.5);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(s.x, s.y, s.z)), new THREE.LineBasicMaterial({ color: b.alleyFeature ? 0xff7a00 : b.kind === 'wall' ? 0x3a6fd0 : 0x20a050, depthTest: false, transparent: true, opacity: 0.8 })); e.position.copy(c); e.renderOrder = 998; g.add(e); }
  for (const r of world.alley.route) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), new THREE.MeshBasicMaterial({ color: r.limbs.includes('hand') ? 0xff2a6a : 0x2a9aff, depthTest: false })); m.position.copy(r.p); m.renderOrder = 999; g.add(m); }
  scene.add(g); return g; }
