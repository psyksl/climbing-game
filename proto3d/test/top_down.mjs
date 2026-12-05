// 꼭대기에서 내려가 매달리기(2026-12-04, 옵션 topDown — 산 동작 UTA의 Climb_Start_fromCliffTop). **스크립트 입력이다(사람 손 아님)** — 입력을 계산에 바로 넣는다.
// 벽 윗면에 세워 두고(앞면에서 D 안쪽 · 앞을 봄) 앞으로 걷는다(p3d-0.17.31: 높은 모서리 앞에서 멈추고 같은 쪽을 계속 누르면 내려간다 · SW=OLDDOWNKEY2 = 0.17.29의 웅크리기(C)를 누른 채) → 내려가기가 시작되고 끝나면 두 손으로 모서리에 매달리는지, 그 뒤 HOLD초 동안 두 손이 남는지 잰다.
// 장면: wall = 볼더링 벽(4.5m — x −5 ~ −3.6은 같은 높이의 볼더링 기둥이 앞으로 튀어나와 있어 시작하지 않아야 한다: x −4.3) · lead = 리드 벽(12m) · press = 누르기 대(1.55m — 낮아서 시작하지 않아야 한다) · corner = 볼더링 벽 옆 끝(두 손을 걸 자리가 없어 시작하지 않아야 한다)
// 사용: MODE=clip ACTSF=assets_local/uta/acts_merged.json [SCN=wall|lead|press|corner|all] [X=…] [D=0.3] [REL=초(그때 이동 키(옛: C)를 뗌 — 거꾸로 돌아가 그만둠을 본다)] [TAP=초(멈춘 뒤 그만큼만 더 누르고 뗌 — 내려가지 않고 윗면에 남는지)] [RUN=1(달려서)] [HOLD=2] [SW=…] [OPT=json] [EV=1] [STICK=파일] node test/top_down.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter } = await imp('rig.js'), { makeGym } = await imp('world.js'), { makeSim } = await imp('sim.js'), THREE = await import('three');
const E = process.env; for (const k of (E.SW || '').split(',').filter(Boolean)) { const [a, v] = k.split('='); globalThis[a] = v === undefined ? 1 : +v; }
const CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter();
const GALF = E.ACTSF ? path.resolve(E.ACTSF) : path.join(HERE, '../assets_local/gallery.json'), ACTS = E.MODE === 'clip' && fs.existsSync(GALF) ? JSON.parse(fs.readFileSync(GALF, 'utf8')) : null;
const HOLD = +(E.HOLD || 2), V = (x, y, z) => new THREE.Vector3(x, y, z);
function run(o) { const world = makeGym(), box = nm => world.boxes.find(b => b.name === nm);
  const T = o.scn === 'lead' ? box('리드 벽') : o.scn === 'press' ? box('누르기 대') : box('볼더링 벽'), lipY = T.max.y, x0 = o.x ?? (o.scn === 'corner' ? T.min.x + 0.12 : o.scn === 'press' ? 1.5 : (T.min.x + T.max.x) / 2);
  const sim = makeSim(rig, world, CLIPS, ACTS); sim.reset({ pos: [x0, lipY, T.max.z - o.d], yaw: 0 }); const K = sim.climb, b = sim.body;
  Object.assign(sim.opt, { posture: 'fb', grabAssist: true, poseAssist: true, easy: true, autoBody: true, press: true, footAssist: false, wallRest: false, linkPose: true, planReach: true, autoGuard: true, topDown: true, ...(JSON.parse(E.OPT || '{}')) });
  const ev = [], stick = []; let nlog = 0, t = 0, startPos = null, pen0 = 0, tStart = null, tEnd = null, tCancel = null, maxV = 0, maxVat = null, prevHip = null; const B = rig.bones;
  const step = (k, inp = {}) => { for (let i = 0; i < k; i++) { sim.step({ mx: 0, mz: 0, cxSign: 1, ...inp }); t++;
      for (; nlog < K.log.length; nlog++) { const e = K.log[nlog]; if (/^(try|bump)$/.test(e.type)) continue; ev.push(`${(t / 120).toFixed(2)} ${e.type} ${e.name || ''} ${e.why || ''}`);
        if (/내려가기 시작/.test(e.why || '') && tStart === null) { tStart = t; pen0 = K.stats.pen || 0; startPos = [b.pos.x, b.pos.z].map(v => +v.toFixed(2)); } if (/내려가 매달림\(받은/.test(e.why || '')) tEnd = t; if (/내려가기를 그만둠/.test(e.why || '')) tCancel = t; }
      // 골반(보이는 몸)의 빠르기 — 넘기는 걸음의 튐을 본다
      const h = B.hips.getWorldPosition(V(0, 0, 0)); if (prevHip && tStart !== null) { const v = h.distanceTo(prevHip) * 120; if (v > maxV) { maxV = v; maxVat = ((t - tStart) / 120).toFixed(2); } } prevHip = h;
      if (E.STICK && tStart !== null && t % 2 === 0) { const nm = Object.keys(B); stick.push({ f: t - tStart, p: nm.map(n => B[n].getWorldPosition(V(0, 0, 0)).toArray().map(v => +v.toFixed(3))) }); } } };
  step(30);
  const OLDK = !!globalThis.OLDDOWNKEY2, tap = o.tap !== undefined ? Math.round(o.tap * 120) : null; let tStop = null, tapEnd = null, stopD = null, minD = 9;
  const rel = o.rel ? Math.round(o.rel * 120) : null; for (let k = 0; k < 120 * 5; k++) { let hold = rel === null || tStart === null || t - tStart < rel; if (tap !== null && tStop !== null && t - tStop >= tap) { hold = false; if (tapEnd === null) tapEnd = t; }
    step(1, OLDK ? { mz: hold && (tStart === null) ? 1 : 0, crouch: hold, run: !!o.run } : { mz: hold ? 1 : 0, run: !!o.run }); if (tStop === null && K.downEdge && K.downEdge.n.z > 0.5) { tStop = t; stopD = +(T.max.z - b.pos.z).toFixed(3); } if (tStart === null && !K.on) minD = Math.min(minD, T.max.z - b.pos.z);
    if (tEnd !== null || tCancel !== null) break; if (tStart === null && (k > 240 || (tapEnd !== null && t - tapEnd > 60))) break; }
  const penAct = (K.stats.pen || 0) - pen0, penWhat = penAct ? K.stats.penWhat : '';
  step(Math.round(HOLD * 120));
  const held = K.hands.filter(h => h.st === 'hold' && h.edge).length, heldOn = K.hands.map(h => h.st === 'hold' && h.edge ? h.edge.box.name : '-').join('/'), hip = K.on && K.T ? K.T.hip.y - lipY : b.pos.y + 0.93 - lipY;
  if (E.STICK) fs.writeFileSync(E.STICK, JSON.stringify({ names: Object.keys(B), par: Object.keys(B).map(n => Object.keys(B).findIndex(m => B[m] === B[n].parent)), lipY, face: T.max.z, rows: [{ name: `${o.scn} d${o.d}`, fr: stick }] }));
  const res = tStart === null ? 'nostart' : tCancel !== null ? (b.onGround && Math.abs(b.pos.y - lipY) < 0.03 ? 'cancel-top' : 'cancel-?') : tEnd === null ? 'noend' : held === 2 && K.on ? 'hang' : K.on ? `hang${held}` : 'fell';
  return { scn: o.scn, x: +x0.toFixed(2), d: o.d, rel: o.rel || '', tap: o.tap ?? '', run: o.run ? 1 : '', res, top: !K.on && b.onGround && Math.abs(b.pos.y - lipY) < 0.03 ? 'top' : !K.on && b.onGround ? `ground${b.pos.y.toFixed(2)}` : K.on ? 'wall' : 'air', stopD, minD: +minD.toFixed(3), tWait: tStop !== null && tStart !== null ? +((tStart - tStop) / 120).toFixed(2) : null, heldOn, at: startPos, tAct: tEnd !== null ? +((tEnd - tStart) / 120).toFixed(2) : null, held, hip: +hip.toFixed(2), feet: K.feet.map(f => f.st[0]).join('/'), penAct, penWhat, maxV: +maxV.toFixed(2), maxVat, why: (ev.find(e => /내려가 매달리지 못함/.test(e)) || '').replace(/^[0-9.]+ \S+ \S* ?/, ''), ev: E.EV ? ev : undefined, optLine: provOptLine(sim) }; }
const cases = []; const SC = E.SCN || 'all';
if (SC === 'all') { for (const d of [0.15, 0.3, 0.45]) for (const x of [-7.5, -6.2, -2.2]) cases.push({ scn: 'wall', x, d }); for (const d of [0.3]) for (const x of [1, 4, 7.5]) cases.push({ scn: 'lead', x, d }); cases.push({ scn: 'press', d: 0.3 }, { scn: 'corner', d: 0.3 }, { scn: 'wall', x: -4.3, d: 0.3, note: 'pillar' }); for (const rel of [0.2, 0.4, 0.8]) cases.push({ scn: 'wall', x: -6.2, d: 0.3, rel }); }
else cases.push({ scn: SC, x: E.X !== undefined ? +E.X : undefined, d: +(E.D || 0.3), rel: E.REL ? +E.REL : 0, tap: E.TAP !== undefined ? +E.TAP : undefined, run: !!E.RUN });
// p3d-0.17.31: 멈춤만(짧게 더 누르고 뗌 — 윗면에 남아야 함) · 달려서 · 리드 벽에서 짧게
if (SC === 'all' && !globalThis.OLDDOWNKEY2) { for (const tp of [0, 0.1, 0.2]) cases.push({ scn: 'wall', x: -6.2, d: 0.6, tap: tp }); cases.push({ scn: 'wall', x: -6.2, d: 1.0, run: true }, { scn: 'wall', x: -2.2, d: 1.0, run: true, tap: 0.1 }, { scn: 'lead', x: 4, d: 0.6, tap: 0.1 }); }
console.log(provLine(prov())); let first = true;
for (const c of cases) { const r = run(c); if (first) { console.log(r.optLine); first = false; } delete r.optLine; console.log(JSON.stringify(r)); if (r.ev) console.log(r.ev.join('\n')); }
