// #162(p3d-0.17.26 뒤) W 길이 쓸기 — 스크립트 입력: gym_bot REC 기록을 T초까지 다시 튼 뒤 SEQ의 발을 차례로 디디고(WMID초 W) W를 N초 누른 뒤 손을 보냄(W 뗌 / 뻗는 동안 W) · 손이 풀린·발이 뜬 사건을 EV로
// IN=rec.json T=초 TGT=홀드 HAND=0|1 SEQ='[[1,"발 이름"],…]' [NS=0.3,0.4,…] [WMID=초]
import fs from 'fs'; import { pathToFileURL } from 'url';
const P = new URL('../', import.meta.url).pathname, imp = f => import(pathToFileURL(P + 'src/' + f).href);
await import(pathToFileURL(P + 'test/provenance.mjs').href);
const { buildCharacter } = await imp('rig.js'), { makeGymData } = await imp('world.js'), { makeSim } = await imp('sim.js'), { probeHand, probeFoot, limbState } = await imp('climb.js'), { arenaGripPoint, arenaSupport } = await imp('arena.js');
const E = process.env, R = JSON.parse(fs.readFileSync(E.IN, 'utf8')), WD = JSON.parse(fs.readFileSync(P + 'docs/벽_능선컵_GPT_p3d-0.17.26.json', 'utf8')), CLIPS = JSON.parse(fs.readFileSync(P + 'assets_local/clips.json', 'utf8')), rig = buildCharacter();
const T0 = Math.round(+E.T * 120), HAND = +E.HAND, WT = Math.round(+(E.WT || 1.5) * 120), KB = +(E.K || 4);
const gripPt = h => h.arenaRotation ? arenaGripPoint(h, 0) : h.min.clone().add(h.max).multiplyScalar(0.5).setY(h.max.y);
const footPt = f => f.arenaRotation && f.arenaRotation.v.y >= 0.66 ? arenaSupport(f, f.arenaRotation.origin.clone().addScaledVector(f.arenaRotation.normal, f.arenaRotation.half.z * 0.5), Infinity).p : f.min.clone().add(f.max).multiplyScalar(0.5).setY(f.max.y);
const short = pr => pr.ok ? 0 : (/(\d+)cm 모자람/.exec(pr.why || '') ? +/(\d+)cm 모자람/.exec(pr.why)[1] : 999);
const st = sim => { const L = limbState(sim.climb); return `손 ${L.hands.map(h => h.st === 'hold' ? h.box : h.st).join('/')} 발 ${L.feet.map(f => f.st === 'plant' ? f.box : f.st).join('/')} 몸y ${sim.body.pos.y.toFixed(2)}`; };
let look = null;
const run = (sim, k, extra = {}, cmd = null) => { for (let i = 0; i < k; i++) { sim.step({ mx: 0, mz: 0, cxSign: 1, ...(look ? { look } : {}), ...extra, cmd: i === 0 && cmd ? cmd : [] }); for (const e of sim.climb.events) if (e.type === "slip" || e.type === "lift" || e.type === "release") console.log("  EV", (sim.tick / 120).toFixed(2), e.type, e.limb || "", e.i ?? "", e.why || ""); } };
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
// W를 N초 누른 뒤 손 보냄(뻗는 동안 W 유지/뗌) — SEQ의 발은 W 없이 차례로 디딤
function sendHandW(S, q, tgt, keepW) { run(S.sim, 1, keepW ? { cy: 1 } : {}, [{ type: 'hand', i: HAND, p: q.toArray(), pick: limbState(S.sim.climb).hands[HAND].st === 'hold' }]);
  for (let k = 0; k < 40; k++) { run(S.sim, 10, keepW && k < 12 ? { cy: 1 } : {}); const x = limbState(S.sim.climb).hands[HAND]; if (x.st === 'hold' && x.box === tgt.name) { run(S.sim, 60); return limbState(S.sim.climb).hands[HAND].box === tgt.name ? '잡음' : '잡은 뒤 놓침'; } if (!S.sim.climb.on) return '떨어짐'; if (x.st === 'free' && !x.arm && k > 2) return '못 잡음(' + (x.why || '-') + ')'; }
  return '못 잡음(' + (limbState(S.sim.climb).hands[HAND].why || '-') + ')'; }
const SEQ = JSON.parse(E.SEQ || '[]'), NS = (E.NS || '0.3,0.4,0.5,0.6,0.7,0.8,1.0,1.2').split(',').map(Number), WMID = +(E.WMID || 0);
let n = 0, tot = 0;
for (const keepW of [false, true]) for (const N of NS) { const S = fresh(), tgt = S.world.boxes.find(b => b.name === E.TGT), q = gripPt(tgt); let dead = null;
  for (const [i, fn] of SEQ) { const f = S.world.boxes.find(b => b.name === fn); run(S.sim, 1, {}, [{ type: 'foot', i, p: footPt(f).toArray() }]); run(S.sim, 144); const x = limbState(S.sim.climb).feet[i]; if (!(x.st === 'plant' && x.box === fn)) { dead = `${fn} 못 디딤(${x.why || x.st})`; break; } if (WMID) run(S.sim, Math.round(WMID * 120), { cy: 1 }); }
  if (dead) { console.log('dead', dead); continue; }
  run(S.sim, Math.round(N * 120), { cy: 1 }); const sh = short(probeHand(S.sim, HAND, q)); const got = sendHandW(S, q, tgt, keepW); tot++; if (got === '잡음') n++;
  console.log(`W ${N}s ${keepW ? '뻗는 동안 W' : 'W 뗌'} · 보낼 때 모자람 ${sh} · ${got} · ${st(S.sim)}`); }
console.log('잡음', n, '/', tot);
