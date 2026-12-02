// 막 누르기 시험(p3d-0.17.3 — GPT의 통합 전달문 1절: "어떤 입력 순서에서도 신체가 뒤집히거나 벽을 통과하지 않고, 들어간 자세에서 자연스럽게 빠져나올 수 있어야 한다").
// **스크립트 입력이다(사람 손 아님).** 씨앗마다 같은 무작위 입력: 시작 홀드를 두 손으로 잡은 뒤, 손·발을 가까운 홀드·발판·벽면으로 보내기(손 조작 2의 명령 — 붙은 손은 떼어 보내기, 빈손은 누르는 동안 뻗기),
//   손·발 놓기, W·S·A·D 누르고 있기, Space를 0.1~0.9초마다 섞어 넣는다. 걸음마다 아래의 "있어서는 안 되는 것"을 센다(판정을 건드리지 않는다 — 읽기만).
//   묻힘 = 다리·발·손의 뼈가 바닥 아래 4cm 넘게 / 주저앉음 = 벽 상태에서 S를 누르지 않았는데 골반이 바닥 위 SIT_H(0.5m)보다 낮은 채 1.5초 넘게 / 튐 = 몸의 자리가 한 걸음에 12cm 넘게 옮겨짐
//   끼임 = 벽 상태에서 입력이 없는데 5초 동안 몸도 손발 상태도 변하지 않고 W를 2초 눌러도 3cm도 못 오름(끝에 한 번 잰다) / 숫자 깨짐 = NaN
// 사용: [MASHRJ=1] WALL=벽.json [COURSE=first_steps,side_shift,recover_feet] [SEEDS=1-20] [T=25(초)] [MODE=clip] [드리는 설정의 스위치] [REC=폴더(어긴 씨앗의 입력을 적는다)] [SHOW=씨앗(그 씨앗의 사건 줄)] node test/mash_fuzz.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter } = await imp('rig.js'), { makeGymData, makeGym } = await imp('world.js'), { makeSim } = await imp('sim.js'), { limbState } = await imp('climb.js'), THREE = await import('three');
const E = process.env, CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter();
const WD = E.WALL ? JSON.parse(fs.readFileSync(E.WALL, 'utf8')) : null, T = +(E.T || 25), SIT_H = 0.5, V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => (+v).toFixed(2);
const seeds = (() => { const m = (E.SEEDS || '1-20').match(/^(\d+)-(\d+)$/); return m ? Array.from({ length: +m[2] - +m[1] + 1 }, (_, k) => +m[1] + k) : (E.SEEDS || '1').split(',').map(Number); })();
const mulberry = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const BONES = ['upLeg.L', 'leg.L', 'foot.L', 'toe.L', 'upLeg.R', 'leg.R', 'foot.R', 'toe.R', 'hand.L', 'hand.R', 'foreArm.L', 'foreArm.R'];
console.log(provLine(prov()));
function run(courseId, seed) {
  const world = WD ? makeGymData(WD) : makeGym(), C = world.courses.find(c => c.id === courseId), sim = makeSim(rig, world, CLIPS, null), rnd = mulberry(seed * 7919 + courseId.length * 13);
  sim.reset({ pos: C.startPos, yaw: C.startYaw }); Object.assign(sim.opt, { wallRest: false, footAssist: E.FOOT === '1', grabAssist: true, poseAssist: true, posture: 'fb', easy: true, press: true, autoBody: true, linkPose: E.LINK === '1' }); if (!globalThis.__optLine) console.log(globalThis.__optLine = provOptLine(sim));
  const n = V(...C.frame.n), front = b => { const c = b.min.clone().add(b.max).multiplyScalar(0.5); return c.addScaledVector(n, (Math.abs(n.x) * (b.max.x - b.min.x) + Math.abs(n.z) * (b.max.z - b.min.z)) / 2).setY(b.max.y); };
  const floorAt = () => { let y = -9; const p = sim.body.pos; for (const b of world.boxes) if (b.kind === 'floor' && p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z) y = Math.max(y, b.max.y); return y > -9 ? y : 0; };
  const R = { sits: [], course: courseId, seed, 묻힘걸음: 0, 묻힘최대cm: 0, 묻힘뼈: '', 주저앉음초: 0, 주저앉음횟수: 0, 튐: 0, 튐최대cm: 0, 숫자깨짐: 0, 끼임: 0, 끝: '', first: {} }, rec = [], ev = [];
  let keys = {}, keyT = 0, drag = [null, null], dragT = [0, 0], sitT = 0, sitOn = false, sDownT = 9, logK = 0, lastP = rig.bones.hips.getWorldPosition(V(0, 0, 0)), mark = (k, d) => { if (!(k in R.first)) R.first[k] = `${f2(sim.tick / 120)}초 ${d}`; const l = `${f2(sim.tick / 120)} !! ${k} ${d}`; if (ev[ev.length - 1] !== l && !(ev.length && ev[ev.length - 1].includes(`!! ${k}`) && k !== '튐')) ev.push(l); };
  const step = cmd => { const x = { mx: 0, mz: 0, cxSign: 1, ...keys, reach: [drag[0], drag[1]], aimHand: drag[0] || drag[1] || null, cmd }; rec.push(JSON.parse(JSON.stringify(x))); sim.step(x);
    const b = sim.body, K = sim.climb, fy = floorAt();
    if (!Number.isFinite(b.pos.x + b.pos.y + b.pos.z)) { R.숫자깨짐++; mark('숫자깨짐', ''); return false; }
    // 튐 = 그림에 보이는 골반 뼈가 한 걸음(1/120초)에 12cm 넘게 옮겨짐(몸의 기준 자리가 아니라 뼈 — 벽 ↔ 땅 전환은 기준 자리를 바꿔도 자세를 이어 섞는다)
    const hipW = rig.bones.hips.getWorldPosition(V(0, 0, 0)), jump = hipW.distanceTo(lastP); if (jump > 0.12 && sim.tick > 2) { R.튐++; R.튐최대cm = Math.max(R.튐최대cm, Math.round(jump * 100)); mark('튐', `${Math.round(jump * 100)}cm ${K.on ? '벽' : '땅·공중'}`); } lastP.copy(hipW);
    let low = 0, lowN = ''; for (const nm of BONES) { const y = rig.bones[nm].getWorldPosition(V(0, 0, 0)).y - fy; if (y < low) { low = y; lowN = nm; } }
    if (low < -0.04) { R.묻힘걸음++; R[K.on ? '묻힘벽' : '묻힘땅'] = (R[K.on ? '묻힘벽' : '묻힘땅'] || 0) + 1; if (-low * 100 > R.묻힘최대cm) { R.묻힘최대cm = Math.round(-low * 100); R.묻힘뼈 = lowN; } mark(K.on ? '묻힘(벽)' : '묻힘(땅·공중)', `${lowN} ${Math.round(-low * 100)}cm`); }
    sDownT = (keys.cy || 0) < 0 ? 0 : sDownT + 1 / 120;
    const hipY = rig.bones.hips.getWorldPosition(V(0, 0, 0)).y - fy, sit = K.on && hipY < SIT_H && sDownT > 0.5;
    if (sit) { sitT += 1 / 120; if (sitT > 1.5) { R.주저앉음초 += 1 / 120; if (sitOn) R.sits[R.sits.length - 1].dur += 1 / 120; if (!sitOn) { sitOn = true; R.주저앉음횟수++; R.sits.push(sitWhy(sitT)); mark('주저앉음', `골반 ${f2(hipY)}m · 손 ${K.hands.map(h => h.st).join('/')} · 발 ${K.feet.map(f => f.st + (f.box ? ':' + f.box.kind : '')).join('/')}`); } } } else { sitT = 0; sitOn = false; }
    if (E.HIPAT && Math.abs(sim.tick / 120 - +E.HIPAT) < +(E.HIPW || 0.1)) ev.push(`${(sim.tick / 120).toFixed(3)}    골반 ${hipW.toArray().map(v => v.toFixed(3)).join(',')} · 몸 ${b.pos.toArray().map(v => v.toFixed(3)).join(',')} · ${K.on ? '벽' : b.onGround ? '땅' : '공중'} · crouchK ${(b.crouchK || 0).toFixed(2)} · out ${K.out ? K.out.t.toFixed(3) : '-'} · 착지 ${(b.landImpact || 0).toFixed(2)} 밀기 ${b.push ? b.push.t.toFixed(2) : '-'} 공중 ${(b.airT || 0).toFixed(2)} 동작 ${sim.clip && sim.clip.act ? (sim.clip.act.name || sim.clip.act.kind) + ':' + (sim.clip.act.t ?? 0).toFixed(2) : '-'} 손 ${K.hands.map(h => h.st).join('/')} 키 ${JSON.stringify(keys)}`);
    for (const e of K.log.slice(logK)) { if (e.type === 'rjump') lastRj = e.t; if (e.type === 'enter') lastEnter = e.t; if (e.type === 'exit') lastExit = e.t; }
    for (const e of K.log.slice(logK)) if (!/^(try|bump)$/.test(e.type)) ev.push(`${f2(e.t)} ${e.type} ${e.name || ''} ${e.why || ''}`); logK = K.log.length; return true; };
  // 주저앉음마다(p3d-0.17.4 뒤, GPT 재답변 순서 2): 시작한 때(낮아진 때 = 1.5초 전), 그 전의 마지막 발로 뛰기·벽 등반 시작·끝으로부터의 시간 — 뛰고 내려선 뒤의 일인지 가른다
  let lastRj = -99, lastEnter = -99, lastExit = -99; const sitWhy = tSit => { const t0 = sim.tick / 120 - tSit, K = sim.climb; return { t0: +t0.toFixed(2), dur: tSit, sinceRj: +(t0 - lastRj).toFixed(2), sinceEnter: +(t0 - lastEnter).toFixed(2), sinceExit: +(t0 - lastExit).toFixed(2), hands: K.hands.filter(h => h.st === 'hold').length, feet: K.feet.map(f => f.st === 'plant' ? (f.box ? f.box.kind : '?') : f.st).join('/') }; };
  const pts = (ctr, r) => { const out = []; for (const b of [...C.holds, ...C.footholds]) { const p = front(b); if (p.distanceTo(ctr) < r) out.push(p); } return out; };
  // 시작: 두 손으로 시작 홀드(홀드가 하나면 양옆으로)
  const st = C.holds.filter(h => h.role === 'start'); for (let k = 0; k < 30; k++) step([]);
  for (const i of [0, 1]) { const h = st[Math.min(i, st.length - 1)], p = front(h).addScaledVector(V(n.z, 0, -n.x), st.length > 1 ? 0 : (i ? -0.12 : 0.12)); step([{ type: 'hand', i, p: p.toArray() }]); for (let k = 0; k < 200 && sim.climb.hands[i].st !== 'hold'; k++) step([]); }
  for (let k = 0; k < 40; k++) step([]);
  let next = 0; const N = Math.round(T * 120);
  for (let k = 0; k < N; k++) { const cmd = [], K = sim.climb, b = sim.body;
    for (const i of [0, 1]) if (drag[i] && --dragT[i] <= 0) { drag[i] = null; cmd.push({ type: 'handUp', i }); }
    if (--keyT <= 0) { const r = rnd(); keys = r < 0.30 ? {} : r < 0.60 ? { cy: 1 } : r < 0.72 ? { cy: -1 } : r < 0.84 ? { cx: 1 } : r < 0.96 ? { cx: -1 } : { cy: 1, cx: rnd() < 0.5 ? 1 : -1 }; keyT = Math.round((0.2 + rnd() * 1.3) * 120); }
    if (--next <= 0) { next = Math.round((0.1 + rnd() * 0.8) * 120); const r = rnd(), i = rnd() < 0.5 ? 0 : 1, ctr = V(b.pos.x, b.pos.y + 1.0, b.pos.z);
      if (r < 0.42) { // 손 보내기: 가까운 홀드·발판(7할) · 벽면의 아무 데(3할)
        const P = pts(ctr.clone().add(V(0, 0.5, 0)), 1.1), p = P.length && rnd() < 0.7 ? P[Math.floor(rnd() * P.length)].clone() : V(b.pos.x + (rnd() - 0.5) * 1.2, b.pos.y + 0.6 + rnd() * 1.5, front(C.holds[0]).z - 0.14);
        if (K.on && K.hands[i].st === 'hold') cmd.push({ type: 'hand', i, p: p.toArray(), pick: true }); else if (!drag[i]) { cmd.push({ type: 'hand', i, p: p.toArray(), hold: true }); drag[i] = p.toArray(); dragT[i] = Math.round((0.08 + rnd() * 0.9) * 120); } }
      else if (r < 0.78) { const P = pts(ctr.clone().add(V(0, -0.6, 0)), 1.0), p = P.length && rnd() < 0.7 ? P[Math.floor(rnd() * P.length)].clone().add(V(0, -0.012, 0)) : V(b.pos.x + (rnd() - 0.5) * 1.0, b.pos.y + rnd() * 0.9, front(C.holds[0]).z - 0.14); cmd.push({ type: 'foot', i, p: p.toArray() }); }
      // MASHRJ=1(p3d-0.17.4): 놓기의 절반을 "두 손 놓기 + Space"(같은 걸음 · 앞뒤 0.1초 안)로 — 두 손 놓고 발로 뛰기를 막 누르기로 잰다
      else if (r < 0.88 && E.MASHRJ && rnd() < 0.5) { cmd.push({ type: 'release', limb: 'hand', i: 0 }, { type: 'release', limb: 'hand', i: 1 }); keys = { ...keys, jump: true }; keyT = Math.min(keyT, Math.round((0.05 + rnd() * 0.3) * 120)); }
      else if (r < 0.88) cmd.push({ type: 'release', limb: rnd() < 0.5 ? 'hand' : 'foot', i });
      // MASHPJ=1(p3d-0.17.17): Space를 길게도 누른다(0.05~1.6초 — 파워 점프의 앉기·게이지가 실제로 불리게. 난수의 차례는 같다)
      else if (r < 0.94) { keys = { ...keys, jump: true }; const q = rnd(); keyT = E.MASHPJ ? Math.round((0.05 + q * 1.55) * 120) : Math.min(keyT, Math.round((0.05 + q * 0.3) * 120)); }
      else if (!K.on && b.onGround) { // 땅에 내려와 있으면 다시 시작 홀드를 잡으러 간다(막 누르기를 벽에서 잇는다)
        const h = st[0], p = front(h); cmd.push({ type: 'hand', i, p: p.toArray() }); } }
    if (!step(cmd)) break; }
  // 끝: 입력을 모두 놓고 5초 — 그대로 굳어 있나, W로 움직이나
  keys = {}; for (const i of [0, 1]) if (drag[i]) { drag[i] = null; step([{ type: 'handUp', i }]); }
  for (let k = 0; k < 360; k++) step([]); const K = sim.climb, b = sim.body, snap = () => `${K.on}|${K.hands.map(h => h.st)}|${K.feet.map(f => f.st)}`, s0 = snap(), y0 = b.pos.y; for (let k = 0; k < 240; k++) step([]);
  const hipY = rig.bones.hips.getWorldPosition(V(0, 0, 0)).y - floorAt();
  if (K.on && snap() === s0 && Math.abs(b.pos.y - y0) < 0.01) { keys = { cy: 1 }; for (let k = 0; k < 240; k++) step([]); keys = {}; const up = b.pos.y - y0; if (K.on && up < 0.03 && hipY < 0.75) { R.끼임 = 1; mark('끼임', `골반 ${f2(hipY)}m · W 2초에 ${Math.round(up * 100)}cm · 손 ${K.hands.map(h => h.st).join('/')} · 발 ${K.feet.map(f => f.st + (f.box ? ':' + f.box.kind : '')).join('/')}`); } }
  R.sits.forEach(x => { x.dur = +x.dur.toFixed(2); });
  R.끝 = `${K.on ? '벽' : b.onGround ? '땅' : '공중'} y ${f2(b.pos.y)} 골반 ${f2(rig.bones.hips.getWorldPosition(V(0, 0, 0)).y - floorAt())}`; R.주저앉음초 = +R.주저앉음초.toFixed(1);
  R.파워점프 = K.log.filter(e => e.type === 'push' && e.k !== undefined).length; R.앉기 = K.log.filter(e => e.type === 'sit').length;
  R.발로뛰기 = K.log.filter(e => e.type === 'rjump').length; R.두손놓음 = K.log.filter(e => e.type === 'rjSnap').length; // p3d-0.17.4: 두 손 놓고 발로 뛰기가 실제로 불렸는지(옵션 켬·끔의 결과가 같을 때 확인)
  const bad = R.묻힘걸음 || R.주저앉음횟수 || R.튐 || R.숫자깨짐 || R.끼임;
  if (E.REC && bad) { fs.mkdirSync(E.REC, { recursive: true }); fs.writeFileSync(path.join(E.REC, `mash_${courseId}_s${seed}.json`), JSON.stringify({ course: courseId, seed, startPos: C.startPos, startYaw: C.startYaw, inputs: rec })); }
  if (E.SHOW && +E.SHOW === seed) for (const l of ev) console.log('    ' + l);
  return R;
}
const courses = (E.COURSE || 'first_steps,side_shift,recover_feet').split(','), tot = { n: 0, 발로뛰기: 0, 두손놓음: 0, 묻힘: 0, 묻힘걸음: 0, 묻힘최대cm: 0, 주저앉음: 0, 주저앉음초: 0, 튐: 0, 튐최대cm: 0, 숫자깨짐: 0, 끼임: 0, 깨끗: 0 };
const allSits = []; for (const c of courses) for (const s of seeds) { const r = run(c, s); for (const x of r.sits) allSits.push({ course: c, seed: s, ...x }); tot.n++; tot.묻힘 += r.묻힘걸음 ? 1 : 0; tot.묻힘걸음 += r.묻힘걸음; tot.묻힘벽 = (tot.묻힘벽 || 0) + (r.묻힘벽 || 0); tot.묻힘땅 = (tot.묻힘땅 || 0) + (r.묻힘땅 || 0); tot.묻힘최대cm = Math.max(tot.묻힘최대cm, r.묻힘최대cm); tot.주저앉음 += r.주저앉음횟수 ? 1 : 0; tot.주저앉음초 += r.주저앉음초; tot.튐 += r.튐 ? 1 : 0; tot.튐최대cm = Math.max(tot.튐최대cm, r.튐최대cm); tot.숫자깨짐 += r.숫자깨짐 ? 1 : 0; tot.끼임 += r.끼임;
  const bad = r.묻힘걸음 || r.주저앉음횟수 || r.튐 || r.숫자깨짐 || r.끼임; if (!bad) tot.깨끗++; tot.발로뛰기 += r.발로뛰기 || 0; tot.두손놓음 += r.두손놓음 || 0; tot.파워점프 = (tot.파워점프 || 0) + (r.파워점프 || 0); tot.앉기 = (tot.앉기 || 0) + (r.앉기 || 0);
  console.log(`${bad ? 'FAIL' : 'PASS'}  ${c} 씨앗 ${s} · 끝 ${r.끝}${bad ? ` · ${Object.entries(r.first).map(([k, v]) => `${k}(처음 ${v})`).join(' · ')} · 묻힘 ${r.묻힘걸음}걸음(최대 ${r.묻힘최대cm}cm ${r.묻힘뼈}) · 주저앉음 ${r.주저앉음횟수}번 ${r.주저앉음초}초 · 튐 ${r.튐}(최대 ${r.튐최대cm}cm) · 끼임 ${r.끼임}` : ''}`); }
console.log(`[합] ${tot.n}번(${T}초씩) · 깨끗 ${tot.깨끗} · 묻힘 ${tot.묻힘}번(${tot.묻힘걸음}걸음 = 벽 ${tot.묻힘벽 || 0} + 땅·공중 ${tot.묻힘땅 || 0} · 최대 ${tot.묻힘최대cm}cm) · 주저앉음 ${tot.주저앉음}번(${tot.주저앉음초.toFixed(1)}초) · 튐 ${tot.튐}번(최대 ${tot.튐최대cm}cm) · 끼임 ${tot.끼임} · 숫자 깨짐 ${tot.숫자깨짐} · 두 손 놓음(발판 디딤) ${tot.두손놓음}번 · 발로 뛰기 ${tot.발로뛰기}번`);
if (tot.앉기) console.log(`[파워 점프] 앉기 시작 ${tot.앉기}번 · 벽에서 뜀 ${tot.파워점프}번`);
// 주저앉음의 갈래(p3d-0.17.4 뒤): 낮아진 때가 앞선 발로 뛰기에서 3초 안 / 벽 등반 시작에서 3초 안 / 그 밖 — 초는 낮아진 때부터의 길이(1.5초 포함, 위 합계의 "주저앉음 초"는 1.5초를 넘긴 몫)
{ const g = x => x.sinceRj <= 3 ? '뛴 뒤 3초 안' : x.sinceEnter <= 3 ? '벽에 다시 붙은 뒤 3초 안' : '그 밖'; const agg = {}; for (const x of allSits) { const k = g(x); agg[k] = agg[k] || { n: 0, s: 0 }; agg[k].n++; agg[k].s += x.dur; }
  console.log('[주저앉음 갈래] ' + Object.entries(agg).map(([k, v]) => `${k} ${v.n}번 ${v.s.toFixed(1)}초`).join(' · '));
  if (E.SITS) fs.writeFileSync(E.SITS, JSON.stringify(allSits, null, 1)); }
