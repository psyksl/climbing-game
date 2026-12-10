// p3d-0.22.7 맵 자료에 없는 얇은 세로 물체(기둥·밧줄)를 배관처럼 잡기 — 스크립트 입력(사람 손 아님).
//   맵마다 찾은 것(pole.js poles의 dyn)에서 몇 개: 앞 1m에 서서 → 눌러 붙음 → W 3초(오름) → S로 땅까지 내려옴.
// 사용: [MAPS=gym,quay,pump] [VERB=1] node test/pole_any.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
const THREE = await import('three'); const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeGym, groundWalk } = await imp('world.js'), { makeAlleyWorld } = await imp('alley.js'), { poles } = await imp('pole.js');
const UTA = path.join(HERE, '../assets_local/uta'); if (!fs.existsSync(path.join(UTA, 'acts_merged.json'))) { console.log('받은 동작 자료 없음'); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(path.join(UTA, 'acts_merged.json'), 'utf8')), CLIPS = JSON.parse(fs.readFileSync(path.join(UTA, 'clips_uta.json'), 'utf8'));
const OPT = { clipClimb: true, ccPick: true, topUta: true, topClip: true, posture: 'fb', powerJump: true, relJump: true, bodyKeys: true };
const rd = (d, f) => { const p = path.join(HERE, '../docs', d, f); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; };
const MAPS = { gym: () => makeGym(), quay: () => makeAlleyWorld({ map: rd('부두사무동_R7', 'alley-map.json'), coll: rd('부두사무동_R7', 'alley-collision.json'), trav: rd('부두사무동_R7', 'traversal.json') }, { gripAll: true }),
  pump: () => makeAlleyWorld({ map: rd('양수장_p3d-0.20.0', 'alley-map.json'), coll: rd('양수장_p3d-0.20.0', 'alley-collision.json'), trav: rd('양수장_p3d-0.20.0', 'traversal.json') }, { gripAll: true }) };
const V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => v.toFixed(2); let fails = 0, tried = 0;
for (const mk of (E.MAPS || 'gym,quay,pump').split(',')) { const world = MAPS[mk](), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS); let K = sim.climb; const seen = [];
  const mode = () => (K.act ? (K.act.kind === 'cc' ? (K.act.pole ? 'pole' : K.act.mode) : K.act.kind) : K.on ? 'wall' : 'ground');
  const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { const cmd = inp.cmd && i === 0 ? inp.cmd : []; sim.step({ mx: 0, mz: 0, cx: 0, cy: 0, ...inp, cmd }); for (const e of K.events) if (e.type === 'cc' || e.why) seen.push(`${(sim.tick / 120).toFixed(2)} ${e.why || e.type}`); } };
  for (const L of poles(world).filter(p => p.dyn).slice(0, +(E.N || 3))) {
    // 앞 1m(몸이 설 자리): 네 방향 가운데 땅이 기둥 아래 끝 근처이고 0.1~1.7m가 비어 있는 곳
    const free = p => !world.boxes.some(b => b.kind !== 'floor' && p.x > b.min.x - 0.2 && p.x < b.max.x + 0.2 && p.y > b.min.y && p.y < b.max.y && p.z > b.min.z - 0.2 && p.z < b.max.z + 0.2);
    let st = null; for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const x = L.axis.x + dx * 0.95, z = L.axis.z + dz * 0.95, g = groundWalk(world, x, z, L.bottom + 0.5, 0.6); if (g.y == null || L.bottom - g.y < -0.05 || L.bottom - g.y > 1.2) continue;
      if ([0.2, 0.8, 1.5].every(y => free(V(x, g.y + y, z)))) { st = { x, y: g.y, z, yaw: Math.atan2(-dx, -dz) }; break; } }
    tried++; if (!st) { console.log(`${mk} ${L.id}: 설 자리 없음(건너뜀)`); continue; }
    sim.reset({ pos: [st.x, st.y, st.z], yaw: st.yaw }); K = sim.climb; Object.assign(sim.opt, OPT); run(40); seen.length = 0;
    const q = [L.axis.x, Math.min(L.top - 0.2, st.y + 1.3), L.axis.z]; run(1, { look: q, cmd: [{ type: 'hand', i: 0, p: q, w: q, hold: true }] }); run(150);
    const on = mode() === 'pole', y0 = sim.body.pos.y; for (let i = 0; i < 360; i++) run(1, { cy: 1, mz: -1 }); run(60); const y1 = sim.body.pos.y, m1 = mode();
    // 꼭대기에서 옆 턱으로 건너갔으면(한쪽만 되면 W만으로 건넘) 내려오기는 보지 않음 · 양쪽이면 A·D를 기다림(그대로 내려옴)
    const top = seen.some(t => /꼭대기|건너/.test(t)), crossed = m1 !== 'pole' && m1 !== 'top' && seen.some(t => /건너 잡음/.test(t));
    let back = true; if (!crossed) { for (let i = 0; i < 900 && mode() !== 'ground'; i++) run(1, { cy: -1, mz: 1 }); run(60); back = mode() === 'ground'; }
    const ok = on && (y1 > y0 + 0.4 || top) && back; if (!ok) fails++;
    console.log(`${ok ? '통과' : '실패'}  ${mk} ${L.id} [${f2(L.bottom)}~${f2(L.top)} 굵기 ${(L.rad * 200).toFixed(0)}cm] · 붙음 ${on ? '예' : '아니오'} · W 3초 ${f2(y0)} → ${f2(y1)}m(${m1}) · ${crossed ? '꼭대기에서 옆 턱으로 건너감' : 'S로 땅 ' + (back ? '예' : '아니오')}${top && !crossed ? ' · 꼭대기 닿음' : ''}${E.VERB || !ok ? ' · ' + seen.slice(0, 6).join(' | ') : ''}`); } }
console.log(`결과 ${tried - fails}/${tried}`); process.exit(fails ? 1 : 0);
