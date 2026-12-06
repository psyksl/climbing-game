// p3d-0.18.7 손발 고르기(ccPick)의 다리 모양을 걸음마다 센다 — 사용자 그림(2026-12-06: 테라스 모서리에서 매달린 다리가 벽돌 벽을 뚫음 · 꼬인 발 · 엇갈린 발).
//   플레이 기록(화면의 Enter 기록)을 node에서 다시 튼다(브라우저 재현이 아님 — 수학 함수의 끝자리가 달라 길이 갈릴 수 있다. 증상을 세는 데만 쓴다).
//   ① 다리 관통: 넓적다리·정강이 선분 위 6점(반지름 LEGR 5cm)이 지형 상자(바닥 제외)에 든 깊이 — 2cm 넘는 걸음 수 · 최대
//   ② 발 비틀림: 발끝 방향과 무릎이 향한 쪽(무릎 − 고관절–발목 선)을 정강이 축에 수직인 면에 놓고 잰 각(무릎이 3cm 안으로 거의 편 다리는 뺌) — 45°/60° 넘는 걸음 수 · 최대
//   ③ 엇갈린 발: 벽을 보고 섰을 때 왼발이 오른발보다 오른쪽(벽면의 가로 방향)으로 5cm 넘게 간 걸음 수(두 발 모두 디딘 때 / 하나라도 뜬 때)
// 사용: REC=기록.json [FROM=초 TO=초] [SW=OLD…,OLD…] [DBG=1 — 넘은 걸음마다 한 줄] node test/cc_legs.mjs   (받은 동작 자료 = assets_local/uta/acts_merged.json — 저장소 밖)
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href), E = process.env;
for (const s of (E.SW || '').split(',').filter(Boolean)) { const [k, v] = s.split('='); globalThis[k] = v === undefined ? true : +v; }
const THREE = await import('three'); const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld } = await imp('alley.js');
const DIR = path.join(HERE, '../docs/골목_p3d-0.17.38'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const ACTSF = path.resolve(E.ACTSF || path.join(HERE, '../assets_local/uta/acts_merged.json')); if (!fs.existsSync(ACTSF)) { console.log('받은 동작 자료 없음:', ACTSF); process.exit(0); }
const ACTS = JSON.parse(fs.readFileSync(ACTSF, 'utf8')), CLF = [path.join(HERE, '../assets_local/uta/clips_uta.json'), path.join(HERE, '../assets_local/clips.json')].find(f => fs.existsSync(f)), CLIPS = CLF ? JSON.parse(fs.readFileSync(CLF, 'utf8')) : null;
const R = JSON.parse(fs.readFileSync(E.REC, 'utf8')), G = R.segs[E.SEG !== undefined ? +E.SEG : R.segs.length - 1];
const q = new URLSearchParams(R.search || ''), gripAll = q.get('alleygrip') === 'all' || q.get('cc') === '1' || !!(G.opt && G.opt.clipClimb);
const world = makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json') }, { gripAll }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS);
Object.assign(sim.opt, G.opt || {}); sim.reset(G.reset || { pos: [0, 0, 4], yaw: 0 }); if (sim.setMode) sim.setMode(G.mode || 'clip');
const inputs = []; for (const [n, js] of G.inputs) { const x = JSON.parse(js); for (let i = 0; i < n; i++) inputs.push(x); }
const optEv = new Map((G.optEv || []).map(e => [e.k, e.opt])), T0 = +(E.FROM || 0) * 120, T1 = E.TO !== undefined ? +E.TO * 120 : inputs.length;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), B = rig.bones, wp = n => B[n].getWorldPosition(V()), D = 180 / Math.PI, K = sim.climb, LEGR = +(E.LEGR || 0.05);
const boxDepth = (p, r, b) => { const dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x), dy = Math.max(b.min.y - p.y, 0, p.y - b.max.y), dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z), d = Math.hypot(dx, dy, dz); if (d > 0) return r - d; return r + Math.min(p.x - b.min.x, b.max.x - p.x, p.y - b.min.y, b.max.y - p.y, p.z - b.min.z, b.max.z - p.z); };
const near = p => world.boxes.filter(b => b.kind !== 'floor' && p.x > b.min.x - 1 && p.x < b.max.x + 1 && p.y > b.min.y - 1 && p.y < b.max.y + 1 && p.z > b.min.z - 1 && p.z < b.max.z + 1);
const S = { n: 0, pen: { n: 0, d: 0, at: '' }, tw45: 0, tw60: 0, tw: { d: 0, at: '' }, crossF: 0, crossA: 0, cross: { d: 0, at: '' }, by: {} };
const mode = () => K.act ? (K.act.kind === 'cc' ? (K.act.hop ? 'hop' : K.act.mode) : K.act.kind) : K.on ? 'wall' : 'ground';
const tick = k => { const A = K.act; if (!A || A.kind !== 'cc' || !A.pick) return; S.n++; const t = (k / 120).toFixed(2);
  for (const s of ['L', 'R']) { const hj = wp(`upLeg.${s}`), kn = wp(`leg.${s}`), an = wp(`foot.${s}`), bs = near(kn); let m = 0, at = '';
    for (const [a, b2, nm] of [[hj, kn, '넓적다리'], [kn, an, '정강이']]) for (let i = 1; i <= 6; i++) { const p = a.clone().lerp(b2, i / 6); for (const b of bs) { const d = boxDepth(p, LEGR, b); if (d > m) { m = d; at = `${nm}·${b.name}`; } } }
    if (m > 0.02) { S.pen.n++; const kk = `${s}·${at}·${mode()}`; S.by[kk] = (S.by[kk] || 0) + 1; if (E.DBG) console.log(`  ${t} 관통 ${s} ${(m * 100).toFixed(1)}cm ${at} · ${mode()}`); }
    if (m > S.pen.d) S.pen = { ...S.pen, d: m, at: `${s}·${at}·${mode()}·${t}` };
    const ax = an.clone().sub(kn).normalize(), lq = B[`leg.${s}`].getWorldQuaternion(new THREE.Quaternion()), fq = B[`foot.${s}`].getWorldQuaternion(new THREE.Quaternion());
    const ha = an.clone().sub(hj), lt = Math.max(0, Math.min(1, kn.clone().sub(hj).dot(ha) / ha.lengthSq())), kf = kn.clone().sub(hj.clone().addScaledVector(ha, lt)); // 무릎이 향한 쪽 = 무릎 − 고관절–발목 선의 가장 가까운 점
    if (kf.length() < 0.03) continue; // 거의 편 다리는 무릎 쪽이 정해지지 않음 — 세지 않는다
    const pr = v => v.addScaledVector(ax, -v.dot(ax)).normalize(), lf = pr(kf.clone()), ff = pr(wp(`toe.${s}`).sub(an)), tw = Math.acos(Math.max(-1, Math.min(1, lf.dot(ff)))) * D;
    const held = !!A.fb[s === 'L' ? 0 : 1]; if (tw > 45) S.tw45++; if (tw > 60) { S.tw60++; if (E.DBG) console.log(`  ${t} 발 비틀림 ${s} ${tw.toFixed(0)}° ${held ? '디딤' : '뜸'} · ${mode()}`); }
    if (tw > S.tw.d) S.tw = { d: tw, at: `${s}·${held ? '디딤' : '뜸'}·${mode()}·${t}` }; }
  const r = V(0, 1, 0).cross(A.n).normalize(), dx = wp('foot.L').sub(wp('foot.R')).dot(r); // r = 벽을 볼 때 오른쪽 → 왼발이 오른쪽(dx > 0)이면 엇갈림
  if (dx > 0.05) { const both = A.fb[0] && A.fb[1]; if (both) S.crossF++; else S.crossA++; if (dx > S.cross.d) S.cross = { d: dx, at: `${both ? '두 발 디딤' : '뜬 발 있음'}·${mode()}·${t}` }; } };
// PEEK=초,초: 그 걸음의 다리 값(고관절·무릎·발목·발끝 · 무릎 쪽 · 발끝 쪽 · 디딘 자리·벽 법선 A.n)
const peek = k => { const A = K.act; if (!A || A.kind !== 'cc') return console.log(`  PEEK ${(k / 120).toFixed(2)} ${mode()}`); const f = v => v.toArray().map(x => x.toFixed(2)).join(',');
  console.log(`  PEEK ${(k / 120).toFixed(2)} ${mode()} ${A.name || ''} n ${f(A.n)} yaw ${(A.yaw * D).toFixed(0)}° 골반 ${f(wp('hips'))}`);
  for (const s of ['L', 'R']) { const e = s === 'L' ? 0 : 1, hj = wp(`upLeg.${s}`), kn = wp(`leg.${s}`), an = wp(`foot.${s}`), to = wp(`toe.${s}`); console.log(`    ${s} 고관절 ${f(hj)} 무릎 ${f(kn)} 발목 ${f(an)} 발끝 ${f(to)} 디딤 ${A.fb[e] ? f(A.fb[e]) : '-'} 발끝 쪽 ${f(to.clone().sub(an).normalize())}`); } };
for (let k = 0; k < Math.min(inputs.length, T1); k++) { if (optEv.has(k)) Object.assign(sim.opt, optEv.get(k)); sim.step(inputs[k]); if (E.EV) for (const e of K.events) if (e.type === 'cc' || e.type === 'exit' || e.type === 'reject') console.log(`  ${(k / 120).toFixed(2)} [${e.type}] ${e.why || ''}`); if (k >= T0) tick(k); if (E.PEEK && (E.PEEK.split(',').map(Number)).some(t => Math.round(t * 120) === k)) peek(k); }
console.log(`[cc_legs] 기록 ${path.basename(E.REC)} (${R.version}) · node 재생 · 구간 ${(T0 / 120).toFixed(1)}~${(Math.min(inputs.length, T1) / 120).toFixed(1)}초 · 손발 고르기 걸음 ${S.n} · 스위치 ${E.SW || '-'}`);
console.log(`  ① 다리 관통 2cm 넘음 ${S.pen.n}걸음(다리 둘 합) · 최대 ${(S.pen.d * 100).toFixed(1)}cm ${S.pen.at}`);
for (const [k2, v] of Object.entries(S.by).sort((a, b) => b[1] - a[1]).slice(0, 6)) console.log(`     ${k2} ${v}`);
console.log(`  ② 발 비틀림 45° 넘음 ${S.tw45} · 60° 넘음 ${S.tw60}걸음 · 최대 ${S.tw.d.toFixed(0)}° ${S.tw.at}`);
console.log(`  ③ 엇갈린 발(5cm 넘게) 두 발 디딤 ${S.crossF} · 뜬 발 있음 ${S.crossA}걸음 · 최대 ${(S.cross.d * 100).toFixed(0)}cm ${S.cross.at}`);
console.log(`  끝: ${mode()} · 몸 ${[sim.body.pos.x, sim.body.pos.y, sim.body.pos.z].map(v => v.toFixed(2)).join(',')}`);
