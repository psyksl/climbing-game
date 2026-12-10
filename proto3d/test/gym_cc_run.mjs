// p3d-0.22.7 클라이밍장(world gym)을 동작 중심 등반(손발 고르기)으로 오르기 — 스크립트 입력(사람 손 아님).
//   코스 시작 자리에 서서 → 시작 홀드 클릭(땅에서 붙기) → 아래 손을 그 위 손 홀드로 옮기기를 되풀이(발은 손보다 1.0~1.4m 아래 코스 발판으로) → 완등 홀드 두 손 → W.
//   한 걸음이 안 되면 까닭과 함께 멈춘다. 몸 키로 고치지 않는다(사람이 대충 눌러도 되는가를 본다).
// 사용: [COURSE=green,yellow,...|all] [VERB=1] node test/gym_cc_run.mjs   (받은 동작 = assets_local/uta/ — 저장소 밖)
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const THREE = await import('three'); const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeGym } = await imp('world.js'), { ccInfo } = await imp('clipclimb.js'), { makeCourseState, courseStep, courseView } = await imp('course.js');
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json'))) { console.log('받은 동작 자료 없음'); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const world = makeGym(), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
const OPT = { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true };
const V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => v.toFixed(2);
let K = sim.climb; const seen = []; let G = makeCourseState(world.courses);
const mode = () => (K.act ? (K.act.kind === 'cc' ? K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground');
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { const cmd = inp.cmd && i === 0 ? inp.cmd : [], x = { mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd }; sim.step(x); { const b = sim.body; courseStep(G, { tick: sim.tick, on: K.on, onGround: !!b.onGround, pos: [b.pos.x, b.pos.y, b.pos.z], hands: K.hands.map(h => ({ st: h.st, box: h.st === 'hold' && h.edge ? h.edge.box : null })) }, 1 / 120); }
  for (const e of K.events) if (e.type === 'cc' || e.type === 'mantle' || e.type === 'exit' || e.why) seen.push(`${(sim.tick / 120).toFixed(2)} [${e.type}] ${e.why || ''}${e.clip ? ' · ' + e.clip : ''}`); } };
const settle = () => { let w = 0; while (mode() !== 'idle' && mode() !== 'ground' && w < 900) { run(1); w++; } run(6); };
// 홀드 윗면 앞 모서리 가운데(면 법선 쪽)
const grabPt = b => { const c = b.min.clone().add(b.max).multiplyScalar(0.5), n = b.face || V(0, 0, 1); const hx = (b.max.x - b.min.x) / 2, hz = (b.max.z - b.min.z) / 2; return [c.x + n.x * hx * 0.8, b.max.y, c.z + n.z * hz * 0.8]; };
const stepPt = b => { const c = b.min.clone().add(b.max).multiplyScalar(0.5), n = b.face || V(0, 0, 1); const hx = (b.max.x - b.min.x) / 2, hz = (b.max.z - b.min.z) / 2; return [c.x + n.x * hx * 0.3, b.max.y, c.z + n.z * hz * 0.3]; };
const cmd = (type, i, p) => { const n0 = seen.length; run(1, { look: p, cmd: [{ type, i, p, hold: true }] }); run(type === 'hand' && mode() === 'ground' ? 200 : 1); settle(); const L = seen.slice(n0); if (E.VERB) for (const l of L) console.log('     ' + l);
  return { ok: L.some(l => /옮김 끝|붙음|이미 잡고 있음|이미 디디고 있음/.test(l)) || (type === 'hand' && K.act && K.act.kind === 'cc' && L.length && !L.some(l => /못 옮김|닿지|없음|막/.test(l))), why: (L.find(l => /못 옮김|닿지|없음|막|Space/.test(l)) || '').replace(/^\S+ /, '') }; };
const handY = () => { const c = ccInfo(K); return c ? c.hw.map(p => (p ? p[1] : -1)) : [-1, -1]; };
const COURSES = (E.COURSE || 'green,yellow,purple,blue,mint,lime,orange').split(','), out = [];
for (const C of world.courses) {
  if (!COURSES.includes('all') && !COURSES.includes(C.id)) continue;
  sim.reset({ pos: C.startPos, yaw: C.startYaw }); K = sim.climb; Object.assign(sim.opt, OPT); G = makeCourseState(world.courses); run(30); seen.length = 0;
  const hands = C.holds.filter(h => h.role !== 'start' && h.role !== 'top').sort((a, b) => a.seq - b.seq), starts = C.holds.filter(h => h.role === 'start'), top = C.holds.find(h => h.role === 'top'), feet = C.footholds;
  let stuck = null, nMove = 0, nFix = 0;
  const step = (type, i, b, name) => { const r = cmd(type, i, type === 'hand' ? grabPt(b) : stepPt(b)); nMove++; if (E.VERB) console.log(`  ${r.ok ? '○' : '✗'} ${name} · ${mode()} · ${r.why}`); return r; };
  // 1) 시작: 왼손 = 왼쪽 시작 홀드, 오른손 = 오른쪽(하나면 둘 다 같은 홀드)
  const sL = starts.length > 1 ? starts.slice().sort((a, b) => (a.min.x + a.min.z) - (b.min.x + b.min.z))[0] : starts[0], sR = starts.length > 1 ? starts.find(s => s !== sL) : starts[0];
  let r = step('hand', 0, sL, '왼손 시작'); if (!r.ok || !K.act) stuck = `왼손 시작: ${r.why}`;
  if (!stuck) { r = step('hand', 1, sR, '오른손 시작'); if (!r.ok) stuck = `오른손 시작: ${r.why}`; }
  // 2) 손을 하나씩 위로 — 낮은 손을 다음 홀드로. 그 전에 발을 손 아래 1.0~1.5m 발판으로(있으면)
  const usedF = new Set(); let fi = 0;
  const feetUp = () => { const hy = Math.min(...handY()); for (const i of [fi, 1 - fi]) { const cand = feet.filter(f => !usedF.has(f) && f.max.y < hy - 0.9 && f.max.y > hy - 1.6).sort((a, b) => b.max.y - a.max.y); const f = cand.find(c => { const ux = (c.min.x + c.max.x) / 2 + (c.min.z + c.max.z) / 2; return true; }); if (!f) continue;
      const rr = step('foot', i, f, `${i ? '오른' : '왼'}발 ${f.name}`); if (rr.ok) { usedF.add(f); fi = 1 - i; } else nFix++; } };
  for (const h of hands) { if (stuck) break; if (mode() === 'ground') { stuck = `${h.name} 전에 땅`; break; } feetUp(); const c0 = ccInfo(K), tp = V(...grabPt(h)), dd = c0 ? c0.hw.map(p => (p ? V(...p).distanceTo(tp) : 9)) : [0, 0], i = dd[0] >= dd[1] ? 0 : 1; r = step('hand', i, h, `${i ? '오른' : '왼'}손 ${h.name}`);
    if (!r.ok) { const j = 1 - i; const r2 = step('hand', j, h, `${j ? '오른' : '왼'}손 ${h.name}(다른 손)`); if (!r2.ok) stuck = `${h.name}: ${r.why} / ${r2.why}`; } }
  if (!stuck && top) { feetUp(); const hy = handY(), i = hy[0] <= hy[1] ? 0 : 1; r = step('hand', i, top, '완등 한 손'); if (!r.ok) stuck = `완등 한 손: ${r.why}`; else { r = step('hand', 1 - i, top, '완등 두 손'); if (!r.ok) stuck = `완등 두 손: ${r.why}`; } }
  run(90); const v = courseView(G), gdone = !!(v.try && v.try.done && v.course === C); const c = ccInfo(K), topBoth = !!(c && top && c.hw.every(p => p && p[1] > top.min.y - 0.05 && p[1] < top.max.y + 0.15));
  const line = `${C.name.padEnd(3)} ${topBoth ? '완등' : '못 함'}(코스 판정 ${gdone ? '완등' : '아님'}${v.try && !v.try.clean ? ' · ' + v.try.cleanWhy : ''}) · 옮김 ${nMove} · 발 안 됨 ${nFix} · ${mode()} · 손 높이 ${handY().map(f2).join('/')} · ${(sim.tick / 120).toFixed(1)}초${stuck ? ` · 멈춤: ${stuck}` : ''}`;
  console.log(line); out.push(topBoth);
}
console.log(`완등 ${out.filter(Boolean).length}/${out.length}`);
