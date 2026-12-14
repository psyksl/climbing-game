import {impactInfo} from './impact.js';
// 등반 게임 3D 모션 시제품(W0·W1 첫 판). 실행: climb3d.html을 브라우저로 연다.
// 고정 간격 1/120초로 이동·상태·자세를 모두 계산하고(sim.js), 그림은 확정된 자세를 화면 빠르기대로 보여 주기만 한다.
import * as THREE from 'three';
import { buildCharacter, BODY } from './rig.js';
import { buildHuman, makeRetarget } from './human.js';
import { makeWorld, makeFixtureWorld, makeGym, makeGymData, buildWorldMeshes, rayHit } from './world.js';
import { PHY } from './controller.js';
import { makeSim } from './sim.js';
import { BIND, conflicts, keyName, makeInput, setKeys, resetKeys, loadKeys, TAP } from './input.js';
import { probeHand, probeFoot, limbState, CL, aimGrip, aimFoot, selfProbe, reachProbe } from './climb.js';
import { ccInfo } from './clipclimb.js';
import { makeCourseState, courseSelect, courseReset, courseStep, courseView } from './course.js';
import CLIPS from 'clip-data';
import REFIDX from 'ref-data'; // 참고 자세 색인(캡처 빌드에만. 자작 빌드는 null)
import { actInfo, actPrep } from './clipact.js';
import { makeDrillScene } from './drillscene.js';
import GALLERY from 'gallery-data'; // 동작 보기용 자료(받은 동작 전부를 이 뼈대로 옮긴 값. 있을 때만)
import { poseRaw } from './clipmotion.js';
import { addArenaArt } from './arena_art.js';
import { mountArenaMenu } from './arena_menu.js';
import { mountPause } from './pause_menu.js';
import { isAlleyData, makeAlleyWorld, alleyLanded, addAlleyArt, addAlleyDebug } from './alley.js';
import { isTerrainData, makeTerrainWorld, terrRay, terrSolid } from './terrain.js';
import { natRock } from './natrock.js';
import { natRockMesh, natRockLight, natScenery } from './natrockmesh.js';
import { pitonWall } from './pitonwall.js';
import { makePitonArt } from './pitonart.js';
import { makeRun, runStep, runReset, fmtTime } from './run.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildProps, makeSwingRope, applyGrips } from './demo.js'; // 캡처 동작 자료(빌드할 때 assets_local/clips.json이 있으면 들어온다. 없으면 null)

export const VERSION = 'p3d-0.24.1';
// p3d-0.15.7: 한 파일로 주는 시험 빌드는 설정을 파일 안에 적어 둔다(P3D_PROFILE = 주소의 ? 뒤와 같은 글. 예: "link=1&plan=1&guard=1&foot=0"). 주소에 적은 값이 그보다 먼저다.
//   0.15.6의 "해 보기" 파일은 기본 빌드를 주소만 바꿔 여는 작은 파일이라 기본 빌드가 같은 폴더에 있어야 했고, 주소로 켠 설정이 저장되어 다른 파일을 열 때 섞일 수 있었다(GPT의 0.15.6 검토)
// p3d-0.17.11 모드 카드(사용자 지시 2026-12-02: "프로그램을 켜면 어떤 모드로 할지 카드로 나오고, 카드에 설명과 무엇을 중점적으로 볼지 적혀 있고, 카드를 고르면 그 모드가 되고 Esc를 누르면 다시 카드 고르는 화면"):
//   한 파일 빌드(tools/training_build.mjs)는 모드 목록과 벽 자료·손 옵션별 설정을 P3D_DRILL = { modes: [{ no(부르는 번호), id, title, wall, hands, desc, focus: [] }], walls: { id: { label, data } }, hands: { id: { label, profile } } }로 적어 둔다.
//   고른 모드는 주소의 drill=모드 id — 카드를 고르면 그 주소로 다시 연다(새 출발점에서 시작. 벽·손목 자리를 도중에 바꾸지 않는다). 주소에 모드가 없으면 카드 화면(뒤에는 첫 모드의 벽이 멈춘 채 있다).
//   여기서 P3D_WALL · P3D_PROFILE을 정하므로 아래는 전과 같은 길이다. (0.17.10의 왼쪽 아래 "훈련 설정" 상자 — GPT 시안 — 는 이 화면으로 바꿨다)
const DRILL = (() => { const D = globalThis.P3D_DRILL; if (!D || !Array.isArray(D.modes) || !D.modes.length || !D.walls || !D.hands) return null; const id = new URLSearchParams(location.search).get('drill'), M = D.modes.find(m => m.id === id) || null, B = M || D.modes[0];
  globalThis.P3D_WALL = D.walls[B.wall].data; globalThis.P3D_ARENA = D.walls[B.wall].art || null; globalThis.P3D_PROFILE = D.hands[B.hands].profile; const no = m => m.no || D.modes.indexOf(m) + 1; return { mode: M ? M.id : null, no: M ? no(M) : 0, noOf: no, title: M ? M.title : '', name: M ? `${no(M)}번 ${M.title}` : '', wall: B.wall, hands: B.hands, wallLabel: D.walls[B.wall].label, handsLabel: D.hands[B.hands].label, set: D }; })();
const params = new URLSearchParams(globalThis.P3D_PROFILE || ''); for (const [k, v] of new URLSearchParams(location.search)) params.set(k, v);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: params.has('test') });
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = !params.has('noshadow');
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#cfd6dc'); scene.fog = new THREE.Fog('#cfd6dc', 18, 40);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 100);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f80, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(4, 8, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); scene.add(sun);

// 지형(p3d-0.14.0): 화면 기본 = 클라이밍장. ?world=old = 옛 작은 벽(시험의 기준 장면 — ?test·?manual로 여는 브라우저 시험은 따로 정하지 않으면 이것), ?world=corner = 다른 벽으로 옮겨 가기 시험용(p3d-0.10.4)
const WNAME = params.get('world') || (params.has('test') || params.has('manual') ? 'old' : 'gym');
// 벽 자료를 적어 넣은 빌드(tools/wall_build.mjs — P3D_WALL)는 그 벽을 연다(p3d-0.17.1). ?world=gym이면 원래의 클라이밍장
const WALLDATA = globalThis.P3D_WALL && params.get('world') !== 'gym' ? globalThis.P3D_WALL : null;
// 홀드 모양 시안(그림만 — 손 홀드 둥근 막대 · 발판 쐐기, GPT 시안): 열 때 한 번 정한다
const HOLD_SHAPE = params.get('shape') === '1';
// p3d-0.17.26 능선 컵(GPT 벽 — 사용자 "앞으로 벽은 이걸로"): 벽 자료에 그림 자료(P3D_ARENA — GPT의 arena.style.json)가 함께 있으면 홀드를 깎은 모양으로 그리고 경기장(방·조명·이름표)을 더한다 — 그림만
// p3d-0.17.38 골목 맵(GPT 시안 — tools/alley_build.mjs가 P3D_ALLEY(접촉·충돌 자료)와 P3D_ALLEY_GLB(보이는 모델)를 넣은 빌드): 그 맵을 연다. ?world=gym이면 클라이밍장
const ALLEY = isAlleyData(globalThis.P3D_ALLEY) && !params.get('world') ? globalThis.P3D_ALLEY : null;
// p3d-0.23.0 자연 지형(tools/alley_build.mjs MAP=rock|cliff|snow가 P3D_TERRAIN(면 자료 — tools/terrain_lib.mjs)과 P3D_ALLEY_GLB(보이는 모델)를 넣은 빌드): 면 지형(terrain.js)으로 연다
// p3d-0.23.1 자연 바위 시험장(src/natrock.js — 씨앗으로 짓는 바위 · ?world=natrock&seed=N 또는 빌드의 P3D_TERRAIN = { gen: 'natrock', seed })
const NATGEN = params.get('world') === 'natrock' ? { seed: +(params.get('seed') || 1) } : globalThis.P3D_TERRAIN?.gen === 'natrock' && !params.get('world') ? { seed: +(params.get('seed') || globalThis.P3D_TERRAIN.seed || 1) } : null;
// p3d-0.24.0 하켄 판(src/pitonwall.js — ?world=piton 또는 빌드의 P3D_TERRAIN = { gen: 'pitonwall' }): 민벽은 실금에 하켄을 박아(F · 타이밍) 넘고, 로프가 떨어짐을 잡는다
const PITGEN = params.get('world') === 'piton' || (globalThis.P3D_TERRAIN?.gen === 'pitonwall' && !params.get('world'));
const TERR = PITGEN ? pitonWall() : NATGEN ? natRock(NATGEN.seed) : isTerrainData(globalThis.P3D_TERRAIN) && !params.get('world') ? globalThis.P3D_TERRAIN : null;
// p3d-0.18.0 동작 중심 등반(?cc=1 — clipclimb.js): 꼭대기는 받은 동작(UTA) 올라서기로 넘기고(topUta), 골목은 보이는 턱을 모두 잡을 수 있게(손 모서리 — 설계 2절)
const world = TERR ? makeTerrainWorld(TERR) : ALLEY ? makeAlleyWorld(ALLEY, { gripAll: params.get('alleygrip') === 'all' || params.get('cc') === '1' }) : WNAME === 'corner' ? makeFixtureWorld() : WNAME === 'old' ? makeWorld() : WALLDATA ? makeGymData(WALLDATA) : makeGym(), ARENA_ART = WALLDATA && world.arena && globalThis.P3D_ARENA ? globalThis.P3D_ARENA : null; buildWorldMeshes(world, scene, { shape: HOLD_SHAPE, arena: ARENA_ART });
if (world.gym) { Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 13, bottom: -3 }); sun.shadow.mapSize.set(2048, 2048); sun.position.set(2, 14, 8); scene.fog = new THREE.Fog('#cfd6dc', 40, 90); }
if (world.alley) { { const w = world.alley.id === 'seowon-repair-alley' ? 7 : world.terrain ? 24 : 11; Object.assign(sun.shadow.camera, { left: -w, right: w, top: w, bottom: -3 }); } sun.shadow.mapSize.set(2048, 2048); sun.position.set(-4, 9, 7); sun.shadow.bias = -0.0005; scene.background = new THREE.Color('#9fb0c0'); scene.fog = world.terrain ? new THREE.Fog('#9fb0c0', 40, 120) : new THREE.Fog('#9fb0c0', 25, 60);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: '#5d666b', roughness: 1 })); g.rotation.x = -Math.PI / 2; g.position.y = -0.15; g.receiveShadow = true; scene.add(g);
  if (NATGEN) { scene.add(natRockMesh(TERR)); natRockLight(scene, renderer, sun, camera); }
  else if (PITGEN) { scene.add(natScenery(TERR)); natRockLight(scene, renderer, sun, camera); }
  else {
    // p3d-0.23.3 스캔 바위 시험장(tools/scan_map.mjs — MAP=scan): 둘레·빛은 바위 시험장과 같게 · 바위 그림은 스캔 GLB · 그림자 칸은 두 바위(가로 약 32m)를 덮게
    if (TERR && TERR.id === 'scanrock') { scene.add(natScenery(TERR)); natRockLight(scene, renderer, sun, camera); Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 22, bottom: -8 }); sun.position.set(-1, 13, 11); sun.target.position.set(10, 0, 0); scene.add(sun.target); sun.shadow.camera.updateProjectionMatrix(); }
    if (globalThis.P3D_ALLEY_GLB) addAlleyArt(scene, globalThis.P3D_ALLEY_GLB, GLTFLoader).catch(e => console.error('골목 GLB 읽기 실패', e)); }
  if (params.get('boxes') === '1') addAlleyDebug(scene, world); }
// p3d-0.24.1 GPT 하켄 암벽(MAP=granite — 면 자료에 실금): 하켄·로프·망치·게이지만 그림(벽·실금은 GLB)
const PITART = PITGEN ? makePitonArt(scene, TERR) : TERR?.seams ? makePitonArt(scene, TERR, { wall: false }) : null;
if (ARENA_ART) addArenaArt(THREE, scene, world, ARENA_ART); // 클라이밍장은 12m 벽을 멀리서도 보게 안개를 멀리
const rig = buildCharacter(); scene.add(rig.root);
const skel = new THREE.SkeletonHelper(rig.mesh); skel.visible = false; scene.add(skel);
// 사람형 몸: 제어 자세 확정 뒤 고정 틱에서 새 몸을 갱신한다. 그리기는 확정된 몸을 읽는다. 옛 몸: ?body=old
const human = BODY === 'human' ? buildHuman() : null, retarget = human ? makeRetarget(rig, human) : null;
if (human) { scene.add(human.root); rig.mesh.visible = false; }
// 진단(p3d-0.17.12, GPT 0.17.9 검토 ③ "접촉점과 힘 방향을 디버그 화면에"): 개발 모드(F2)에서 진단(I)을 켜면 잡은 손마다 접촉점(손가락으로 누르는 손 = 패드들의 가운데 · 그 밖 = 잡은 자리)에 점,
//   거기서 손이 홀드에 주는 힘의 방향으로 화살(길이 = 몸무게의 몫 × 30cm). 읽기만 한다(그리기는 상태를 바꾸지 않는다). 시험: ?sw=HANDDIAG
const hDiag = [0, 1].map(() => { const g = new THREE.Group(), dot = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3df2, depthTest: false })), arr = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(), 0.2, 0xff3df2, 0.045, 0.028);
  arr.line.material.depthTest = false; arr.cone.material.depthTest = false; dot.renderOrder = arr.line.renderOrder = arr.cone.renderOrder = 999; g.add(dot, arr); g.visible = false; scene.add(g); return { g, dot, arr }; });
const hDiagDraw = () => { const on = (OPT.dev && OPT.diag) || globalThis.HANDDIAG, K = sim.climb, BW = 70 * 9.81; for (const i of [0, 1]) { const D = hDiag[i], h = K && K.hands ? K.hands[i] : null; D.g.visible = !!(on && K.on && h && h.st === 'hold'); if (!D.g.visible) continue;
    const hp = retarget && retarget.info && retarget.info.hp ? retarget.info.hp[i ? 'r' : 'l'] : null, pads = hp && hp.halfPads, p = pads && pads.length ? pads.reduce((a, v) => a.add(new THREE.Vector3(...v)), new THREE.Vector3()).multiplyScalar(1 / pads.length) : h.grip.clone();
    D.dot.position.copy(p); const F = h.F ? h.F.clone().negate() : new THREE.Vector3(), L = F.length(); D.arr.visible = L > 1; if (L > 1) { D.arr.position.copy(p); D.arr.setDirection(F.clone().multiplyScalar(1 / L)); D.arr.setLength(Math.max(0.06, Math.min(1, L / BW) * 0.3), 0.045, 0.028); } } };
// p3d-0.22.6 (끊김 2): 그리는 시각 = 마지막 걸음 − 1 + 남은 시간(acc) — 프레임마다 실제 흐른 시간만큼 고르게 나아간다. 마네킹·카메라는 두 걸음 사이를 이어 그린다(계산은 그대로)
const renderTick = () => sim.tick - 1 + acc / PHY.DT;
// 카메라가 따라가는 몸 자리(x·골반 높이·z)도 두 걸음 사이를 잇는다 — 마네킹 잇기와 같은 규칙(순간이동 1m · 12걸음 넘는 틈은 잇지 않음)
let camA = null, camB = null;
const viewBody = () => { const now = new THREE.Vector3(body.pos.x, rig.bones.hips.position.y, body.pos.z); if (!camA || !camB || camB.tick !== sim.tick || gal.on) return now;
  const span = camB.tick - camA.tick, a = (renderTick() - camA.tick) / Math.max(1e-9, span); if (span <= 0 || span > 12 || !(a < 1) || camA.distanceToSquared(camB) > 1) return now;
  return camA.clone().lerp(camB, Math.max(0, a)); };
const draw = () => { if (retarget) { if (gal.on) retarget.flush(); else retarget.blend(renderTick()); } hDiagDraw(); if (PITART) PITART.update(sim, rig); renderer.render(scene, camera); };
const sim = makeSim(rig, world, CLIPS, GALLERY);
// p3d-0.22.6 (끊김): 받은 동작의 준비(actPrep — 동작마다 장면 전부를 한 번 잰다)를 처음 쓰는 걸음에 하면 그 걸음이 20~50ms 걸려 화면이 멈칫했다.
//   시작 뒤 쉬는 틈에 조금씩(한 번에 3ms까지) 미리 해 둔다. 준비는 캐시일 뿐이라 계산 결과는 같다. 다 한 시간은 진단(warm)
const WARM = { n: 0, ms: 0, done: false };
if (sim.acts) { const names = Object.keys(sim.acts.clips).sort((a, b) => (b.startsWith('UTA ') - a.startsWith('UTA '))); let i = 0;
  const warm = () => { const t0 = performance.now(); while (i < names.length && performance.now() - t0 < 3) actPrep(sim.acts, names[i++]); WARM.n = i; WARM.ms += performance.now() - t0; if (i < names.length) setTimeout(warm, 4); else WARM.done = true; };
  setTimeout(warm, 300); }
if (retarget) retarget.bind(sim, { lazy: true });
// 벽 자료로 연 벽은 자료의 시작 자리에서 시작한다(클라이밍장은 전처럼 방 가운데 — 벽을 등지고)
if (world.custom && world.spawn) sim.reset(world.spawn);
let body = sim.body;
// p3d-0.15.7(성능): 그려진 자세의 통계(팔이 제 몸·지형을 지나간 걸음 수 — 시험이 읽는다)는 화면에서 재지 않는다. 계산의 상태와는 무관하다. 브라우저 시험 프로필(?test·?manual)과 ?stat 에서는 잰다
sim.noStat = !(params.has('test') || params.has('manual') || params.has('stat'));
// 자세 규칙(p3d-0.10.1, 비교용): 주소에 ?posture=rule(기본) | base(0.10.0) | ref(참고 자세 — 캡처 빌드에만 색인이 있다) | solve(p3d-0.10.2 함께 고르는 자세 실험)
// 잡는 손의 접촉 틀(p3d-0.10.2, 비교용): ?grip=frame = 첫 마디를 턱 모서리에 두는 손목 자리(닿는 거리가 약 6cm 는다 — 기획 결정 대기). 기본 = 0.10.1의 손목 자리. climb.js가 부를 때마다 읽는다
if (params.get('grip') === 'frame') globalThis.GRIP_FRAME = 1;
// p3d-0.11.2: 기본 = 전신 자세 풀이(fb). 옛 규칙은 ?posture=rule 또는 화면에서 O 키(전신 자세 풀이 ↔ 옛 규칙)
let POSTURE = ['rule', 'base', 'ref', 'solve', 'fb'].includes(params.get('posture')) && (params.get('posture') !== 'ref' || (REFIDX && REFIDX.frames)) ? params.get('posture') : (BODY === 'old' ? 'rule' : 'fb');
const applyPosture = () => { sim.opt.posture = POSTURE; sim.ref = POSTURE === 'ref' ? REFIDX : null; }; applyPosture();
loadKeys();
const input = makeInput(renderer.domElement);
const pending = []; // 다음 계산 걸음에 한 번만 들어갈 명령(손발 보내기·놓기)
// 고를 수 있는 조작 설정(저장됨). handMode 1 = 눌러 보내기, 2 = 누르는 동안 뻗기(떼면 잡기). footAssist = 발 보조(간편 조작). diag = 진단 정보. helpAll = 조작표 모두 보기
const OPT = { impactPhysics: false, impactCatch: true, impactHandPin: true, impactJoin: true, impactCarry: true, handMode: 1, grabAssist: true, poseAssist: true, easy: true, autoBody: true, keepHold: false, press: true, linkPose: true, planReach: true, autoGuard: true, wClear: false, handDry: false, bodyPass: false, highStep: false, softGrip: false, bodyUse: false, bodyKeys: false, sideStep: false, pickBack: true, kneeRoom: false, hipOver: true, topOut: false, topClip: false, topUta: false, topDown: false, footHolds: false, footSnap: false, relJump: true, powerJump: true, palmPress: false, clipClimb: false, ccPick: false, footAssist: false, wallRest: false, diag: false, helpAll: false, helpFold: true, dev: false, oldPose: false };
// 조작표 접힘(p3d-0.15.5: 새 프로필의 기본 = 접힘). 저장된 값은 사용자가 K로 직접 고른 것(helpFoldSet)일 때만 따른다 — 0.15.3·0.15.4는 고르지 않아도 기본값(펼침)을 저장했다
// 발 보조(p3d-0.15.7, 사용자 결정 2026-11-28: **기본 끔** — 직접 디디는 것이 기본. F = 켬(초보자용 자동 발, 옵션으로 남긴다)). 저장된 값은 사용자가 F로 직접 고른 것(footAssistSet)일 때만 따른다 —
//   0.15.6까지는 고르지 않아도 옛 기본값(켬)을 저장했으므로, 그 값이 새 기본을 덮어쓰지 않게 한다. 주소의 ?foot=1|0 이 저장된 값보다 먼저다(시험·비교 진입 파일이 켬·끔을 분명히 적는다)
// 전신 연결·뻗기 전 검사·자동 이동 보호(p3d-0.15.8, 사용자 결정 2026-11-28: **게임의 기본으로 켠다**). 0.15.3~0.15.7은 고르지 않아도 옛 기본값(끔)을 저장했으므로 그 값이 새 기본을 덮지 않게 한다:
//   전신 연결은 개발 모드의 9 키로 직접 고른 표시(linkPoseSet)가 있을 때만 저장된 값을 따르고, 키가 없는 둘(검사·보호)과 비교 후보(W 막힘 풀기)는 저장된 값을 따르지 않는다(주소의 ?plan=0·?guard=0·?wclear=1로만 바꾼다)
let SAVED0 = {}; try { const sv = JSON.parse(localStorage.getItem('p3dOpt_v1') || '{}'); if (!sv.helpFoldSet) delete sv.helpFold; if (!sv.footAssistSet) delete sv.footAssist; if (!sv.linkPoseSet) delete sv.linkPose; delete sv.planReach; delete sv.autoGuard; delete sv.wClear; delete sv.handDry; delete sv.bodyPass; delete sv.highStep; delete sv.softGrip; delete sv.bodyUse; delete sv.bodyKeys; delete sv.sideStep; delete sv.pickBack; delete sv.kneeRoom; delete sv.hipOver; delete sv.topOut; delete sv.topClip; delete sv.topUta; delete sv.topDown; delete sv.footHolds; delete sv.footSnap; delete sv.relJump; delete sv.powerJump; delete sv.palmPress; delete sv.clipClimb; delete sv.ccPick; SAVED0 = { ...sv }; Object.assign(OPT, sv); } catch (e) { OPT.handMode = 1; }
// 두 손 놓고 발로 뛰기(p3d-0.17.4, 사용자 결정 2026-12-01: **게임의 기본으로 켠다** — 키는 우선 Q·E + Space, 나중에 바꿀 수 있음). 키가 없어 저장된 값은 따르지 않는다(주소의 ?rjump=0으로만 끈다). 시험의 기본은 그대로 끔(RELJUMP=1로 켬)
// 떼어 보낸 손 되돌림(p3d-0.17.28, 사용자 결정 2026-12-04: **게임의 기본으로 켠다** — 손 조작 2에서 떼어 보낸 손이 못 닿으면 잡던 자리로 · #167). 저장된 값은 따르지 않는다(주소의 ?back=0으로만 끈다). 시험의 기본은 그대로 끔(PICKBACK=1로 켬)
// 파워 점프(p3d-0.17.17, 사용자 결정 2026-12-02: **Space를 떼는 순간 뛴다** — 누르면 앉고, 짧게 눌렀다 떼면 짧게, 길게 누르면 게이지가 오가고 떼면 그만큼. 바닥의 제자리 점프도 같다). 게임의 기본 켬 —
//   키가 없어 저장된 값은 따르지 않는다(주소의 ?pjump=0 = 옛 점프: 누르면 곧바로, 누르는 시간이 높이). 시험의 기본은 그대로 끔(POWERJUMP=1로 켬)
// 주소·파일 안의 설정으로 정한 값(URLK)은 저장하지 않는다(그 실행에만 쓴다) — 사용자가 그 뒤에 키로 직접 바꾸면 그때부터 저장한다(userSet)
const URLK = new Set(), urlOpt = (p, k) => { if (params.has(p)) { OPT[k] = params.get(p) !== '0'; URLK.add(k); } }, userSet = k => URLK.delete(k);
urlOpt('foot', 'footAssist');
// 손 조작(p3d-0.17.1): ?hand=2 — 사용자에게 주는 파일은 손 조작 2로 연다(사용자 결정 2026-11-29 "손 조작 2가 기준". 깨끗한 브라우저의 기본은 1이라 GPT가 연 파일은 1이었다 — 0.17.0 검토). 저장하지 않는다(H로 바꾸면 그때부터 저장)
{ const v = params.get('hand'); if (v === '1' || v === '2') { OPT.handMode = +v; URLK.add('handMode'); } }
// 비교 후보(p3d-0.15.2): ?keep=1 = 보조가 먼저 잡은 손을 놓지 않음(기본 끔. 키를 새로 두지 않는다 — GPT의 0.15.1 재검토). 저장된 설정보다 주소가 먼저다
urlOpt('keep', 'keepHold');
// 전신 연결(p3d-0.15.3 — **비교 후보, 화면 기본 끔**. 닿는 범위·버티는 범위가 달라지는 변경이라 사용자·GPT의 결정 전에는 기본으로 두지 않는다): ?link=1 = 켬(개발 모드의 9 키로도). 저장된 설정보다 주소가 먼저다
urlOpt('link', 'linkPose');
// 뻗기 전 검사(p3d-0.15.5, 비교 후보 — 기본 끔, 키 없음): ?plan=1
urlOpt('plan', 'planReach');
// 자동 이동 보호(p3d-0.15.6, 비교 후보 — 기본 끔, 키 없음): ?guard=1
urlOpt('guard', 'autoGuard');
// W 막힘 풀기(p3d-0.15.8, 비교 후보 — 기본 끔, 키 없음): ?wclear=1
urlOpt('wclear', 'wClear');
urlOpt('dry', 'handDry');
urlOpt('pass', 'bodyPass');
urlOpt('high', 'highStep');
urlOpt('impact', 'impactPhysics');
urlOpt('catch', 'impactCatch');
urlOpt('hpin', 'impactHandPin');
urlOpt('ijoin', 'impactJoin');
urlOpt('icarry', 'impactCarry');
urlOpt('soft', 'softGrip');
urlOpt('use', 'bodyUse');
urlOpt('keys', 'bodyKeys');
urlOpt('side', 'sideStep');
// p3d-0.22.7: 받은 동작(UTA 벽 동작)이 든 빌드는 어느 판에서나 동작 중심 등반 + 손발 고르기가 기본(사용자: 기본 클라이밍장이 옛 물리 등반으로 열려 위로 못 감). ?cc=0 = 옛 등반
if (!params.has('test') && GALLERY && GALLERY.clips && Object.keys(GALLERY.clips).some(k => k.startsWith('UTA Wall_Climb'))) { OPT.clipClimb = true; OPT.ccPick = true; }
urlOpt('back', 'pickBack'); urlOpt('knee', 'kneeRoom'); urlOpt('hip', 'hipOver'); urlOpt('top', 'topOut'); urlOpt('topclip', 'topClip'); urlOpt('utatop', 'topUta'); urlOpt('down', 'topDown'); urlOpt('footholds', 'footHolds'); urlOpt('footsnap', 'footSnap'); urlOpt('rjump', 'relJump'); urlOpt('pjump', 'powerJump'); urlOpt('palm', 'palmPress'); urlOpt('cc', 'clipClimb'); urlOpt('ccpick', 'ccPick'); if (OPT.clipClimb) OPT.topUta = true; { const v = +(params.get('kneemax') || 0); if (v > 0) globalThis.KNEE_OUT_MAX = Math.min(0.5, Math.max(0.1, v)); }
// 비교 스위치(p3d-0.15.4, 견주는 영상·시험용): ?sw=NOHELDCLR,FOLD_KEEP=0.3 → 계산의 전역 비교 스위치를 켠다(시험의 환경 변수와 같은 이름). 화면 위쪽에 켠 스위치를 적는다
const SW_URL = (params.get('sw') || '').split(',').filter(Boolean); for (const k of SW_URL) { const [a, v] = k.split('='); if (/^[A-Z][A-Z0-9_]*$/.test(a)) globalThis[a] = v === undefined ? 1 : +v; }
// 개발 모드(p3d-0.15.3): F2 또는 ?dev — 개발 키(잡기 보정 U·자세 보조 Y·누르기 P·전신 연결 9·벽 딛기 J·몸 자세 O·진단 I·뼈대 B·느리게 N·모션 M·동작 보기 G)는 이때만 듣는다. 진단 정보도 이때만 보인다
if (params.has('dev')) OPT.dev = params.get('dev') !== '0';
let DIAG = false;
// 시범용 수동 프로필(p3d-0.8.1, GPT 권고): 주소에 ?manual 을 붙이면 발 보조·벽 딛기를 끄고 시작한다(발은 사용자가 고른다). 저장된 사용자 옵션은 덮어쓰지 않는다(이 프로필에서는 저장하지 않는다)
const MANUAL = /[?&]manual\b/.test(location.search); if (MANUAL) { OPT.footAssist = false; OPT.wallRest = false; }
// 시범 프로필 ?footx(GPT 답): 벽에서도 발 선택을 X로(지상과 같은 키). 저장된 키 설정을 덮지 않는다(이 실행에만 적용)
// p3d-0.11.9 비교용: 주소에 ?oldrise 를 붙이면 몸 위로(W)가 옛 빠르기(초속 약 0.25m)로 돈다(새 빠르기 = 누른 빠르기 0.5m/s를 따라감). 화면 왼쪽 위에 표시
const OLDRISE_URL = /[?&]oldrise\b/.test(location.search); if (OLDRISE_URL) globalThis.OLDRISE = 1;
const FOOTX = /[?&]footx\b/.test(location.search); if (FOOTX) setKeys('footMod', ['KeyX'], false);
const saveOpt = () => { if (MANUAL) return; const o = { ...OPT }; for (const k of URLK) { if (k in SAVED0) o[k] = SAVED0[k]; else delete o[k]; } try { localStorage.setItem('p3dOpt_v1', JSON.stringify(o)); } catch (e) { return; } };
// 계산이 읽는 설정은 이 한곳에서만 옮긴다(p3d-0.15.3: 다섯 군데에 흩어져 있어 새 설정을 빠뜨리기 쉬웠다)
// 플레이 기록의 그릇(아래 physStep 옆에 설명) — syncOpt가 먼저 읽으므로 여기 둔다
const PLAY = { segs: [], cur: null, KEEP: 4, MAX: 120 * 900, TRACE_N: 120 * 90 };
const playOpt = () => JSON.stringify(OPT);
function syncOpt() { if (PLAY.cur) { const js = playOpt(); if (js !== PLAY.cur.optS) { PLAY.cur.optS = js; PLAY.cur.optEv.push({ k: sim.tick, opt: JSON.parse(js) }); } }
  for (const k of ['impactPhysics', 'impactCatch', 'impactHandPin', 'impactJoin', 'impactCarry', 'footAssist', 'grabAssist', 'poseAssist', 'easy', 'autoBody', 'keepHold', 'press', 'linkPose', 'planReach', 'autoGuard', 'wClear', 'handDry', 'bodyPass', 'highStep', 'softGrip', 'bodyUse', 'bodyKeys', 'sideStep', 'pickBack', 'kneeRoom', 'hipOver', 'topOut', 'topClip', 'topUta', 'topDown', 'footHolds', 'footSnap', 'relJump', 'powerJump', 'palmPress', 'clipClimb', 'ccPick', 'wallRest']) sim.opt[k] = OPT[k]; sim.climb.oldPose = OPT.oldPose; DIAG = !!(OPT.dev && DIAG); input.setDev(OPT.dev); }
syncOpt();
// 열 때 실제로 적용된 설정을 한 번 적는다(p3d-0.15.8, GPT: 예전 저장값에 새 기본이 묻히지 않는지 확인할 수 있게). 계산이 읽는 값(sim.effect) 그대로
try { console.info('[p3d 설정] ' + VERSION + ' ' + JSON.stringify({ ...sim.effect(), 발_보조: !!OPT.footAssist, 손_조작: OPT.handMode, 저장값을_따른_항목: Object.keys(SAVED0).filter(k => !/Set$/.test(k)), 주소로_정한_항목: [...URLK] })); } catch (e) { /* 기록만 */ }
let viewMode = false, cxSign = 1; // viewMode = 시점 보기 모드(조작 멈춤). cxSign = 몸 좌우 입력을 화면에서 보이는 쪽으로 맞추는 부호
const aim = { world: null, held: [null, null], pick: [false, false], foot: [false, false], tap: [false, false] }; // 겨눈 자리(세계 좌표). 마우스를 움직이지 않는 동안에는 화면이 저절로 움직여도 이 자리를 그대로 겨눈다
const cam = { yaw: Math.PI + 0.35, pitch: 0.28, dist: 4.2, target: new THREE.Vector3(0, 1.1, 2), eff: 4.2, follow: null, followOff: 0, blocked: false }; // eff = 벽에 막혀 줄인 실제 거리, follow = 영상용 따라가기(몸 방향 기준 각도)
// 골목(p3d-0.17.38): 켤 때도 T와 같은 시점(벽을 보는 비스듬한 뒤) — 전에는 기본 시점이라 캐릭터 정면을 봤다
if (world.alley) { cam.yaw = 0.35; cam.pitch = 0.12; cam.dist = cam.eff = 3.6; cam.target.set(world.spawn.pos[0], 1.3, world.spawn.pos[2]); }
// 동작 보기: 받은 동작을 하나씩 이 캐릭터로 튼다(게임 계산은 멈춘다. 발 고정·IK 없이 옮긴 자세 그대로)
const gal = { on: false, i: 0, t: 0, names: GALLERY ? Object.keys(GALLERY.clips) : [], origin: new THREE.Vector3(), yaw: 0 };
if (GALLERY) for (const c of Object.values(GALLERY.clips)) { c.hip = Float32Array.from(c.hip); c.q = Float32Array.from(c.q); }
const galClip = () => GALLERY.clips[gal.names[gal.i]];
// 시연장: 동작에 맞는 지형 조각을 놓고, 잡은 손은 그 자리에 붙인다(물리 판정 없음). gal.props = 지형 보임
const KIND_KO = { ledge: '턱·매달리기', wall: '벽', rope: '밧줄', ladder: '사다리', stairs: '계단', narrow: '좁은 길', ground: '땅' };
const stage = new THREE.Group(), dots = [0, 1, 2, 3].map(e => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: e % 2 ? '#4f9be0' : '#e0705c' })); m.visible = false; return m; }); // 닿아 있는 손발 표시(왼쪽 = 붉은색, 오른쪽 = 푸른색)
scene.add(stage); dots.forEach(d => scene.add(d)); gal.props = true; gal.built = null;
const galToWorld = p => p.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), gal.yaw).add(gal.origin);
function galBuild() { const c = galClip(); stage.clear(); stage.position.copy(gal.origin); stage.rotation.set(0, gal.yaw, 0); const b = buildProps(c); stage.add(b.group); gal.built = { clip: c, holds: b.holds, info: b.info, rope: null };
  if (b.info.dynamic === 'rope') { const palms = t => { poseRaw(rig, GALLERY.bones, c, t, new THREE.Vector3(), 0); return ['L', 'R'].map(s => rig.bones[`hand.${s}`].localToWorld(new THREE.Vector3(0, -0.08, 0))); }; gal.built.rope = makeSwingRope(b.group, c, palms); b.info.pieces++; } }
function galPose() { const c = galClip(), t = Math.min(gal.t, c.dur); if (!gal.built || gal.built.clip !== c) galBuild(); stage.visible = gal.on && gal.props;
  poseRaw(rig, GALLERY.bones, c, t, gal.origin, gal.yaw); dots.forEach(d => { d.visible = false; });
  if (gal.props) { for (const m of applyGrips(rig, c, gal.built.holds, t, galToWorld)) { dots[m.e].position.copy(m.p); dots[m.e].visible = true; }
    if (gal.built.rope) { const inv = p => p.clone().sub(gal.origin).applyAxisAngle(new THREE.Vector3(0, 1, 0), -gal.yaw), pl = ['L', 'R'].map(s => inv(rig.bones[`hand.${s}`].localToWorld(new THREE.Vector3(0, -0.08, 0)))); gal.built.rope(pl[0], pl[1], rig.bones.hips.position.y - gal.origin.y); } } }
function galOpen(v) { gal.on = v && !!GALLERY; if (gal.on) { gal.origin.copy(body.pos); gal.yaw = body.yaw; gal.t = 0; galPose(); } else { stage.visible = false; dots.forEach(d => { d.visible = false; }); reset({ pos: gal.origin.toArray(), yaw: gal.yaw }); } }
// cat = 지형 종류가 다른 다음(앞) 동작으로 넘어간다
function galGo(d, cat) { const n = gal.names.length; if (cat) { const K = k => GALLERY.clips[gal.names[k]].kind, c0 = K(gal.i); let k = gal.i; do { k = (k + d + n) % n; } while (K(k) === c0 && k !== gal.i); gal.i = k; } else gal.i = (gal.i + d + n) % n; gal.t = 0; }
let slow = false, acc = 0, last = performance.now(), override = null, paused = false, fresh = true, lastDelta = []; // override = 시험에서 넣는 입력

function readInput() {
  if (override) return override;
  // p3d-0.21.4 덕트 숙여 지나기(duck.js): 땅에서 누른 채 들어간 이동 키를 그 동작 안에서도 읽는다(걸어 들어간 W를 다시 누르지 않아도 이어서 지나감)
  const duckAct = !!sim.climb.act && !!sim.climb.act.duck, mv = id => input.isDown(id) || (duckAct && input.heldFrom(id, 'ground'));
  const f = (mv('moveF') ? 1 : 0) - (mv('moveB') ? 1 : 0), r = (mv('moveR') ? 1 : 0) - (mv('moveL') ? 1 : 0);
  // 시점 기준 이동: 화면 위 = 시점이 보는 쪽
  const cy = cam.yaw + Math.PI, fx = Math.sin(cy), fz = Math.cos(cy), rx = -fz, rz = fx;
  let mx = fx * f + rx * r, mz = fz * f + rz * r; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
  // 벽 문맥: 몸 옮기기. 좌우는 화면에서 보이는 쪽(cxSign), 위아래는 그대로. 문맥이 다르면 isDown이 거짓이라 0이다
  // reach = 누르는 동안 뻗는 손이 지금 겨누는 점(손 조작 2번)
  // jump(p3d-0.17.3): 화면 한 장 사이에 눌렀다 뗀 Space도 그 장에서는 누른 것으로 읽는다(화면이 느릴 때 짧게 누른 Space가 통째로 사라졌다 — 실제 키 이벤트 시험 3번 가운데 1번). OLDJUMPTAP = 전처럼
  const a = aim.world ? aim.world.toArray() : null, ah = handPoint() ? handPoint().toArray() : null;
  // crouch(p3d-0.17.29): 꼭대기에서 내려가는 동안(K.act down)은 벽 문맥이 되어 C(지상 문맥)가 떼어진 것으로 읽혀 곧바로 그만뒀다(실제 키 시험 3/3) — 지상에서 누른 채인 C를 그 동작에서만 읽는다. OLDDOWNKEY = 전처럼
  // downMove(p3d-0.17.31): 꼭대기에서 내려가는 동안(벽 문맥) 지상에서 누른 채인 이동 키 — 내려가기를 이어 감(떼면 첫 발이 떠나기 전까지 거꾸로)
  const downAct = !!sim.climb.act && sim.climb.act.kind === 'down';
  return { mx, mz, downMove: downAct && ['moveF', 'moveB', 'moveL', 'moveR'].some(id => input.heldFrom(id, 'ground')), run: input.isDown('run'), crouch: input.isDown('crouch') || (!globalThis.OLDDOWNKEY && !!sim.climb.act && sim.climb.act.kind === 'down' && input.heldFrom('crouch', 'ground')), jump: input.isDown('jump') || (!globalThis.OLDJUMPTAP && input.wasPressed('jump')), cx: (input.isDown('bodyR') ? 1 : 0) - (input.isDown('bodyL') ? 1 : 0), cy: (input.isDown('bodyU') ? 1 : 0) - (input.isDown('bodyD') ? 1 : 0), bu: OPT.bodyKeys ? { hip: input.isDown('useHip') ? 1 : 0, lean: input.isDown('useLean') ? 1 : 0, tw: (input.isDown('useTwL') ? 1 : 0) - (input.isDown('useTwR') ? 1 : 0) } : null, cxSign, reach: [aim.held[0] && ah, aim.held[1] && ah], look: a, aimHand: ah, pickI: aim.pick[0] ? 0 : aim.pick[1] ? 1 : null };
}
// 겨눈 곳: 마우스 자리에서 화면 안쪽으로 쏜 선이 지형에 처음 닿는 점(없으면 null)
const ray = new THREE.Raycaster();
function rayPoint() {
  if (!input.st.has) return null;
  ray.setFromCamera(new THREE.Vector2(input.st.mx / innerWidth * 2 - 1, -(input.st.my / innerHeight) * 2 + 1), camera);
  const a = ray.ray.origin, b = a.clone().addScaledVector(ray.ray.direction, 40), t = rayHit(world, a, b);
  return t < 1 ? a.clone().lerp(b, t) : null;
}
// 겨눈 자리 고정(사용자 의견 4: 뛰면 화면만 움직여 조준이 벗어났다): 마우스를 움직였을 때만 겨눈 자리를 새로 정한다.
// 마우스가 가만히 있으면 화면이 저절로 움직여도 겨눈 자리(벽의 그 점)는 그대로다. 표시는 그 점에 그린다
// 쉬운 조작 ① 조준 맞춤: 손을 보낼 자리는 누른 자리의 시선에서 가장 가까운 잡을 수 있는 턱 모서리(aim.grip). 겨눈 점(aim.world)과 함께, 마우스를 움직였을 때만 새로 정한다. 발과 볼 곳에는 겨눈 점을 그대로 쓴다
function updateAim() { if (input.st.moved || !aim.world || aim.resync) { aim.world = rayPoint(); const g = OPT.easy && input.st.has && !globalThis.NOAIMSNAP ? aimGrip(world, ray.ray.origin, ray.ray.direction, aim.world, sim.climb.hands.filter(h => h.st === 'hold').map(h => h.grip)) : null; aim.grip = g ? g.p.clone() : null; aim.resync = false; } }
function handPoint() { return aim.grip || aim.world; }
// 발을 보낼 자리(p3d-0.17.2): 발 조준 맞춤(옵션 footSnap)이 켜져 있으면 겨눈 자리 가까이의 분명한 발판 윗면으로. 미리보기와 명령이 같은 함수를 쓴다. 겹쳐 보이면(amb) 겨눈 자리 그대로
function footSnapAt(i) { return OPT.footSnap && aim.world && sim.climb.on ? aimFoot(sim, i, ray.ray.origin, ray.ray.direction, aim.world) : null; }
function footPoint(i) { const g = footSnapAt(i); return g && !g.amb ? g.p : aim.world; }
function aimPoint() { return aim.world; }
function screenOf(p) { const v = (p.isVector3 ? p.clone() : new THREE.Vector3(...p)).project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, front: v.z < 1 }; }
// 손발 명령: 겨눈 점과 함께 다음 계산 걸음으로 보낸다. 시점 보기 모드에서는 문맥이 view라 wasPressed가 거짓이어서 새지 않는다
//   왼손 = 누르는 순간. 오른손 = 벽에서는 누르는 순간, 지상에서는 짧게 눌렀다 뗄 때(지상의 우클릭 끌기는 시점이다).
//   손 조작 2번(누르는 동안 뻗기)은 벽 문맥의 두 손과 지상의 왼손에 쓴다. 발은 언제나 눌러 보내기.
function wantsFoot() { return input.isDown(input.st.mode === 'ground' ? 'footGround' : 'footMod'); }
function readCommands() {
  // 손인가 발인가(B1, p3d-0.8.1): wantsFoot() 한곳에서 정하고 명령·미리보기가 함께 쓴다. 달리기 키는 관여하지 않는다(달리며 뛰어 클릭하면 언제나 손).
  // 대상은 누르는 순간에 정해 두고(aim.foot), 짧게 눌렀다 떼는 입력(지상의 오른쪽 단추)이 떼는 순간에 다른 대상으로 바뀌지 않게 한다
  const ground = input.st.mode === 'ground', p = (foot, i) => { const q = foot ? footPoint(i) : handPoint(); return q ? q.toArray() : [0, -99, 0]; };
  for (const [id, i] of [['limbL', 0], ['limbR', 1]]) {
    // 누르는 순간에 정해 두는 것 둘(p3d-0.8.2): 대상(손·발 = 그 순간 발 지정 키가 눌려 있었는가, 이벤트 시각 기준)과 보내는 방식(짧게 눌렀다 떼기 = 땅에 서서 누른 오른쪽 단추).
    // 방식을 떼는 순간의 상태로 다시 정하면 ① 땅에서 누르고 뜬 뒤에 떼면 명령이 사라지고 ② 공중에서 눌러 이미 보낸 뒤 내려서서 떼면 한 번 더 나간다(둘 다 실제 이벤트로 재현됨)
    if (input.wasPressed(id)) { aim.foot[i] = input.pressedWith(id, ground ? 'footGround' : 'footMod'); aim.tap[i] = ground && body.onGround && i === 1;
      const g = { i, tick: sim.tick, ctx: input.st.mode, onGround: !!body.onGround, limb: aim.foot[i] ? 'foot' : 'hand', tap: aim.tap[i], issued: 0, cancelled: '' }; gest.open[i] = g; gest.log.push(g); if (gest.log.length > 40) gest.log.shift(); }
    // 지상에서 떠 있는 동안(뛰거나 벽에서 놓고 떨어지는 중)은 우클릭도 누르는 순간 오른손(그동안 시점 돌리기는 쉰다)
    const foot = !!aim.foot[i], tapOnly = !!aim.tap[i], hold = OPT.handMode === 2 && !foot && !tapOnly;
    // 손 조작 2에서 **이미 붙어 있는 손**(p3d-0.15.8, GPT의 0.15.7 2차 검토 — 사용자 녹화: 누르는 순간 잡던 손을 놓아, 닿지 않는 곳·발 홀드를 잘못 눌러도 손이 먼저 떨어졌다):
    //   누르는 동안은 목표만 고르고 손은 그대로 둔다(aim.pick). 버튼을 떼는 순간에 그때 겨눈 자리로 **눌러 보내기와 같은 명령**을 낸다 — 갈 수 없으면 거부만 하고 손은 붙어 있다(거부는 놓기가 아니다).
    //   붙어 있지 않은 손은 전처럼 누르는 동안 뻗고 떼면 잡는다. 붙은 손인지는 누르는 순간에 정한다. 취소(시점 보기·창을 벗어남·포커스)는 아무 명령도 내지 않는다. 일부러 놓기는 Q·E 그대로. OLDHOLD2 = 전처럼(누르는 순간 놓음)
    const pickNow = hold && !tapOnly && input.wasPressed(id) && sim.climb.hands[i].st === 'hold' && !globalThis.OLDHOLD2;
    if (pickNow) { aim.pick[i] = true; if (gest.open[i]) gest.open[i].pick = true; }
    else if (tapOnly ? input.tapped(id) : input.wasPressed(id)) { pending.push({ type: foot ? 'foot' : 'hand', i, p: p(foot, i), w: aim.world ? aim.world.toArray() : null, hold }); aim.held[i] = hold; if (gest.open[i]) gest.open[i].issued++; }
    if (aim.held[i] && (input.wasReleased(id) || !input.isDown(id))) { aim.held[i] = null; pending.push({ type: 'handUp', i }); }
    if (aim.pick[i] && !pickNow && (input.wasReleased(id) || !input.isDown(id))) { aim.pick[i] = false; pending.push({ type: 'hand', i, p: p(false), w: aim.world ? aim.world.toArray() : null, pick: true }); if (gest.open[i]) gest.open[i].issued++; }
  }
  for (const [id, i] of [['relL', 0], ['relR', 1]]) if (input.wasPressed(id)) pending.push({ type: 'release', limb: input.pressedWith(id, ground ? 'footGround' : 'footMod') ? 'foot' : 'hand', i });
}
// 작은 벽 앞에서 시작(턱 A 아래, 벽을 보고 선다. 시점은 등 뒤)
// 클라이밍장에서는 코스의 시작 자리로(누를 때마다 다음 코스). 시점은 등 뒤에서 벽을 본다(옛 벽과 같은 0.25rad 비스듬히)
let courseI = -1;
// p3d-0.15.8(GPT의 0.15.7 2차 검토): T의 목적지 = **화면에 고른 코스로 나와 있는 코스**(걸어가서 다른 코스의 시작 자리에 서면 고른 코스가 바뀐다 — 그때 T가 앞에 고른 코스로 가던 것을 맞춘다). 화면의 T 안내에도 코스 이름을 적는다
const syncCourseI = () => { if (!world.gym) return; const c = courseView(gym).course, k = c ? world.courses.indexOf(c) : -1; if (k >= 0) courseI = k; };
const courseAway = () => { syncCourseI(); if (!world.gym || courseI < 0 || courseI >= world.courses.length) return false; const C = world.courses[courseI], p = sim.body.pos; return sim.climb.on || Math.hypot(p.x - C.startPos[0], p.z - C.startPos[2]) > 0.8 || Math.abs(p.y - C.startPos[1]) > 0.3; };
function wallStart() { if (gal.on) galOpen(false);
  if (world.alley) { reset(world.spawn); alleyArrive.t = 0; alleyArrive.done = null; if (RUNST) { runReset(RUNST); runUi(); } cam.yaw = 0.35; cam.pitch = 0.12; cam.dist = cam.eff = 3.6; cam.follow = null; cam.dirEff = null; cam.target.set(world.spawn.pos[0], 1.3, world.spawn.pos[2]); return; } // 골목: T = 시작 자리로
  if (DSC) { DSC.start(); return; } // p3d-0.17.13: 한 파일 빌드의 카드에서는 T = 그 카드의 시험 자리로(잡은·디딘 상태까지 준비 — drillscene.js)
  // p3d-0.15.3: 코스를 다 돈 다음 한 번은 누르기 시험 조각(혼자 선 대) 앞이다(코스 선택 없음 = 자유 등반)
  // p3d-0.15.7(임시 — 키의 뜻은 GPT·사용자 결정): 코스의 시작 자리에서 떠나 있으면(벽에 붙었거나 0.8m 넘게 떨어져 있으면) T는 **같은 코스의 시작 자리로** 돌아간다. 시작 자리에 서 있을 때만 다음 코스로 넘어간다.
  //   전에는 T가 늘 다음 코스였다 — 떨어진 뒤 같은 코스를 다시 하려면 T를 열한 번 눌러야 했다(실패하고 빠르게 다시 시도하는 길이 없었다). 0.15.6의 안내문에 "실패하면 바로 T"라고 잘못 적었다
  if (world.gym && courseAway()) { const C = world.courses[courseI], n = C.frame.n; reset({ pos: C.startPos, yaw: C.startYaw }); cam.yaw = Math.atan2(n[0], n[2]) + (C.arenaCameraYaw ?? 0.25); cam.pitch = 0.12; cam.dist = cam.eff = 3.6; cam.follow = null; cam.dirEff = null; cam.target.set(C.startPos[0], 1.3, C.startPos[2]); courseSelect(gym, C, sim.tick); return; }
  if (world.gym) { courseI = (courseI + 1) % (world.courses.length + (world.pressPiece ? 1 : 0)); if (courseI === world.courses.length) { const P = world.pressPiece; reset({ pos: P.startPos, yaw: P.startYaw }); cam.yaw = 0.25; cam.pitch = 0.12; cam.dist = cam.eff = 3.6; cam.follow = null; cam.dirEff = null; cam.target.set(P.startPos[0], 1.3, P.startPos[2]); courseSelect(gym, null, sim.tick); return; }
    const C = world.courses[courseI], n = C.frame.n; reset({ pos: C.startPos, yaw: C.startYaw }); cam.yaw = Math.atan2(n[0], n[2]) + (C.arenaCameraYaw ?? 0.25); cam.pitch = 0.12; cam.dist = cam.eff = 3.6; cam.follow = null; cam.dirEff = null; cam.target.set(C.startPos[0], 1.3, C.startPos[2]); courseSelect(gym, C, sim.tick); return; }
  reset({ pos: world.fixture ? [-0.45, 0, -2.58] : [-0.9, 0, -2.58], yaw: Math.PI }); cam.yaw = 0.25; cam.pitch = 0.12; cam.dist = cam.eff = 3.6; cam.follow = null; cam.dirEff = null; cam.target.set(-0.9, 1.3, -2.58); }
// 누르는 동안 뻗던 손을 거둔다(B2): 시점 보기 전환·손 조작 방식 바꾸기·창이 가려지거나 포커스를 잃음. 새로 잡지 않고 다른 접촉은 그대로 둔다
// p3d-0.8.3(GPT P1-A): 아직 읽지 않은 누름도 버린다. 단추를 누른 뒤 첫 화면 프레임이 오기 전에 마우스가 화면을 벗어나면, 취소할 때는 아직 뻗기(aim.held)가 없어 아무것도 하지 않고
// 바로 뒤의 readCommands가 그 누름으로 새 뻗기 명령을 만들었다. 손발 단추의 누름 자체를 버려(input.kill) 이번 프레임에도, 누른 채 돌아온 뒤에도 명령이 되지 않게 한다. 이미 붙은 손발은 건드리지 않는다
function cancelHolds(why = '') { for (const i of [0, 1]) { const dead = input.kill(i ? 'limbR' : 'limbL'), g = gest.open[i]; const airPending = !globalThis.OLDCCTWOCATCH && sim.climb.ccAirClicks?.[i], carried = sim.climb.act?.cmd?.impactCarry && sim.climb.act.cmd.k === i; if (aim.held[i] || airPending || carried) { aim.held[i] = null; pending.push({ type: 'handCancel', i }); } if (aim.pick[i]) { aim.pick[i] = false; if (g) { g.cancelled = why || 'cancel'; gest.open[i] = null; } } if (g && dead) { g.cancelled = why || 'cancel'; gest.open[i] = null; } } }
// 누름 하나의 수명 기록(진단·시험용): 누른 순간의 문맥·땅/공중·손발 대상·보내는 방식, 명령이 나갔는지, 취소됐는지. 떼는 순간의 상태로 다시 해석하지 않는다는 것을 시험이 이 기록으로 본다
const gest = { open: [null, null], log: [] };
let lostFocus = false;
addEventListener('blur', () => { lostFocus = 'blur'; }); document.addEventListener('visibilitychange', () => { if (document.hidden) lostFocus = 'hidden'; });
// 마우스가 화면 밖으로 나간 채 단추를 떼면 그 뗌을 듣지 못할 수 있다 → 나가는 순간에 거둔다(밖에서 떼어도 잡으러 가지 않는다)
document.documentElement.addEventListener('mouseleave', () => { lostFocus = 'mouseleave'; });
// 입력 기록(p3d-0.15.2, 시험·영상용): 실제 키·마우스로 넣은 입력을 계산 걸음마다(계산에 넘어간 그대로) 적어 두었다가, 같은 입력을 멈춘 화면에서 한 걸음씩 다시 틀어 영상으로 찍는다(__p3.recStart / recStop)
let REC = null;
// 플레이 기록(p3d-0.17.3, 사용자 녹화만으로는 입력 순서를 알 수 없었다 — GPT의 통합 전달문): 화면에서 놀 때 늘, 마지막으로 처음 자리에 선 때(열기·T·R)부터의 입력을 계산 걸음마다(계산에 넘어간 그대로) 담아 둔다.
//   Enter(임시 키)를 누르면 파일로 내려받는다 → 같은 파일(같은 빌드·같은 벽)에서 test/play_replay.mjs가 한 걸음씩 다시 튼다. 기록은 읽기만 한다(계산에 넣는 것이 없다).
//   구간(seg) = 처음 자리에 선 때의 자리·옵션 + 입력(같은 입력이 이어지면 [횟수, 글]) + 옵션이 바뀐 걸음 + 걸음마다의 상태 요약(마지막 TRACE_N걸음 — 다시 튼 것이 같은지 견주고, 다시 틀지 못해도 무슨 일이 있었는지 읽는다)
function playSeg(why, o) { const g = { why, wall: Date.now(), reset: o ? { pos: [...o.pos], yaw: o.yaw ?? 0 } : null, opt: JSON.parse(playOpt()), optEv: [], mode: sim.useClip ? 'clip' : 'proc', inputs: [], n: 0, cut: false, trace: [], optS: playOpt() }; PLAY.segs.push(g); PLAY.cur = g; while (PLAY.segs.length > PLAY.KEEP) PLAY.segs.shift(); }
function playStep(x) { const g = PLAY.cur; if (!g) return; if (g.n >= PLAY.MAX) { g.cut = true; return; }
  const js = JSON.stringify(x), L = g.inputs[g.inputs.length - 1]; if (L && L[1] === js) L[0]++; else g.inputs.push([1, js]); g.n++; }
function playTrace() { const g = PLAY.cur; if (!g || g.cut) return; const K = sim.climb, b = sim.body, r = v => Math.round(v * 1e6) / 1e6;
  g.trace.push([sim.tick, r(b.pos.x), r(b.pos.y), r(b.pos.z), r(b.vel.x), r(b.vel.y), r(b.vel.z), K.on ? 1 : 0, b.onGround ? 1 : 0, ...K.hands.flatMap(h => [h.st, h.st !== 'free' && h.edge ? h.edge.box.name : '']), ...K.feet.flatMap(f => [f.st, f.st !== 'free' && f.box ? f.box.name : '', f.kind || '']), K.act ? K.act.kind || 'act' : '']);
  if (g.trace.length > PLAY.TRACE_N * 2) g.trace = g.trace.slice(-PLAY.TRACE_N); }
function playSave() { const wallS = WALLDATA ? JSON.stringify(WALLDATA) : '', hash = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
  const d = new Date(), z = n => String(n).padStart(2, '0'), stamp = `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`;
  const out = { kind: 'p3d-play', version: VERSION, clipBuild: !!sim.clipSet, profile: globalThis.P3D_PROFILE || '', search: location.search, sw: SW_URL, drill: DRILL ? { mode: DRILL.mode, no: DRILL.no, title: DRILL.title, wall: DRILL.wall, wallLabel: DRILL.wallLabel, hands: DRILL.hands, handsLabel: DRILL.handsLabel, scene: DSC ? DSC.record() : null } : null, grip: globalThis.GRIP_FRAME ? 'frame' : 'old', world: world.alley ? `골목 ${world.alley.id} ${world.alley.rev}` : WALLDATA ? `벽 자료 ${hash(wallS)}` : WNAME || 'gym', alley: world.alley ? { arrived: alleyArrive.done } : undefined, saved: stamp, view: [innerWidth, innerHeight], ua: navigator.userAgent,
    segs: PLAY.segs.map(g => ({ why: g.why, reset: g.reset, opt: g.opt, optEv: g.optEv, mode: g.mode, steps: g.n, cut: g.cut, inputs: g.inputs, trace: g.trace.slice(-PLAY.TRACE_N) })),
    end: { tick: sim.tick, limb: limbState(sim.climb), log: sim.climb.log.slice(-800).map(e => ({ k: e.k, t: e.t, type: e.type, limb: e.limb, i: e.i, name: e.name, why: e.why, cause: e.cause })) } };
  const name = `climb_record_${VERSION}_${stamp}.json`, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(`기록을 저장했어요: ${name}${DRILL ? ` · ${DRILL.name}(${DRILL.wallLabel} · 손 옵션 ${DRILL.handsLabel})` : ''} (내려받기 폴더) — 이상한 동작이 나온 직후에 눌러 이 파일을 보내 주세요`); return name; }
function physStep(inp) { const c = pending.splice(0), x = c.length ? { ...inp, cmd: (inp.cmd || []).concat(c) } : inp; if (REC) REC.push(JSON.parse(JSON.stringify(x))); playStep(x); sim.step(x); playTrace();
  if (globalThis.P3TRACE) { const K = sim.climb, B = sim.body; P3TRACE.push({ f: 'tick', tick: sim.tick, jump: !!x.jump, cmd: (x.cmd || []).map(q => q.type + (q.i ?? '')), on: !!K.on, h: K.hands.map(h => h.st), ft: K.feet.map(f => f.st), snap: K.rjSnap ? K.rjSnap.tick : null, held: !!K.rjHeld, push: K.push ? +K.push.t.toFixed(3) : null, rjPush: K.rjPush ? K.rjPush.tick : null, gnd: !!B.onGround, jh: !!B.jumpHeld, vy: +B.vel.y.toFixed(3) }); } }
// 잠깐 두는 발판(시험·카드 시험 장면의 준비 — 이름 '시험 발판' 하나만, o 없으면 치움)
function setTmpBox(o) { for (const w of [world, sim.world]) { const j = w.boxes.findIndex(b => b.name === '시험 발판'); if (j >= 0) w.boxes.splice(j, 1); if (o) w.boxes.push({ name: '시험 발판', min: new THREE.Vector3(...o.min), max: new THREE.Vector3(...o.max), kind: 'floor' }); w.edges = null; w.edgesN = -1; } }
function reset(o) { sim.reset(o || world.spawn); courseReset(gym, sim.tick); syncOpt(); body = sim.body; pending.length = 0; aim.pick[0] = aim.pick[1] = false; aim.held[0] = aim.held[1] = null; playSeg('reset', o || world.spawn || null); }
// p3d-0.17.15(#137): 켤 때의 구간도 시작 자리를 적는다 — 다시 틀기가 그 자리·걸음 0으로 되돌려 시작한다(전에는 null이라 다시 틀기 도구가 페이지가 그동안 혼자 돈 걸음 위에서 이어 틀어, 걷기 시작한 걸음이 기록과 어긋나 보였다 — 0.278mm는 걷는 첫 걸음 하나의 몫)
playSeg('load', { pos: sim.body.pos.toArray(), yaw: sim.body.yaw });

const CAM = { AIR_BOX: 0.9, WALL_DEAD: 0.12, WALL_RATE: 2.5, LAND_T: 0.8 }, lerpN = (a, b, t) => a + (b - a) * t;
function updateCamera(dt) {
  // 시점 돌리기: 우클릭을 누른 채 끌기(지상, 시점 보기 모드). 시점만 돈다
  if (input.dragging('camDrag') && (viewMode || body.onGround)) { cam.yaw -= input.st.mdx * 0.005; cam.pitch = THREE.MathUtils.clamp(cam.pitch + input.st.mdy * 0.004, -0.2, 1.2); cam.follow = null; aim.resync = true; }
  if (input.st.wheel) { cam.dist = THREE.MathUtils.clamp(cam.dist * (1 + input.st.wheel * 0.1), 1.2, 12); aim.resync = true; }
  if (cam.follow !== null) { let d = body.yaw + cam.followOff - cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); cam.yaw += d * (1 - Math.exp(-6 * dt)); }
  const hw = gal.on ? rig.bones.hips.getWorldPosition(new THREE.Vector3()) : null, want = gal.on ? new THREE.Vector3(hw.x, hw.y + 0.25, hw.z) : viewBody().add(new THREE.Vector3(0, 0.25, 0));
  // 따라가기(사용자 의견 4): 뛰어오른 동안에는 화면을 멈춰 둔다(몸이 화면 밖으로 나가려 할 때만 그만큼 따라간다). 잡거나 내려선 뒤에 천천히 따라간다.
  // 벽에서는 느리게, 작은 흔들림(12cm 안)은 따라가지 않는다. 지상에서는 전처럼 바로 따라간다
  { const d = want.clone().sub(cam.target), L = d.length(), air = !gal.on && !sim.climb.on && !body.onGround, wall = !gal.on && sim.climb.on;
    if (cam.follow !== null || gal.on) cam.target.lerp(want, 1 - Math.exp(-8 * dt));
    else if (air) { if (L > CAM.AIR_BOX) cam.target.add(d.setLength(L - CAM.AIR_BOX)); cam.settle = 0; }
    else if (wall) { if (L > CAM.WALL_DEAD) cam.target.add(d.setLength((L - CAM.WALL_DEAD) * (1 - Math.exp(-CAM.WALL_RATE * dt)))); cam.settle = 0; }
    else { cam.settle = Math.min(1, (cam.settle ?? 1) + dt / CAM.LAND_T); cam.target.lerp(want, 1 - Math.exp(-lerpN(CAM.WALL_RATE, 8, cam.settle) * dt)); } }
  // 벽 통과 막기: 목표에서 원하는 자리까지 지형과 맞댄다. 막히면 ① 카메라를 조금씩 위로 올려(내려다봄) 1m 넘게 떨어질 수 있는 자리를 찾고 ② 없으면 가장 먼 자리를 벽 앞 0.2m까지만 쓴다. 당길 때는 바로, 물러날 때는 천천히
  let best = null;
  for (const up of [0, 0.25, 0.5, 0.8, 1.1]) {
    const pch = Math.min(1.35, cam.pitch + up), dir = new THREE.Vector3(Math.sin(cam.yaw) * Math.cos(pch), Math.sin(pch), Math.cos(cam.yaw) * Math.cos(pch));
    // p3d-0.23.9 면 지형(바위)도 맞댄다(사용자 "벽을 관통해" — 협곡에서 카메라가 바위 속으로 들어갔다: 상자만 보고 있었다)
    const far = cam.target.clone().addScaledVector(dir, cam.dist), hit = Math.min(rayHit(world, cam.target, far), world.terrain ? terrRay(world.terrain, cam.target, far) : 1), allow = hit >= 1 ? cam.dist : Math.max(0.12, hit * cam.dist - 0.2);
    if (!best || allow > best.allow + 0.3) best = { dir, allow, hit, up };
    if (allow >= Math.min(cam.dist, 1.0)) break;
  }
  cam.blocked = best.hit < 1 || best.up > 0; cam.eff = best.allow < cam.eff ? best.allow : cam.eff + (best.allow - cam.eff) * (1 - Math.exp(-3 * dt));
  cam.dirEff = cam.dirEff ? cam.dirEff.lerp(best.dir, 1 - Math.exp(-10 * dt)).normalize() : best.dir.clone();
  camera.position.copy(cam.target).addScaledVector(cam.dirEff, Math.min(cam.eff, best.allow));
  camera.lookAt(cam.target);
}

// 클라이밍장의 코스 상태(화면·기록만 — 물리는 모른다). p3d-0.15.1: 선택한 코스 / 잡고 있는 홀드 / 시도 / 기록을 나눴다(course.js. GPT의 0.15.0 검토: 잡은 홀드의 색이 곧 코스여서
//   다른 색을 잡으면 코스 이름이 바뀌고 앞 코스의 "완등!"이 남았다). 문구는 임시(GPT에 디자인 요청)
const gym = makeCourseState(world.courses || []);
// p3d-0.17.26 능선 컵의 코스 고르기(왼쪽 아래 — GPT 시안): 고르면 그 코스의 시작 자리로(T와 같은 길). 카드 화면 뒤에서는 띄우지 않는다
//   p3d-0.17.35: 자유 등반(id null) = 코스를 고르지 않은 상태(자리는 그대로). 연 동안 입력은 메뉴가 가진다(uiSync)
const arenaMenu = ARENA_ART && (!DRILL || DRILL.mode) ? mountArenaMenu(ARENA_ART, id => { if (id === null) { courseI = -1; courseSelect(gym, null, sim.tick); return true; } const k = (world.courses || []).findIndex(c => c.id === id); if (k < 0) return false; if (gal.on) galOpen(false); courseI = k; const C = world.courses[k], n = C.frame.n;
  reset({ pos: C.startPos, yaw: C.startYaw }); cam.yaw = Math.atan2(n[0], n[2]) + (C.arenaCameraYaw ?? 0.25); cam.pitch = 0.12; cam.dist = cam.eff = 3.6; cam.follow = null; cam.dirEff = null; cam.target.set(C.startPos[0], 1.3, C.startPos[2]); courseSelect(gym, C, sim.tick); return true; }, () => uiSync()) : null;
// p3d-0.17.35 입력 소유권(GPT 0.17.34 검토 — 사용자 "방향키를 살짝만 눌러도 계속 걸어감 · 벽을 뚫고 다님"): 코스 메뉴·일시정지 창이 열리면 입력은 그 화면이 가진다.
//   여는 순간 눌려 있던 키·단추를 모두 버리고(input.setUi — 떼어도 동작이 되지 않는다) 뻗던 손·끌던 시점을 거두고 모으던 점프를 뜨지 않고 거둔다(jumpCancel). 잡은 손·디딘 발은 그대로.
//   닫힌 뒤에는 새로 누른 것부터 받는다. 일시정지 동안은 게임 계산이 멈춘다(메뉴만 열린 동안은 계산은 돈다 — 입력만 없다). OLDINPUTOWN = 버리기·거두기 없이 전처럼(창은 뜬다)
let uiWas = false, menuCourse;
function uiSync() { const why = pauseUi && pauseUi.isOpen() ? 'pause' : arenaMenu && arenaMenu.isOpen() ? 'menu' : false;
  if (!globalThis.OLDINPUTOWN && why && !uiWas) { cancelHolds('ui'); pending.push({ type: 'jumpCancel' }); }
  input.setUi(globalThis.OLDINPUTOWN ? false : why); paused = why === 'pause'; uiWas = why; }
const pauseUi = DRILL ? null : mountPause({ course: arenaMenu ? () => arenaMenu.show(true) : null, help: () => { OPT.helpFold = false; OPT.helpFoldSet = true; saveOpt(); }, save: () => { playSave(); return '지금까지의 입력 기록을 파일로 내려받았어요.'; } }, () => uiSync());
// Esc(창의 잡는 단계 — 메뉴 안에서 눌러도): 일시정지가 떠 있으면 닫고, 메뉴가 열려 있으면 닫고, 아니면 일시정지. 카드 빌드는 Esc = 카드 화면(그대로)
if (pauseUi) addEventListener('keydown', e => { if (e.code !== 'Escape' || e.repeat) return; e.preventDefault(); e.stopPropagation(); if (pauseUi.isOpen()) pauseUi.close(); else if (arenaMenu && arenaMenu.isOpen()) arenaMenu.show(false); else pauseUi.open(); }, true);
// 메뉴가 열린 채 게임 화면을 누르면 메뉴만 닫는다(그 누름은 손 뻗기가 되지 않는다 — 누를 때 입력이 아직 메뉴에 있었다). 창의 거품 단계라 input.js의 누름보다 뒤
if (arenaMenu) addEventListener('mousedown', e => { if (arenaMenu.isOpen() && !arenaMenu.el.contains(e.target)) arenaMenu.show(false); });
// 골목 도착(p3d-0.17.38): 벽에서 내려와 테라스 착지 범위에 0.5초 서 있으면 도착 — 기록(note)과 아래 알림(문구 임시)
const alleyArrive = { t: 0, done: null };
function alleyStep(dt) { if (!world.alley || alleyArrive.done) return; if (alleyLanded(world, body, sim.climb.on)) alleyArrive.t += dt; else alleyArrive.t = 0;
  if (alleyArrive.t >= 0.5) { alleyArrive.done = { tick: sim.tick, pos: body.pos.toArray() }; { const K = sim.climb, e = { k: K.tick, t: +(K.tick / 120).toFixed(3), type: 'alley', limb: '', i: -1, name: '', why: '테라스 도착' }; K.events.push(e); K.log.push(e); } if (!override) { banner.textContent = '테라스 도착'; banner.style.display = 'block'; setTimeout(() => { if (banner.textContent === '테라스 도착') banner.style.display = 'none'; }, 3000); } } }
// M1 한 판 진행(2026-12-09 — src/run.js): 시간 · 떨어짐(벽에서 1m 넘게 떨어져 땅에 닿음 → 1.2초 뒤 오르기 직전에 서 있던 자리로) · 도착 판 · 최고 기록(이 브라우저에만). 화면 모양·문구는 임시(GPT에 맡길 것)
const RUNKEY = world.alley ? 'p3dBest_' + world.alley.id : '', RUNST = world.alley ? makeRun(world.alley.id, world.spawn) : null;
if (RUNST) { try { const b = parseFloat(localStorage.getItem(RUNKEY)); if (b > 0) RUNST.best = b; } catch (e) { RUNST.best = null; } }
const runHud = document.createElement('div'), runEnd = document.createElement('div');
Object.assign(runHud.style, { position: 'fixed', top: '10px', left: '50%', transform: 'translateX(-50%)', padding: '6px 14px', borderRadius: '8px', background: 'rgba(20,24,30,0.72)', color: '#fff', font: '600 15px/1.3 system-ui, sans-serif', zIndex: 30, pointerEvents: 'none', display: RUNST ? 'block' : 'none', whiteSpace: 'nowrap' });
Object.assign(runEnd.style, { position: 'fixed', top: '30%', left: '50%', transform: 'translateX(-50%)', padding: '18px 28px', borderRadius: '12px', background: 'rgba(20,24,30,0.86)', color: '#fff', font: '500 17px/1.6 system-ui, sans-serif', textAlign: 'center', zIndex: 31, pointerEvents: 'none', display: 'none' });
document.body.appendChild(runHud); document.body.appendChild(runEnd);
let runUiT = 0;
function runUi() { if (!RUNST) return; const R = RUNST, goalY = world.alley.landing.min.y, h = Math.max(0, Math.min(sim.body.pos.y, goalY));
  const st = R.phase === 'ready' ? '벽으로 가서 잡을 곳을 클릭하면 시작' : R.phase === 'done' ? '도착!' : `높이 ${h.toFixed(1)} / ${goalY.toFixed(1)}m${R.fellT > 0 ? ' · 떨어졌어요 — 여기서 다시 오르세요' : ''}`;
  runHud.textContent = `${world.alley.title} · ${fmtTime(R.phase === 'done' ? R.doneT : R.t)} · 떨어짐 ${R.falls} · ${st}`;
  if (R.phase === 'done') { runEnd.innerHTML = `<div style="font-size:26px;font-weight:700">도착!</div><div>시간 ${fmtTime(R.doneT)} · 떨어짐 ${R.falls}</div><div>최고 기록 ${fmtTime(R.best)}${R.newBest ? ' · <b style="color:#ffd34a">새 기록!</b>' : ''}</div><div style="opacity:.75;font-size:14px;margin-top:6px">R = 처음부터 다시</div>`; runEnd.style.display = 'block'; }
  else runEnd.style.display = 'none'; }
// p3d-0.24.0 하켄 판의 일(piton.js가 걸음마다 쌓음): 기록에 남기고, 로프가 잡은 떨어짐은 한 판의 떨어짐으로 센다(땅에 닿지 않아도)
function pitEvents() { const P = sim.pit; if (!P || !P.ev.length) return; const K = sim.climb;
  for (const v of P.ev) { const e = { k: K.tick, t: +(K.tick / 120).toFixed(3), type: 'piton', limb: '', i: -1, name: '', why: `하켄: ${v.type}${v.res ? ' ' + v.res : ''}` }; K.events.push(e); K.log.push(e);
    if (v.type === 'catch' && RUNST && RUNST.phase === 'climb') { RUNST.falls++; RUNST.fellT = 1.2; } }
  P.ev.length = 0; }
function runTick(dt) { if (!RUNST) return; const K = sim.climb, b = sim.body;
  const ev = runStep(RUNST, { pos: [b.pos.x, b.pos.y, b.pos.z], yaw: b.yaw, onGround: !!b.onGround, onWall: !!(K.on || K.act || sim.pit?.rope.hang), arrived: !!alleyArrive.done }, dt);
  if (ev) { const e = { k: K.tick, t: +(K.tick / 120).toFixed(3), type: 'run', limb: '', i: -1, name: '', why: `한 판: ${ev}` }; K.events.push(e); K.log.push(e); }
  if (ev === 'done') { try { localStorage.setItem(RUNKEY, String(RUNST.best)); } catch (e) { RUNST.newBest = RUNST.newBest && true; } }
  if (ev || ++runUiT >= 6) { runUiT = 0; runUi(); } }
function gymStep(dt) { alleyStep(dt); pitEvents(); runTick(dt); if (!world.gym) return; const K = sim.climb; courseStep(gym, { tick: sim.tick, on: K.on, onGround: !!body.onGround, pos: [body.pos.x, body.pos.y, body.pos.z], hands: K.hands.map(h => ({ st: h.st, box: h.st === 'hold' && h.edge ? h.edge.box : null })) }, dt); }
// 코스 줄(p3d-0.15.2, GPT의 0.15.1 재검토 — 임시): 위에는 "자유 등반 · 코스 · 시도"만 짧게. 기록은 완등한 뒤에만, 손 홀드 색 준수(손만 검사하는 실험 규칙)는 진단(I)에서만 보인다
const gymLine = () => { if (!world.gym) return ''; const v = courseView(gym), C = v.course, T = v.try, R = v.rec, sec = x => `${x.toFixed(1)}초`;
  const K = sim.climb, tops = T && !T.done && T.course ? K.hands.filter(h => h.st === 'hold' && h.edge && h.edge.box.role === 'top' && h.edge.box.course === T.course.id).length : 0, away = courseAway(), nx = world.courses.length ? world.courses[(Math.max(courseI, -1) + 1) % world.courses.length] : null;
  // 완등 조건 안내(GPT 문구): 시도를 시작한 뒤 3초 동안, 그리고 완등 홀드를 한 손만 잡고 있을 때
  const fin = T && !T.done && v.live && T.course && (tops === 1 || (sim.tick - T.t0) / 120 < 3) ? `<div class=dim>마지막 홀드를 두 손으로 잡아야 완등돼요.</div>` : '';
  const now = !T ? '' : T.done ? ` · <b>완등!</b> ${sec(T.doneT)}` : v.live ? ` · 시도 ${T.id} · ${sec((sim.tick - T.t0) / 120)}${v.phase === 'air' ? ' · 공중' : ''}` : '';
  const best = T && T.done && R && R.tops ? ` <span class=dim>· 가장 빠른 기록 ${sec(R.free)}</span>` : '';
  const dev = DIAG && T ? ` <span class=dim>· 손 홀드 색 준수(실험): ${T.done ? (T.doneClean ? '지킴' : '안 지킴') : T.clean ? '지키는 중' : `안 지킴(${T.cleanWhy})`}${R && R.clean !== null ? ` · 지킨 기록 ${sec(R.clean)}` : ''}</span>` : '';
  return `<div><b>자유 등반</b> ${C ? `· <span style="color:${C.color === '#2a2a2e' ? '#000' : C.color}">■</span> ${C.name}${now}${best}${dev}` : ''} <span class=dim>· T = ${away && world.courses[courseI] ? `${world.courses[courseI].name} 처음으로` : `다음 코스${nx && courseI + 1 < world.courses.length ? `(${nx.name})` : ''}`}</span></div>${fin}`; };
// 화면 안내(임시. 모양·문구는 GPT 검토 대상)
const hud = document.createElement('div'); hud.id = 'hud'; document.body.appendChild(hud);
const banner = document.createElement('div'); banner.id = 'banner'; document.body.appendChild(banner); // 영상용 장면 이름(시험이 정한다)
const help = document.createElement('div'); help.id = 'help'; document.body.appendChild(help);
// p3d-0.17.36(사용자 지시 2026-12-05 "왼손 오른손 왼발 오른발 저변에 나오는 모든 말풍선과 도움말 다 빼줘 — 기록저장으로 알 수 있잖아"): 조용한 화면.
//   손·발 이름표 · 겨눈 자리의 말풍선 · 막힘·예약 반응 · 알림 한 줄 · 왼쪽 위 상태 · 아래 조작 띠를 숨긴다(그리기만 — 계산·기록은 그대로). 코스 단추·일시정지 창·점프 게이지는 남는다.
//   능선 컵 파일(tools/play_build.mjs가 P3D_QUIET를 넣음)의 기본 · ?quiet=1|0 · 개발 모드(F2)에서는 모두 보인다
const QUIET = params.has('quiet') ? params.get('quiet') !== '0' : !!globalThis.P3D_QUIET;
{ const st = document.createElement('style'); st.textContent = 'body.quiet .tag,body.quiet #hud,body.quiet #help,body.quiet #toast{display:none!important}'; document.head.appendChild(st); }
const quietSync = () => document.body.classList.toggle('quiet', QUIET && !OPT.dev);
// p3d-0.17.35 능선 컵 화면(GPT 0.17.34 시안 — 모양은 시안을 따름): 왼쪽 위 판 · 아래 가운데 조작 띠(좁은 창에서는 코스 단추 위로)
if (ARENA_ART) { const st = document.createElement('style'); st.textContent = `#hud:not(.dev).arena{width:auto;max-width:min(360px,calc(100vw - 32px));background:#1b2421e6;border:1px solid #65746b;padding:9px 12px}#hud .atitle{font-size:15px}
#help.strip{top:auto;right:auto;bottom:18px;left:50%;transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;gap:4px 12px;width:max-content;max-width:calc(100vw - 32px);box-sizing:border-box;background:#1b2421;font-size:13px;padding:6px 11px}#help.strip i{font-style:normal;white-space:nowrap}#help.strip .k{min-width:0}
@media(max-width:840px){#help.strip{bottom:64px}}@media(max-width:530px){#help.strip{font-size:11.5px}}`; document.head.appendChild(st); }
// 잠깐 뜨는 알림(기록 저장 등 — 문구·모양 임시)
// 파워 점프의 게이지(p3d-0.17.17 — 모양·자리 임시: GPT 시안 대기). 그리기는 계산이 정한 값(지상 body.pj · 벽 climb.pj의 g)을 읽기만 한다. Space를 PJ_SPLIT 넘게 누르고 있는 동안에만 보인다
const pjEl = document.createElement('div'); pjEl.id = 'pjgauge'; pjEl.style.cssText = 'display:none;position:fixed;left:50%;bottom:118px;transform:translateX(-50%);width:min(320px,70vw);padding:6px 10px 8px;border-radius:9px;background:rgba(28,35,29,.9);color:#f3ecd6;font:12px/1.4 system-ui,sans-serif;pointer-events:none;z-index:30';
pjEl.innerHTML = '<div style="display:flex;justify-content:space-between;margin-bottom:4px"><b class="pjt">점프 세기</b><span class="pjn"></span></div><div style="position:relative;height:12px;border-radius:6px;background:#3a463c;overflow:hidden"><div class="pjf" style="position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,#8fd18a,#ffd166 60%,#ff8a5c)"></div></div>'; document.body.appendChild(pjEl);
const drawPj = () => { const P = sim.climb.on ? sim.climb.pj : sim.body.pj, g = P && P.g !== null && P.g !== undefined ? P.g : null; if (g === null) { if (pjEl.style.display !== 'none') pjEl.style.display = 'none'; return; }
  pjEl.style.display = 'block'; pjEl.querySelector('.pjf').style.width = (g * 100).toFixed(1) + '%'; pjEl.querySelector('.pjn').textContent = Math.round(g * 100) + '%'; pjEl.querySelector('.pjt').textContent = P.dirW ? `점프 세기 · ${P.dirW}` : '점프 세기'; };
const toastEl = document.createElement('div'); toastEl.id = 'toast'; toastEl.style.cssText = 'display:none;position:fixed;left:50%;top:64px;transform:translateX(-50%);max-width:80vw;background:rgba(28,35,29,.92);color:#f3ecd6;padding:8px 16px;border-radius:8px;font:15px/1.5 sans-serif;z-index:60'; document.body.appendChild(toastEl);
let topSeen = null; const plantTag = [false, false];
let toastT = 0; function toast(t, sec = 6) { toastEl.textContent = t; toastEl.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.style.display = 'none'; }, sec * 1000); }
// 모드 카드 화면(모양·문구 임시 — 구성은 사용자 지시): 켜면(주소에 모드가 없으면) 카드가 나오고, 카드마다 설명과 "중점적으로 볼 것". 카드를 고르면 그 모드로 다시 연다. 모드 안에서 Esc = 이 화면(게임은 멈춘다).
//   화면이 떠 있는 동안 키·마우스는 게임으로 넘기지 않는다(창의 잡는 단계에서 막는다 — 단추의 Tab·Enter는 그대로 듣는다)
let modeOpen = false;
if (DRILL) { const st = document.createElement('style'); st.textContent = `#mode-cards{position:fixed;inset:0;z-index:80;display:none;overflow:auto;background:rgba(22,28,23,.94);color:#f3ecd6;font:14px/1.55 system-ui,'Noto Sans KR',sans-serif;padding:28px max(18px,4vw) 36px;box-sizing:border-box}
#mode-cards h1{margin:0 0 4px;font-size:22px}#mode-cards .sub{color:#c9d6c3;margin:0 0 20px;font-size:13px}#mode-cards .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;max-width:1280px}
#mode-cards button.card{all:unset;box-sizing:border-box;display:flex;flex-direction:column;justify-content:flex-start;align-items:stretch;cursor:pointer;background:#27322a;border:1px solid #53634f;border-radius:10px;padding:14px 16px 15px}
#mode-cards button.card:hover,#mode-cards button.card:focus-visible{border-color:#f4d68a;background:#2f3c31;outline:none}#mode-cards .card.cur{border-color:#dfedce}
#mode-cards .card h2{margin:0 0 3px;font-size:17px;display:flex;align-items:center;gap:9px}#mode-cards .card .no{flex:none;min-width:26px;height:26px;border-radius:13px;background:#f4d68a;color:#1d251f;font-weight:800;font-size:15px;line-height:26px;text-align:center}#mode-cards .card .meta{color:#bbc4b2;font-size:12px;margin-bottom:8px}#mode-cards .card .cur-tag{color:#dfedce;font-weight:700}#mode-cards .card p{margin:0 0 10px}
#mode-cards .card .focus-t{font-weight:700;color:#f4d68a;font-size:12.5px;margin-bottom:3px}#mode-cards .card ul{margin:0;padding-left:18px}#mode-cards .card li{margin:2px 0}`; document.head.appendChild(st);
  const el = (t, a = {}, ...kids) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) if (k === 'text') e.textContent = v; else e.setAttribute(k, v); for (const c of kids) e.append(c); return e; }, D = DRILL.set;
  const go = id => { const url = new URL(location.href); url.searchParams.set('drill', id); for (const k of ['grip', 'palm', 'world', 'drillWall', 'drillHands']) url.searchParams.delete(k); location.replace(url.href); };
  const cards = D.modes.map(m => { const c = el('button', { class: 'card' + (m.id === DRILL.mode ? ' cur' : ''), type: 'button', 'data-mode': m.id, 'data-no': DRILL.noOf(m) }, el('h2', {}, el('span', { class: 'no', text: DRILL.noOf(m) }), el('span', { class: 'tt', text: m.title })), el('div', { class: 'meta' }, ...(m.id === DRILL.mode ? [el('span', { class: 'cur-tag', text: '방금 하던 모드 · ' })] : []), `${D.walls[m.wall].label} · 손 옵션 ${D.hands[m.hands].label}`),
    el('p', { text: m.desc }), el('div', { class: 'focus-t', text: '중점적으로 볼 것' }), el('ul', {}, ...m.focus.map(f => el('li', { text: f })))); c.addEventListener('click', () => go(m.id)); return c; });
  const box = el('div', { id: 'mode-cards', role: 'dialog', 'aria-label': '모드 고르기' }, el('h1', { text: '어떤 모드로 할까요?' }), el('p', { class: 'sub', text: `${VERSION} · 카드를 고르면 그 모드로 새로 시작합니다 · 모드 안에서 Esc = 이 화면 · Enter = 기록 저장` }), el('div', { class: 'grid' }, ...cards)); document.body.appendChild(box);
  const show = () => { modeOpen = true; paused = true; box.style.display = 'block'; (cards.find(c => c.classList.contains('cur')) || cards[0]).focus(); };
  for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'mousemove', 'click', 'dblclick', 'wheel', 'contextmenu', 'touchstart', 'touchend'])
    { addEventListener(type, e => { if (type === 'keydown' && e.code === 'Escape' && !modeOpen) { e.preventDefault(); e.stopPropagation(); show(); return; } if (modeOpen && !box.contains(e.target)) e.stopPropagation(); }, true);
      // 카드 안에서 난 입력은 카드까지는 가고(누르기·Tab·Enter) 거기서 멈춘다
      box.addEventListener(type, e => e.stopPropagation()); }
  if (!DRILL.mode) show(); }
// p3d-0.17.13 카드별 시험 장면(drillscene.js): T = 그 카드의 시험 자리로(잡은·디딘 상태까지 실제 계산 걸음으로 준비) · 벽·턱 표시 · "해 볼 것". 카드를 고르면 처음에 한 번 준비한다
const DSC = (() => { if (!DRILL || !DRILL.mode) return null; const M = DRILL.set.modes.find(m => m.id === DRILL.mode); if (!M || !M.scene) return null;
  const T = BIND.find(b => b.id === 'wallStart'); if (T) T.label = '시험 자리로(이 카드의 시험 구간 — 잡은·디딘 상태까지 준비)';
  return makeDrillScene({ sim, scene, reset, push: c => pending.push(c), tmpBox: setTmpBox, screenOf, keyOf: id => (id === 'modeCards' ? 'Esc' : keyName((BIND.find(b => b.id === id) || { keys: ['?'] }).keys[0])), helpFolded: () => !!OPT.helpFold,
    step: inp => { physStep({ mx: 0, mz: 0, cxSign, cmd: [], ...inp }); gymStep(PHY.DT); },
    setCam: c => { if (!c) return; cam.yaw = c.yaw; cam.pitch = c.pitch; cam.dist = cam.eff = c.dist; cam.follow = null; cam.dirEff = null; if (c.target) cam.target.set(...c.target); } }, M.scene, DRILL.name); })();
if (DSC) DSC.start();
const CTX_KO = { ground: '지상 조작', wall: '벽 등반', view: '시점 보기(조작 멈춤)', gallery: '동작 시연', any: '언제나' };
let helpFor = '';
// 조작 안내(임시 배치): 평소에는 지금 문맥에서 쓰는 키만 보인다. 개발·시험용 키와 다른 문맥의 키는 "조작표 모두 보기"로 편다
function drawHelp() {
  const m = input.st.mode, key = m + OPT.helpFold + OPT.dev + !!ARENA_ART + OPT.handMode + OPT.footAssist + OPT.wallRest + BIND.map(b => b.keys.join()).join('|'); if (key === helpFor) return; helpFor = key;
  const row = b => `<span class=k>${b.keys.map(keyName).filter((v, i, a) => a.indexOf(v) === i).join(' / ')}</span> ${b.label}`, kOf = id => keyName(BIND.find(b => b.id === id).keys[0]);
  const part = (c, on, dev) => { const L = BIND.filter(b => b.ctx.includes(c) && (dev || !b.dev) && (OPT.bodyKeys || !/^use(Hip|Lean|TwL|TwR)$/.test(b.id))); return L.length ? `<div class=${on ? 'on' : 'off'}><b>${CTX_KO[c]}</b>${on && c !== 'any' ? ' ← 지금' : ''}<br>${L.map(row).join('<br>')}</div>` : ''; };
  // p3d-0.15.3(임시 배치): 접힘 = 한 줄만. 펼침 = 지금 문맥 + 공통. 개발 모드 = 다른 문맥과 개발 키까지(개발 키는 개발 모드에서만 듣는다 — 보이는 줄과 듣는 키가 같다)
  // p3d-0.15.4(GPT 시안 — 사용자 확정 아님): 접힌 줄은 지금 문맥의 핵심만, 키는 실제 배정에서 가져온 키캡으로(글자를 고정해 적지 않는다). 개발 모드는 작은 배지
  const cap = (...ids) => `<span class=k>${ids.map(kOf).filter((v, i, a) => a.indexOf(v) === i).join(' ')}</span>`, badge = OPT.dev ? ' <span class=badge>개발 모드</span>' : '';
  // p3d-0.17.35(GPT 0.17.34 시안): 능선 컵의 접힌 조작 띠 = 화면 아래 가운데 한 줄(이동 · 손 · 점프 · 다시 시작 · Esc 일시정지 · K 조작법). 펼침·개발 모드는 전처럼 오른쪽 위
  help.classList.toggle('strip', !!(ARENA_ART && OPT.helpFold && !OPT.dev));
  if (ARENA_ART && OPT.helpFold && !OPT.dev) { const i = t => `<i>${t}</i>`; help.innerHTML = (m === 'wall' ? [i(`${cap('bodyU', 'bodyL', 'bodyD', 'bodyR')} 몸`), i(`${cap('limbL', 'limbR')} 손`), i(`${cap('footMod')} + 클릭 발`)] : [i(`${cap('moveF', 'moveL', 'moveB', 'moveR')} 이동`), i(`${cap('run')} 달리기`), i(`${cap('limbL', 'limbR')} 손`)]).join('') + [i(`${cap('jump')} 점프`), i(`${cap('wallStart')} 다시 시작`), i(`<span class=k>Esc</span> 일시정지`), i(`${cap('helpAll')} 조작법`)].join(''); return; }
  // p3d-0.18.5(임시 문구 — GPT 디자인 요청): 동작 중심 등반 + 손발 고르기에서는 땅의 시작 = 홀드 클릭, 벽의 Q·E = 손 놓기를 접힌 줄에 적는다
  const CCK = !!(sim.opt.clipClimb && sim.opt.ccPick);
  if (OPT.helpFold) { help.innerHTML = `<b>조작</b>${badge} ` + (m === 'wall' ? `${cap('limbL', 'limbR')} 손 ${cap('footMod')} 발 선택 ${cap('bodyU', 'bodyL', 'bodyD', 'bodyR')} 몸 이동 ${CCK ? `${cap('relL', 'relR')} 손 놓기(${cap('footMod')}+ = 발) ` : ''}${OPT.bodyKeys ? `${cap('useHip')} 엉덩이 뒤로 ${cap('useLean')} 상체 뒤로 ${cap('useTwL', 'useTwR')} 몸 틀기 ` : ''}${cap('jump')} ${OPT.powerJump ? '점프(떼면 뜀 · 길게 = 세기)' : '점프'}` : `${cap('moveF', 'moveL', 'moveB', 'moveR')} 걷기 ${cap('run')} 달리기 ${cap('jump')} ${OPT.powerJump ? '점프(떼면 뜀 · 길게 = 세기)' : '점프'} ${cap('limbL', 'limbR')} 손${CCK ? ` (홀드를 클릭 = 그 홀드로 붙기 · ${cap('footGround')} + 클릭 = 발부터)` : ''}`) + ` ${cap('helpAll')} 조작표 펼치기`; return; }
  help.innerHTML = `<b>조작 (임시 배치)</b>${badge}` + part(m, true, OPT.dev)
    + (OPT.dev ? ['ground', 'wall', 'view'].filter(c => c !== m && m !== 'gallery').map(c => part(c, false, true)).join('') + part('any', true, true) : part('any', true, false))
    + (conflicts().length ? `<span class=warn>겹친 입력: ${conflicts().map(c => keyName(c.key)).join(', ')}</span>` : '');
}
// 손발 이름표·미리보기(임시 표시. 모양·문구는 GPT 검토 대상). 색만이 아니라 글·기호로 상태를 구분한다
// 손 보내기가 거부된 까닭의 플레이 문구(p3d-0.15.6, GPT의 0.15.5 검토 02_UI_FEEDBACK — 시안 반영, 사용자 확정 아님): [까닭, 힌트]. 자세한 까닭·cm는 개발 모드에서만 보인다(예측과 실제의 거리 오차가 커서 확정 수치처럼 내세우지 않는다)
const HAND_WHY = why => (/^닿지 않음/.test(why) ? ['지금은 손이 닿지 않아요.', ''] : /자세 확인/.test(why) ? ['자세 확인이 끝나지 않았어요.', '다시 눌러 보세요.'] : /막|걸려|지나감|꺾이지|돌아가지|등지고/.test(why) ? ['지금 자세에서는 팔이 막혀요.', '몸이나 발 위치를 바꿔 보세요.'] : null);
// 목표 자리의 짧은 반응(거부 · 예약 · 계산 중) — 손 이름표(tags[0·1])와 따로 둔다
// p3d-0.17.13(사용자 지시 2026-12-02 "손과 발의 표시는 시야를 가린다"): 손·발 이름표(잡고 있음 · 디딤 · 보내는 중)는 한 파일 빌드(카드)에서 보이지 않는다 — 개발 모드(F2)나 ?tags=1이면 보인다(?tags=0이면 어디서나 숨김). 막힘·예약·취소의 짧은 반응과 겨눈 자리의 미리보기는 그대로
const SHOWTAGS_D = params.get('tags') === '1' || (!DRILL && params.get('tags') !== '0');
const fbTag = (() => { const d = document.createElement('div'); d.className = 'tag'; document.body.appendChild(d); return d; })();
const tags = [0, 1, 2, 3, 4].map(() => { const d = document.createElement('div'); d.className = 'tag'; document.body.appendChild(d); return d; });
const mark = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true, opacity: 0.9 })); mark.renderOrder = 9; mark.visible = false; scene.add(mark);
// 진단 표시(임시): 하중과 그 손발이 지금 낼 수 있는 한계를 함께 적는다(둘 다 몸무게의 배수. 하중 ÷ 한계가 아니다 — GPT Reply07 5장)
// p3d-0.8.3(GPT 답): "현재 하중"과 "허용 한계"를 낱말로 나눠 적는다(같은 단위 = 몸무게의 배수). 한계가 0이면(다 펴진 다리는 더 밀지 못한다) 그렇게 적는다. 지금 순간의 값이며 앞으로 버틸지·피로를 뜻하지 않는다
// 진단 표시(임시, 몸무게의 배수): 손 = 근육이 당기는 힘(당김 한계 안) · 다 편 팔이 줄처럼 버티는 몫(한계와 무관) · 고른 값(둘의 합을 약 0.08초로 고른 표시용 값) · 당김 한계. 발 = 지금 미는 힘 · 고른 값 · 한계. '힘쓰는 정도(%)'로 보이지 않는다
// p3d-0.8.5: 손인지 발인지는 부르는 쪽이 알려 준다. 0.8.4는 `pas` 값이 있는지로 갈랐는데 발에도 그 값(0)이 있어 발 이름표에 '당김 · 편 팔 버팀 · 당김 한계'가 나왔다
const LOADT = (x, arm) => (DIAG ? ` <i>${arm ? `당김 ${(x.act || 0).toFixed(2)} · 편 팔 버팀 ${(x.pas || 0).toFixed(2)} · 고른 값 ${(x.loadS || 0).toFixed(2)} · 당김 한계 ${x.cap > 1e-3 ? x.cap.toFixed(2) : '0(더 못 냄)'}` : `미는 힘 ${(x.load || 0).toFixed(2)} · 고른 값 ${(x.loadS || 0).toFixed(2)} · 미는 한계 ${x.cap > 1e-3 ? x.cap.toFixed(2) : '0(더 못 냄)'}`}</i>` : '');
// p3d-0.22.13 맵 계획 4단계: 손발 고르기 미리보기에 닿는 범위 단계 — 누를 때와 같은 판정(clipclimb.js ccReach = pickPlan · 읽기만). 문구·색은 임시(GPT)
//   조용한 화면(골목·부두 등 플레이 빌드 — 사용자 2026-12-05 "말풍선 다 빼줘")에서는 꼬리표가 숨으므로 겨눈 자리 표식이 단계를 보인다: 색 + 크기(닿지 않으면 작게).
//   한 번에 1~2ms라 겨눈 자리(1cm)나 자세(손발·몸 자리 1cm)가 바뀔 때만 다시 잰다. 점프로 닿는지는 뛰어 보아야 알아서 여기서는 보이지 않는다
const TIER_UI = { direct: ['●', '바로 닿아요', '#8fe39b'], body: ['◐', '몸을 당겨 닿아요', '#d6ea9a'], wasd: ['○', '', '#ffd27a'], held: ['·', '', '#e4ebf1'], none: ['✕', '', '#ff9a7a'] }, TIER_RANK = ['direct', 'body', 'wasd', 'none', 'held'];
let tierC = { key: '', r: null };
function reachTiers(foot) { const A = sim.climb.act; if (!sim.climb.on || !A || A.kind !== 'cc' || A.mode !== 'idle') return null;
  const pts = [0, 1].map(i => (foot ? footPoint(i) : handPoint())), q = v => (v ? v.toArray().map(x => Math.round(x * 100)).join(',') : '-');
  const key = [foot ? 'F' : 'H', ...pts.map(q), ...A.hw.map(q), ...A.fb.map(q), q(A.Ob), q(sim.body.pos)].join('|'); if (key === tierC.key) return tierC.r;
  const r = pts.map((p, i) => (p ? reachProbe.limb(sim, (foot ? 2 : 0) + i, p.clone()) : null)); tierC = { key, r }; return r; }
const tierLine = (r, n) => { if (!r) return ''; const u = TIER_UI[r.tier] || TIER_UI.none, why = (r.why || '').replace(/\(.*$/, '').trim();
  const txt = r.tier === 'held' ? (/디디고/.test(r.why) ? '디디고 있어요' : '잡고 있어요') : r.tier === 'wasd' ? why : r.tier === 'none' ? (why || '지금은 닿지 않아요') : u[1];
  return `<br>${u[0]} ${n} ${txt}${DIAG && r.mv != null ? ` <i>(몸 ${Math.round(r.mv * 100)}cm${r.cut ? ' · 발 뗌' : ''})</i>` : ''}`; };
function drawTags() {
  const SHOWTAGS = SHOWTAGS_D || OPT.dev, K = sim.climb, put = (d, p, html, cls, dx = 10) => { const s = screenOf(p); d.style.display = s.front ? 'block' : 'none'; d.style.left = `${s.x + dx}px`; d.style.top = `${s.y - 10}px`; d.className = `tag ${cls}`; d.innerHTML = html; };
  tags.forEach(d => { d.style.display = 'none'; }); fbTag.style.display = 'none'; mark.visible = false;
  if (gal.on) return;
  // 두 손이 가까우면 이름표를 좌우로 벌린다(왼손은 왼쪽으로)
  const near = K.hands.every(h => h.st !== 'free') && (() => { const a = screenOf(K.hands[0].st === 'hold' ? K.hands[0].grip : K.hands[0].goal), b = screenOf(K.hands[1].st === 'hold' ? K.hands[1].grip : K.hands[1].goal); return Math.abs(a.y - b.y) < 22 && Math.abs(a.x - b.x) < 150; })();
  // 취소 알림(임시 모양·문구): 뻗던 손을 거둔 뒤 0.9초 동안 그 손 자리에 한 번만 보인다(뻗는 표시는 이미 사라졌다). 놓기·실패와 다른 기호를 쓴다
  // p3d-0.17.3: 꼭대기에 올라서 일어서면 한 줄로 알린다(문구 임시 — '정상 도달'을 코스의 완등과 따로 둘지는 결정 대기. 화면만, 계산은 읽지 않는다)
  { const now = sim.tick / 120; for (let k = K.log.length - 1; k >= 0 && now - K.log[k].t < 0.5; k--) { const e = K.log[k]; if (e.type === 'mantle' && /^(일어섬|손을 떼고 일어섬|윗면에 올라앉음)/.test(e.why || '') && topSeen !== e) { topSeen = e; toast('꼭대기에 올라섰어요. (임시 문구)', 3); } } }
  { const now = sim.tick / 120; for (let k = K.log.length - 1; k >= 0 && now - K.log[k].t < 0.9; k--) { const e = K.log[k]; if (e.type === 'cancel' && e.limb === 'hand' && K.hands[e.i].st === 'free') { put(tags[e.i], rig.bones[`hand.${e.i ? 'R' : 'L'}`].getWorldPosition(new THREE.Vector3()), `⤺ ${e.name} 보내기 취소`, 'pv'); break; } } }
  if (DSC) { if (modeOpen) DSC.hide(); else DSC.draw(); }
  if (SHOWTAGS) K.hands.forEach((h, i) => { const n = i ? '오른손' : '왼손', dx = near && !i ? -112 : 10; const ARMT = h.arm ? ' · <b>◌ 예약</b>' : ''; if (h.st === 'hold') put(tags[i], h.grip, aim.pick[i] ? `◎ ${n} 옮길 곳 고르는 중 · <b>떼면 옮겨요</b>` : `● ${n} 잡고 있음${LOADT(h, true)}${ARMT}`, i ? 'R' : 'L', dx); else if (h.st === 'free' && h.arm) put(tags[i], h.arm.p, `◌ ${n} 예약 · 닿으면 잡아요.`, i ? 'R' : 'L', dx); else if (h.st === 'reach') put(tags[i], h.w, (h.drag ? `◌ ${n} 뻗는 중${h.edge ? ' · 떼면 잡기' : ''}` : `→ ${n} 보내는 중`) + (h.swivel ? ` · <b>⤴ 팔꿈치 돌리는 중 ${'◜◝◞◟'[Math.floor(sim.tick / 10) % 4]}</b>` : (h.blockT || 0) > 0.12 ? ' · <b>⤬ 팔 경로 막힘</b>' : (h.stopB && (h.selfBlock || 0) > 0.12) ? ' · <b>⤬ 몸에 막힘</b>' : (h.stopA && (h.armCross || 0) > 0.12) ? ' · <b>⤬ 다른 팔에 막힘</b>' : h.auto ? ' · <b>몸을 옮겨 닿는 중</b>' : ''), i ? 'R' : 'L', dx); });
  // 목표 자리의 반응(p3d-0.15.6, 시안): ① 거부 = 그 손 색의 표식이 0.15초 밝게 반응하고 1초쯤 까닭을 보인다(손은 그대로 붙어 있다 — 손을 떼었다 다시 잡는 몸짓을 넣지 않는다) ② 잡은 채의 예약 = 목표에 작은 대기 표식 ③ 계산이 0.1초 넘게 걸리면 "자세 확인 중"(금방 끝나면 깜빡이지 않게 보이지 않는다)
  { const now = sim.tick / 120; let done = false;
    for (let k = K.log.length - 1; k >= 0 && now - K.log[k].t < 1.0 && !done; k--) { const e = K.log[k]; if (e.type !== 'reject' || e.limb !== 'hand') continue; const w = HAND_WHY(e.why); let tr = null; for (let j = k - 1; j >= 0 && e.t - K.log[j].t < 3; j--) if (K.log[j].type === 'try' && K.log[j].limb === 'hand' && K.log[j].i === e.i && K.log[j].p) { tr = K.log[j]; break; }
      if (w && tr) { put(fbTag, new THREE.Vector3(...tr.p), `⤬ <b>막힘</b> · ${w[0]}`, (e.i ? 'R' : 'L') + (now - e.t < 0.15 ? ' flash' : ''), 14); done = true; } }
    if (!done) for (const h of K.hands) { if (h.planWait && h.planWait.t > 12) { put(fbTag, new THREE.Vector3(...h.planWait.p), '… 자세 확인 중', h.i ? 'R' : 'L', 14); break; } if (h.st === 'hold' && h.arm) { put(fbTag, new THREE.Vector3(...h.arm.p), `◌ ${h.i ? '오른손' : '왼손'} · 닿으면 잡아요.`, h.i ? 'R' : 'L', 14); break; } } }
  const nearF = K.feet.every(f => f.st !== 'free') && (() => { const a = screenOf(K.feet[0].p), b = screenOf(K.feet[1].p); return Math.abs(a.y - b.y) < 22 && Math.abs(a.x - b.x) < 150; })();
  // p3d-0.17.3: '디딤 ↔ 닿아만 있음' 표시는 문턱 하나(0.05)에서 하중이 오르내리면 깜빡였다(GPT 통합 전달문 3절 — 사용자 영상 B 00:35.8). 켜는 문턱 0.06 · 끄는 문턱 0.03(그림만 — 계산은 읽지 않는다). OLDPLANTTAG = 전처럼
  K.feet.forEach((f, i) => { const ld = f.st === 'plant' ? f.loadS || 0 : 0; plantTag[i] = globalThis.OLDPLANTTAG ? ld > 0.05 : ld > 0.06 || (plantTag[i] && ld > 0.03); });
  if (SHOWTAGS) K.feet.forEach((f, i) => { const n = i ? '오른발' : '왼발', dx = nearF && !i ? -112 : 10; if (f.st === 'plant' && !(f.auto && f.box.kind === 'floor' && !DIAG)) put(tags[2 + i], f.p, plantTag[i] ? `▲ ${n} 디딤${LOADT(f, false)}` : `△ ${n} 닿아만 있음`, i ? 'R' : 'L', dx); else if (f.st === 'move') put(tags[2 + i], f.p, `→ ${n} 보내는 중${f.byAssist ? '(보조)' : ''}`, i ? 'R' : 'L', dx); });
  // 미리보기: 겨눈 자리를 지금 자세에서 잡을(디딜) 수 있는지. 실제 판정과 같은 함수. 몸이 움직이는 중이면 확정처럼 보이지 않게 "?"를 붙인다
  const tip = (html, x, y) => { const d = tags[4]; d.style.display = 'block'; d.className = 'tag pv'; d.innerHTML = html; const w = d.offsetWidth, h = d.offsetHeight, maxX = innerWidth - (help.offsetWidth + 22) - w; d.style.left = `${Math.max(6, Math.min(x + 16, maxX > 6 ? maxX : innerWidth - w - 6))}px`; d.style.top = `${Math.max(6, Math.min(y - h - 26 > 6 ? y - h - 26 : y + 22, innerHeight - h - 6))}px`;
    // 상태 판·조작표와 겹치면(p3d-0.15.5) 꼬리표만 옮긴다 — 겨눈 자리·판정은 그대로다. 먼저 겨눈 점의 아래쪽, 그래도 겹치면 판의 오른쪽·아래
    const ov = el => { const a = d.getBoundingClientRect(), b = el.getBoundingClientRect(); return el.style.display !== 'none' && a.left < b.right + 6 && a.right > b.left - 6 && a.top < b.bottom + 6 && a.bottom > b.top - 6; };
    if (ov(hud) || ov(help)) { d.style.top = `${Math.min(y + 22, innerHeight - h - 6)}px`; if (ov(hud)) { const b = hud.getBoundingClientRect(); if (b.right + 10 + w < innerWidth - 6) d.style.left = `${b.right + 10}px`; else d.style.top = `${Math.min(b.bottom + 10, innerHeight - h - 6)}px`; } if (ov(help)) { const b = help.getBoundingClientRect(); d.style.top = `${Math.min(b.bottom + 10, innerHeight - h - 6)}px`; } } };
  if (viewMode) { if (input.st.has) tip('시점 보기 모드 · 조작 멈춤', input.st.mx, input.st.my); return; }
  const foot = wantsFoot(), a = foot ? aimPoint() : handPoint(); if (!a) return;
  const sa = screenOf(a), P = [0, 1].map(i => { if (!foot) return probeHand(sim, i, a); const fs = footSnapAt(i); if (!fs || !fs.amb) return probeFoot(sim, i, fs ? fs.p : a); const raw = probeFoot(sim, i, a); return raw.ok ? raw : { ok: false, why: '가까운 발판이 여럿이에요 — 조금 더 정확히 겨눠 주세요', sure: true }; }), g = P.find(x => x.grip);
  if (!g && !foot) return; // 턱이 아닌 곳을 겨눌 때는 손 미리보기를 띄우지 않는다(눌렀을 때의 거부 까닭은 기록에 남는다)
  // p3d-0.18.4 손발 고르기(ccPick)에서는 닿음 색을 내지 않는다(사용자 플레이 0.18.3 — "주황색인데 막상 클릭하면 손이 닿아. 색이 없으면 문제가 아닌데 색이 있어서 문제인 느낌"): 이 미리보기는 물리 등반의 판정이라
  //   받은 동작으로 옮기는 손발 고르기의 규칙(몸 20cm까지 따라감 · 관절 범위)과 다르다 — 주황 34 가운데 7이 옮겨졌고 흰색 83 가운데 58이 거부됐다(대부분 "다른 손과 너무 붙음"). 겨눈 자리 표식 하나(밝은 회색)와 홀드 이름만 보이고, 안 되는 까닭은 누른 뒤에 알린다.
  //   모양·문구는 임시(GPT — 잡을 수 있는 곳을 건물에서 어떻게 보일지 함께 요청). OLDCCMARK = 전처럼
  const ccMark = sim.opt.clipClimb && sim.opt.ccPick && !globalThis.OLDCCMARK;
  const RT = ccMark ? reachTiers(foot) : null, best = RT && TIER_RANK.find(t => RT.some(x => x && x.tier === t));
  if (g) { mark.position.set(...g.grip); mark.visible = true; mark.scale.setScalar(ccMark && (best === 'wasd' || best === 'none') ? 0.7 : 1); mark.material.color.set(ccMark ? (best ? TIER_UI[best][2] : '#e4ebf1') : P.some(x => x.ok) ? (foot ? '#7be08a' : '#e4ebf1') : '#ffb35c'); }
  if (ccMark) { if (g || RT) tip(`${g ? `<b>${g.name}</b>` : ''}${RT ? tierLine(RT[0], foot ? '왼발' : '왼손') + tierLine(RT[1], foot ? '오른발' : '오른손') : ''}`.replace(/^<br>/, ''), sa.front ? sa.x : input.st.mx, sa.front ? sa.y : input.st.my); return; }
  // 단추 이름표(임시 모양, GPT 답): 발 선택을 누르고 있으면 같은 단추의 이름이 왼손·오른손 → 왼발·오른발로 바뀐다. 키 설정에서 읽는다(이름을 코드에 고정해 쓰지 않는다)
  const cap = id => { const bd = BIND.find(x => x.id === id); return bd && bd.keys[0] ? `<span style="display:inline-block;padding:0 5px;margin-right:4px;border:1px solid ${foot ? '#e0a94f' : '#8fa3b5'};border-radius:4px;font-size:11px;color:${foot ? '#ffd58a' : '#cfd9e2'}">${keyName(bd.keys[0])}</span>` : ''; };
  // 손 미리보기의 문구(p3d-0.15.2, GPT의 0.15.1 재검토의 표 — 임시): 미리보기는 지금 자세의 한 장면으로 본 것이라 "닿음"이라 해도 뻗는 동안 막히거나 버티던 손이 풀릴 수 있다(잰 것: 67 가운데 16).
  //   그래서 성공을 약속하는 말("닿음", "다가가거나 뛰면 닿음")을 쓰지 않는다. 뻗어 볼 수 있음 = "뻗어 보기", 거리가 모자람 = "몸 위치를 바꿔 시도", 길·제 몸·관절에 막힘 = "현재 자세에서 막힘". 자세한 까닭과 cm는 진단(I)에서만.
  //   발 미리보기는 그대로다. 표식 색도 확정 성공처럼 보이는 초록을 쓰지 않는다(뻗어 보기 = 밝은 회색)
  const act = x => (foot ? (x.verdict === 'near' || /닿지 않음/.test(x.why) ? '조금 더 가까이' + (DIAG ? ` (${x.why})` : '') : x.why) : (x.verdict === 'near' ? '몸 위치를 바꿔 시도' : '현재 자세에서 막힘') + (DIAG ? ` (${x.why})` : ''));
  const line = (x, n) => `${x.ok ? (foot ? '●' : '→') : x.short !== undefined ? '○' : '✕'} ${n} ${x.ok ? (foot ? '디딜 수 있음' : '뻗어 보기' + (DIAG && x.assist ? ' (잡기 보정)' : '')) : act(x)}${x.sure === false ? ' <i>? 지금 자세 기준</i>' : ''}`;
  tip((g ? `<b>${g.name}</b>${g.kind ? (g.kind === 'top' ? ' 윗면' : ' 벽면') : ''}<br>` : '') + (P[0].why === P[1].why && !P[0].ok && !g ? `✕ ${P[0].why}` : cap('limbL') + line(P[0], foot ? '왼발' : '왼손') + '<br>' + cap('limbR') + line(P[1], foot ? '오른발' : '오른손')), sa.front ? sa.x : input.st.mx, sa.front ? sa.y : input.st.my);
}
function stateName() {
  if (sim.climb.on) { const K = sim.climb, h = K.hands.filter(x => x.st === 'hold').length, f = K.feet.filter(x => x.st === 'plant' && x.load > 0.05).length; return h === 2 ? (f ? '두 손 + 발' : '두 손 매달림') : h === 1 ? (f ? '한 손 + 발' : '한 손 매달림') : '손 없이 발로 섬'; }
  if (!body.onGround) return body.vel.y > 0 ? '공중(오름)' : '공중(내림)';
  if (body.push) return '밀기';
  if (body.charging) return `점프 준비 ${Math.round(body.charge / PHY.CHARGE_MAX * 100)}%`;
  if (sim.motion.prm.land > 0.25) return '착지';
  const v = Math.hypot(body.vel.x, body.vel.z);
  if (sim.motion.prm.crouch > 0.5) return v > 0.12 ? '웅크려 걷기' : '웅크림';
  return v < 0.12 ? '대기' : sim.motion.prm.runW > 0.5 ? '달리기' : '걷기';
}
// 개발 항목의 설정(잡기 보정·자세 보조·누르기·전신 연결): 개발 모드에서는 모두 보인다. 그 밖에는 기본값(앞의 셋 켬·전신 연결 끔)과 다른 것만 굵게 보인다 — 키가 숨어 있어도 기본이 아닌 상태로 하고 있다는 것은 알 수 있게(p3d-0.15.3, 임시)
// p3d-0.15.4(GPT의 0.15.3 검토 M4·UI 시안 — 사용자 확정 아님): 저장한 설정이 아니라 **실제로 적용되는 것**을 보인다(sim.effect = 계산과 같은 식). 전신 연결은 누르기를 포함하므로 누르기 설정이 꺼져 있어도 "누르기 끔"이라고 쓰지 않는다
const DEV_OPT = [['grabAssist', '잡기 보정', true], ['poseAssist', '자세 보조', true], ['press', '누르기', true], ['linkPose', '전신 연결', true], ['planReach', '뻗기 전 검사', true], ['autoGuard', '자동 이동 보호', true], ['wClear', 'W 막힘 풀기(시험)', false], ['handDry', '손 미리 보내 보기(시험)', false], ['bodyPass', '홀드 비켜 지나가기(시험)', false], ['highStep', '높은 발(시험)', false], ['softGrip', '버티지 못하는 손 힘 빼기(시험)', false], ['bodyUse', '몸 쓰기 보조(시험)', false], ['bodyKeys', '몸 쓰기 키(시험)', false], ['sideStep', '옆 높은 발(시험)', false], ['footHolds', '발은 발판만(시험)', false], ['footSnap', '발 조준 맞춤(시험)', false], ['palmPress', '손바닥 누르기(시험)', false]];
const devState = k => { const e = sim.effect(); return k === 'linkPose' ? (e.link ? '켬 · 누르기 포함' : OPT.linkPose ? '끔(자세 보조가 꺼져 있어 적용되지 않음)' : '끔') : k === 'press' ? (e.pressByLink ? '· 전신 연결에 포함' : e.press ? '켬' : '끔') : OPT[k] ? '켬' : '끔'; };
const devDiff = ([k, , d]) => (k === 'press' ? sim.effect().press !== d : k === 'linkPose' ? !!OPT.linkPose !== d : !!OPT[k] !== d);
const devLine = () => (OPT.dev ? DEV_OPT.map(([k, n]) => ` &nbsp; ${n} ${devState(k)}`).join('') + ' &nbsp; <span class=badge>개발 모드</span>' : DEV_OPT.filter(devDiff).map(([k, n]) => ` &nbsp; <b>${n} ${devState(k)}</b>`).join(''));
// 몸 위로(W)가 멈춘 까닭(climb.js의 K.upWhy — 임시 문구. GPT의 0.15.2 검토: 막히면 정지하고 이유를 보인다)
// 몸 위로(W)가 멈춘 까닭의 문구(p3d-0.15.4, GPT 시안 `ui_wording.json` — 사용자 확정 아님): 원인 한 줄 + 힌트 한 줄. 실제 조건 = leg 디딘 다리의 골반–발목이 다리 길이의 97% · top 누르는 팔이 닿는 높이(손 + 팔 길이의 몫) · fold 어깨–손이 접힘 한계 + 3cm · gap 누르기 끔에서 어깨가 손 높이에 온 것 · jam 잡은 팔이 제 몸에 걸림
const UP_KO = { leg: ['다리가 뻗는 한계에 닿았어요.', '손이나 발 위치를 바꿔 보세요.'], top: ['현재 손 위치로는 더 밀어 올리기 어려워요.', '손이나 발 위치를 바꿔 보세요.'], fold: ['팔이 접혀 더 올라가기 어려워요.', '손을 옮기거나 몸 위치를 바꿔 보세요.'], gap: ['현재 손 위치에서 더 올라가기 어려워요.', '손을 옮겨 다시 시도해 보세요.'], jam: ['팔이 막혔어요.', '손이나 몸 위치를 바꿔 보세요.'],
  // p3d-0.15.8(GPT의 0.15.7 2차 검토 문구 — 사용자 확정 아님): under = 머리·몸통이 홀드 밑면에 눌림 · weak = 올라가지 못하는데 위의 까닭이 아님(힘이 모자람). jam의 문구도 그 시안으로 바꿨다
  under: ['홀드에 막혔어요.', '몸을 옆으로 옮겨 보세요.'], weak: ['지금 자세로는 몸을 올리기 어려워요.', '발 위치를 바꿔 보세요.'] };
// 같은 까닭이 이어지면 처음 1.5초만 강조하고 그 뒤에는 같은 자리에 작게 둔다(GPT: 처음에 강조, 이어지면 작게, 매초 새 줄을 붙이지 않는다)
let upShown = { why: '', t0: 0 };
const upLine = K => { const w = K.on ? K.upWhy || K.upInfo || '' : ''; if (!w || !UP_KO[w]) { upShown.why = ''; return ''; } const now = performance.now(); if (upShown.why !== w) upShown = { why: w, t0: now }; const small = now - upShown.t0 > 1500;
  return `<div class="warn${small ? ' small' : ''}">${UP_KO[w][0]} <span class=dim>${UP_KO[w][1]}</span>${w === 'under' && K.upBox && OPT.dev ? ` <span class=dim>(${K.upBox})</span>` : ''}</div>`; };
// 꼭대기 올라서기(p3d-0.17.0)의 안내 — **문구 임시**(GPT 시안 대기): ready = 올라설 수 있는 모서리를 두 손으로 잡고 있음 · stuck = 올라서다 멈춤(두 손이 너무 벌어져 있을 때 등)
const MT_KO = { ready: ['W를 누르고 있으면 위로 올라서요.', ''], stuck: ['지금 손 위치로는 올라서기 어려워요.', '손을 어깨너비로 모아 잡아 보세요.'], blocked: ['여기서는 올라설 자리가 없어요.', ''],
  // p3d-0.17.3 — 문구 임시(GPT에 시안 요청)
  one: ['꼭대기 모서리예요.', '두 손으로 잡고 W를 누르면 올라서요.'], split: ['두 손이 서로 다른 모서리를 잡고 있어요.', '같은 모서리를 두 손으로 잡아 보세요.'], go: ['올라서는 중…', ''],
  // p3d-0.17.16 — GPT 0.17.15 검토의 문구(정상 멈춤). 키는 실제 배정에서. waitHold = W를 뗀 뒤 지지를 찾느라 눈에 띄게(0.3초 넘게) 기다릴 때만 · held = 멈춤(손·한 발 지지) · heldTop = 두 발이 윗면 안쪽이라 옆·아래 키·점프가 실제로 먹는 상태(A.walk)
  waitHold: ['디딜 곳을 잡고 멈추는 중…', ''], held: () => [`멈췄어요 · ${kc('bodyU')}로 다시 올라가기`, ''], heldTop: () => [`윗면에 도착 · ${kc('bodyU')} 일어서기 · ${['bodyL', 'bodyD', 'bodyR'].map(kc).join('/')} 이동 · ${kc('jump')} 점프`, ''] };
const kc = id => { const b = BIND.find(x => x.id === id); return b ? keyName(b.keys[0]) : id; };
const mtLine = K => { const A = K.act, w = K.on ? (A ? (A.held ? (A.walk ? 'heldTop' : 'held') : A.req && !globalThis.OLDMTHOLD && (K.tick - A.req.tick) > 36 ? 'waitHold' : 'go') : K.mtInfo || '') : ''; const m = w && MT_KO[w] ? (typeof MT_KO[w] === 'function' ? MT_KO[w]() : MT_KO[w]) : null; return m ? `<div class="${w === 'stuck' || w === 'blocked' ? 'warn' : w === 'held' || w === 'heldTop' ? 'ok' : 'dim'}">${m[0]}${m[1] ? ` <span class=dim>${m[1]}</span>` : ''}</div>` : ''; };
const sideKo = n => (/왼/.test(n || '') ? '왼발' : /오른/.test(n || '') ? '오른발' : '발'), FC_KO = { rise: '몸이 올라가 다리가 닿지 않음', reach: '몸이 옮겨 가 다리가 닿지 않음', joint: '다리가 꺾이는 한계', physics: '디딘 자리가 버티지 못함' };
// 발 기록(GPT 시안): 일반 화면 = 무슨 일이 났는지 한 줄(지지가 풀린 것과 몸이 떨어지는 것을 구분한다), 개발 모드 = 홀드 이름·누가 디뎠는지·까닭까지
const footLog = e => (e.type === 'lift' && e.placed === 'user' && e.fcause !== 'command' ? `${sideKo(e.name)} 지지가 풀렸어요.${OPT.dev ? ` <span class=dim>${e.hold} · 직접 선택 · ${FC_KO[e.fcause] || e.why}</span>` : ''}` : e.type === 'step' && e.assist ? `발 보조 · ${sideKo(e.name)}을 디뎠어요.${OPT.dev ? ` <span class=dim>${e.box} · 발 보조</span>` : ''}` : null);
// 일반 화면의 손 기록(p3d-0.15.6): 거부 = 까닭 + 힌트, 예약 = "닿으면 잡아요." 같은 거부를 이어 누르면 줄을 쌓지 않고 횟수만 붙인다. 개발 모드에서는 원래 문구(까닭·cm)를 그대로 보인다
const handLog = e => { if (OPT.dev || e.limb !== 'hand') return ''; if (e.type === 'arm') return `${e.name} · 닿으면 잡아요.`; if (e.type !== 'reject') return ''; const w = HAND_WHY(e.why); if (!w) return ''; const L = sim.climb.log; let n = 0; for (let k = L.length - 1; k >= 0; k--) { const x = L[k]; if (x.type === 'try' || x.type === 'plan' || x.type === 'guard') continue; if (x.type === 'reject' && x.limb === 'hand' && x.i === e.i && HAND_WHY(x.why) && HAND_WHY(x.why)[0] === w[0]) n++; else break; }
  return `${e.name} · <span class=warn>${w[0]}</span>${w[1] ? ' ' + w[1] : ''}${n > 1 ? ` (${n}번)` : ''}`; };
const LOG_KO = { cancel: '취소', grab: '잡음', reject: '거부', release: '놓음', slip: '놓침', step: '디딤', lift: '발이 떨어짐', enter: '벽 등반 시작', exit: '벽 등반 끝', bump: '부딪힘', push: '도약 힘주기 시작', pushEnd: '도약 힘주기 끝', sit: '점프 준비', assist: '잡기 보정', arm: '예약', auto: '자동', wstop: '몸 위로 멈춤', use: '몸 쓰기', hint: '알림', mantle: '올라서기', rjSnap: '두 손 놓음', rjump: '발로 뛰기' };
// 임시 표시(진단 정보): 최근 300프레임의 실행 성능. 게임 시간 ÷ 실제 시간이 100%보다 낮으면 게임이 실제보다 느리게 가고 있는 것이다(느리게 ×0.25를 켜면 25%)
function perfLine() { const w = perfWin(); return w ? `<div class=dim>실행(최근 ${w.n}프레임) ${w.fps.toFixed(0)} fps · 화질 단계 ${QUAL.lv}(${QUAL.why || '기본'}) · 가장 긴 프레임 ${w.maxMs.toFixed(0)}ms · CPU 계산 시간 ${w.stepMs.toFixed(1)}ms/프레임 · 화면 갱신 처리 시간 ${w.drawMs.toFixed(1)}ms/프레임(그리기 호출까지. 그래픽 카드의 전체 비용이 아니다) · 게임 시간 ÷ 실제 시간 ${(w.simRatio * 100).toFixed(0)}% · 버린 시간 ${w.drop.toFixed(2)}초(전체 ${PERF.drop.toFixed(2)}초)</div>` : ''; }
function drawHud(fps) {
  drawPj();
  if(sim.impact){ const d=impactInfo(sim); hud.innerHTML=`<div class=ver>${VERSION} · 추락 충돌 시험</div><div>${d.reason==='wall'?'벽 충돌':d.reason==='obstacle'?'돌출부 충돌':'강한 착지'} · ${d.settled?'멈춤':'충돌 계산 중'}</div><div>${d.grab?.why||'좌/우 클릭 = 재잡기 시도'}<br>R = 처음 자리로 · 자동 일어나기는 아직 없음</div>`; return; }
  if (gal.on) { const c = galClip(); hud.innerHTML = `<div class=ver>3D 모션 시제품 ${VERSION} · ${BODY === 'old' ? '옛 몸(자작)' : '사람형 몸(Quaternius 마네킹, CC0)'}</div><div><b>동작 보기</b> ${gal.i + 1} / ${gal.names.length} &nbsp; <b>${gal.names[gal.i]}</b></div><div><b>분류</b> ${c.cat} &nbsp; <b>지형</b> ${KIND_KO[c.kind] || '-'}${gal.props ? '' : '(숨김)'}${gal.built && gal.built.info.removed ? ` · 맞지 않아 뺀 조각 ${gal.built.info.removed}개` : c.kind !== 'ground' && gal.built && !gal.built.info.pieces ? ' · 조각 없음(손발 자리로는 지형을 정하지 못함)' : ''} &nbsp; <b>시각</b> ${Math.min(gal.t, c.dur).toFixed(2)} / ${c.dur.toFixed(2)}초</div><div class=slow>시연 · 물리 판정 없음</div><div class=dim>받은 동작을 이 캐릭터로 옮겨 지형에 맞춰 튼 것입니다. 잡을 수 있는지·버티는지는 따지지 않습니다(게임 계산은 멈춤).<br>지형은 이 동작에서 손발이 닿는 자리로 만든 임시 조각입니다. 점 = 닿아 있는 손발(붉은색 왼쪽, 푸른색 오른쪽)</div><div class=${slow ? 'slow' : 'real'}>${slow ? '느리게 ×0.25' : '실제 속도'}</div>`; return; }
  const v = Math.hypot(body.vel.x, body.vel.z), st = sim.motion.stats, K = sim.climb;
  const C = sim.clip, cap = C && C.w > 0.5, footName = (L, i) => cap ? (C.feet[i].step ? '고쳐 디딤' : C.feet[i].lock ? (C.feet[i].kind === 'heel' ? '디딤(뒤꿈치)' : '디딤(발끝)') : '옮기는 중') : L.mode === 'plant' ? (L.heel > 0 ? '디딤(뒤꿈치 듦)' : '디딤') : L.mode === 'swing' ? '옮기는 중' : '공중';
  // p3d-0.15.5(GPT의 0.15.4 화면 검토 — 시범 값, 사용자 확정 아님): 일반 화면의 상태 판은 폭 320px, 판 번호 · 코스 줄 · 문맥과 접촉 · 중요한 안내 · 마지막 기록 한 줄만. 몸·자세 방식·동작·설정 전체·기록 다섯 줄은 개발 모드(F2)에서 본다
  hud.classList.toggle('dev', !!OPT.dev); hud.classList.toggle('arena', !!ARENA_ART && !DSC);
  // p3d-0.17.15(GPT 0.17.13 검토의 카드 화면 시안): 카드 모드의 일반 화면은 왼쪽 위에 카드 제목 한 줄 + 판 번호(보조 글씨)와 꼭 알릴 것(오르기 막힘·올라서기 안내·손발을 보냈는데 안 된 까닭)만. 손·발 상태·설정 전문·기록은 F2
  if (DSC && !OPT.dev) { const K = sim.climb, now = (K.tick || 0) / 120, last = [...K.log].reverse().find(e => /^(reject|slip)$/.test(e.type)), recent = last && now - last.t < 6 && now >= last.t;
    hud.innerHTML = `<div class=dtitle>${DRILL.no}. ${DRILL.title}</div><div class=ver>${VERSION} · ${DRILL.wallLabel} · 손 옵션 ${DRILL.handsLabel}${SW_URL.length ? ' · 비교 스위치 ' + SW_URL.join(',') : ''} · ${keyName(BIND.find(b => b.id === 'devMode').keys[0])} 자세한 상태</div>`
      + upLine(K) + mtLine(K) + (recent ? `<div class=log>${footLog(last) || handLog(last) || `${LOG_KO[last.type] || last.type} ${last.why || ''}`}</div>` : '') + (slow ? `<div class=slow>느리게 ×0.25</div>` : '');
    return; }
  // p3d-0.17.35(GPT 0.17.34 시안): 능선 컵의 일반 화면 왼쪽 위 = 경기장 · 코스 · 시도/완등 + 꼭 알릴 것(오르기 막힘 · 올라서기 안내 · 손발을 보냈는데 안 된 까닭 — 6초)만. 손·발 상태·설정·기록 다섯 줄은 F2
  if (ARENA_ART && !OPT.dev && !DSC) { const v2 = courseView(gym), C2 = v2.course, T2 = v2.try, now = (K.tick || 0) / 120, last = [...K.log].reverse().find(e => /^(reject|slip)$/.test(e.type)), recent = last && now - last.t < 6 && now >= last.t;
    const fin = gymLine().match(/<div class=dim>마지막 홀드[^<]*<\/div>/), tr = !T2 ? '' : T2.done ? ` · <b>완등!</b> ${T2.doneT.toFixed(1)}초` : v2.live ? ` · 시도 ${T2.id} · ${((sim.tick - T2.t0) / 120).toFixed(1)}초` : '';
    hud.innerHTML = `<div class=atitle><b>능선 컵</b> · ${C2 ? `<span style="color:${C2.color}">●</span> ${C2.name}` : '자유 등반'}${tr}</div>` + (fin ? fin[0] : '') + upLine(K) + mtLine(K) + (recent ? `<div class=log>${footLog(last) || handLog(last) || `${LOG_KO[last.type] || last.type} ${last.why || ''}`}</div>` : '') + (slow ? `<div class=slow>느리게 ×0.25</div>` : '') + `<div class=ver>${VERSION}${SW_URL.length ? ' · 비교 스위치 ' + SW_URL.join(',') : ''} · ${keyName(BIND.find(b => b.id === 'devMode').keys[0])} 자세한 상태</div>`;
    return; }
  hud.innerHTML = (!OPT.dev ? `<div class=ver>${VERSION}${DRILL && DRILL.mode ? ` · ${DRILL.name}(${DRILL.wallLabel} · 손 옵션 ${DRILL.handsLabel}) · Esc = 모드 고르기` : ''}${SW_URL.length ? ' · 비교 스위치 ' + SW_URL.join(',') : ''}</div>` : `<div class=ver>3D 모션 시제품 ${VERSION}${OLDRISE_URL ? ' · W 옛 빠르기(?oldrise)' : ''} · ${BODY === 'old' ? '옛 몸(자작)' : '사람형 몸(Quaternius 마네킹, CC0) · 자세 ' + ({ fb: '전신 자세 풀이(O = 옛 규칙과 바꾸기)', rule: '옛 규칙 0.10.4(O = 전신 자세 풀이)', base: '0.10.0', solve: '함께 고르기(실험)', ref: '참고 자세(실험)' })[POSTURE] + (globalThis.GRIP_FRAME ? ' · 손 접촉 틀(실험)' : '')}${SW_URL.length ? ' · 비교 스위치 ' + SW_URL.join(',') : ''}</div>`)
    + (!OPT.dev ? '' : K.on ? `<div><b>동작</b> 벽 등반(IK) <span class=dim>· 지상 동작: ${sim.clipSet && sim.useClip ? '캡처' : '자작'}</span></div>` : `<div><b>모션</b> ${!sim.clipSet ? '자작(코드로 만든 동작)' : sim.useClip ? `캡처 동작${cap ? '' : ' → 지금은 자작(웅크림·점프·착지)'}` : '자작(코드로 만든 동작)'}</div>`)
    + gymLine() + `<div><b>문맥</b> <span class=ctx>${viewMode ? '시점 보기 · 조작 멈춤' : K.on ? '벽 등반' : '지상 조작'}</span> &nbsp; <b>상태</b> ${stateName()}${DIAG ? ` &nbsp; <b>속도</b> ${(K.on ? body.vel.length() : v).toFixed(2)} m/s` : ''}</div>`
    + `<div class=dim>${OPT.dev ? `손 조작 ${OPT.handMode === 2 ? '2 · 빈손은 누르는 동안 뻗고, 잡은 손은 떼면 옮김' : '1 · 눌러 보내기'} &nbsp; 발 보조 ${OPT.footAssist ? '켬' : '끔'} &nbsp; 쉬운 조작 ${OPT.easy ? '켬' : '끔'} &nbsp; 자동 몸 맞추기 ${OPT.easy && OPT.autoBody ? '켬' : '끔'}` : [OPT.handMode === 2 ? '손 조작 2' : '', OPT.footAssist ? '발 보조 켬(자동 발)' : '', OPT.easy ? '' : '쉬운 조작 끔', OPT.easy && !OPT.autoBody ? '자동 몸 맞추기 끔' : ''].filter(Boolean).join(' &nbsp; ')}${devLine()}${OPT.keepHold ? ' &nbsp; <b>비교: 보조가 잡은 손을 놓지 않음</b>' : ''}${OPT.wallRest ? ' &nbsp; <b>실험: 벽 딛기 켬</b>' : ''}${OPT.oldPose ? ' &nbsp; <b>비교: 옛 몸 자세(0.8.8)</b>' : ''}${FOOTX ? ' &nbsp; <b>발 선택 = X(시범 프로필)</b>' : ''}${MANUAL ? ' &nbsp; <b>수동 발 프로필</b>(저장하지 않음)' : ''}</div>`
    + upLine(K) + mtLine(K)
    + (K.on ? `<div><b>손</b> ${K.hands.map((h, i) => `${i ? '오른손' : '왼손'} ${h.st === 'hold' ? `잡음(${h.edge.box.name}${DIAG ? `, 몸무게의 ${(h.loadS || 0).toFixed(1)}배` : ''})` : h.st === 'reach' ? '보내는 중' : '놓음'}`).join(' · ')}</div><div><b>발</b> ${K.feet.map((f, i) => `${i ? '오른발' : '왼발'} ${f.st === 'plant' ? ((f.loadS || 0) > 0.05 ? `디딤(${f.box.name}${DIAG ? `, ${(f.loadS || 0).toFixed(1)}배` : ''})` : `닿아만 있음(${f.box.name})`) : f.st === 'move' ? '보내는 중' : '떠 있음'}`).join(' · ')}</div>`
      : `<div><b>발</b> ${sim.motion.legs.map((L, i) => `${L.s === 'L' ? '왼발' : '오른발'} ${footName(L, i)}`).join(' · ')}</div>`)
    + `<div class=log>${K.log.filter(e => e.type !== 'try' && (OPT.dev || !/^(plan|guard|blk|rjSnap)$/.test(e.type)) && !(e.box === '바닥' && e.auto) && !(e.type === 'lift' && /범위/.test(e.why) && e.placed !== 'user')).slice(OPT.dev ? -5 : -1).map(e => `<span class=t>${e.t.toFixed(2)}초</span> ${footLog(e) || handLog(e) || `${LOG_KO[e.type] || e.type}${e.name ? ' ' + e.name : ''}${e.box ? ' · ' + e.box : ''}${e.why ? ' · ' + (e.type === 'wstop' ? (UP_KO[e.why] ? UP_KO[e.why][0] : e.why) : e.why) : ''}${e.keptGrip ? ' 현재 잡기를 유지했어요.' : ''}`}`).join('<br>')}</div>`
    + (DIAG ? perfLine() : '')
    + (DIAG ? `<div class=dim>지지 구간 최대 이탈 ${(st.stanceMaxDev * 1000).toFixed(2)} mm · 다리 뻗음 최대 ${(st.maxRatio * 100).toFixed(0)}% · ${fps.toFixed(0)} fps</div>` : '')
    + `<div class=${slow ? 'slow' : 'real'}>${slow ? '느리게 ×0.25' : '실제 속도'}</div>`;
}

// 실행 성능(p3d-0.8.8, 임시 표시 — 진단 정보 I 키): 실제로 흐른 시간과 게임이 계산한 시간, 0.1초 제한으로 버린 시간, 프레임 간격, 계산·그리기에 든 시간을 따로 센다
const PERF = { frames: 0, real: 0, sim: 0, drop: 0, maxMs: 0, long: 0, stepMs: 0, drawMs: 0, steps: 0, win: [] };
const perfWin = () => { const w = PERF.win, n = w.length, sum = k => w.reduce((a, f) => a + f[k], 0); return n ? { n, fps: n / Math.max(1e-6, sum(0)), maxMs: Math.max(...w.map(f => f[0])) * 1000, simRatio: sum(1) / Math.max(1e-6, sum(0)), stepMs: sum(2) / n, drawMs: sum(3) / n, drop: sum(4) } : null; };
let fpsS = 60, tickInput = null; // tickInput = 시험이 계산 걸음마다 넣는 입력(걸음 번호 → 입력)
// 한 화면 프레임: ① 누적 시간만큼 고정 걸음 계산(이동·상태·자세 모두 sim.step) ② 확정된 자세를 그린다. 실제 루프와 시험(simFrames)이 같이 쓴다
function frameCore(dtR, inp, onTick) {
  if (gal.on) { gal.t += dtR * (slow ? 0.25 : 1); if (gal.t > galClip().dur + 0.5) gal.t = 0; galPose(); updateCamera(dtR); draw(); drawHud(fpsS); return; } // 동작 보기: 게임 계산을 하지 않는다
  acc += dtR * (slow ? 0.25 : 1); const p0 = performance.now(); let nStep = 0;
  while (acc >= PHY.DT) { physStep(tickInput ? tickInput(sim.tick) : inp); acc -= PHY.DT; nStep++; gymStep(PHY.DT); if (onTick) onTick(); }
  if (nStep) { const t = camA; camA = camB; camB = (t || new THREE.Vector3()).set(body.pos.x, rig.bones.hips.position.y, body.pos.z); camB.tick = sim.tick; }
  if (body.pos.y < -8) reset(); // 바닥 밖으로 떨어지면 처음 자리로
  const p1 = performance.now();
  updateCamera(dtR); draw(); drawHud(fpsS); // 그리기는 계산 상태를 바꾸지 않는다
  PERF.cur = [nStep * PHY.DT, p1 - p0, performance.now() - p1, nStep];
}
// p3d-0.22.6 (끊김 — 그리기가 느린 컴퓨터): 게임이 도는 동안 2초마다 프레임 간격의 가운데 값을 보고 40fps(25ms)보다 느리면 화질을 한 단계 낮춘다.
//   올리지는 않는다(오르내림을 되풀이하지 않게). 단계: 1 화면 배율 1.5 → 2 배율 1 → 3 그림자 맵 1024 → 4 그림자 끔(바뀌는 것이 없는 단계는 건너뜀).
//   ?quality=high = 낮추지 않음 · ?quality=1~4 = 그 단계로 시작. 시험 화면(?test)은 낮추지 않는다. 계산(게임 결과)은 바뀌지 않는다 — 그림만
const QUAL = { lv: 0, win: [], t: -3, why: '', auto: !params.has('test') && params.get('quality') !== 'high' }, PR0 = Math.min(2, devicePixelRatio);
function qualStep() { for (;;) { if (QUAL.lv >= 4) return false; QUAL.lv++; const lv = QUAL.lv, pr = Math.min(PR0, lv >= 2 ? 1 : lv >= 1 ? 1.5 : 2);
    let did = false; if (renderer.getPixelRatio() !== pr) { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight); did = true; }
    if (lv === 3 && sun.castShadow && sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } did = true; }
    if (lv === 4 && sun.castShadow) { sun.castShadow = false; did = true; }
    if (did) { QUAL.why = ['', '배율 1.5', '배율 1', '그림자 맵 1024', '그림자 끔'][lv]; return true; } } }
{ const q = +params.get('quality'); if (q >= 1 && q <= 4) { while (QUAL.lv < q && qualStep()); QUAL.auto = false; } }
const qualWatch = raw => { if (!QUAL.auto || raw > 1) return; // 1초 넘는 틈 = 창을 떠났다 돌아옴(세지 않음)
  QUAL.t += raw; if (QUAL.t < 0) return; QUAL.win.push(raw); if (QUAL.t < 2) return;
  const w = QUAL.win.slice().sort((a, b) => a - b), med = w[w.length >> 1]; QUAL.win = []; QUAL.t = 0; if (w.length >= 4 && med > 0.025) qualStep(); };
function frame(now) {
  const raw = (now - last) / 1000, dtR = Math.min(0.1, raw); last = now; fpsS += (1 / Math.max(dtR, 1e-3) - fpsS) * 0.05; PERF.cur = null;
  if (lostFocus) { cancelHolds(lostFocus); lostFocus = false; }
  if (input.wasPressed('viewMode')) { viewMode = !viewMode; cancelHolds('viewMode'); }
  input.setMode(gal.on ? 'gallery' : viewMode ? 'view' : sim.climb.on ? 'wall' : 'ground'); drawHelp();
  if (input.wasPressed('reset')) { if (world.alley) wallStart(); else reset(); }
  if (input.wasPressed('wallStart')) wallStart();
  if (sim.pit && input.wasPressed('piton')) { const a = aimPoint(); pending.push({ type: 'piton', p: a ? a.toArray() : null }); }
  // 코스 단추의 글은 게임의 지금 코스를 따른다(처음 켤 때 고른 코스 · T · 완등 뒤 — 전에는 T에서만 맞춰 처음엔 "자유 등반"으로 보였다). 화면 글만 바꾼다
  if (arenaMenu && world.gym) { const c = courseView(gym).course, id = c ? c.id : null; if (id !== menuCourse) { menuCourse = id; arenaMenu.setCurrent(id); } }
  if (input.wasPressed('handMode')) { cancelHolds('handMode'); OPT.handMode = OPT.handMode === 2 ? 1 : 2; userSet('handMode'); saveOpt(); }
  // 보조를 켜고 끄는 것은 "보조 다시 시작"의 뜻이다: 직접 뗀 발의 표시를 지운다(그 밖에는 그 발을 다시 보낼 때만 지워진다)
  if (input.wasPressed('poseAssist')) { OPT.poseAssist = !OPT.poseAssist; syncOpt(); saveOpt(); }
  if (input.wasPressed('press')) { OPT.press = !OPT.press; syncOpt(); saveOpt(); }
  if (input.wasPressed('autoBody')) { OPT.autoBody = !OPT.autoBody; syncOpt(); saveOpt(); }
  if (input.wasPressed('easy')) { OPT.easy = !OPT.easy; syncOpt(); aim.resync = true; saveOpt(); }
  if (input.wasPressed('grabAssist')) { OPT.grabAssist = !OPT.grabAssist; syncOpt(); saveOpt(); }
  if (input.wasPressed('footAssist')) { OPT.footAssist = !OPT.footAssist; OPT.footAssistSet = true; userSet('footAssist'); syncOpt(); pending.push({ type: 'assistResume' }); saveOpt(); }
  if (input.wasPressed('wallRest')) { OPT.wallRest = !OPT.wallRest; syncOpt(); pending.push({ type: 'assistResume' }); saveOpt(); }
  if (input.wasPressed('diag')) { OPT.diag = !OPT.diag; syncOpt(); saveOpt(); }
  // 실험 비교(p3d-0.9.0): 몸통 자세의 층을 끄면 0.8.8의 몸통·무릎·발의 길 그대로다. 붙은 손발은 건드리지 않는다(골반과 무릎이 스프링으로 옮겨 간다)
  if (input.wasPressed('poseMode')) { POSTURE = POSTURE === 'fb' ? 'rule' : 'fb'; applyPosture(); }
  if (input.wasPressed('saveRec')) playSave();
  if (input.wasPressed('helpAll')) { OPT.helpFold = !OPT.helpFold; OPT.helpFoldSet = true; saveOpt(); }
  if (input.wasPressed('devMode')) { OPT.dev = !OPT.dev; syncOpt(); saveOpt(); }
  quietSync();
  if (input.wasPressed('linkPose')) { OPT.linkPose = !OPT.linkPose; OPT.linkPoseSet = true; userSet('linkPose'); syncOpt(); saveOpt(); }
  // 몸 좌우 입력의 기준: 화면에서 보이는 오른쪽. 시점이 몸의 옆(벽과 나란한 쪽)에 가까워 불안정할 때는 마지막 부호를 그대로 쓴다
  { const cr = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), d = -Math.cos(body.yaw) * cr.x + Math.sin(body.yaw) * cr.z; if (Math.abs(d) > 0.3) cxSign = d > 0 ? 1 : -1; }
  updateAim();
  if (!gal.on && !paused && !(DSC && DSC.busy())) readCommands();
  if (input.wasPressed('bones')) { skel.visible = !skel.visible; rig.mesh.material.wireframe = skel.visible; if (human) for (const m of human.meshes) m.material.wireframe = skel.visible; }
  if (input.wasPressed('slow')) slow = !slow;
  if (input.wasPressed('motionMode') && sim.clipSet) sim.useClip = !sim.useClip;
  if (input.wasPressed('gallery') && GALLERY) galOpen(!gal.on);
  if (gal.on) { if (input.wasPressed('galNext')) galGo(1); if (input.wasPressed('galPrev')) galGo(-1); if (input.wasPressed('galCatNext')) galGo(1, true); if (input.wasPressed('galCatPrev')) galGo(-1, true); if (input.wasPressed('galProps')) gal.props = !gal.props; }
  // 입력 계측(p3d-0.17.4 뒤, 시험이 globalThis.P3TRACE 배열을 둘 때만 — 읽기만): 이 프레임의 문맥·키 상태·계산에 넘기는 입력
  if (!paused && DSC && DSC.busy()) { DSC.tick(); updateCamera(dtR); draw(); drawHud(fpsS); } // 카드 시험 장면을 준비하는 동안(입력은 받지 않는다)
  else if (!paused) { const inpF = readInput(); if (globalThis.P3TRACE) P3TRACE.push({ f: 'frame', now: +now.toFixed(2), raw: +raw.toFixed(4), dtR: +dtR.toFixed(4), acc: +acc.toFixed(4), mode: input.st.mode, focus: document.hasFocus(), keys: input.peek(), jump: !!inpF.jump, tick: sim.tick }); frameCore(dtR, inpF); } else draw();
  // 복귀한 프레임 사이의 새 놓기 입력도 벽 문맥으로 받는다.
  if (!gal.on && !viewMode && sim.climb.on && sim.climb.act?.cmd?.impactCarry) input.setMode('wall');
  // 실행 성능 기록: 게임 계산을 한 프레임만 센다(멈춤·동작 보기는 빼고). 버린 시간 = 프레임 간격이 0.1초를 넘어 계산에 넣지 않은 몫
  if (PERF.cur) qualWatch(raw);
  if (PERF.cur) { const c = PERF.cur, lost = raw - dtR; PERF.frames++; PERF.real += raw; PERF.sim += c[0]; PERF.drop += lost; PERF.maxMs = Math.max(PERF.maxMs, raw * 1000); if (raw > 0.025) PERF.long++; PERF.stepMs += c[1]; PERF.drawMs += c[2]; PERF.steps += c[3]; PERF.win.push([raw, c[0], c[1], c[2], lost]); if (PERF.win.length > 300) PERF.win.shift(); }
  drawTags(); // 시험이 걸음을 직접 진행하는 동안 화면 쪽 계산은 멈춘다
  input.endFrame(); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

// 시험용 창구: 입력을 넣고 물리 걸음을 직접 진행한다(그림과 상관없이 같은 결과)
document.title = `등반 3D 모션 시제품 ${VERSION}${CLIPS ? ' · 캡처 동작' : ''}${BODY === 'old' ? ' · 옛 몸' : ''}${POSTURE !== 'fb' ? ' · 자세 ' + POSTURE : ''}${globalThis.GRIP_FRAME ? ' · grip frame' : ''}${DRILL ? (DRILL.mode ? ` · ${DRILL.name}(${DRILL.wallLabel} · 손 옵션 ${DRILL.handsLabel})` : ' · 모드 고르기') : ''}`;
window.__p3 = {
  perf: reset => { const r = { 화질_단계: QUAL.lv, 동작_준비: { ...WARM, ms: +WARM.ms.toFixed(0) }, 프레임: PERF.frames, 실제_초: +PERF.real.toFixed(3), 게임_초: +PERF.sim.toFixed(3), 게임_실제_비: +(PERF.sim / Math.max(1e-6, PERF.real)).toFixed(4), 버린_초: +PERF.drop.toFixed(3), 평균_fps: +(PERF.frames / Math.max(1e-6, PERF.real)).toFixed(1), 가장_긴_프레임_ms: +PERF.maxMs.toFixed(1), 프레임_25ms_넘음: PERF.long, 계산_ms_프레임당: +(PERF.stepMs / Math.max(1, PERF.frames)).toFixed(3), 계산_ms_걸음당: +(PERF.stepMs / Math.max(1, PERF.steps)).toFixed(4), 그리기_ms_프레임당: +(PERF.drawMs / Math.max(1, PERF.frames)).toFixed(3), 느리게: slow }; if (reset) Object.assign(PERF, { frames: 0, real: 0, sim: 0, drop: 0, maxMs: 0, long: 0, stepMs: 0, drawMs: 0, steps: 0, win: [] }); return r; },
  // posture: 시험용 자세 규칙 바꾸기(p3d-0.10.1)
  impact: () => impactInfo(sim),
  VERSION, BIND, conflicts, PHY, rig, posture(p) { sim.opt.posture = p; sim.ref = p === 'ref' ? REFIDX : null; return !!(p !== 'ref' || (REFIDX && REFIDX.frames)); },
  effect: () => sim.effect(),
  gestures: () => gest.log.map(g => ({ ...g })), aimHeld: () => aim.held.map(v => !!v), aimPick: () => aim.pick.slice(),
  alley: () => (world.alley ? { arrived: alleyArrive.done, landT: alleyArrive.t, route: world.alley.route.map(r => ({ id: r.id, feature: r.feature, limbs: r.limbs, p: r.p.toArray() })) } : null),
  // p3d-0.17.38 시험 발판(test/play_replay.mjs가 alley_route의 기록을 다시 틀 때 — 중간 구간: 서서 손발을 붙인 뒤 치운다 · null = 치움)
  plat(a, b) { for (const w of new Set([world, sim.world])) { const j = w.boxes.findIndex(x => x.name === '시험 발판'); if (j >= 0) w.boxes.splice(j, 1); if (a) w.boxes.push({ name: '시험 발판', min: new THREE.Vector3(...a), max: new THREE.Vector3(...b), kind: 'floor', hidden: true }); w.edges = null; w.edgesN = -1; } },
  worldBoxes: () => sim.world.boxes.map(x => ({ name: x.name || '', kind: x.kind || '', stair: !!x.stair, min: x.min.toArray(), max: x.max.toArray() })), scene: () => (DSC ? DSC.state() : null), drill: () => (DRILL ? { mode: DRILL.mode, no: DRILL.no, title: DRILL.title, wall: DRILL.wall, hands: DRILL.hands, wallLabel: DRILL.wallLabel, handsLabel: DRILL.handsLabel, open: modeOpen, paused } : null),
  // p3d-0.17.35 입력 소유권 시험용(읽기만): UI가 입력을 가졌는가 · 멈춤 · 메뉴/일시정지 · 눌린 키(버림 표시 포함) · 뻗던 손 · 손·발 상태 · 지금 코스
  ui: () => ({ ui: input.st.ui, paused, menu: !!(arenaMenu && arenaMenu.isOpen()), pause: !!(pauseUi && pauseUi.isOpen()), keys: input.peek(), held: aim.held.map(Boolean), pick: aim.pick.slice(), hands: sim.climb.hands.map(h => h.st), feet: sim.climb.feet.map(f => f.st), wall: sim.climb.on, course: (courseView(gym).course || {}).id || null, focus: document.activeElement ? document.activeElement.tagName + (document.activeElement.textContent || '').slice(0, 20) : null, help: help.className }),
  body: () => ({ pos: body.pos.toArray(), vel: body.vel.toArray(), yaw: body.yaw, onGround: body.onGround, charge: body.charge, t: body.t, events: body.events.slice() }),
  state: stateName, stats: () => ({ ...sim.motion.stats, stances: sim.motion.stats.stances.slice() }), resetStats: () => { Object.assign(sim.motion.stats, { maxSlide: 0, slideSum: 0, slideN: 0, maxRatio: 0, kneeFlip: 0, below: 0, stances: [], stanceMaxDev: 0, stanceMaxPath: 0 }); for (const L of sim.motion.legs) L.stance = null; },
  openStances: () => sim.motion.legs.filter(L => L.stance).map(L => ({ leg: L.s, maxDev: L.stance.maxDev, path: L.stance.path, kinds: L.stance.kinds.join('>') })),
  legs: () => sim.motion.legs.map((L, i) => sim.clip && sim.clip.on ? { s: L.s, mode: sim.clip.feet[i].lock ? 'plant' : 'swing', heel: sim.clip.feet[i].kind === 'toe' ? 1 : -1, slide: L.slide, clip: true } : { s: L.s, mode: L.mode, heel: L.heel, slide: L.slide }), prm: () => ({ ...sim.motion.prm, phase: sim.motion.phase }),
  cam: () => ({ yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist, eff: cam.eff, blocked: cam.blocked, target: cam.target.toArray(), pos: camera.position.toArray() }),
  setCam: o => { o = { ...o }; if (Array.isArray(o.target)) { cam.target.set(...o.target); delete o.target; } Object.assign(cam, o); if (o.dist) cam.eff = o.dist; cam.dirEff = null; }, // 영상용: { yaw, pitch, dist, follow: true/null, followOff }
  lineClear: (a, b) => rayHit(world, new THREE.Vector3(...a), new THREE.Vector3(...b)) >= 1 - 1e-6,
  camInside: () => world.boxes.some(b => b.kind !== 'floor' && camera.position.x > b.min.x && camera.position.x < b.max.x && camera.position.y > b.min.y && camera.position.y < b.max.y && camera.position.z > b.min.z && camera.position.z < b.max.z) || !!(world.terrain && terrSolid(world.terrain, camera.position, 0)?.inside),
  // 시험용: 보이지 않는 임시 발판을 놓고(o = { min, max }) 치운다(o = null) — 벽 꼭대기에 매달린 상태를 만들 때(test/top_out.mjs의 '시험 발판'과 같다)
  tmpBox: o => setTmpBox(o),
  actInfo: () => actInfo(sim.climb),
  // 시험용(p3d-0.17.17): 파워 점프의 지금 상태(앉는 중·게이지)와 마지막 뜀 — 읽기만
  pj: () => { const P = sim.climb.on ? sim.climb.pj : sim.body.pj, K = sim.climb; return { on: !!sim.effect().pjump, ctx: K.on ? 'wall' : 'ground', hold: P ? { t: +P.t.toFixed(3), g: P.g ?? null, lim: !!P.lim, d: P.d !== undefined ? +P.d.toFixed(3) : null } : null, push: K.on ? !!K.push : !!sim.body.push, last: sim.pjLast ? { ...sim.pjLast } : null, shown: pjEl.style.display !== 'none', y: sim.body.pos.y, vy: sim.body.vel.y, onGround: sim.body.onGround }; },
  // 시험용(p3d-0.17.3): 보이는 손(사람형 몸)의 손목 자리·손바닥이 보는 쪽·손가락 첫 마디 자리와, 그 손의 굽힘·돌림·세움 값, 올라서기의 손바닥 짚기 무게
  handDbg: () => (retarget && retarget.flush(), ['l', 'r']).map((h, i) => { const o = { fing: sim.fing[i], pron: sim.pron[i], gw: sim.gw[i], palm: sim.climb.act && sim.climb.act.palm ? sim.climb.act.palm[i] : 0, st: sim.climb.hands[i].st }; if (!human) return o; retarget.apply(sim.fing, sim.pron, sim.climb, sim.world, sim.gw);
    const Hb = human.bones[`hand_${h}`], q = Hb.getWorldQuaternion(new THREE.Quaternion()), n = new THREE.Vector3(0, -1, 0).applyQuaternion(human.bindQ[`hand_${h}`].clone().invert()).applyQuaternion(q);
    o.pn = n.toArray(); o.sh = rig.bones[`upperArm.${h.toUpperCase()}`].getWorldPosition(new THREE.Vector3()).toArray(); o.rw = rig.bones[`hand.${h.toUpperCase()}`].getWorldPosition(new THREE.Vector3()).toArray(); o.hsh = human.bones[`upperarm_${h}`] ? human.bones[`upperarm_${h}`].getWorldPosition(new THREE.Vector3()).toArray() : null;
    // 손목 각을 제어 뼈와 보이는 몸에서 나란히(p3d-0.17.9 — 읽기만): 손가락 쪽과 아래팔 사이 · 폄(손등 쪽) · 옆(엄지 쪽 +)
    { const U = h.toUpperCase(), D2 = 180 / Math.PI, wpos = b => b.getWorldPosition(new THREE.Vector3()), dec = (fd, pn, fa) => { const sd = fd.clone().cross(pn); return { ang: +(fd.angleTo(fa) * D2).toFixed(1), ext: +(Math.atan2(fa.dot(pn), fa.dot(fd)) * D2).toFixed(1), dev: +(Math.asin(Math.max(-1, Math.min(1, fa.dot(sd)))) * D2 * (i ? 1 : -1)).toFixed(1) }; };
      const rq = rig.bones[`hand.${U}`].getWorldQuaternion(new THREE.Quaternion()), rfa = wpos(rig.bones[`hand.${U}`]).sub(wpos(rig.bones[`foreArm.${U}`])).normalize(); o.rigW = dec(new THREE.Vector3(0, -1, 0).applyQuaternion(rq), new THREE.Vector3(0, 0, 1).applyQuaternion(rq), rfa); o.rn = new THREE.Vector3(0, 0, 1).applyQuaternion(rq).toArray(); o.rf = new THREE.Vector3(0, -1, 0).applyQuaternion(rq).toArray(); o.rigEl = wpos(rig.bones[`foreArm.${U}`]).toArray();
      const hfa = wpos(Hb).sub(wpos(human.bones[`lowerarm_${h}`])).normalize(), hf = wpos(human.bones[`middle_01_${h}`]).sub(wpos(Hb)).normalize(), hn0 = n.clone().normalize(), hn = hn0.clone().addScaledVector(hf, -hn0.dot(hf)).normalize(); o.humW = dec(hf, hn, hfa); o.humEl = wpos(human.bones[`lowerarm_${h}`]).toArray(); }
    const fq = {}; for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) for (let j = 1; j <= 3; j++) { const n = `${f}_0${j}_${h}`; fq[n] = human.bones[n].quaternion.toArray(); }
    // 손가락마다 굽은 각(p3d-0.17.12 — 읽기만): 뿌리 마디(손 → 01 → 02)와 끝 두 마디(01 → 02 → 03 · 02 → 03 → 끝 방향)의 꺾임을 더한 값(°, 0 = 곧게 폄)
    { const wp = n2 => human.bones[n2].getWorldPosition(new THREE.Vector3()), D2 = 180 / Math.PI; o.curl = {}; for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) { const p0 = wp(`hand_${h}`), p1 = wp(`${f}_01_${h}`), p2 = wp(`${f}_02_${h}`), p3 = wp(`${f}_03_${h}`), d3 = new THREE.Vector3(0, 1, 0).applyQuaternion(human.bones[`${f}_03_${h}`].getWorldQuaternion(new THREE.Quaternion())), a = p1.clone().sub(p0), b2 = p2.clone().sub(p1), c = p3.clone().sub(p2); o.curl[f] = +((b2.angleTo(c) + c.angleTo(d3) + (f === 'thumb' ? 0 : a.angleTo(b2))) * D2).toFixed(0); } }
    // 엄지 끝의 자리(p3d-0.17.13 — 읽기만): 굽힌 검지의 둘째 마디(02)에서 손등 쪽으로 솟은 높이(+ = 접힌 손가락 위로 · − = 손바닥 쪽으로 낮음)와 엄지 쪽 옆 거리, 엄지 끝이 지형에 든 깊이
    { const wp2 = n2 => human.bones[n2].getWorldPosition(new THREE.Vector3()), tt = wp2(`thumb_04_leaf_${h}`), i2 = wp2(`index_02_${h}`), nn = n.clone().normalize(), dv = tt.clone().sub(i2), nb = sim.world.boxes.filter(b => b.kind !== 'floor'), inB = (p, b) => Math.max(0, Math.min(p.x - b.min.x, b.max.x - p.x, p.y - b.min.y, b.max.y - p.y, p.z - b.min.z, b.max.z - p.z));
      o.thumb = { rise: +(-dv.dot(nn) * 100).toFixed(1), off: +(dv.clone().addScaledVector(nn, -dv.dot(nn)).length() * 100).toFixed(1), pen: +(Math.max(0, ...nb.map(b => inB(tt, b))) * 1000).toFixed(1), tip: tt.toArray() }; }
    return { ...o, fq, hp: retarget.info && retarget.info.hp ? retarget.info.hp[h] : null, wrist: Hb.getWorldPosition(new THREE.Vector3()).toArray(), mid: human.bones[`middle_01_${h}`].getWorldPosition(new THREE.Vector3()).toArray(), tip: human.bones[`middle_03_${h}`].getWorldPosition(new THREE.Vector3()).toArray(), n: n.toArray() }; }),
  setOverride: v => { override = v; }, setBanner: t => { banner.textContent = t; banner.style.display = t ? 'block' : 'none'; }, reset: o => { reset(o); fresh = true; }, pause: v => { paused = v; },
  // n걸음 진행하고 매 걸음 자세를 적용한다. 돌려주는 값: 뼈 회전의 한 걸음 최대 변화(도)와 엉덩이 높이 변화
  run(n, inp) {
    // 다시 시작한 첫 걸음(쉬는 자세 → 첫 자세)은 재지 않는다 · 걸음마다 gymStep도(게임 고리와 같게 — 골목 도착·한 판 진행, p3d-0.19.0)
    if (fresh) { physStep(inp); gymStep(PHY.DT); n--; fresh = false; lastDelta = []; }
    const prev = rig.list.map(b => b.quaternion.clone()); let maxRot = 0, maxRotBone = '', maxJerk = 0, maxJerkBone = '', maxHip = 0, lastHip = rig.bones.hips.position.y;
    // 실제 실행과 같은 경로(sim.step)
    for (let i = 0; i < n; i++) { physStep(inp); gymStep(PHY.DT);
      rig.list.forEach((b, k) => { const a = prev[k].angleTo(b.quaternion) * 180 / Math.PI; if (a > maxRot) { maxRot = a; maxRotBone = b.name; }
        const j = lastDelta[k] === undefined ? 0 : Math.abs(a - lastDelta[k]); if (j > maxJerk) { maxJerk = j; maxJerkBone = b.name; } lastDelta[k] = a; prev[k].copy(b.quaternion); }); // 튐 = 한 걸음 회전량이 바로 앞 걸음과 갑자기 다름
      maxHip = Math.max(maxHip, Math.abs(rig.bones.hips.position.y - lastHip)); lastHip = rig.bones.hips.position.y; }
    return { maxRot, maxRotBone, maxJerk, maxJerkBone, maxHip, bad: rig.list.some(b => !Number.isFinite(b.quaternion.x)) };
  },
  // 화면 프레임 흉내: frameDts(초) 목록대로 실제 frameCore를 돌리고, 계산 걸음 every마다 뼈 자리·발 상태를 적는다(FPS별 비교용)
  simFrames(frameDts, inputs, every = 4) { const out = []; acc = 0; tickInput = k => inputs[Math.min(k, inputs.length - 1)];
    const snap = () => { if (sim.tick % every) return; out.push({ k: sim.tick, vel: body.vel.toArray(), climb: JSON.stringify(limbState(sim.climb)), pos: body.pos.toArray(), bones: rig.list.map(b => { b.updateWorldMatrix(true, false); return new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).toArray(); }), modes: sim.motion.legs.map(L => L.mode), plants: sim.motion.legs.map(L => L.plant.toArray()) }); };
    try { for (const d of frameDts) { if (sim.tick >= inputs.length) break; frameCore(d, null, snap); } } finally { tickInput = null; acc = 0; } return out; },
  // p3d-0.22.6 끊김 재기: frameDts(초)대로 실제 frameCore(계산 + 카메라 + 그리기)를 돌리고 프레임마다 그린 골반 자리(이은 것) · 마지막 걸음 골반(잇지 않은 것) · 카메라 자리를 적는다
  frameProbe(frameDts, inputs) { const out = [], pv = human && human.bones.pelvis, wp = o => o.getWorldPosition(new THREE.Vector3()).toArray(); acc = 0; tickInput = k => inputs[Math.min(k, inputs.length - 1)];
    try { for (const d of frameDts) { if (sim.tick >= inputs.length) break; frameCore(d, null); const drawn = pv ? wp(pv) : null; if (retarget) retarget.flush(); out.push({ dt: d, k: sim.tick, drawn, pure: pv ? wp(pv) : null, cam: camera.position.toArray(), info: { calls: renderer.info.render.calls, tri: renderer.info.render.triangles } }); } } finally { tickInput = null; acc = 0; } return out; },
  // 시험용 한 장: 시점을 몸 기준으로 바로 놓고 그린다(멈춘 채 찍을 때). off = 몸이 보는 쪽 기준 시점 각도
  // 시험·영상용(p3d-0.15.5, GPT의 0.15.4 검토 — "최종 메시 화면 범위로 검사"): 지금 그려진 몸 메시(스키닝을 적용한 꼭짓점 전부)의 화면 범위 [왼, 위, 오른, 아래](CSS 픽셀). 옛 몸은 뼈대의 상자로 잰다
  bodyRect() { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, n = 0; const v = new THREE.Vector3(), put = () => { const q = v.project(camera), x = (q.x + 1) / 2 * innerWidth, y = (1 - q.y) / 2 * innerHeight; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); n++; };
    if (human) { retarget.flush(); human.root.updateMatrixWorld(true); for (const m of human.meshes) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); put(); } } }
    else { rig.root.updateMatrixWorld(true); for (const k in rig.bones) { rig.bones[k].getWorldPosition(v); put(); } }
    return { r: [x0, y0, x1, y1], n, vw: innerWidth, vh: innerHeight }; },
  shot(o = {}) { cam.yaw = body.yaw + (o.off ?? Math.PI / 2); cam.pitch = o.pitch ?? 0.1; cam.dist = cam.eff = o.dist ?? 3.2; cam.follow = null; cam.dirEff = null; if (o.at) cam.target.set(o.at[0], o.at[1], o.at[2]); else cam.target.set(body.pos.x, body.pos.y + (o.h ?? 0.95), body.pos.z); updateCamera(0);
    // 시험용(p3d-0.17.8): free = 지형에 막혀도 당기지 않는 시점(손 가까이 보기 — 벽·홀드에 막혀 카메라가 손 속으로 들어왔다)
    if (o.free) { const p = cam.pitch, dir = new THREE.Vector3(Math.sin(cam.yaw) * Math.cos(p), Math.sin(p), Math.cos(cam.yaw) * Math.cos(p)); camera.position.copy(cam.target).addScaledVector(dir, o.dist ?? 3.2); camera.lookAt(cam.target); camera.updateMatrixWorld(true); }
    draw(); drawHud(fpsS); },
  boneNames: () => rig.list.map(b => b.name),
  galleryList: () => GALLERY ? gal.names.map(n => ({ name: n, cat: GALLERY.clips[n].cat, kind: GALLERY.clips[n].kind, dur: GALLERY.clips[n].dur, holds: (GALLERY.clips[n].holds || []).length })) : null,
  galleryInfo: () => gal.built ? { ...gal.built.info, name: gal.names[gal.i], inside: (() => { stage.updateMatrixWorld(true); const h = rig.bones.hips.getWorldPosition(new THREE.Vector3()); let n = 0; stage.traverse(o => { if (o.isMesh && o.geometry.type === 'BoxGeometry' && new THREE.Box3().setFromObject(o).expandByScalar(-0.03).containsPoint(stage.worldToLocal(h.clone()).applyMatrix4(stage.matrixWorld))) n++; }); return n > 0; })(), grips: gal.built.holds.filter(h => h.grip).length, palmErr: ['L', 'R'].map((s, e) => { const h = gal.built.holds.find(h => h.e === e && h.grip && gal.t * gal.built.clip.fps >= h.f0 && gal.t * gal.built.clip.fps <= h.f1); return h ? rig.bones[`hand.${s}`].localToWorld(new THREE.Vector3(0, -0.08, 0)).distanceTo(galToWorld(h.grip)) : null; }) } : null,
  galleryProps: v => { gal.props = v; },
  gallery(name, t = 0, o = {}) { if (!GALLERY) return false; if (name === null) { galOpen(false); return true; } if (!gal.on) galOpen(true); gal.i = Math.max(0, gal.names.indexOf(name)); gal.t = t; galPose(); const h = rig.bones.hips.getWorldPosition(new THREE.Vector3()); cam.yaw = gal.yaw + (o.off ?? Math.PI / 2); cam.pitch = o.pitch ?? 0.1; cam.dist = cam.eff = o.dist ?? 3.4; cam.follow = null; cam.dirEff = null; if (o.at) { cam.target.set(o.at[0], o.at[1], o.at[2]); } else cam.target.set(o.fixed ? gal.origin.x : h.x, (o.fixed ? gal.origin.y + 1.0 : h.y) + (o.up ?? 0.1), o.fixed ? gal.origin.z : h.z); const want = cam.target.clone(); updateCamera(0); cam.target.copy(want); camera.position.copy(cam.target).addScaledVector(cam.dirEff, cam.dist); camera.lookAt(cam.target); draw(); drawHud(fpsS); return { hip: h.toArray() }; }, // o.at = 세계 자리로 시점 고정(띠 그림 — 2026-12-04)
  // 벽 접촉(W2): 상태·기록·명령·미리보기. 시험은 cmd()로 명령을 넣거나 실제 마우스·키 입력을 쓴다
  bodyUse: () => ({ ub: sim.climb.ub ? { ...sim.climb.ub } : null, use: sim.climb.use ? { ...sim.climb.use } : null, um: sim.climb.um ? { ...sim.climb.um } : null, wout: sim.climb.wout || 0, outF: sim.climb.outF || 0 }),
  climb: () => ({ ...limbState(sim.climb), stats: { ...sim.climb.stats }, lean: { ...sim.climb.lean }, yaw: body.yaw, plan: sim.climb.planLast || null }), climbLog: () => sim.climb.log.slice(), cc: () => ccInfo(sim.climb), act: () => (sim.climb.act ? sim.climb.act.kind : null), CL,
  cmd: c => { pending.push(c); }, selfAt: (i, p, r) => selfProbe(sim, i, p, r),
  playSave: () => playSave(), playSegs: () => PLAY.segs.map(g => ({ why: g.why, steps: g.n, runs: g.inputs.length, trace: g.trace.length, optEv: g.optEv.length })), playData: () => JSON.parse(JSON.stringify({ version: VERSION, segs: PLAY.segs.map(g => ({ why: g.why, reset: g.reset, opt: g.opt, optEv: g.optEv, mode: g.mode, steps: g.n, cut: g.cut, inputs: g.inputs, trace: g.trace.slice(-PLAY.TRACE_N) })) })),
  recStart: () => { REC = []; return sim.tick; }, recStop: () => { const r = REC; REC = null; return r; }, tick: () => sim.tick,
  // 영상·시연용: 계산 걸음마다의 입력 목록을 지금부터 차례로 넣는다(실제 화면 루프로 돈다). 끝나면 저절로 풀린다. 스크립트 입력이며 사람 손이 아니다
  script(inputs) { const k0 = sim.tick; tickInput = k => { const i = k - k0; if (i >= inputs.length - 1) tickInput = null; return inputs[Math.min(i, inputs.length - 1)]; }; }, scripting: () => !!tickInput, pending: () => pending.length, probe: (limb, i, p) => (limb === 'foot' ? probeFoot : probeHand)(sim, i, new THREE.Vector3(...p)),
  screenOf: p => screenOf(p), aim: () => { const a = aimPoint(); return a ? a.toArray() : null; }, aimGrip: () => (aim.grip ? aim.grip.toArray() : null), wallStart, gym: () => { const v = courseView(gym), T = v.try; return { course: v.course && v.course.id, phase: v.phase, done: !!(T && T.done), tryId: T ? T.id : 0, clean: !!(T && T.clean), cleanWhy: T ? T.cleanWhy : '', doneT: T ? T.doneT : 0, live: v.live, rec: v.rec, world: WNAME }; },
  opt: o => { if (o) { if (('footAssist' in o && o.footAssist !== OPT.footAssist) || ('wallRest' in o && o.wallRest !== OPT.wallRest)) pending.push({ type: 'assistResume' }); if ('handMode' in o && o.handMode !== OPT.handMode) cancelHolds('handMode'); Object.assign(OPT, o); syncOpt(); helpFor = ''; } return { ...OPT, viewMode, cxSign }; }, setView: v => { viewMode = !!v; }, aimSet: p => { aim.world = p ? new THREE.Vector3(...p) : null; },
  input: () => ({ mode: input.st.mode, view: viewMode, cxSign, down: [...input.down.keys()], read: (() => { const o = override; override = null; const r = readInput(); override = o; return r; })() }),
  setKeys: (id, keys) => { cancelHolds('setKeys'); const r = setKeys(id, keys); helpFor = ''; return r; }, resetKeys: () => { resetKeys(); helpFor = ''; }, tagsText: () => tags.map(d => (d.style.display === 'none' ? '' : d.innerText)),
  hasClips: () => !!sim.clipSet, setMode: m => { if (sim.clipSet) sim.useClip = m === 'clip'; return sim.useClip ? 'clip' : 'proc'; }, mode: () => (sim.useClip ? 'clip' : 'proc'),
  clip: () => sim.clip ? { w: sim.clip.w, on: sim.clip.on, phase: sim.clip.phase, wLoc: sim.clip.wLoc, r: sim.clip.r, stride: sim.clip.stride, feet: sim.clip.feet.map(f => ({ s: f.s, lock: !!f.lock, kind: f.kind, step: !!f.step, off: f.off.length() })) } : null,
  clipInfo: () => sim.clipSet ? Object.fromEntries(Object.entries(sim.clipSet.clips).map(([k, c]) => [k, { src: c.src, n: c.n, dur: c.dur, stride: c.stride, speed: c.speed, duty: c.duty, flight: c.flight }])) : null,
  bonesWorld: () => Object.fromEntries(rig.list.map(b => { b.updateWorldMatrix(true, false); return [b.name, new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).toArray()]; })),
};
