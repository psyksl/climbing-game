// 클라이밍장 코스를 오르는 시험 봇(p3d-0.14.0). **스크립트 입력이다(사람 손 아님)** — 봇이 오른다고 사람이 오를 수 있다는 뜻이 아니다.
// 플레이어와 같은 명령만 쓴다: 화면 시선으로 겨눈 자리(쉬운 조작이면 조준 맞춤을 거친다)로 손·발 명령, W·A·D(몸), Space(뛰기). 물리·판정을 건드리지 않는다.
// 하는 것: 코스의 손 홀드를 차례대로(베타) 잡는다. 다음 홀드가 미리보기로 닿지 않으면 → 코스의 발판으로 발을 올리고 → W → 그래도 안 되면 그냥 보낸다(쉬운 조작의 예약·자동 몸 맞추기가 받는다).
//   jump 표시가 있는 홀드는 먼저 누르고 뛴다. 두 손이 완등 홀드를 0.5초 잡으면 완등. 떨어지면 실패.
// 대충 겨누기: NOISE(m)만큼 겨눈 자리를 화면에서 옆·위아래로 흔든다(씨앗 SEED마다 같은 흔들림). 카메라는 기본 시점 한 자리(벽 뒤 3.6m, 0.25rad 비스듬히 — main.js의 T).
// 사용: [MODE=clip] [EASY=0|1(기본 1 = 화면 기본)] [NOISE=0.08] [SEED=1] [COURSE=green] [TRACE=1] [OUT=결과.jsonl] [FOOT=0(발 보조 끔 — 봇이 직접 보낸 발만. 기본은 켬)] [WALL=벽.json] node test/gym_bot.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { makeCourseState, courseSelect, courseStep, courseView } = await imp('course.js'), { arenaGripPoint, arenaSupport } = await imp('arena.js');
const { buildCharacter } = await imp('rig.js'), { makeGym: makeGym0, makeGymData, rayHit } = await imp('world.js'), { makeSim } = await imp('sim.js'), { limbState, aimGrip, aimFoot, probeHand, probeFoot, optEffect } = await imp('climb.js'), THREE = await import('three');
const E = process.env, CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter();
// FNOISE=n(발만 따로 흔드는 크기 — 손은 NOISE 그대로. 발 옵션 없이 "발이 발판을 디딘 상태"를 만들어 견줄 때) · LIP=1(완등 뒤 벽 윗모서리로 두 손 → W로 올라서기 — 받은 동작 방식은 TOPCLIP=1과 동작 자료가 있어야 한다) · HANGAT=n(손 홀드 n번을 잡은 뒤 두 발을 떼고 매달렸다가 발을 다시 디딘다 — 기운 면의 재디딤)
const ACTS = E.MODE === 'clip' && E.LIP === '1' && fs.existsSync(path.join(HERE, '../assets_local/gallery.json')) ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/gallery.json'), 'utf8')) : null;
const EASY = E.EASY !== '0', NOISE = +(E.NOISE || 0), SEEDS = (E.SEED || '1').split(',').map(Number), TRACE = !!E.TRACE, OUT = E.OUT;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => (+v).toFixed(2);
// LADDER=0.20,0.25,... = 재기용 사다리 코스(초록과 같은 큰 홀드, 손 홀드 사이의 높이만 바꾼다 — 왼·오른 번갈아. 발판도 같은 간격). 클라이밍장 코스 대신 이것만 오른다
const LAD = E.LADDER ? E.LADDER.split(',').map(Number) : null;
const ladder = (s, k) => { const hands = [[-0.18, 1.50, 0.32, 'start'], [0.18, 1.50, 0.32, 'start']]; let y = 1.50; for (let j = 0; y + s < 3.45; j++) { y += s; hands.push([j % 2 ? 0.18 : -0.18, +y.toFixed(3), 0.32]); } hands.push([0, +(y + s).toFixed(3), 0.6, 'top']);
  const feet = []; for (let fy = 0.30, j = 0; fy < y - 1.0; fy += s, j++) feet.push([j % 2 ? 0.38 : -0.38, +fy.toFixed(3), 0.24]); return { id: 'lad' + Math.round(s * 100), name: `사다리${Math.round(s * 100)}`, grade: '재기', color: '#3fa34d', wall: 'main', at: -6.6 + 0 * k, hands, feet }; };
// WALL=벽.json이면 클라이밍장 대신 그 벽 자료(makeGymData)로 잰다(p3d-0.17.1: GPT가 설계한 벽을 읽어 재는 길)
const WALLD = E.WALL ? JSON.parse(fs.readFileSync(E.WALL, 'utf8')) : null, makeGym = o => (WALLD ? makeGymData(WALLD) : makeGym0(o));
const GYMOPT = LAD ? { courses: LAD.map(ladder) } : E.FILLER ? { filler: +E.FILLER } : {};
const mulberry = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
console.log(provLine(prov()), `· 쉬운 조작 ${EASY ? '켬' : '끔'} · 누르기 ${E.PRESS === '1' ? '켬' : '끔'} · 자동 몸 맞추기 ${E.AUTOBODY !== '0' ? '켬' : '끔'} · 보조가 잡은 손을 놓지 않음 ${E.KEEP === '1' ? '켬' : '끔'} · 흔들기 ${NOISE * 100}cm${E.WBUD ? ' · W 길이 ' + E.WBUD : ''}${E.JIT ? ' · 시작 자리 옮김 ' + E.JIT + 'm' : ''}${E.PICK === '1' ? ' · 손 명령 = 손 조작 2의 떼어 보내기' : ''}${E.STEPMAX ? ` · 한 걸음 ${E.STEPMAX}m · 옆 ${E.STEPLAT || 0.5}m` : ''}`);

const JM = process.env.JOINT ? await import('./joint_mon.mjs') : null; // JOINT=1 = 관절 범위 검사(test/joint_mon.mjs)
function climbCourse(courseId, seed) {
  const world = makeGym(LAD ? { courses: GYMOPT.courses.filter(c => c.id === courseId), free: false } : { ...GYMOPT, free: E.FREE !== '0' }), C = world.courses.find(c => c.id === courseId), sim = makeSim(rig, world, CLIPS, ACTS), rnd = mulberry(seed * 7919 + courseId.length);
  if (JM) JM.attachJoint(sim, rig);
  // JIT = 시작 자리를 벽을 따라 그만큼(m) 옮긴다 — 뜻 없는 변화(대조)의 흔들림을 재는 데 쓴다(0.0001 = 0.1mm)
  sim.reset({ pos: E.JIT ? [C.startPos[0] + +E.JIT * C.frame.t[0], C.startPos[1], C.startPos[2] + +E.JIT * C.frame.t[2]] : C.startPos, yaw: C.startYaw }); Object.assign(sim.opt, { wallRest: false, footAssist: E.FOOT !== '0', grabAssist: true, poseAssist: true, posture: 'fb', easy: EASY, press: E.PRESS === '1', autoBody: E.AUTOBODY !== '0', keepHold: E.KEEP === '1', linkPose: E.LINK === '1' }); if (!globalThis.__optLine) console.log(globalThis.__optLine = provOptLine(sim));
  const W = C.frame, t = V3(...W.t), n = V3(...W.n), o = V3(...W.o), uOf = p => p.clone().sub(o).dot(t);
  const log = [], ev = [], res = { course: courseId, seed, ok: false, t: 0, moves: 0, rejects: 0, slips: 0, why: '', at: '' };
  // 화면과 같은 코스 상태 모듈(p3d-0.15.1)을 걸음마다 불러, 봇의 완등 판정과 화면의 완등·색 지킴이 같은지 본다
  const CG = makeCourseState(world.courses); courseSelect(CG, C, 0);
  let look = null, inp = {}, fell = false, onWall = false, topT = 0, after = false; // after = 완등 뒤의 단계(윗모서리)에서는 완등 판정으로 멈추지 않는다
  const say = s => { log.push(`${f2(sim.tick / 120)} ${s}`); if (TRACE) console.log(`  ${f2(sim.tick / 120)} ${s}${E.TRACE === '2' ? ` · 몸 ${sim.body.pos.toArray().map(f2).join(',')}` : ''}`); };
  // p3d-0.17.26: 능선 컵 코스는 그 코스의 카메라 돌림(course.arenaCameraYaw — GPT 자료의 카메라_옆, main.js와 같음). 그 밖은 전과 같은 0.88 · 3.46
  const CAMT = C.arenaCameraYaw === undefined ? 0.88 : 3.567 * Math.sin(C.arenaCameraYaw), CAMN = C.arenaCameraYaw === undefined ? 3.46 : 3.567 * Math.cos(C.arenaCameraYaw);
  // 카메라: 등 뒤 3.6m·0.25rad 비스듬히(main.js의 T). 화면처럼 벽·기둥에 막히면 그 앞까지 당긴다(옆면 코스는 비스듬한 쪽이 옆 벽 속이었다)
  const cam = () => { const tg = sim.body.pos.clone().add(V3(0, 1.3, 0)), c = tg.clone().addScaledVector(t, CAMT).addScaledVector(n, CAMN).add(V3(0, 0.43, 0)), k = rayHit(world, tg, c, true); return k < 1 ? tg.lerp(c, Math.max(0.2, k - 0.05)) : c; };
  // 화면에서 겨누기: q(세계 자리)를 옆(t)·위로 흔들어 시선을 쏘고 처음 닿은 곳(쉬운 조작이면 조준 맞춤). 겨눈 곳(look)은 맞추기 전의 닿은 점
  const aimAt = (q, hand, fi = 0) => { const NZ = !hand && E.FNOISE !== undefined ? +E.FNOISE : NOISE, nx = (rnd() * 2 - 1) * NZ, ny = (rnd() * 2 - 1) * NZ, c0 = cam(), q2 = q.clone().addScaledVector(t, nx).add(V3(0, ny, 0)), d = q2.clone().sub(c0).normalize(), far = c0.clone().addScaledVector(d, 40), k = rayHit(world, c0, far), hit = k < 1 ? c0.clone().lerp(far, k) : null;
    if (hit) look = hit.toArray(); const g = hand && EASY && hit ? aimGrip(world, c0, d, hit, sim.climb.hands.filter(h => h.st === 'hold').map(h => h.grip)) : null;
    // 발 조준 맞춤(옵션 footSnap): 화면(main.js의 footPoint)과 같은 함수 — 벽에 붙어 있을 때만, 겹쳐 보이면 겨눈 자리 그대로
    if (!hand && hit && sim.climb.on && optEffect(sim.opt).fsnap) { const fs = aimFoot(sim, fi, c0, d, hit), SN = res.footSnap || (res.footSnap = { 바로맞음: 0, 맞춤: 0, 맞춘거리합: 0, 여럿: 0, 없음: 0 }); if (!fs) SN.없음++; else if (fs.amb) { SN.여럿++; res.footAmb = (res.footAmb || 0) + 1; } else if (fs.exact) SN.바로맞음++; else { SN.맞춤++; SN.맞춘거리합 += fs.d; } if (fs && !fs.amb) return fs.p; }
    return (g ? g.p : hit) || q; };
  const rec = E.REC ? [] : null;
  // 발이 새로 디딘 곳의 종류(직접 보낸 발·자동 발 모두 — 걸음마다 본다): 발판 · 손홀드 · 벽면(옆면에 댐) · 바닥 · 그밖(볼륨·벽 윗면)
  const onPrev = ['', ''];
  const footOn = () => { const F = sim.climb.on ? sim.climb.feet : null; for (let i = 0; i < 2; i++) { const f = F && F[i], k = f && f.st === 'plant' && f.box ? `${f.box.name}|${f.kind}` : ''; if (k && k !== onPrev[i]) { const b = f.box, nm = f.auto ? 'footOnAuto' : 'footOn', T = res[nm] || (res[nm] = { 발판: 0, 손홀드: 0, 벽면: 0, 바닥: 0, 그밖: 0 }); T[b.kind === 'floor' ? '바닥' : f.kind === 'smear' || b.kind === 'wall' && f.kind !== 'top' ? '벽면' : b.kind === 'foothold' ? '발판' : b.kind === 'ledge' ? '손홀드' : '그밖']++; } onPrev[i] = k; } };
  const step = (k, cmd = []) => { for (let i = 0; i < k; i++) { const x = { mx: 0, mz: 0, cxSign: 1, ...(look ? { look } : {}), ...inp, cmd: i ? [] : cmd }; if (rec) rec.push(JSON.parse(JSON.stringify(x))); sim.step(x); footOn();
      courseStep(CG, { tick: sim.tick, on: sim.climb.on, onGround: !!sim.body.onGround, pos: sim.body.pos.toArray(), hands: sim.climb.hands.map(h => ({ st: h.st, box: h.st === 'hold' && h.edge ? h.edge.box : null })) }, 1 / 120);
      for (const e of sim.climb.events) { ev.push(e); if (e.type === 'reject') res.rejects++; if (e.type === 'slip') { res.slips++; if (/(머리|몸통)을 지나감/.test(e.why || '')) res.selfSlips = (res.selfSlips || 0) + 1; } if (TRACE && !/^(try|bump|lift)$/.test(e.type)) say(`${e.type} ${e.name || ''} ${e.why || ''}`); if (e.type === 'exit') { fell = onWall && sim.body.pos.y > 0.25; } }
      if (sim.climb.on) onWall = true; const L = limbState(sim.climb), top = L.hands.every(h => h.st === 'hold' && /완등/.test(h.box) && h.box.startsWith(C.name)); topT = top ? topT + 1 / 120 : 0; if (topT > 0.5 && !after) return 'top'; if (fell && !sim.climb.on) return 'fell'; }
    return ''; };
  const L = () => limbState(sim.climb), held = () => L().hands.map(h => (h.st === 'hold' ? h.box : ''));
  // 홀드의 앞 모서리 가운데(홀드 상자에서 면이 보는 쪽으로 가장 나온 자리, 윗면 높이). 기운 면에서는 홀드마다 깊이가 다르다
  // p3d-0.17.26: 돌린 홀드(능선 컵)는 감싸는 상자의 윗면이 아니라 돌린 모서리의 가운데 · 돌린 발판은 돌린 윗면의 가운데를 겨눈다(감싸는 상자의 윗면은 홀드보다 최대 7cm 위다 — 봇이 서툰 것)
  const frontPt = h => h.arenaRotation ? arenaGripPoint(h, 0) : frontPt0(h), footPt = (f, du = 0) => f.arenaRotation && f.arenaRotation.v.y >= 0.66 && !du ? arenaSupport(f, f.arenaRotation.origin.clone().addScaledVector(f.arenaRotation.normal, f.arenaRotation.half.z * 0.5), Infinity).p : footPt0(f, du);
  const frontPt0 = h => { const c = h.min.clone().add(h.max).multiplyScalar(0.5), half = Math.abs(n.x) * (h.max.x - h.min.x) / 2 + Math.abs(n.z) * (h.max.z - h.min.z) / 2; return c.addScaledVector(n, half).setY(h.max.y); };
  const footPt0 = (f, du = 0) => { const c = f.min.clone().add(f.max).multiplyScalar(0.5); return c.clone().addScaledVector(t, du).setY(f.max.y); };
  // 손 하나를 홀드로: 미리보기가 안 되면 발 올리기 → W → 그래도 안 되면 보낸다. 돌려주는 값 = 'ok' | 'top' | 'fell' | 까닭
  const sendHand = (i, h, du, jump) => { let q = frontPt(h).addScaledVector(t, du);
    for (let attempt = 0; attempt < 3; attempt++) {
      // 손이 가는 길이 막혔다고 거부되면 같은 홀드의 다른 자리(가운데 쪽으로 12cm)를 겨눠 본다(사람도 그렇게 한다)
      if (attempt && /길이 막힘|턱에 걸려|몸에 막혀/.test(L().hands[i].why || '')) { du = du - Math.sign(du || (i ? 1 : -1)) * 0.12; q = frontPt(h).addScaledVector(t, du); say(`  다른 자리를 겨눔(${f2(du)})`); }
      if (sim.climb.on) { const z0 = approach(i, q, h, jump); if (z0) return z0; }
      const p = aimAt(q, true); res.moves++; say(`${i ? '오른손' : '왼손'} → ${h.name}${jump ? ' (뛰며)' : ''} 겨눈 자리 ${p.toArray().map(f2).join(',')}`);
      let z; if (jump) { inp = { jump: true }; z = step(1); if (!z) z = step(1, [{ type: 'hand', i, p: p.toArray() }]); if (!z) z = step(40); inp = {}; if (z) return z; }
      else { z = step(1, [{ type: 'hand', i, p: p.toArray(), ...(PICK && sim.climb.hands[i].st === 'hold' ? { pick: true } : {}) }]); if (z) return z; }
      for (let k = 0; k < 40; k++) { z = step(10); if (z) return z; const x = L().hands[i]; if (x.st === 'hold' && x.box === h.name) { z = step(40); if (!z) z = pause(); return z || (L().hands[i].box === h.name ? 'ok' : '잡은 뒤 놓침'); } if (x.st === 'free' && !x.arm && k > 2) break; }
      say(`  ${h.name}: 잡지 못함(${L().hands[i].why || '-'})`); }
    return `${h.name}을(를) 잡지 못함: ${L().hands[i].why || '-'}`; };
  // 다가가기(사람이 미리보기를 보며 하는 것): 닿지 않으면 → 발 올리기 → 옆으로 멀면 A·D → W. 닿더라도 잡기 보정으로 겨우 닿는 거리(3cm 넘게)면 W를 조금 더(0.6초까지).
  //   뛰어 잡는 홀드는 미리보기와 상관없이 두 번 다가간 뒤 뛴다
  // 닿지 않아서(거리) 안 되는 동안만 다가간다 — 몸·팔에 막혀 안 되는 것은 더 올라가면 나빠진다(누르기를 켜면 몸이 손 위로도 올라간다)
  //   (처음에는 "거리가 아닌 까닭이면 모두 멈춤"으로 했는데, 미리보기는 길이 막힌 것을 거리보다 먼저 알려서 먼 홀드에도 다가가지 않았다 → 제 몸에 걸리는 까닭과 홀드가 이미 어깨 높이 아래인 때만 멈춘다)
  const okNow = (i, q) => { const pr = probeHand(sim, i, q); return pr.ok || /머리|몸통|손목|어깨가/.test(pr.why || '') || q.y < sim.body.pos.y + 1.45 + 0.10; }, bodyU = () => uOf(sim.body.pos);
  // WBUD = 다가갈 때 W를 누르는 길이(10걸음 단위, 기본 12 = 1초). p3d-0.16.2: 옆 높은 발(sideStep)은 디딘 뒤 물리가 몸을 곧바로 올려 주지 않아 같은 높이까지 0.5초쯤 더 걸린다 — 1초로는 모자라 손이 닿지 않았다(봇이 서툰 것. 바꾸면 켬·끔을 같은 값으로 함께 다시 잰다)
  const WBUD = +(E.WBUD || 12);
  // PICK=1 = 붙어 있는 손을 옮길 때 손 조작 2의 "떼어 보낸 명령"(c.pick)으로 넣는다(사용자가 쓰는 조작). 뛰어 잡는 손·빈손은 전과 같다
  const PICK = E.PICK === '1';
  // REST = 손을 잡거나 발을 디딘 뒤 가만히 있는 걸음 수(기본 0 = 쉬지 않고 이어서). p3d-0.16.4: 봇은 쉬지 않고 손발을 옮겨서, "가만히 있을 때의 자세"(무릎 자리 등)가 표본에 거의 들어가지 않는다 — 사람은 한 홀드에 4~5초 머문다(실제 등반 영상의 가운데값)
  const REST = +(E.REST || 0), pause = () => (REST ? step(REST) : '');
  const approach = (i, q, h, jump) => { let z;
    for (let r = 0; r < 2 && (jump || !okNow(i, q)); r++) { if (stepUp(h) === 'fell') return 'fell';
      const lat = uOf(q) - bodyU(); if (Math.abs(lat) > 0.18) { inp = { cx: Math.sign(lat) }; for (let k = 0; k < 10 && !okNow(i, q) && !z; k++) z = step(10); inp = {}; if (z) return z; z = step(20); if (z) return z; }
      { const y0 = sim.body.pos.y; let why = ''; inp = { cy: 1 }; for (let k = 0; k < WBUD && (jump || !okNow(i, q)) && !z; k++) { z = step(10); why = sim.climb.upWhy || why; } inp = {}; if (E.TRACEW) say(`  W: 몸 ${f2(y0)} → ${f2(sim.body.pos.y)}m · 벽에서 ${f2(sim.body.pos.clone().sub(V3(...C.frame.o)).dot(V3(...C.frame.n)))}m${why ? ' · 멈춘 까닭 ' + why : ''} · 미리보기 ${(probeHand(sim, i, q).why || '됨')}`); if (z) return z; z = step(30); if (z) return z; } }
    const pr = probeHand(sim, i, q); if (!jump && pr.ok && (pr.assist || 0) > 0.03) { inp = { cy: 1 }; for (let k = 0; k < 6 && (probeHand(sim, i, q).assist || 0) > 0.03 && !z; k++) z = step(10); inp = {}; if (z) return z; z = step(20); if (z) return z; }
    return ''; };
  // 직접 보낸 발의 결과를 센다(p3d-0.17.2, GPT의 재반송 2절): 겨눈 발판 / 다른 발판 / 벽면 / 손 홀드 / 못 디딤(그때 디디고 있던 발이 남았는가)
  const footCount = (i, f, before) => { const x = L().feet[i], FS = res.footStat || (res.footStat = { 보냄: 0, 겨눈발판: 0, 다른발판: 0, 벽면: 0, 손홀드: 0, 그밖: 0, 못디딤: 0, 못디딤_있던발유지: 0, 못디딤_있던발잃음: 0 }), bx = x.st === 'plant' ? world.boxes.find(b => b.name === x.box) : null; FS.보냄++;
    if (x.st !== 'plant') { FS.못디딤++; if (before) FS.못디딤_있던발잃음++; } else if (x.box === f.name) FS.겨눈발판++; else if (before && x.box === before && !(bx && bx.kind === 'wall')) { FS.못디딤++; FS.못디딤_있던발유지++; } else if (bx && bx.kind === 'foothold') FS.다른발판++; else if (bx && (bx.kind === 'wall' || x.kind === 'smear')) FS.벽면++; else if (bx && bx.kind === 'ledge') FS.손홀드++; else FS.그밖++; };
  // 발 올리기: 다음 손 홀드가 닿지 않을 때, 아래쪽 발부터 코스의 발판 가운데 디딜 수 있는(미리보기 = 같은 판정) 더 높은 곳으로. 다음 손 홀드보다 1m 넘게 낮은 것만
  // #163(B5) SLIPWHY=1: 결과 줄의 놓침 수 뒤에 "제 몸" 놓침(잡은 팔이 머리·몸통을 지나감) 수를 붙인다(기본 끔 = 결과 줄이 전과 같다)
  // #162(p3d-0.17.26 뒤) STEPMAX=m(기본 끔 = 전처럼): 한 걸음에 올리는 발판을 디디고 있는 높은 발(없으면 바닥) 위 m까지로, 몸에서 옆으로 STEPLAT(기본 0.5m) 안으로 묶는다 — 봇은 닿는 발판 가운데 가장 높은 것을 골라
  //   바닥에서 첫 발을 0.62 ~ 0.77m에 올렸고(능선 컵 실패 18 가운데 다수의 첫 무너짐), 같은 상태에서 다른 발판을 고르거나 W만 눌러도 다음 홀드를 잡았다(갈래 시험 17/17). 사람이 발을 올리는 높이의 가운데값은 37cm · 넷에 한 번 51cm 넘게(등반 영상 분석 — 추정값)
  // 잰 것(능선 컵 · 씨앗 1~5 × 코스 다섯): 기본 7/25 · STEPMAX 0.5 → 1/25 · 0.4 → 2/25 — 첫 높은 발의 미끄러짐은 줄었지만 뒤 구간이 높은 발을 써야 해 40 ~ 66cm 모자람으로 멈춤 → 봇 기본으로 두지 않음
  const STEPMAX = E.STEPMAX ? +E.STEPMAX : null, STEPLAT = +(E.STEPLAT || 0.5);
  const stepOk = (f, Lf) => { if (STEPMAX === null) return true; const sup = Math.max(0, ...Lf.filter(x => x.st === 'plant').map(x => x.p[1])); return f.max.y <= sup + STEPMAX && Math.abs(uOf(f.min.clone().add(f.max).multiplyScalar(0.5)) - bodyU()) <= STEPLAT; };
  const stepUp = h => { const Lf = L().feet, order = [0, 1].sort((a, b) => ((Lf[a].p || [0, -9])[1]) - ((Lf[b].p || [0, -9])[1]));
    for (const i of order) { const cur = Lf[i].st === 'plant' ? Lf[i].p[1] : -1, other = Lf[1 - i].st === 'plant' ? Lf[1 - i].box : '';
      const cand = C.footholds.filter(f => f.max.y > cur + 0.05 && f.max.y < h.max.y - 0.95 && f.name !== other && stepOk(f, Lf)).map(f => ({ f, du: 0 })).filter(c => probeFoot(sim, i, footPt(c.f)).ok).sort((a, b) => b.f.max.y - a.f.max.y);
      if (TRACE && !cand.length) say(`  ${i ? '오른발' : '왼발'}(지금 ${Lf[i].box || '-'}) 올릴 발판 없음: ${C.footholds.filter(f => f.max.y > cur + 0.05 && f.max.y < h.max.y - 0.95 && f.name !== other).map(f => `${f.name} ${probeFoot(sim, i, footPt(f)).why}`).join(' / ')} · 몸 y ${f2(sim.body.pos.y)}`);
      if (!cand.length) continue; const f = cand[0].f, before = Lf[i].st === 'plant' ? Lf[i].box : '', p = aimAt(footPt(f), false, i); say(`${i ? '오른발' : '왼발'} → ${f.name}`);
      let z = step(1, [{ type: 'foot', i, p: p.toArray() }]); if (z) return z; for (let k = 0; k < 15; k++) { z = step(10); if (z) return z; const x = L().feet[i]; if (x.st === 'plant' && x.box === f.name) break; if (x.st === 'free' && k > 3) break; }
      footCount(i, f, before);
      { const zz = pause(); if (zz) return zz; } return 'step'; }
    return ''; };
  // 시작: 시작 홀드에 두 손(홀드가 하나면 둘 다 그 홀드에 — 옆으로 6cm씩)
  const starts = C.holds.filter(h => h.role === 'start'), rest = C.holds.filter(h => h.role !== 'start');
  let z = step(30);
  const sw = starts.length === 1 ? Math.min(0.14, Math.max(0.07, (Math.abs(t.x) * (starts[0].max.x - starts[0].min.x) + Math.abs(t.z) * (starts[0].max.z - starts[0].min.z)) / 2 - 0.09)) : 0, sl = starts.length === 1 ? [[0, starts[0], -sw], [1, starts[0], sw]] : [[0, starts[0], 0], [1, starts[1], 0]];
  for (const [i, h, du] of [sl[1], sl[0]]) { z = sendHand(i, h, du, false); if (z !== 'ok') { res.why = z; res.at = '시작'; return fin(); } }
  // 베타: 홀드마다 손 하나. 손 = 홀드가 다른 손보다 오른쪽이면 오른손(엇갈리지 않게). 완등 홀드는 두 손(먼저 닿는 쪽, 그다음 다른 손을 옆에)
  for (const h of rest) { const Lh = L().hands, gu = Lh.map(x => (x.grip ? uOf(V3(...x.grip)) : 0)), hu = uOf(h.min.clone().add(h.max).multiplyScalar(0.5));
    const seqOf = x => { const b = C.holds.find(y => y.name === x.box); return b ? b.seq : -1; };
    let i; if (C.beta && C.beta[h.seq] !== undefined) i = C.beta[h.seq]; else { const lo = seqOf(Lh[0]) <= seqOf(Lh[1]) ? 0 : 1; i = lo; }
    if (h.role === 'top') { z = sendHand(i, h, i ? 0.08 : -0.08, false); if (z === 'top') break; if (z !== 'ok') { res.why = z; res.at = h.name; return fin(); } z = sendHand(1 - i, h, i ? -0.08 : 0.08, false); if (z !== 'ok' && z !== 'top') { res.why = z; res.at = h.name + '(두 손)'; return fin(); } if (z !== 'top') z = step(90); break; }
    // 옆으로 가는 코스: 손을 옮기면 다른 손과 엇갈리는 자리면, 먼저 그 손을 다른 손의 홀드에 모으고(맞잡기) 다른 손을 보낸다
    { const j = 1 - i, cross = (i === 1 && hu < gu[0] - 0.03) || (i === 0 && hu > gu[1] + 0.03); if (cross && Lh[j].box) { const hb = C.holds.find(y => y.name === Lh[j].box); say(`맞잡기: ${i ? '오른손' : '왼손'} → ${hb.name}`); z = sendHand(i, hb, i ? 0.07 : -0.07, false); if (z !== 'ok') { res.why = z; res.at = hb.name + '(맞잡기)'; return fin(); } i = j; } }
    z = sendHand(i, h, 0, !!h.jump); if (z === 'top') break; if (z !== 'ok') { res.why = z; res.at = h.name; return fin(); }
    if (E.HANGAT && h.seq === +E.HANGAT - 1) { const zz = hangTest(); if (zz) { res.why = zz; res.at = h.name + '(재디딤)'; return fin(); } } }
  res.ok = z === 'top' || L().hands.every(x => x.st === 'hold' && /완등/.test(x.box)); if (!res.ok) { res.why = z || '두 손이 완등 홀드에 없음'; res.at = '완등'; }
  if (res.ok && E.LIP === '1') lipTest();
  return fin();
  // 재디딤(p3d-0.17.1, GPT의 첫 훈련벽 "다시 디디기"): 두 손으로 잡은 채 두 발을 떼고 → 1.5초 매달림 → W·S를 0.6초씩 눌러 몸이 앞뒤로 얼마나 움직이는지 → 발판을 직접 골라 다시 디딘다(같은 판정)
  function hangTest() { const toeY = () => Math.min(...['toe.L', 'toe.R', 'foot.L', 'foot.R'].map(k => sim.rig.bones[k].getWorldPosition(V3(0, 0, 0)).y)), st = () => { const x = L(), b = sim.body.pos; return { 손: x.hands.map(h => (h.st === 'hold' ? h.box : h.st)).join('/'), 발: x.feet.map(f => (f.st === 'plant' ? f.box : f.st)).join('/'), 몸높이: +b.y.toFixed(2), 벽에서: +b.clone().sub(o).dot(n).toFixed(2), 가장낮은발끝: +toeY().toFixed(2) }; }, H = res.hang = { 전: st() };
    say(`[재디딤] 두 발을 뗌 · 전 ${JSON.stringify(H.전)}`); let zz = step(1, [{ type: 'release', limb: 'foot', i: 0 }, { type: 'release', limb: 'foot', i: 1 }]); if (!zz) zz = step(180); H.매달림 = st(); say(`  1.5초 매달림 ${JSON.stringify(H.매달림)}`); if (zz === 'fell' || !sim.climb.on) return '두 발을 떼자 떨어짐';
    for (const [nm, cy] of [['W', 1], ['S', -1]]) { let lo = 9, hi = -9, y0 = sim.body.pos.y; inp = { cy }; for (let k = 0; k < 72 && !zz; k++) { zz = step(1); const d = sim.body.pos.clone().sub(o).dot(n); lo = Math.min(lo, d); hi = Math.max(hi, d); } inp = {}; if (!zz) zz = step(60); H[nm] = { 앞뒤폭: +(hi - lo).toFixed(3), 높이변화: +(sim.body.pos.y - y0).toFixed(3), ...st() }; say(`  ${nm} 0.6초: 벽에서의 거리 폭 ${f2(hi - lo)}m · 높이 ${f2(sim.body.pos.y - y0)}m · ${JSON.stringify(st())}`); if (zz === 'fell' || !sim.climb.on) return `${nm}를 누르자 떨어짐`; }
    H.발 = []; for (const i of [0, 1]) { const cand = C.footholds.filter(f => (uOf(f.min.clone().add(f.max).multiplyScalar(0.5)) < bodyU()) === (i === 0)).sort((a, b) => b.max.y - a.max.y), tried = []; let got = '';
      for (const f of cand) { const pr = probeFoot(sim, i, footPt(f)); if (!pr.ok) { tried.push(`${f.name} ${pr.why}`); continue; } const p = aimAt(footPt(f), false, i); zz = step(1, [{ type: 'foot', i, p: p.toArray() }]); for (let k = 0; k < 20 && !zz; k++) { zz = step(10); const x = L().feet[i]; if (x.st === 'plant') break; if (x.st === 'free' && k > 3) break; } footCount(i, f, ''); const x = L().feet[i]; if (x.st === 'plant') { got = x.box; break; } tried.push(`${f.name} 보냈으나 ${x.why || '못 디딤'}`); if (zz) break; }
      H.발.push({ 발: i ? '오른' : '왼', 디딤: got, 안된것: tried.slice(0, 5) }); say(`  ${i ? '오른발' : '왼발'} 다시 디딤: ${got || '못 디딤'}${tried.length ? ' · 안 된 것 ' + tried.slice(0, 4).join(' / ') : ''}`); if (zz === 'fell' || !sim.climb.on) return '발을 다시 디디다 떨어짐'; }
    H.후 = st(); zz = step(60); return ''; }
  // 완등 뒤 윗모서리(p3d-0.17.1, GPT의 요청 "완등 → 윗모서리 → 매달림 → W → 정상 도달 → W 재입력과 첫걸음"): 완등 홀드의 두 손을 하나씩 벽 윗모서리로(40cm 사이) 옮기고 W
  function lipTest() { after = true; const P = res.lip = {}, top = C.holds.find(h => h.role === 'top'), cu = uOf(top.min.clone().add(top.max).multiplyScalar(0.5)), tc = top.min.clone().add(top.max).multiplyScalar(0.5), near = b => Math.hypot(Math.max(b.min.x - tc.x, 0, tc.x - b.max.x), Math.max(b.min.z - tc.z, 0, tc.z - b.max.z)),
      // p3d-0.17.3: 기운 벽의 꼭대기 모서리는 가장 높은 계단 조각이다(전에는 계단 조각을 빼서 뒤 받침 상자를 골랐다 — 앞 모서리가 0.88m 뒤). 완등 홀드 위(옆으로 1m 안)의 벽 상자 가운데 가장 높은 것, 같으면 계단 조각. OLDLIPBOX = 전처럼
      Wb = globalThis.OLDLIPBOX || E.OLDLIPBOX ? world.boxes.filter(b => b.kind === 'wall' && !b.stair).find(b => tc.x > b.min.x && tc.x < b.max.x && b.max.y > top.max.y) : world.boxes.filter(b => b.kind === 'wall' && b.max.y > top.max.y && near(b) < 1.0).sort((a, b) => b.max.y - a.max.y || (b.stair ? 1 : 0) - (a.stair ? 1 : 0))[0];
    if (!Wb) { P.결과 = '완등 홀드 위에 벽 꼭대기가 없음'; return; } const wc = uOf(Wb.min.clone().add(Wb.max).multiplyScalar(0.5)); P.모서리까지 = +(Wb.max.y - top.max.y).toFixed(2);
    for (const i of [1, 0]) { const r = sendHand(i, Wb, cu + (i ? 0.2 : -0.2) - wc, false); if (r !== 'ok') { P.결과 = `${i ? '오른손' : '왼손'}을 윗모서리로 보내지 못함: ${r}`; P.손 = L().hands.map(h => (h.st === 'hold' ? h.box : h.st)).join('/'); P.발 = L().feet.map(f => (f.st === 'plant' ? f.box : f.st)).join('/'); P.몸높이 = +sim.body.pos.y.toFixed(2); say(`[윗모서리] ${P.결과} · 손 ${P.손} · 발 ${P.발}`); return; } }
    P.매달림 = { 손: L().hands.map(h => h.box).join('/'), 발: L().feet.map(f => (f.st === 'plant' ? f.box : f.st)).join('/'), 몸높이: +sim.body.pos.y.toFixed(2) }; say(`[윗모서리] 두 손 ${P.매달림.손} · 발 ${P.매달림.발}`);
    const t0 = sim.tick; inp = { cy: 1, mz: -1 }; let up = false; for (let k = 0; k < 1440; k++) { step(1); if (!sim.climb.on && sim.body.onGround && Math.abs(sim.body.pos.y - Wb.max.y) < 0.03) { up = true; break; } if (!sim.climb.on && sim.body.pos.y < Wb.max.y - 1.5) break; }
    P.올라섬 = up; P.걸린시간 = +((sim.tick - t0) / 120).toFixed(2); P.방식 = sim.climb.log.some(e => e.type === 'mantle' && /받은 동작/.test(e.why || '')) ? '받은 동작' : sim.climb.log.some(e => e.type === 'mantle') ? '물리' : '올라서기 없음'; if (!up) { P.결과 = sim.climb.on ? `W 12초에 올라서지 못함(${sim.climb.mtInfo || '-'})` : '떨어짐'; say(`[윗모서리] ${P.결과}`); inp = {}; return; }
    const p0 = sim.body.pos.clone(); for (let k = 0; k < 120; k++) step(1); P.W를누른채1초 = +sim.body.pos.distanceTo(p0).toFixed(3); inp = {}; for (let k = 0; k < 30; k++) step(1); const p1 = sim.body.pos.clone(); inp = { mz: -1 }; for (let k = 0; k < 30; k++) step(1); inp = {}; P.다시눌러0_25초 = +sim.body.pos.distanceTo(p1).toFixed(3); P.끝높이 = +sim.body.pos.y.toFixed(2); P.결과 = '정상 도달';
    say(`[윗모서리] 정상 도달 ${P.걸린시간}초(${P.방식}) · W를 누른 채 1초 옮겨 감 ${P.W를누른채1초}m · 뗐다 다시 눌러 0.25초 ${P.다시눌러0_25초}m`); }
  function fin() { if (rec) fs.writeFileSync(E.REC, JSON.stringify({ course: courseId, startPos: C.startPos, startYaw: C.startYaw, easy: EASY, res: { ok: res.ok }, inputs: rec, log })); { const rc = {}; for (const e of ev) if (e.limb === 'hand' && e.cause && e.cause !== 'command') rc[e.cause] = (rc[e.cause] || 0) + 1; res.rel = rc; } { const A = sim.climb.autoStat || []; res.auto = { n: A.length, got: A.filter(x => x.got).length, moved: +A.reduce((m, x) => m + x.moved, 0).toFixed(3), max: +A.reduce((m, x) => Math.max(m, x.moved), 0).toFixed(3), chg: A.filter(x => x.sig0 !== x.sig1 && !x.got).length, lost: A.filter(x => { const a = x.sig0.split(' | ')[0].split('/'), b = x.sig1.split(' | ')[0].split('/'); return a[1 - x.i] !== '-' && b[1 - x.i] === '-'; }).length }; } { const v = courseView(CG), T = v.try || CG.last; res.cs = { sel: v.course && v.course.id, done: !!(T && T.done), clean: !!(T && T.clean), why: T ? T.cleanWhy : '', tries: CG.nTry }; } res.t = +(sim.tick / 120).toFixed(2); res.hands = held(); res.feet = L().feet.map(f => (f.st === 'plant' ? f.box : '')); res.y = +sim.body.pos.y.toFixed(2); if (!TRACE && !res.ok) res.log = log.slice(-8); return res; }
}

const courses = E.COURSE ? E.COURSE.split(',') : makeGym(GYMOPT).courses.map(c => c.id);
for (const c of courses) for (const s of SEEDS) { const r = climbCourse(c, s); if (OUT) fs.appendFileSync(OUT, JSON.stringify(r) + '\n');
  console.log(`${r.ok ? '완등' : '실패'} [${c}] 씨앗 ${s} · ${r.t}초 · 손 명령 ${r.moves} · 거부 ${r.rejects} · 놓침 ${r.slips}${E.SLIPWHY ? `(제 몸 ${r.selfSlips || 0})` : ''}${r.ok ? '' : ` · ${r.at}: ${r.why}`} · 자동 몸 맞추기 ${r.auto.n}번(잡음 ${r.auto.got} · 모두 ${Math.round(r.auto.moved * 100)}cm · 가장 큰 ${Math.round(r.auto.max * 100)}cm · 다른 손 잃음 ${r.auto.lost}) · 손이 풀림 ${Object.entries(r.rel).map(([k, v]) => k + ' ' + v).join('·') || '없음'} · 화면 판정 ${r.cs.done ? '완등' : '미완'}${r.cs.done !== r.ok ? '(봇과 다름!)' : ''}·${r.cs.clean ? '색 지킴' : `자유(${r.cs.why})`}·시도 ${r.cs.tries} · 손 ${r.hands.join('/')} · 발 ${r.feet.join('/')}`);
  if (!r.ok && r.log) for (const l of r.log) console.log('    ' + l); }
