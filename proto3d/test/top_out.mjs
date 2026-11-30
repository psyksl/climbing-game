// 꼭대기(p3d-0.17.0): 윗모서리에 매달려 있기 + 윗면으로 올라서기. **스크립트 입력이다(사람 손 아님)** — 명령을 계산에 바로 넣는다.
// 장면(SCN):
//   press  = 누르기 대(윗면 1.55m)를 바닥에 서서 두 손으로 잡고 W
//   wall   = 볼더링 벽 꼭대기(4.5m): 시험 발판 위에 서서 윗모서리를 두 손으로 잡은 뒤 발판을 치우고(매달림) HANG초 가만히 있다가 W
//   lead   = 리드 벽 꼭대기(12m), 같은 방식
//   vol    = 볼륨(깊이 24~28cm — 올라설 윗면이 아니다)의 윗모서리를 잡고 W: 올라서기가 나서지 않아야 한다
// 사용: [MODE=clip] [SCN=press|wall|lead|vol] [X=옆 자리(m, 벽의 세계 x)] [GAP=두 손 사이 0.40] [W=누르는 초 6] [HANG=1.5] [REL=t1,t2(그 사이 W를 뗀다)] [OPT=json] [SW=스위치,…] [TR=0.1(초 간격 줄)] [EV=1] node test/top_out.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter } = await imp('rig.js'), { makeGym } = await imp('world.js'), { makeSim } = await imp('sim.js'), THREE = await import('three');
const E = process.env; for (const k of (E.SW || '').split(',').filter(Boolean)) { const [a, v] = k.split('='); globalThis[a] = v === undefined ? 1 : +v; }
const CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter();
const f2 = v => (v === null || v === undefined ? '-' : v.toFixed(2));
export function runTop(o = {}) {
  const scn = o.scn || 'press', world = makeGym(), box = nm => world.boxes.find(b => b.name === nm), GAP = o.gap ?? 0.40;
  let T, x0, plat = 0, start, yaw = Math.PI, REC = null;
  if (scn === 'press') { T = box('누르기 대'); x0 = o.x ?? 1.5; start = [x0, 0, T.max.z + 0.42]; }
  else if (scn === 'wall') { T = box('볼더링 벽'); x0 = o.x ?? -6.6; plat = T.max.y - 1.75; start = [x0, plat, T.max.z + 0.42]; }
  else if (scn === 'lead') { T = box('리드 벽'); x0 = o.x ?? 6.0; plat = T.max.y - 1.75; start = [x0, plat, T.max.z + 0.42]; }
  else if (scn === 'vol') { T = world.boxes.find(b => b.volume && b.max.y < 4.5 && b.min.x < -1.2); x0 = (T.min.x + T.max.x) / 2; plat = T.max.y - 1.75; start = [x0, plat, T.max.z + 0.42]; }
  else if (scn === 'route') { REC = JSON.parse(fs.readFileSync(o.rec, 'utf8')); const C = world.courses.find(c => c.id === REC.course), th = C.holds.find(h => h.role === 'top'), F = C.frame; T = world.boxes.filter(b => b.kind === 'wall' && !b.stair && b.max.y > th.max.y && Math.abs(b.max.z - (th.min.z + th.max.z) / 2) < 0.3 && b.min.x < th.min.x && b.max.x > th.max.x).sort((a, c) => a.max.y - c.max.y)[0]; if (!T || Math.abs(F.n[2]) < 0.9) throw new Error('이 코스의 벽 윗모서리를 찾지 못함(정면 벽의 코스만)'); x0 = o.x ?? (th.min.x + th.max.x) / 2; start = REC.startPos; yaw = REC.startYaw; }
  else throw new Error('SCN?');
  let PB = null; if (plat > 0) { PB = { name: '시험 발판', min: new THREE.Vector3(start[0] - 0.9, 0, T.max.z), max: new THREE.Vector3(start[0] + 0.9, plat, T.max.z + 1.6), kind: 'floor' }; world.boxes.push(PB); }
  const sim = makeSim(rig, world, CLIPS); sim.reset({ pos: start, yaw }); const K = sim.climb, b = sim.body, ev = [], tl = [], rec = [];
  Object.assign(sim.opt, { posture: 'fb', grabAssist: true, poseAssist: true, easy: true, autoBody: true, press: true, footAssist: false, wallRest: false, linkPose: true, planReach: true, autoGuard: true, ...(o.opt || {}) });
  let nlog = 0, t = 0, look = null; const lipY = T.max.y;
  const snap = () => { const Tn = K.T, held = K.hands.filter(h => h.st === 'hold'); return { t: +(t / 120).toFixed(2), y: b.pos.y, hip: K.on && Tn ? Tn.hip.y - lipY : b.pos.y + 0.93 - lipY, sh: K.on && Tn && held.length ? Math.min(...held.map(h => Tn.sh[h.i].y)) - lipY : null, dz: b.pos.z - T.max.z, dx: b.pos.x - x0, on: K.on, ground: !!b.onGround, yaw: (b.yaw - Math.PI) * 180 / Math.PI, hands: K.hands.map(h => (h.st === 'hold' ? 'H' + (h.cone ? 'c' : '') + f2(h.load || 0) : h.st[0])).join('/'), feet: K.feet.map(f => (f.st === 'plant' ? (f.box === T ? 'T' : f.box.kind === 'floor' ? 'f' : 'p') + f2(f.load || 0) : f.st[0])).join('/'), ph: K.mt ? K.mt.ph + (K.mt.best ? ` 발후보 ${K.mt.best.i ? '오른' : '왼'} 넘음 ${(K.mt.best.ex * 180 / Math.PI).toFixed(0)}° 옆 ${K.mt.best.ds} 안 ${K.mt.best.di}` : '') : '', why: (K.upWhy || '') + (o.dbg && K.on ? ` | ref−몸 옆 ${f2(K.ref.x - b.pos.x)} 위 ${f2(K.ref.y - b.pos.y)} 깊이 ${f2(K.ref.z - b.pos.z)} 팔 ${held.map(h => (Tn.sh[h.i].distanceTo(h.goal) / 0.547).toFixed(2)).join('/')} lagT ${K.mt ? f2(K.mt.lagT || 0) : '-'} 손안쪽 ${held.map(h => f2(h.mtIn ?? 0)).join('/')} 부딪힘 ${K.bumpDbg && K.tick - (K.bumpT || 0) < 240 ? K.bumpDbg.part + '↔' + K.bumpDbg.box : '-'} upLim ${K.upLimDbg !== undefined ? f2(K.upLimDbg) + K.upWhyDbg : ''} 발하중 ${K.feet.map(f => f2(f.load || 0)).join('/')} jam ${held.map(h => f2(h.jam || 0)).join('/')} 골반(돌림 ${(K.fb.x[3]*57.3).toFixed(0)}° 숙임 ${(K.fb.x[4]*57.3).toFixed(0)}° 옆기울 ${(K.fb.x[5]*57.3).toFixed(0)}° 옆자리 ${K.fb.x[0].toFixed(2)} 위 ${K.fb.x[1].toFixed(2)} 앞뒤 ${K.fb.x[2].toFixed(2)}) 가슴(돌림 ${(K.fb.x[6]*57.3).toFixed(0)}° 숙임 ${(K.fb.x[7]*57.3).toFixed(0)}° 옆 ${(K.fb.x[8]*57.3).toFixed(0)}°) 발힘 ${K.feet.map(f => (f.st === 'plant' && f.F ? [f.F.x, f.F.y, f.F.z].map(v => (v / 686).toFixed(2)).join(',') : '-')).join(' / ')} vel ${[b.vel.x, b.vel.y, b.vel.z].map(v => v.toFixed(2)).join(',')}` : ''), pitch: K.fb && K.fb.x ? K.fb.x[7] * 180 / Math.PI : null, ph2: K.fb && K.fb.x ? K.fb.x[4] * 180 / Math.PI : null, pz: K.fb && K.fb.x ? K.fb.x[2] : null, shz: K.on && Tn && held.length ? Math.min(...held.map(h => (Tn.sh[h.i].z - T.max.z))) : null, v: b.vel.length() }; };
  const step = (k, inp = {}, cmd = []) => { for (let i = 0; i < k; i++) { const x = { mx: 0, mz: 0, cxSign: 1, ...(look ? { look } : {}), ...inp, cmd: i ? [] : cmd }; rec.push(x); sim.step(x); t++;
      for (; nlog < K.log.length; nlog++) { const e = K.log[nlog]; if (!/^(try|bump)$/.test(e.type)) ev.push(`${e.t.toFixed(2)} ${e.type} ${e.name || ''} ${e.why || ''}${e.hold ? '(' + e.hold + ')' : e.box ? '(' + e.box + ')' : ''}`); }
      for (const h of K.hands) if (h.st === 'hold' && h.jamWhy) jamSeen.push(`${h.i ? '오른손' : '왼손'}: ${h.jamWhy}${K.under && K.tick - K.under.t < 3 ? '' : ''}`); if (K.bumpDbg && K.bumpDbg.box && !jamSeen.includes('부딪힘: ' + K.bumpDbg.part + ' ↔ ' + K.bumpDbg.box)) jamSeen.push('부딪힘: ' + K.bumpDbg.part + ' ↔ ' + K.bumpDbg.box);
      if (o.tr && t % Math.round(o.tr * 120) === 0) tl.push(snap()); } };
  const legs = []; if (o.leg) globalThis.LEGDBG = d => { const D = 180 / Math.PI, r1 = x => +(x * D).toFixed(0), v = d.ank.clone().sub(d.hj), kn = d.knee.clone().sub(d.hj); legs.push(`${(t / 120).toFixed(2)} ${d.sx > 0 ? '왼' : '오른'} 넘음 ${r1(d.r)}° | 골반틀 넓적 ${r1(d.P.hip)} 선 ${r1(d.P.line)} 정강이 ${r1(d.P.shin)} 비틀림 ${r1(d.P.tw)} (넓적다리 el ${r1(d.P.elT)} az ${r1(d.P.azT)} · 선 el ${r1(d.P.elL)} az ${r1(d.P.azL)}) | 곧은틀 넓적 ${r1(d.Y.hip)} 선 ${r1(d.Y.line)} 비틀림 ${r1(d.Y.tw)} (el ${r1(d.Y.elT)} az ${r1(d.Y.azT)}) | 발목−고관절 위 ${f2(v.y)} 거리 ${f2(v.length())} 무릎 위 ${f2(kn.y)}`); };
  const jamSeen = [];
  const res = { grab: [] }; if (!REC) step(30);
  // route = 봇이 그 코스를 오른 입력(REC)을 다시 튼 뒤(완등 홀드를 두 손으로 잡은 상태) 그 위의 벽 윗모서리로 손을 옮기고 W
  if (REC) { Object.assign(sim.opt, { footAssist: true, easy: !!REC.easy, topOut: false }); for (const x of REC.inputs) { sim.step(x); t++; } nlog = K.log.length; res.routeEnd = K.hands.map(h => (h.st === 'hold' ? h.edge.box.name : '-')).join(' / '); Object.assign(sim.opt, { ...(o.opt || {}) }); step(60); }
  const lipHeld = () => K.hands.filter(h => h.st === 'hold' && h.edge.box === T).length;
  for (let rep = 0; rep < (REC ? 4 : 1) && lipHeld() < 2; rep++) { if (REC) { step(Math.round(0.9 * 120), { cy: 1 }); step(30); }
  for (const i of [0, 1]) { if (K.hands[i].st === 'hold' && K.hands[i].edge.box === T) continue; const p = [x0 + (i ? 1 : -1) * GAP / 2, lipY, T.max.z]; look = p; step(20); step(1, {}, [{ type: 'hand', i, p }]); for (let k = 0; k < 360; k++) { step(1); const h = K.hands[i]; if (h.st === 'hold') break; if (h.st === 'free' && !h.arm && k > 30) break; } step(40); if (!REC || rep === 3 || (K.hands[i].st === 'hold' && K.hands[i].edge.box === T)) res.grab[i] = K.hands[i].st === 'hold' ? K.hands[i].edge.box.name : `못 잡음(${K.hands[i].why || '-'})`; } }
  look = [x0, lipY + 0.3, T.max.z];
  if (PB) { for (const w of [world, sim.world]) { const j = w.boxes.indexOf(PB); if (j >= 0) w.boxes.splice(j, 1); w.edges = null; w.edgesN = -1; } step(1, {}, [{ type: 'release', limb: 'foot', i: 0 }, { type: 'release', limb: 'foot', i: 1 }]); }
  step(Math.round((o.hang ?? 1.5) * 120)); res.hang = snap(); res.hangHeld = K.hands.filter(h => h.st === 'hold').length;
  const W = Math.round((o.w ?? 6) * 120), rel = o.rel || null, t0 = t;
  for (let k = 0; k < W; k++) { const tt = k / 120, up = !(rel && tt >= rel[0] && tt < rel[1]); step(1, up ? { cy: 1 } : {}); if (!K.on && b.onGround && res.tOut === undefined) { res.tOut = (t - t0) / 120; } if (!K.on && !b.onGround && res.tFall === undefined && b.pos.y < lipY - 1.2) res.tFall = (t - t0) / 120; }
  res.stuck = K.mt && K.mt.stuck ? K.mt.stuck : '';
  step(120); res.end = snap(); res.onTop = !K.on && !!b.onGround && Math.abs(b.pos.y - lipY) < 0.02; res.ev = ev; res.tl = tl; res.optLine = provOptLine(sim); res.lipY = lipY; res.rec = rec; globalThis.LEGDBG = null; res.legs = legs; res.jam = [...new Set(rec.length ? jamSeen : [])]; res.mtLog = K.log.filter(e => e.type === 'mantle').map(e => `${e.t.toFixed(2)} ${e.why}`);
  return res;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href && E.JSONOUT) { const R = runTop({ scn: E.SCN, x: E.X !== undefined ? +E.X : undefined, gap: E.GAP ? +E.GAP : undefined, w: E.W ? +E.W : undefined, hang: E.HANG ? +E.HANG : undefined, rel: E.REL ? E.REL.split(',').map(Number) : null, opt: E.OPT ? JSON.parse(E.OPT) : null });
  const res = R.onTop ? 'top' : R.tFall !== undefined ? 'fall' : R.end.on ? 'wall' : R.end.ground ? 'ground' : 'air'; console.log(JSON.stringify({ scn: E.SCN, x: E.X, gap: E.GAP, rel: E.REL || '', held0: R.hangHeld, res, t: R.tOut ?? null, tFall: R.tFall ?? null, endHands: R.end.hands, endFeet: R.end.feet, endHip: +R.end.hip.toFixed(2), jam: R.jam.slice(0, 3), stuck: R.stuck || '', lost: R.ev.filter(e => / (slip|lift) /.test(e) && !/올라서며|일어서며|범위를 벗어남|시험 발판| 뗌\(/.test(e)).map(e => e.replace(/^[0-9.]+ /, '')).slice(0, 4) })); }
else if (import.meta.url === pathToFileURL(process.argv[1]).href) { console.log(provLine(prov()));
  const R = runTop({ scn: E.SCN, x: E.X !== undefined ? +E.X : undefined, gap: E.GAP ? +E.GAP : undefined, w: E.W ? +E.W : undefined, hang: E.HANG ? +E.HANG : undefined, rel: E.REL ? E.REL.split(',').map(Number) : null, opt: E.OPT ? JSON.parse(E.OPT) : null, tr: E.TR ? +E.TR : 0, leg: !!E.LEG, dbg: !!E.DBG, rec: E.REC });
  console.log(R.optLine); console.log(`꼭대기 시험 · 장면 ${E.SCN || 'press'} · ${E.MODE === 'clip' ? '캡처' : '자작'} 동작 · 스크립트 입력(사람 손 아님)`);
  if (R.routeEnd) console.log(`  코스를 오른 뒤의 손: ${R.routeEnd}`);
  console.log(`  잡기: ${R.grab.join(' / ')} · 매달린 뒤: 손 ${R.hangHeld}개 · 몸 ${f2(R.hang.y)}m · 골반−모서리 ${f2(R.hang.hip)}m · 손 ${R.hang.hands} · 발 ${R.hang.feet}`);
  if (E.SHORT) for (const s of R.tl) console.log(`  ${s.t.toFixed(2)} yaw ${s.yaw.toFixed(0)}° y ${f2(s.y)} 골반 ${f2(s.hip)} 어깨 ${f2(s.sh)} 깊이 ${f2(s.dz)} 옆 ${f2(s.dx)} 손 ${s.hands} 발 ${s.feet} ${s.on ? '벽' : s.ground ? '지상' : '공중'} ${(s.ph || '').split(' ')[0]} ${s.why}`); else
  for (const s of R.tl) console.log(`  ${s.t.toFixed(2)} y ${f2(s.y)} 골반−모서리 ${f2(s.hip)} 어깨−모서리 ${f2(s.sh)} 깊이 ${f2(s.dz)} 옆 ${f2(s.dx)} 숙임 가슴 ${s.pitch === null ? '-' : s.pitch.toFixed(0)}° 골반 ${s.ph2 === null ? '-' : s.ph2.toFixed(0)}° 골반앞뒤 ${f2(s.pz)} 어깨깊이 ${f2(s.shz)} 손 ${s.hands} 발 ${s.feet} ${s.on ? '벽' : s.ground ? '지상' : '공중'} ${s.ph} ${s.why} v${f2(s.v)}`);
  if (E.EV) for (const e of R.ev) console.log('      · ' + e);
  if (E.LEG) { const seen = new Set(); for (const l of R.legs) { const k = l.slice(0, 9); if (seen.has(k)) continue; seen.add(k); console.log('      다리 ' + l); } }
  if (R.jam.length) console.log('  걸림: ' + R.jam.slice(0, 6).join(' · '));
  console.log(`결과: ${R.onTop ? `윗면에 섬(W를 누른 지 ${f2(R.tOut)}초)` : R.tFall !== undefined ? `떨어짐(${f2(R.tFall)}초)` : R.end.on ? `벽에 붙어 있음(골반−모서리 ${f2(R.end.hip)}m · 손 ${R.end.hands} · 발 ${R.end.feet} · ${R.end.why || '-'})` : R.end.ground ? `지상(몸 ${f2(R.end.y)}m)` : '공중'}`);
}
