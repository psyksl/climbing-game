// p3d-0.22.7 "닿는 거리인데 막힘" 재기 — 스크립트 입력(사람 손 아님).
//   클라이밍장 초록 코스를 몇 걸음 오른 같은 자세(같은 입력을 매번 다시 틀어 만든다)에서, 둘레의 모든 손 홀드를 하나씩 누르고(왼손·오른손 각각)
//   어깨에서의 거리별로 잡혔는지 · 거부 까닭을 센다. 팔 길이 안인데 거부된 것 = 고쳐야 할 것.
// 사용: [AT=4] [R=1.9] [VERB=1] node test/reach_sweep.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const THREE = await import('three'); const { buildCharacter, DIM } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeGym } = await imp('world.js'), { ccInfo } = await imp('clipclimb.js');
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json'))) { console.log('받은 동작 자료 없음'); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const world = makeGym(), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
const OPT = { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true };
const V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => v.toFixed(2), ARM = DIM.upperArm + DIM.foreArm;
let K = sim.climb; const seen = [];
const mode = () => (K.act ? (K.act.kind === 'cc' ? K.act.mode : K.act.kind) : K.on ? 'wall' : 'ground');
const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { const cmd = inp.cmd && i === 0 ? inp.cmd : [], x = { mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd }; sim.step(x); for (const e of K.events) if (e.type === 'cc' || e.why) seen.push(`[${e.type}] ${e.why || ''}`); } };
const settle = () => { let w = 0; while (mode() !== 'idle' && mode() !== 'ground' && w < 900) { run(1); w++; } run(6); };
const grabPt = b => { const c = b.min.clone().add(b.max).multiplyScalar(0.5), n = b.face || V(0, 0, 1); return [c.x + n.x * (b.max.x - b.min.x) / 2 * 0.8, b.max.y, c.z + n.z * (b.max.z - b.min.z) / 2 * 0.8]; };
const stepPt = b => { const c = b.min.clone().add(b.max).multiplyScalar(0.5), n = b.face || V(0, 0, 1); return [c.x + n.x * (b.max.x - b.min.x) / 2 * 0.3, b.max.y, c.z + n.z * (b.max.z - b.min.z) / 2 * 0.3]; };
const cmd = (type, i, p) => { const n0 = seen.length; run(1, { look: p, cmd: [{ type, i, p, hold: true }] }); run(type === 'hand' && mode() === 'ground' ? 200 : 1); settle(); const L = seen.slice(n0);
  return { ok: L.some(l => /옮김 끝|붙음|이미 잡고/.test(l)), why: (L.find(l => /못 옮김|닿지|없음|막|Space/.test(l)) || L.slice(-1)[0] || '').replace(/^\[\w+\] /, '') }; };
const C = world.courses.find(c => c.id === (E.COURSE || 'green')), AT = +(E.AT || 4);
const seq = (() => { const st = C.holds.filter(h => h.role === 'start').sort((a, b) => a.min.x - b.min.x), hs = C.holds.filter(h => h.role === 'hand').sort((a, b) => a.seq - b.seq).slice(0, AT), ft = C.footholds.slice().sort((a, b) => a.max.y - b.max.y), out = [['hand', 0, grabPt(st[0])], ['hand', 1, grabPt(st[st.length - 1])]];
  let fi = 0, k = 0; for (const h of hs) { const f = ft[fi]; if (f && f.max.y < h.max.y - 1.0) { out.push(['foot', k % 2, stepPt(f)]); fi++; } out.push(['hand', k % 2, grabPt(h)]); k++; } return out; })();
const setup = () => { sim.reset({ pos: C.startPos, yaw: C.startYaw }); K = sim.climb; Object.assign(sim.opt, OPT); run(30); for (const [t, i, p] of seq) cmd(t, i, p); seen.length = 0; };
setup(); const c0 = ccInfo(K); if (!c0) { console.log('준비 자세에 못 감', mode()); process.exit(1); }
const sh = ['L', 'R'].map(s => rig.bones[`upperArm.${s}`].getWorldPosition(V(0, 0, 0))), held = c0.hw.map(p => V(...p));
console.log(`준비: ${C.name} ${AT}걸음 · 손 ${c0.hw.map(p => p.map(f2).join(',')).join(' | ')} · 발 ${c0.fb.map(p => (p ? p.map(f2).join(',') : '뜸')).join(' | ')} · 팔 길이 ${f2(ARM)}m`);
const R = +(E.R || 1.9), cands = world.boxes.filter(b => b.kind === 'ledge').map(b => ({ b, p: V(...grabPt(b)) })).filter(c => held.every(h => h.distanceTo(c.p) > 0.12) && Math.min(...sh.map(s => s.distanceTo(c.p))) < R);
const rows = [];
for (const c of cands.filter(c => !E.ONLY || c.b.name === E.ONLY)) for (const i of (E.HAND ? [+E.HAND] : [0, 1])) { setup(); const d = sh[i].distanceTo(c.p), r = cmd('hand', i, c.p.toArray()); rows.push({ name: c.b.name, i, d, dy: c.p.y - sh[i].y, ok: r.ok, why: r.why }); if (E.VERB) console.log(`  ${r.ok ? '○' : '✗'} ${i ? '오른' : '왼'}손 ${c.b.name.padEnd(8)} 어깨에서 ${f2(d)} (위 ${f2(c.p.y - sh[i].y)}) ${r.ok ? '' : r.why}`); }
const band = [[0, ARM, '팔 길이 안'], [ARM, ARM + 0.4, '팔 + 0.4m'], [ARM + 0.4, ARM + 0.8, '팔 + 0.8m'], [ARM + 0.8, 9, '그보다 멂']];
for (const [a, b, nm] of band) { const R2 = rows.filter(r => r.d >= a && r.d < b), bad = R2.filter(r => !r.ok), why = {}; for (const r of bad) { const k = r.why.replace(/\(\d+cm\)|\d+cm/g, '').replace(/^(왼|오른)(손|발)\S* /, '').slice(0, 40); why[k] = (why[k] || 0) + 1; }
  console.log(`${nm.padEnd(8)} 잡음 ${R2.length - bad.length}/${R2.length}${bad.length ? ' · 거부: ' + Object.entries(why).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(' · ') : ''}`); }
