// 골목 맵(p3d-0.17.38 — GPT 시안 v0.1)의 한 코스: 골목 → 창턱 두 손 → 발을 바꾸며 오른쪽으로 → 상단 띠 → 테라스 턱 두 손 → 난간 사이로 올라서기.
//   명령 수준(스크립트 입력 — 사람 손 아님). 베타(손발 순서)는 개발 쪽 어림(자료에 손발 순서는 없다 — 접촉 후보 11곳과 README의 구간 설명을 따름).
//   단계마다: 결과(잡음·디딤·거부 까닭) · 명령 없이 떨어진 발/손 · **보이는 몸(마네킹 메시)** 이 충돌 상자에 든 깊이(부위별 최대 · 어느 상자 — 4걸음마다) · W 동안 몸이 멈춘 시간
//   · 꼭대기 올라서기 동안 손바닥이 위를 본 채 윗면 가까이 있던 시간(손등 짚기) · 끝에 테라스에 섰는가.
// 사용: [MODE=clip] [OPTS=game|base] [VERB=1] [PROBE=1(단계마다 손발이 닿는 자리 표)] [BETA=베타.json] [UPTO=n(n단계까지)] [RECIN=기록.json(play_replay가 읽는 형식 — 브라우저에서 다시 틀기)] node test/alley_route.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter } = await imp('rig.js'), { makeSim } = await imp('sim.js'), { makeAlleyWorld, alleyLanded } = await imp('alley.js'), { probeHand, probeFoot } = await imp('climb.js'), { buildHuman, makeRetarget } = await imp('human.js'), THREE = await import('three');
const E = process.env, DIR = path.join(HERE, '../docs/골목_p3d-0.17.38'), rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const GALF = E.ACTSF ? path.resolve(E.ACTSF) : path.join(HERE, '../assets_local/gallery.json'), ACTS = E.MODE === 'clip' && fs.existsSync(GALF) && !E.NOACTS ? JSON.parse(fs.readFileSync(GALF, 'utf8')) : null; // 꼭대기 올라서기(topClip)의 받은 동작 — 없으면 topClip이 꺼진다(top_out과 같음)
const CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null;
const world = makeAlleyWorld({ map: rd('alley-map.json'), coll: rd('alley-collision.json') }, { gripAll: E.GRIPALL === '1' }), rig = buildCharacter(), sim = makeSim(rig, world, CLIPS, ACTS), H = buildHuman(), R = makeRetarget(rig, H);
const box = n => world.boxes.find(b => b.name === n), V = (x, y, z) => new THREE.Vector3(x, y, z);
// 손 = 앞 윗모서리(+z) · 발 = 윗면(앞에서 dz 안쪽)
const tgtOf = (isH, n, x, dz) => { const b = box(n); if (!b) throw new Error('상자 없음 ' + n); return isH ? [x, b.max.y, b.max.z] : [x, b.max.y, b.max.z - (dz ?? 0.06)]; };
// 화면 기본(실행용 빌드의 PROFILE과 같은 뜻 — tools/play_build.mjs): 손 조작 2(잡은 손은 pick) · 발 보조 끔 · 몸 쓰기 · 꼭대기 올라서기 …
const GAME = { wallRest: false, footAssist: false, grabAssist: true, poseAssist: true, posture: 'fb', easy: true, press: true, autoBody: true, linkPose: true, planReach: true, autoGuard: true, hipOver: true, bodyUse: true, bodyKeys: true, softGrip: true, bodyPass: true, sideStep: true, pickBack: true, kneeRoom: true, topClip: true, relJump: true, powerJump: true };
if (!E.KNEE_OUT_MAX) globalThis.KNEE_OUT_MAX = 0.36;
// 베타: {n 이름, w 손발(h0 왼손 h1 오른손 f0 왼발 f1 오른발 | W | wait), b 상자, x, dz, s 초}
const BETA = E.BETA ? JSON.parse(fs.readFileSync(E.BETA, 'utf8')) : [
  { n: '왼손 → 창턱 왼쪽', w: 'h0', b: 'sill', x: -2.16 }, { n: '오른손 → 창턱', w: 'h1', b: 'sill', x: -1.75 },
  { n: '왼발 → 기단 돌', w: 'f0', b: 'left-base-stone', x: -2.47 }, { n: '오른발 → 콘크리트 받침', w: 'f1', b: 'curb', x: -2.25, dz: 0.25 },
  { n: 'W 1.5초', w: 'W', s: 1.5 }, { n: '오른손 → 창턱 오른쪽', w: 'h1', b: 'sill', x: -1.25 }, { n: '오른발 → 창턱', w: 'f1', b: 'sill', x: -1.85, dz: 0.10 },
  { n: 'W 1.5초', w: 'W', s: 1.5 }, { n: '오른손 → 아치 받침돌', w: 'h1', b: 'arch-impost', x: -0.90 },
];
// 보이는 몸: 정점마다 가장 무게가 큰 뼈 → 부위
const vb = H.meshes.map(m => { const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, out = []; for (let k = 0; k < si.count; k++) { let b = 0, w = -1; for (let j = 0; j < 4; j++) if (sw.getComponent(k, j) > w) { w = sw.getComponent(k, j); b = si.getComponent(k, j); } out.push(H.list[b].name); } return out; });
const part = nm => { const s = /_l$/.test(nm) ? '왼' : /_r$/.test(nm) ? '오른' : ''; if (/^(index|middle|ring|pinky|thumb|hand)/.test(nm)) return s + '손'; if (/^lowerarm/.test(nm)) return s + ' 아래팔'; if (/^(upperarm|clavicle)/.test(nm)) return s + ' 위팔'; if (/^thigh/.test(nm)) return s + ' 넓적다리'; if (/^calf/.test(nm)) return s + ' 정강이'; if (/^(foot|ball)/.test(nm)) return s + '발'; if (/^(Head|neck)/.test(nm)) return '머리'; return '몸통'; };
const vpart = vb.map(a => a.map(part)), tv = new THREE.Vector3();
const draw = () => R.apply(sim.fing, sim.pron, sim.climb, sim.world, sim.gw);
// 보이는 몸이 상자 안에 든 깊이(부위별 최대). 잡은 턱의 손·디딘 면의 발은 따로(닿아 있는 것 — 깊이만 적음)
function meshPen() { const K = sim.climb, held = new Set(K.hands.filter(h => h.st === 'hold' && h.edge).map(h => h.edge.box)), feetB = new Set(K.feet.filter(f => f.st === 'plant' && f.box).map(f => f.box)), p0 = sim.body.pos;
  const BX = sim.world.boxes.filter(b => b.kind !== 'floor' && b.max.x > p0.x - 1.6 && b.min.x < p0.x + 1.6 && b.max.y > p0.y - 0.6 && b.min.y < p0.y + 2.6 && b.max.z > p0.z - 1.6 && b.min.z < p0.z + 1.6), out = {};
  H.meshes.forEach((m, mi) => { m.updateMatrixWorld(true); const n = m.geometry.attributes.position.count; for (let q = 0; q < n; q += 2) { m.getVertexPosition(q, tv).applyMatrix4(m.matrixWorld); const pt = vpart[mi][q];
      for (const b of BX) { if (tv.x <= b.min.x || tv.x >= b.max.x || tv.y <= b.min.y || tv.y >= b.max.y || tv.z <= b.min.z || tv.z >= b.max.z) continue; const d = Math.min(tv.x - b.min.x, b.max.x - tv.x, tv.y - b.min.y, b.max.y - tv.y, tv.z - b.min.z, b.max.z - tv.z);
        const touch = (/손$/.test(pt) && held.has(b)) || (/발$/.test(pt) && feetB.has(b)), key = pt + (touch ? '(닿은 면)' : ''); if (!out[key] || d > out[key].d) out[key] = { d, box: b.name }; } } });
  return out; }
// 손바닥 방향(보이는 손: 검지·새끼 뿌리와 손목으로) — 위를 보면 +1
const bw = n => H.bones[n].getWorldPosition(new THREE.Vector3());
const palmUp = s => { const h = bw(`hand_${s}`), a = bw(`index_01_${s}`).sub(h), c = bw(`pinky_01_${s}`).sub(h), n = s === 'l' ? c.clone().cross(a) : a.clone().cross(c); return n.normalize().y; };
const inputs = []; let lastInp = null;
const stepOne = inp => { const x = { mx: 0, mz: 0, cxSign: 1, ...inp }; inputs.push(x); sim.step(x); if (sim.tick % 2 === 0) draw(); };
let stat;
const W = (n = 1, inp = {}, cmd = []) => { for (let k = 0; k < n; k++) { stepOne({ ...inp, cmd: k ? [] : cmd }); lastInp = inp;
    if (sim.tick % 4 === 0) { draw(); const P = meshPen(); for (const [k2, v] of Object.entries(P)) { if (!stat.pen[k2] || v.d > stat.pen[k2].d) stat.pen[k2] = { ...v, t: sim.tick / 120 }; if (v.d > 0.02 && !/닿은 면/.test(k2)) stat.penN++; }
      const K = sim.climb; if (K.act) for (const [i, s] of [[0, 'l'], [1, 'r']]) { const hy = bw(`hand_${s}`).y, top = box('roof-lip').max.y; if (hy > top - 0.02 && hy < top + 0.14) { const u = palmUp(s); stat.palm[i] = Math.max(stat.palm[i], u); if (u > 0.3) stat.palmN[i]++; } } } } };
// 구간 시작(BETA 첫 줄 {w:'start', pos:[x,y,z], plat:높이}): 시험 발판(바닥 종류 · 벽 앞 z 0.30부터)에 서서 시작 → 손발을 붙인 뒤 {w:'unplat'}로 치운다(wstop_trace b7p와 같은 방법 — 중간 구간을 따로 잴 때)
let PB = null; const START = BETA[0] && BETA[0].w === 'start' ? BETA[0] : { pos: [-2.0, 0, 0.62] };
if (START.plat) { const [x, , z] = START.pos; PB = { name: '시험 발판', min: V(x - 0.9, 0, START.pz ?? 0.30), max: V(x + 0.9, START.plat, z + 1.0), kind: 'floor', hidden: true }; world.boxes.push(PB); world.edges = null; world.edgesN = -1; }
sim.reset({ pos: [START.pos[0], START.plat || 0, START.pos[2]], yaw: Math.PI }); Object.assign(sim.opt, E.OPTS === 'base' ? {} : GAME, E.OPTX ? JSON.parse(E.OPTX) : {}); const opt0 = JSON.parse(JSON.stringify(sim.opt));
console.log(provLine(prov())); console.log(provOptLine(sim)); stat = { pen: {}, penN: 0, palm: [-9, -9], palmN: [0, 0] }; W(60);
const K = () => sim.climb, out = []; let fail = null;
const limbWord = s => ({ h0: '왼손', h1: '오른손', f0: '왼발', f1: '오른발' }[s]);
const HANDB = ['sill', 'arch-impost', 'masonry-band', 'roof-lip', ...(E.GRIPALL === '1' ? ['창 옆 돌 왼', '창 옆 돌 오른', '번지 판', '처마 3'] : [])], FOOTB = ['curb', 'left-base-stone', '기단', '환기구 돌 -0.52', '환기구 돌 -2.732', 'sill', '창 옆 돌 오른', 'wall-rest', 'service-bracket', 'arch-impost', '번지 판', 'masonry-band'];
function probeTable() { const rows = []; for (const [i, isH] of [[0, 1], [1, 1], [0, 0], [1, 0]]) { const L = isH ? K().hands[i] : K().feet[i], parts = [];
    for (const bn of isH ? HANDB : FOOTB) { const b = box(bn); let best = null; const oks = []; for (let x = b.min.x + 0.06; x <= b.max.x - 0.06; x += 0.08) { const t = tgtOf(isH, bn, x, isH ? 0 : Math.min(0.06, (b.max.z - b.min.z) / 2)), r = isH ? probeHand(sim, i, V(...t)) : probeFoot(sim, i, V(...t)); const sh = r.ok ? 0 : r.short !== undefined ? r.short : 9;
        if (r.ok) oks.push(x); if (!best || sh < best.sh || (sh === best.sh && !best.ok && r.ok)) best = { sh, x, ok: r.ok, why: r.why }; }
      parts.push(best.ok ? `${bn} 닿음 x ${oks[0].toFixed(2)}~${oks[oks.length - 1].toFixed(2)}` : best.sh < 9 ? `${bn} ${Math.round(best.sh * 100)}cm 모자람` : `${bn} ×(${best.why})`); }
    rows.push(`      [${limbWord((isH ? 'h' : 'f') + i)} ${L.st}] ` + parts.join(' · ')); } return rows; }
const steps = (E.UPTO ? BETA.slice(0, +E.UPTO) : BETA).filter(st => st.w !== 'start');
for (const st of steps) { if (fail) break; const { n: name, w: who } = st; stat = { pen: {}, penN: 0, palm: [-9, -9], palmN: [0, 0] }; const t0 = sim.tick, y0 = sim.body.pos.y, kl = K().log.length;
  const before = { h: K().hands.map(h => h.st), f: K().feet.map(f => f.st) }; let res = '', why = '';
  if (who === 'unplat') { for (const w of [world, sim.world]) { const j = w.boxes.indexOf(PB); if (j >= 0) w.boxes.splice(j, 1); w.edges = null; w.edgesN = -1; } W(90, lastInp && lastInp.look ? { look: lastInp.look } : {}); res = `발판을 치움(0.75초 뒤 몸 높이 ${sim.body.pos.y.toFixed(2)})`; }
  else if (who === 'walk') { W(30, {}); const z0 = sim.body.pos.z; W(Math.round(st.s * 120), { mz: -1 }); res = `걸어 들어감(세계 -z ${st.s}초 · ${(z0 - sim.body.pos.z).toFixed(2)}m) · 땅 ${!!sim.body.onGround}`; } // 일어선 뒤 테라스 안쪽으로(지상 이동 — 키를 한 번 뗀 뒤 다시 누름: K.walkHold)
  else if (who === 'W' || who === 'wait') { let still = 0, maxStill = 0, yPrev = sim.body.pos.y; for (let k = 0; k < Math.round(st.s * 120); k++) { W(1, who === 'W' ? { cy: 1, ...(lastInp && lastInp.look ? { look: lastInp.look } : {}) } : (lastInp && lastInp.look ? { look: lastInp.look } : {})); const dy = sim.body.pos.y - yPrev; yPrev = sim.body.pos.y; if (who === 'W' && K().on && Math.abs(dy) < 1e-4) { still++; maxStill = Math.max(maxStill, still); } else still = 0; }
    res = `몸 ${y0.toFixed(2)} → ${sim.body.pos.y.toFixed(2)}m${who === 'W' ? ` · W 중 멈춘 가장 긴 시간 ${(maxStill / 120).toFixed(2)}초` : ''}`; W(24, lastInp && lastInp.look ? { look: lastInp.look } : {}); }
  else { const i = +who[1], isH = who[0] === 'h', L = isH ? K().hands[i] : K().feet[i], tgt = tgtOf(isH, st.b, st.x, st.dz); const cmd = isH ? { type: 'hand', i, p: tgt, ...(L.st === 'hold' ? { pick: true } : {}) } : { type: 'foot', i, p: tgt };
    const look = { look: tgt, aimHand: tgt }; W(1, look, [cmd]); let k = 0;
    for (; k < 600; k++) { W(1, look);
      if (isH && L.st === 'hold' && L.grip.distanceTo(V(...tgt)) < 0.12) { res = `잡음(${L.edge ? L.edge.box.name : ''} · 목표에서 ${(L.grip.distanceTo(V(...tgt)) * 100).toFixed(1)}cm)`; break; }
      if (!isH && L.st === 'plant' && L.p && L.p.distanceTo(V(...tgt)) < 0.12) { res = `디딤(${L.box ? L.box.name : ''} · 목표에서 ${(L.p.distanceTo(V(...tgt)) * 100).toFixed(1)}cm)`; break; }
      const rj = K().log.slice(kl).filter(e => e.limb === (isH ? 'hand' : 'foot') && e.i === i && /reject|cancel|deny|fail/.test(e.type)).pop(); if (rj && k > 3 && L.st !== 'reach' && L.st !== 'move') { res = '거부'; why = rj.why; break; } }
    if (!res) { res = k >= 600 ? '시간 초과(5초)' : '?'; why = L.st; } W(30, look); }
  const after = { h: K().hands.map(h => h.st), f: K().feet.map(f => f.st) }, lost = [];
  for (let j = 0; j < 2; j++) { if (before.h[j] === 'hold' && after.h[j] !== 'hold' && who !== `h${j}`) lost.push(`${limbWord('h' + j)} 놓침`); if (before.f[j] === 'plant' && after.f[j] !== 'plant' && who !== `f${j}`) lost.push(`${limbWord('f' + j)} 떨어짐`); }
  const ev = K().log.slice(kl).filter(e => /lost|release|lift|slip|drop|fall|reject|cancel|deny|blk|wstop|mantle|act/.test(e.type) || /놓|떨어|미끄/.test(e.why || ''));
  const pens = Object.entries(stat.pen).filter(([k2, v]) => v.d > 0.01).sort((a, b) => b[1].d - a[1].d).map(([k2, v]) => `${k2}→${v.box} ${(v.d * 100).toFixed(1)}cm@${v.t.toFixed(2)}s`);
  const row = { step: name, who, k0: t0, t: +(t0 / 120).toFixed(2), t1: +(sim.tick / 120).toFixed(2), res, why, lost, pens, penN: stat.penN, palm: stat.palm, palmN: stat.palmN, on: K().on, hands: after.h.join('/'), feet: after.f.join('/'), ev: ev.map(e => `${e.t}s ${e.type} ${e.name || ''} ${e.why || ''}`).slice(0, 8) };
  out.push(row); console.log(`${(out.length + '').padStart(2)}. ${name} @${row.t}s: ${res}${why ? ' — ' + why : ''}${lost.length ? ' · ⚠ ' + lost.join(', ') : ''} · 손 ${row.hands} 발 ${row.feet}`);
  if (pens.length) console.log(`      보이는 몸이 상자에 듦(1cm 넘게): ${pens.slice(0, 4).join(' · ')}${stat.penN ? ` (닿은 면 밖 2cm 넘은 잰 걸음 ${stat.penN})` : ''}`);
  if (stat.palm.some(v => v > -9)) console.log(`      꼭대기에서 손바닥이 위를 본 정도(최대 · +1 = 손등으로 짚음): 왼 ${stat.palm[0].toFixed(2)} 오른 ${stat.palm[1].toFixed(2)} · 0.3 넘은 잰 걸음 ${stat.palmN.join('/')}`);
  if (E.VERB) for (const e of row.ev) console.log('      ' + e);
  if (E.PROBE) for (const r of probeTable()) console.log(r);
  if (!K().on && who !== 'wait' && !(alleyLanded(world, sim.body, false)) && out.length > 1 && sim.body.pos.y < 0.4) { console.log('   ⚠ 벽에서 떨어져 바닥 — 멈춤'); fail = row; } }
const b = sim.body, landed = alleyLanded(world, b, K().on);
console.log(`끝: 자리 (${b.pos.x.toFixed(2)}, ${b.pos.y.toFixed(2)}, ${b.pos.z.toFixed(2)}) · 땅 ${!!b.onGround} · 벽 ${K().on} · 착지 범위 안에 섬 ${landed}`);
console.log(`[실제 설정] 골목 ${world.alley.id} ${world.alley.rev} · 손 잡기 ${E.GRIPALL === '1' ? '모든 상자' : '접촉 부위만'} · ${E.OPTS === 'base' ? '시험 기본' : '화면 기본(실행용 빌드와 같은 옵션)'} · ${CLIPS ? '캡처 동작(Mixamo)' : '자작 동작'}${E.OPTX ? ' · 더한 옵션 ' + E.OPTX : ''} · 스크립트 입력(사람 손 아님)`);
if (E.REC) fs.writeFileSync(E.REC, JSON.stringify(out, null, 1));
// play_replay가 읽는 형식(화면의 Enter 기록과 같은 꼴) — 같은 입력을 브라우저 빌드에서 다시 틀어 그림을 찍는다
if (E.RECIN) { const runs = []; for (const x of inputs) { const js = JSON.stringify(x), Lr = runs[runs.length - 1]; if (Lr && Lr[1] === js) Lr[0]++; else runs.push([1, js]); }
  fs.writeFileSync(E.RECIN, JSON.stringify({ kind: 'p3d-play', version: 'alley_route', profile: 'alley_route', search: '', world: world.alley.id, plat: PB ? { min: PB.min.toArray(), max: PB.max.toArray(), unplatK: out.find(r => r.who === 'unplat')?.k0 } : null, segs: [{ why: 'alley_route', reset: { pos: [START.pos[0], START.plat || 0, START.pos[2]], yaw: Math.PI }, opt: opt0, optEv: [], mode: CLIPS ? 'clip' : 'proc', steps: inputs.length, inputs: runs, trace: [] }], steps: out.map(r => ({ n: r.step, t: r.t, t1: r.t1, res: r.res, why: r.why })) })); }
// 발 거부의 항목별 값(끝 상태에서): LEGPROBE=상자,x,dz,발(0|1) — 고관절 판정(legOver)의 넘침과 항목(anat legParts)
if (E.LEGPROBE) { const [bn, x, dz, fi] = E.LEGPROBE.split(','), t = V(...tgtOf(false, bn, +x, +dz)); const cap = []; globalThis.LEGDBG = d => cap.push(d); const r = probeFoot(sim, +fi, t); globalThis.LEGDBG = null;
  console.log(`[발 ${fi} → ${bn} x ${x}] ${r.ok ? '닿음' : r.why} · 고관절–발목 ${cap.length ? cap[cap.length - 1].hj.distanceTo(cap[cap.length - 1].ank).toFixed(3) : '-'}m · 고관절 높이 ${cap.length ? cap[cap.length - 1].hj.y.toFixed(2) : '-'} · 발 높이 ${t.y.toFixed(2)}`);
  const best = cap.reduce((a, c) => (!a || c.r < a.r ? c : a), null); if (best) console.log('  가장 덜 넘친 무릎:', (best.r * 57.3).toFixed(1) + '°', JSON.stringify(best.P, (k, v) => typeof v === 'number' ? +(v * 57.3).toFixed(1) : v)); }
