// p3d-0.17.37 지상 걷기·달리기·돌기·멈춤을 잰다(스크립트 입력 — 사람 손 아님). GPT 0.17.34 검토 4절의 잣대: 출발·멈춤 시간과 거리, 90°·180° 도는 시간, 발을 디딘 동안 보이는 발이 미끄러지는 양.
// 발 미끄럼 = 동작이 발을 땅에 붙든 동안(clipmotion의 f.lock — 고쳐 디디는 중 제외) 붙든 점(뒤꿈치 또는 발볼 — 엔진의 LOCAL과 같은 점)이 뼈대(그려지는 몸이 따르는 뼈)에서 걸음마다 수평으로 움직인 거리.
//   축을 바꾸는 걸음(뒤꿈치 → 발볼)과 새로 붙든 걸음은 세지 않는다. 끌림 = 붙들지 않은 발의 그 두 점이 바닥 1cm 안에서 움직인 거리(흔드는 발이 땅을 스침).
// 사용: [CLIPS=assets_local/uta/clips_uta.json] [OLDWALK=1] [WALKV=1.7] [MODE=proc] node test/ground_loco.mjs   → 장면마다 한 줄 + 끝에 JSON 한 줄(RESULT)
import * as THREE from 'three';
import fs from 'fs';
import { prov } from './provenance.mjs';
import { buildCharacter, DIM } from '../src/rig.js';
import { makeWorld } from '../src/world.js';
import { makeSim } from '../src/sim.js';
import { PHY, LOCO_OLD } from '../src/controller.js';
const E = process.env, cf = E.CLIPS || new URL('../assets_local/clips.json', import.meta.url).pathname;
if (!fs.existsSync(cf)) { console.log(cf, '없음 → 건너뜀'); process.exit(0); }
const world = makeWorld(), floor = world.boxes.find(b => b.kind === 'floor'); floor.min.x = -200; floor.max.x = 200; floor.min.z = -200; floor.max.z = 200;
world.boxes.splice(0, world.boxes.length, floor); // 벽·홀드 없이 바닥만(걷기만 잰다)
const rig = buildCharacter(), clips = JSON.parse(fs.readFileSync(cf, 'utf8')), sim = makeSim(rig, world, clips), B = rig.bones, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
sim.useClip = (E.MODE || 'clip') === 'clip';
const LC = globalThis.OLDWALK ? LOCO_OLD : { WALK: +globalThis.WALKV || PHY.WALK }, DT = PHY.DT;
const LOC = { toe: V(0, -(DIM.ankleY - 0.02), DIM.ballZ), heel: V(0, -(DIM.ankleY - 0.02), DIM.heelZ) };
const pts = () => ['L', 'R'].map((s, j) => { const F = B[`foot.${s}`], f = sim.clip && sim.clip.on ? sim.clip.feet[j] : null; return { toe: F.localToWorld(LOC.toe.clone()), heel: F.localToWorld(LOC.heel.clone()), lock: f && f.lock && !f.step ? f.lock : null, kind: f ? f.kind : null }; });
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), deg = r => r * 180 / Math.PI;
// 한 장면: seq = [[걸음 수, 입력], …]. 걸음마다 몸·발을 적는다
function run(name, seq, startYaw = Math.PI / 2) {
  sim.reset({ pos: [0, 0, 0], yaw: startYaw }); for (let i = 0; i < 120; i++) sim.step({}); // 1초 서 있기
  const rec = []; let prev = pts(), t = 0;
  for (const [n, inp] of seq) for (let i = 0; i < n; i++) { sim.step(inp); t += DT; const b = sim.body, P = pts();
    const hz = (a, p) => Math.hypot(a.x - p.x, a.z - p.z);
    const slide = [0, 1].map(j => { const a = P[j], p = prev[j]; return a.lock && a.lock === p.lock && a.kind === p.kind ? hz(a[a.kind], p[a.kind]) : 0; });
    const drag = [0, 1].map(j => { const a = P[j], p = prev[j]; if (a.lock || p.lock) return 0; let d = 0; for (const k of ['toe', 'heel']) if (a[k].y < 0.01 && p[k].y < 0.01) d = Math.max(d, hz(a[k], p[k])); return d; });
    rec.push({ t, x: b.pos.x, z: b.pos.z, sp: Math.hypot(b.vel.x, b.vel.z), yaw: b.yaw, slide, drag, air: !b.onGround, inp }); prev = P; }
  return rec;
}
const out = {}, r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const slideOf = (R, a, b) => { const S = R.slice(a, b); const tot = S.reduce((s, r) => s + r.slide[0] + r.slide[1], 0), dist = S.length > 1 ? Math.hypot(S[S.length - 1].x - S[0].x, S[S.length - 1].z - S[0].z) : 0; return { 미끄럼_cm: r2(tot * 100), 간_거리_m: r2(dist), 미터당_cm: dist > 0.2 ? r2(tot * 100 / dist) : null, 한걸음_최대_mm: r2(Math.max(0, ...S.flatMap(r => r.slide)) * 1000), 끌림_cm: r2(S.reduce((s, r) => s + r.drag[0] + r.drag[1], 0) * 100) }; };
// 직진: 3초 누르고 2초 뗌
for (const [nm, inp, top] of [['걷기', { mx: 1, mz: 0 }, LC.WALK], ['달리기', { mx: 1, mz: 0, run: true }, PHY.RUN]]) {
  const R = run(nm, [[360, inp], [240, {}]]), i95 = R.findIndex(r => r.sp >= 0.95 * top), rel = 360, iStop = R.findIndex((r, i) => i >= rel && r.sp < 0.02);
  out[nm] = { 빠르기_목표: top, 빠르기_최대: r2(Math.max(...R.map(r => r.sp))), 출발_95퍼_초: i95 < 0 ? null : r2(R[i95].t), 출발_1초_거리_m: r2(R[119].x - 0), 멈춤_초: iStop < 0 ? null : r2(R[iStop].t - R[rel - 1].t), 멈춤_거리_m: iStop < 0 ? null : r2(R[iStop].x - R[rel - 1].x),
    출발_발: slideOf(R, 0, i95 < 0 ? 120 : i95 + 1), 고른_발: slideOf(R, Math.max(i95, 120), rel), 멈춤_발: slideOf(R, rel, iStop < 0 ? R.length : Math.min(R.length, iStop + 60)), 뜬_걸음: R.filter(r => r.air).length };
}
// 돌기: 서서 / 걷다가 — 90° · 180°. 도는 시간 = 몸의 방향(b.yaw)이 새 방향 5° 안에 처음 든 때
for (const [nm, pre, dirX, dirZ, run2] of [['서서_90', 0, 0, 1], ['서서_180', 0, -1, 0], ['걷다_90', 240, 0, 1], ['걷다_180', 240, -1, 0], ['달리다_90', 240, 0, 1, true]]) {
  const want = Math.atan2(dirX, dirZ), R = run(nm, [[pre, { mx: 1, mz: 0, run: run2 }], [240, { mx: dirX, mz: dirZ, run: run2 }], [120, {}]]), s = pre, i5 = R.findIndex((r, i) => i >= s && Math.abs(wrap(r.yaw - want)) < 5 * Math.PI / 180);
  const yawRate = Math.max(0, ...R.slice(s + 1, s + 60).map((r, i) => Math.abs(wrap(r.yaw - R[s + i].yaw)) / DT));
  out[nm] = { 도는_초: i5 < 0 ? null : r2(R[i5].t - (s ? R[s - 1].t : 0)), 도는_동안_간_거리_m: i5 < 0 ? null : r2(Math.hypot(R[i5].x - R[Math.max(0, s - 1)].x, R[i5].z - R[Math.max(0, s - 1)].z)), 최대_돌기_도초: Math.round(deg(yawRate)), 도는_발: slideOf(R, s, i5 < 0 ? s + 60 : i5 + 30) };
}
// 벽에 비스듬히 걸어 미끄러짐: 몸이 벽이 아니라 미끄러져 가는 쪽을 보는가(막힌 때의 규칙 — OLDFACEVEL 전의 뜻 유지)
{ const wall = { kind: 'wall', min: V(0.6, 0, -50), max: V(1.0, 3, 50) }; world.boxes.push(wall);
  const R = run('벽_비스듬히', [[360, { mx: Math.SQRT1_2, mz: Math.SQRT1_2 }]]), L = R.slice(-120), mv = L.map(r => Math.abs(wrap(r.yaw - Math.atan2(0, 1)))), last = R[R.length - 1];
  out['벽_비스듬히'] = { 끝_x: r2(last.x), 끝_빠르기: r2(last.sp), 몸과_미끄러지는_쪽_차이_도_최대: Math.round(deg(Math.max(...mv))) }; world.boxes.splice(world.boxes.indexOf(wall), 1); }
const P0 = prov(); const cfgLine = `[설정] 동작 ${sim.useClip ? 'clip' : 'proc'} · 자료 ${cf.replace(/.*proto3d\//, '')} · 걷기 ${LC.WALK} · 스위치 ${JSON.stringify(P0.스위치 || {})}`;
console.log(cfgLine);
for (const [k, v] of Object.entries(out)) console.log(k.padEnd(8), JSON.stringify(v));
console.log('RESULT', JSON.stringify({ 설정: cfgLine, 결과: out }));
