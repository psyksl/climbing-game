// p3d-0.23.9 바위 관통 검사(사용자 "벽을 관통해" — 협곡 R5 플레이): 걸음마다 그려진 뼈가 면 지형(world.terrain) 바위 안에 얼마나 들었는지 센다.
//   뼈 = 골반·허리·가슴·목·머리(몸통 공) · 팔꿈치·무릎·발목(작은 공). 손·발끝은 바위에 닿는 자리라 재지 않는다.
//   깊이 = 공이 면을 넘은 양(바위 안이면 면까지 거리 + 반지름 · 밖이면 반지름 − 면까지 거리). src를 고치지 않는다 — 시험이 sim.step을 감싸서 걸음마다 부른다.
// 사용: attachPen(sim, rig, world.terrain, { mode }) · PEN=1 = 끝에 표 · PEN=2 = 넘은 걸음마다 한 줄 · PENMIN=m(기본 0.03 — 이보다 깊게 든 것만 셈) · PENDEEP=m(상태마다 처음 그보다 깊게 든 걸음의 자리·최근 기록을 한 줄 · PENDUMP=1이면 다리 뼈 자리와 발·손 자리도)
import { pathToFileURL, fileURLToPath } from 'url'; import path from 'path';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const THREE = await import('three'); const { terrSolid } = await import(pathToFileURL(path.join(HERE, '../src/terrain.js')).href);
export const PEN_BONES = [['hips', 0.12], ['spine', 0.12], ['chest', 0.12], ['neck', 0.06], ['head', 0.10], ['foreArm.L', 0.045], ['foreArm.R', 0.045], ['leg.L', 0.055], ['leg.R', 0.055], ['foot.L', 0.045], ['foot.R', 0.045]];
const NM = { hips: '골반', spine: '허리', chest: '가슴', neck: '목', head: '머리', 'foreArm.L': '왼팔꿈치', 'foreArm.R': '오른팔꿈치', 'leg.L': '왼무릎', 'leg.R': '오른무릎', 'foot.L': '왼발목', 'foot.R': '오른발목' };
export const penDepth = (T, p, r) => { const s = terrSolid(T, p, r); return s ? (s.inside ? s.d + r : r - s.d) : 0; };
const R = { by: {} }; let reported = false;
export function attachPen(sim, rig, T, o = {}) {
  const DEEP = +(process.env.PENDEEP || 0), MIN = +(process.env.PENMIN || 0.03), VERB = process.env.PEN === '2', mode = o.mode || (() => (sim.climb.on ? 'wall' : 'ground')), v = new THREE.Vector3();
  const check = () => { rig.root.updateMatrixWorld(true); const m = mode(); const r = (R.by[m] ||= { ticks: 0, over: 0, bone: {}, max: 0, at: '' }); r.ticks++; const line = [];
    for (const [b, rad] of PEN_BONES) { rig.bones[b].getWorldPosition(v); const d = penDepth(T, v, rad); if (d <= MIN) continue; r.bone[NM[b]] = (r.bone[NM[b]] || 0) + 1; line.push(`${NM[b]} ${(d * 100).toFixed(0)}cm`);
      if (d > r.max) { r.max = d; r.at = `${NM[b]} ${(d * 100).toFixed(1)}cm @${(sim.tick / 120).toFixed(2)}s (${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)})`; } }
    if (DEEP && !r.deepShown && line.length && r.max > DEEP) { r.deepShown = true; const b = sim.body.pos; console.log(`  [깊이 ${DEEP}m 넘음] ${m} ${r.at} · 몸 ${b.x.toFixed(2)},${b.y.toFixed(2)},${b.z.toFixed(2)} · 땅 ${sim.body.onGround} · 최근: ${(sim.climb.log || []).slice(-6).map(e => `${e.type} ${e.why || ''}`).join(' | ')}`);
      if (process.env.PENDUMP) { const w = n => rig.bones[n].getWorldPosition(new THREE.Vector3()), f = q => `${q.x.toFixed(2)},${q.y.toFixed(2)},${q.z.toFixed(2)}`, A = sim.climb.act;
        console.log(`     뼈: ${['hips', 'upLeg.L', 'leg.L', 'foot.L', 'toe.L', 'upLeg.R', 'leg.R', 'foot.R', 'toe.R', 'hand.L', 'hand.R'].map(n => `${n} ${f(w(n))} (${(penDepth(T, w(n), 0) * 100).toFixed(0)})`).join(' · ')}`);
        if (A && A.fb) console.log(`     발 자리 ${A.fb.map(q => q ? f(q) : '-').join(' / ')} · 손 ${A.hw.map(q => q ? f(q) : '-').join(' / ')} · 벽 n ${A.n ? f(A.n) : '-'}`); } }
    if (line.length) { r.over++; if (VERB) console.log(`  [관통] ${(sim.tick / 120).toFixed(3)} ${m} · ${line.join(' · ')}`); } };
  const step = sim.step.bind(sim); sim.step = inp => { const x = step(inp); check(); return x; };
  if (!reported) { reported = true; process.on('exit', () => { if (process.env.PEN) penReport(); }); }
  return R; }
export function penReport() { console.log(`\n바위 관통 검사(뼈 공이 면을 ${(+(process.env.PENMIN || 0.03) * 100).toFixed(0)}cm 넘게 넘은 걸음)`);
  let all = 0, over = 0; for (const [m, r] of Object.entries(R.by).sort((a, b) => b[1].ticks - a[1].ticks)) { all += r.ticks; over += r.over;
    console.log(`  ${m.padEnd(12)} 걸음 ${String(r.ticks).padStart(7)} · 든 걸음 ${String(r.over).padStart(6)} (${(100 * r.over / Math.max(1, r.ticks)).toFixed(1)}%) · 가장 깊음 ${r.at || '-'}${r.over ? '\n      ' + Object.entries(r.bone).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · ') : ''}`); }
  console.log(`  합 ${all}걸음 중 ${over} (${(100 * over / Math.max(1, all)).toFixed(1)}%)`); return { all, over }; }
