// #162(p3d-0.17.26 뒤) 깊이 2 갈래 탐색 — 스크립트 입력: gym_bot REC 기록을 T초까지 다시 튼 뒤 발 옮기기(+W)를 두 번까지 이어, 목표 홀드에 손이 닿는(미리보기 → 실제로 보냄) 길이 있는지
// IN=rec.json(gym_bot COURSE=… SEED=… REC=파일) T=초 TGT=홀드 이름 HAND=0|1|auto(auto = TGT를 잡지 않은 손 — 맞잡기) [K=4 (1단에서 이어 볼 갈래 수)] [WT=1.5]
import fs from 'fs'; import { pathToFileURL } from 'url';
const P = new URL('../', import.meta.url).pathname, imp = f => import(pathToFileURL(P + 'src/' + f).href);
await import(pathToFileURL(P + 'test/provenance.mjs').href);
const { buildCharacter } = await imp('rig.js'), { makeGymData } = await imp('world.js'), { makeSim } = await imp('sim.js'), { probeHand, probeFoot, limbState } = await imp('climb.js'), { arenaGripPoint, arenaSupport } = await imp('arena.js');
const E = process.env, R = JSON.parse(fs.readFileSync(E.IN, 'utf8')), WD = JSON.parse(fs.readFileSync(P + 'docs/벽_능선컵_GPT_p3d-0.17.26.json', 'utf8')), CLIPS = JSON.parse(fs.readFileSync(P + 'assets_local/clips.json', 'utf8')), rig = buildCharacter();
let HAND = +E.HAND; const T0 = Math.round(+E.T * 120), WT = Math.round(+(E.WT || 1.5) * 120), KB = +(E.K || 4);
const gripPt = h => h.arenaRotation ? arenaGripPoint(h, 0) : h.min.clone().add(h.max).multiplyScalar(0.5).setY(h.max.y);
const footPt = f => f.arenaRotation && f.arenaRotation.v.y >= 0.66 ? arenaSupport(f, f.arenaRotation.origin.clone().addScaledVector(f.arenaRotation.normal, f.arenaRotation.half.z * 0.5), Infinity).p : f.min.clone().add(f.max).multiplyScalar(0.5).setY(f.max.y);
const short = pr => pr.ok ? 0 : (/(\d+)cm 모자람/.exec(pr.why || '') ? +/(\d+)cm 모자람/.exec(pr.why)[1] : 999);
const st = sim => { const L = limbState(sim.climb); return `손 ${L.hands.map(h => h.st === 'hold' ? h.box : h.st).join('/')} 발 ${L.feet.map(f => f.st === 'plant' ? f.box : f.st).join('/')} 몸y ${sim.body.pos.y.toFixed(2)}`; };
let look = null;
const run = (sim, k, extra = {}, cmd = null) => { for (let i = 0; i < k; i++) sim.step({ mx: 0, mz: 0, cxSign: 1, ...(look ? { look } : {}), ...extra, cmd: i === 0 && cmd ? cmd : [] }); };
function fresh() { const world = makeGymData(WD), C = world.courses.find(c => c.id === R.course), sim = makeSim(rig, world, CLIPS, null); sim.reset({ pos: R.startPos, yaw: R.startYaw });
  Object.assign(sim.opt, { wallRest: false, footAssist: false, grabAssist: true, poseAssist: true, posture: 'fb', easy: true, press: E.PRESS !== '0', autoBody: true, keepHold: false, linkPose: false });
  for (let k = 0; k < T0 && k < R.inputs.length; k++) sim.step(R.inputs[k]); look = R.inputs[Math.min(T0, R.inputs.length) - 1].look; return { world, C, sim }; }
// 한 갈래: 발 옮기기 줄(seq)을 넣고 W. 돌려주는 것: 끝 상태의 모자람·떨어짐·발이 뜻대로 디뎠나
function play(seq) { const S = fresh(), tgt = S.world.boxes.find(b => b.name === E.TGT), q = gripPt(tgt); const log = [];
  for (const [i, fn] of seq) { const f = S.world.boxes.find(b => b.name === fn), pr = probeFoot(S.sim, i, footPt(f)); if (!pr.ok) return { S, q, tgt, dead: `${i ? 'R' : 'L'}→${fn} 거부(${pr.why})`, log };
    run(S.sim, 1, {}, [{ type: 'foot', i, p: footPt(f).toArray() }]); run(S.sim, 144); const x = limbState(S.sim.climb).feet[i]; if (!(x.st === 'plant' && x.box === fn)) return { S, q, tgt, dead: `${i ? 'R' : 'L'}→${fn} 못 디딤(${x.why || x.st})`, log };
    if (!S.sim.climb.on) return { S, q, tgt, dead: '떨어짐', log };
    let m = 999; for (let k = 0; k < WT; k += 6) { run(S.sim, 6, { cy: 1 }); m = Math.min(m, short(probeHand(S.sim, HAND, q))); if (!m) break; } run(S.sim, 24); if (!S.sim.climb.on) return { S, q, tgt, dead: 'W 뒤 떨어짐', log };
    log.push(`${i ? 'R' : 'L'}→${fn}(W중 최소 ${m} · 몸y ${S.sim.body.pos.y.toFixed(2)} ${S.sim.climb.upWhy || ''})`); }
  return { S, q, tgt, sh: short(probeHand(S.sim, HAND, q)), log }; }
function sendHand(r) { const { S, q, tgt } = r; run(S.sim, 1, {}, [{ type: 'hand', i: HAND, p: q.toArray(), pick: limbState(S.sim.climb).hands[HAND].st === 'hold' }]);
  for (let k = 0; k < 40; k++) { run(S.sim, 10); const x = limbState(S.sim.climb).hands[HAND]; if (x.st === 'hold' && x.box === tgt.name) { run(S.sim, 60); return limbState(S.sim.climb).hands[HAND].box === tgt.name ? '잡음' : '잡은 뒤 놓침'; } if (!S.sim.climb.on) return '떨어짐'; if (x.st === 'free' && !x.arm && k > 2) return '못 잡음(' + (x.why || '-') + ')'; }
  return '못 잡음(' + (limbState(S.sim.climb).hands[HAND].why || '-') + ')'; }
const cands = (S, prev) => { const out = []; const Lf = limbState(S.sim.climb).feet; for (const i of [0, 1]) for (const f of S.C.footholds) { if (Lf[i].st === 'plant' && Lf[i].box === f.name) continue; if (Lf[1 - i].st === 'plant' && Lf[1 - i].box === f.name) continue; if (probeFoot(S.sim, i, footPt(f)).ok) out.push([i, f.name]); } return out; };
if (E.HAND === 'auto') { const S0 = fresh(), L0 = limbState(S0.sim.climb).hands; HAND = L0[0].st === 'hold' && L0[0].box === E.TGT ? 1 : 0; }
const b0 = play([]); console.log(`[깊이 2] ${R.course} T=${E.T} 목표 ${E.TGT} ${HAND ? '오른손' : '왼손'} · 지금 ${st(b0.S.sim)} · 모자람 ${b0.sh}`);
const res = []; { const r = play([]); for (let k = 0; k < Math.round(1.5 * 120); k += 6) run(r.S.sim, 6, { cy: 1 }); run(r.S.sim, 24); const sh = short(probeHand(r.S.sim, HAND, r.q)); res.push({ seq: 'W만 1.5초 더', sh, got: sendHand(r) }); }
const c1 = cands(b0.S); console.log('1단 후보', c1.map(([i, f]) => (i ? 'R:' : 'L:') + f).join(' '));
const L1 = []; for (const c of c1) { const r = play([c]); const e = { seq: [c], sh: r.dead ? 999 : r.sh, dead: r.dead, log: r.log }; if (!r.dead && r.sh <= 3) e.got = sendHand(r); L1.push(e); res.push({ seq: r.log.join(' ') || `${c[0] ? 'R' : 'L'}→${c[1]}`, sh: e.sh, dead: r.dead, got: e.got }); }
const best = L1.filter(e => !e.dead && !(e.got === '잡음')).sort((a, b) => a.sh - b.sh).slice(0, KB);
for (const e of best) { const r0 = play(e.seq); for (const c of cands(r0.S)) { const r = play([...e.seq, c]); const x = { seq: r.log.join(' ') || 'x', sh: r.dead ? 999 : r.sh, dead: r.dead }; if (!r.dead && r.sh <= 3) x.got = sendHand(r); res.push(x); } }
for (const r of res.sort((a, b) => (a.got === '잡음' ? -1 : 0) - (b.got === '잡음' ? -1 : 0) || a.sh - b.sh)) console.log(JSON.stringify(r));
console.log('잡음', res.filter(r => r.got === '잡음').length, '/', res.length);
