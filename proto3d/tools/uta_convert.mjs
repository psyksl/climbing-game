// 산 동작 Ultimate Traversal Anims(Unity 상점, 2026-12-04 사용자 구매 — 언리얼 마네킹 뼈 53개)를 이 시제품의 뼈대(rig.js, 뼈 21개)로 옮겨 동작 보기용 JSON으로 만든다.
// **원본과 옮긴 값은 저장소·GPT 묶음·공개 빌드에 넣지 않는다**(Unity EULA — 따로 배포 금지 · AI 학습 금지). 출력은 assets_local/uta/ 아래(.gitignore). 이 도구만 저장소에 있다.
// 사용: node tools/uta_convert.mjs [ONLY=정규식] [OUT=assets_local/uta/gallery_uta.json]
// - 옮기는 방법은 mixamo_convert.mjs의 convert와 같다(뼈 이름 표만 다름). 원본의 쉬는 자세는 파일을 열었을 때의 T자(모든 파일이 같음 — 잼).
// - 원본은 동작마다 원점이 다르다(턱 동작은 원점이 턱 윗면 근처 — 골반이 원점보다 1m 아래). 동작 보기에서 몸이 땅 밑으로 가지 않게 한 동작 안에서 가장 낮은 뼈를 땅(0)에 둔다(yUp에 적음).
// - 본판만: Art/Animations(바로 아래) · New Anims 1.1 · New Animations 2.0. 제자리 판(In_Place_Versions)·옛 판(Legacy)·둘이 하는 동작(Paired)·소품(Prop)은 뺀다.
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), E = process.env;
const { convert, BONES } = await import(pathToFileURL(path.join(HERE, 'mixamo_convert.mjs')).href);
const THREE = await import('three'), { buildCharacter, DIM } = await import(pathToFileURL(path.join(HERE, '../src/rig.js')).href), { poseRaw } = await import(pathToFileURL(path.join(HERE, '../src/clipmotion.js')).href);

// Mixamo 이름(접두어 뺀 것) → 언리얼 마네킹 이름
const UE = { Hips: 'pelvis', Spine: 'spine_01', Spine2: 'spine_03', Neck: 'neck_01', Head: 'head' };
for (const [S, s] of [['Left', 'l'], ['Right', 'r']]) Object.assign(UE, { [`${S}Shoulder`]: `clavicle_${s}`, [`${S}Arm`]: `upperarm_${s}`, [`${S}ForeArm`]: `lowerarm_${s}`, [`${S}Hand`]: `hand_${s}`, [`${S}UpLeg`]: `thigh_${s}`, [`${S}Leg`]: `calf_${s}`, [`${S}Foot`]: `foot_${s}`, [`${S}ToeBase`]: `ball_${s}`, [`${S}HandMiddle1`]: `middle_01_${s}` });
export const ueName = n => { const m = UE[n]; if (!m) throw new Error('이름 표에 없음: ' + n); return m; };

// 이름 → 갈래(UTA의 첫 낱말) · 동작 보기의 지형 종류(demo.js buildProps)
export const utaCat = n => (n.replace(/^(AnimSeq_)?(Traversal_)?/, '').split('_')[0] || '기타');
export const utaKind = n => { const c = utaCat(n); return /^(Climb|Ledge|Fence|Platform|Window|Hole)$/.test(c) ? 'ledge' : c === 'Wall' ? 'wall' : c === 'Ladder' ? 'ladder' : /^(Pole|Rope)$/.test(c) ? 'rope' : /^(LedgeWalk|BalanceBeam|NarrowSpace)$/.test(c) ? 'narrow' : 'ground'; };

const ROOT = path.join(HERE, '../assets_local/uta/x/Art/Animations');
export function mainFiles() {
  const L = [], add = (d, rec) => { if (!fs.existsSync(d)) return; for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (rec && !/^(Paired|Prop)$/.test(f)) add(p, rec); } else if (/\.fbx$/i.test(f) && !/^T_pose/i.test(f)) L.push(p); } };
  add(ROOT, false); add(path.join(ROOT, 'New Anims 1.1'), false); add(path.join(ROOT, 'New Animations 2.0'), true);
  return L.sort((a, b) => path.basename(a).localeCompare(path.basename(b), 'en', { numeric: true }));
}
const rig = buildCharacter(), B = rig.bones, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// 한 동작 안에서 가장 낮은 몸의 점(발바닥·손바닥·머리 위 등 — 뼈 자리에서 대략의 두께를 뺀 값)
function lowest(c) { let lo = Infinity; for (let f = 0; f < c.n; f++) { poseRaw(rig, BONES, c, f / c.fps, V(), 0);
  for (const s of ['L', 'R']) { const F = B[`foot.${s}`]; lo = Math.min(lo, F.localToWorld(V(0, -(DIM.ankleY - 0.02), DIM.toeZ)).y - 0.02, F.localToWorld(V(0, -(DIM.ankleY - 0.02), DIM.heelZ)).y - 0.02, B[`hand.${s}`].localToWorld(V(0, -0.08, 0)).y - 0.03, B[`leg.${s}`].getWorldPosition(V()).y - 0.06); }
  lo = Math.min(lo, B.hips.getWorldPosition(V()).y - 0.12, B.head.getWorldPosition(V()).y - 0.1); } return lo; }

// 이름에 높이가 있는 담·대(Fence_345cm · Platform_170cm · StepUpToPlatform100cm): 그 높이의 조각을 놓는다(동작 보기용 · 임시).
// 자리 = 손바닥·발볼이 그 높이 ±12cm에 온 점들 — 담은 그 깊이(z)의 가운데값(두께 24cm), 대는 가장 앞의 점 − 5cm부터 3m. dy = 그 점들의 높이와 이름 높이의 차(가운데값 — 맞는지 확인용)
function heightProps(name, c) { const m = name.match(/(\d+)cm/), cat = utaCat(name); if (!m || !/^(Fence|Platform|StepUpToPlatform\d*cm.*)$/.test(cat)) return null;
  const H = +m[1] / 100, pts = []; for (let f = 0; f < c.n; f++) { poseRaw(rig, BONES, c, f / c.fps, V(), 0);
    for (const s of ['L', 'R']) { const p = B[`hand.${s}`].localToWorld(V(0, -0.08, 0)), q = B[`foot.${s}`].localToWorld(V(0, -(DIM.ankleY - 0.02), DIM.ballZ)); if (Math.abs(p.y - H) < 0.12) pts.push(p); if (Math.abs(q.y - 0.02 - H) < 0.12) pts.push(q.setY(q.y - 0.02)); } }
  if (!pts.length) return { kind: 'ground', list: [], miss: H };
  const med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; }, zs = pts.map(p => p.z), x0 = Math.min(...pts.map(p => p.x)) - 1.2, x1 = Math.max(...pts.map(p => p.x)) + 1.2, fence = cat === 'Fence';
  const z0 = fence ? med(zs) - 0.12 : Math.min(...zs) - 0.05, z1 = fence ? med(zs) + 0.12 : z0 + 3, r3 = v => Math.round(v * 1000) / 1000;
  return { kind: fence ? 'fence' : 'platform', H, dy: r3(med(pts.map(p => p.y)) - H), n: pts.length, list: [{ t: 'box', a: [r3(x0), 0, r3(z0)], b: [r3(x1), H, r3(z1)] }] }; }

if (process.argv[1] && process.argv[1].endsWith('uta_convert.mjs')) {
  const out = path.resolve(E.OUT || path.join(HERE, '../assets_local/uta/gallery_uta.json')), only = E.ONLY ? new RegExp(E.ONLY, 'i') : null, clips = {}; let bad = 0;
  const files = mainFiles().filter(f => !only || only.test(path.basename(f)));
  for (const f of files) { const name = path.basename(f).replace(/\.fbx$/i, '').replace(/^(AnimSeq_)?Traversal_/, '');
    if (clips[name]) { console.log('같은 이름 — 뒤의 것을 씀', name); }
    try { const r = convert(f, { fps: 15, coarse: true, holds: true, boneName: ueName }); const lo = lowest(r), up = Math.round(-lo * 1000) / 1000;
      if (Math.abs(up) > 0.005) { for (let i = 1; i < r.hip.length; i += 3) r.hip[i] = Math.round((r.hip[i] + up) * 1000) / 1000; for (const h of r.holds || []) h.p[1] = Math.round((h.p[1] + up) * 1000) / 1000; }
      const pr = heightProps(name, r); if (pr) r.props = pr;
      r.yUp = up; r.cat = utaCat(name); r.kind = utaKind(name); r.src = path.relative(ROOT, f); clips[name] = r; }
    catch (e) { bad++; console.log('실패', name, e.message); } }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ note: 'Ultimate Traversal Anims(Unity 상점 구매)를 이 시제품 뼈대로 옮긴 값(동작 보기용). 저장소·GPT 묶음·공개 빌드에 넣지 않는다. AI 학습 금지.', bones: BONES, clips }));
  const cnt = {}; for (const c of Object.values(clips)) cnt[c.cat] = (cnt[c.cat] || 0) + 1;
  console.log(out, Object.keys(clips).length, '개 · 실패', bad, '·', fs.statSync(out).size, 'bytes'); console.log(JSON.stringify(cnt));
}
