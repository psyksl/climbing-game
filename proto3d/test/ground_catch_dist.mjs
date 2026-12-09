// 땅에서 벽 앞 제자리 점프로 턱 잡기 — 벽에서 떨어진 거리별(p3d-0.19.2 사용자 "딱 붙지 않아도 높이가 비슷하면 조금 떨어져서도 잡게"). 스크립트 입력(사람 손 아님).
//   잡을 곳 높이 [LO, HI](기본 2.2~2.6m) 앞에 거리 D(0.45 ~ 1.05m)로 서서 Space를 게이지 꼭대기까지 누르고 떼고, 뜬 지 3걸음 뒤 그 턱을 클릭. 잡았나 · 못 잡은 까닭(가장 덜 모자란 cm) · 잡은 뒤 골반이 한 걸음에 옮겨 간 최대(cm — 몸이 매달린 자리로 튀지 않나).
// 사용: [FAR=0(옛 규칙과 견주기 — 이 시험 안에서만 K5.CATCH_FAR를 바꿈)] [N=자리 수(기본 6)] node test/ground_catch_dist.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const THREE = await import('three'); const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld } = await imp('alley.js'), { K5 } = await imp('clipclimb.js'), { gripEdges, resolveGrip } = await imp('climb.js'), { PHY } = await imp('controller.js');
const E = process.env, DIR = path.join(HERE, '../docs/골목_p3d-0.17.38'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const ACTSF = path.join(HERE, '../assets_local/uta/acts_merged.json'); if (!fs.existsSync(ACTSF)) { console.log('받은 동작 자료 없음:', ACTSF); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(ACTSF, 'utf8')), CLF = [path.join(HERE, '../assets_local/uta/clips_uta.json'), path.join(HERE, '../assets_local/clips.json')].find(f => fs.existsSync(f)), CLIPS = CLF ? JSON.parse(fs.readFileSync(CLF, 'utf8')) : null;
if (E.FAR !== undefined) K5.CATCH_FAR = +E.FAR;
const world = makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json') }, { gripAll: true }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
const OPT = { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true };
const V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => v.toFixed(2), LO = +(E.LO || 2.2), HI = +(E.HI || 2.6), DS = [0.45, 0.6, 0.75, 0.9, 1.05];
const free = p => !world.boxes.some(b => b.kind !== 'floor' && p.x > b.min.x && p.x < b.max.x && p.y > b.min.y && p.y < b.max.y && p.z > b.min.z && p.z < b.max.z);
// 잡을 곳: 앞 1.2m까지 몸이 설 자리가 비어 있는 모서리 점 — 모서리마다 하나
const SP = []; for (const e of gripEdges(world)) { if (Math.abs(e.n.y) > 0.2) continue; const ab = e.b.clone().sub(e.a), L = ab.length(), n = e.n.clone().setY(0).normalize();
  for (let s = 0.15; s < L - 0.15; s += 0.1) { const p = e.a.clone().addScaledVector(ab, s / L); if (p.y < LO || p.y > HI || !resolveGrip(world, p)) continue;
    if (!DS.concat([1.2]).every(d => [0.1, 0.5, 0.9, 1.3, 1.7].every(y => free(p.clone().addScaledVector(n, d).setY(y))))) continue; SP.push({ p, n }); break; } }
const pick = SP.slice(0, +(E.N || 6)), HOLD = Math.round((PHY.PJ_SPLIT + PHY.PJ_PERIOD / 2) * 120);
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) sim.step({ mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd: inp.cmd && i === 0 ? inp.cmd : [] }); };
const tab = DS.map(() => 0); let lines = [], hopMax = 0;
for (const sp of pick) { const row = [];
  for (const [j, d] of DS.entries()) { const st = sp.p.clone().addScaledVector(sp.n, d).setY(0); sim.reset({ pos: [st.x, 0, st.z], yaw: Math.atan2(sp.n.x, sp.n.z) + Math.PI }); Object.assign(sim.opt, OPT); run(30); const K = sim.climb, L0 = K.log.length;
    run(HOLD, { jump: true }); run(1, { jump: false }); let up = -1, caught = false, top = 0;
    for (let i = 0; i < 160 && !caught; i++) { if (up < 0 && !sim.body.onGround) up = i; run(1, up >= 0 && i === up + 3 ? { cmd: [{ type: 'hand', i: 0, p: sp.p.toArray(), hold: true }] } : {}); top = Math.max(top, sim.body.pos.y); caught = !!(K.act && K.act.kind === 'cc' && K.act.hw && K.act.hw[0]); }
    const why = K.log.slice(L0).map(e => e.why || '').filter(w => /잡지 못함|종료|잡음/.test(w)).pop() || '';
    let jmp = 0; if (caught) { let h0 = rig.bones.hips.getWorldPosition(V(0, 0, 0)); for (let i = 0; i < 60; i++) { run(1); const h = rig.bones.hips.getWorldPosition(V(0, 0, 0)); jmp = Math.max(jmp, h.distanceTo(h0)); h0 = h; } hopMax = Math.max(hopMax, jmp); }
    if (caught) tab[j]++; row.push(caught ? `O(${(jmp * 100).toFixed(1)})` : `x(${why.replace(/^왼손 /, '')})`); }
  lines.push(`턱 ${sp.p.toArray().map(f2).join(',')} 높이 ${f2(sp.p.y)} · ` + DS.map((d, j) => `${d}m ${row[j]}`).join(' · ')); }
lines.forEach(l => console.log(l));
console.log(`잡음(자리 ${pick.length}곳 중) · ` + DS.map((d, j) => `${d}m ${tab[j]}`).join(' · ') + ` · 잡은 뒤 0.5초 골반 한 걸음 최대 ${(hopMax * 100).toFixed(1)}cm(O 옆 괄호 = 그 자리의 값) · CATCH_FAR ${K5.CATCH_FAR} · 스크립트 입력(사람 손 아님)`);
