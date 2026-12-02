// 꼭대기 모서리의 둘째 손(p3d-0.17.19 — 카드 7 실제 키·마우스: 완등 홀드에서 모서리로 오른손은 가는데 왼손이 12 ~ 19cm 모자라거나 "새 잡기를 취소"로 풀린다 11/12).
// 명령 수준(스크립트 입력 — 사람 손 아님). 시험 발판 위에서 완등 홀드를 두 손으로 잡고 발을 정한 발판에 디딘 뒤 발판을 치운다 → 오른손을 모서리로 → W를 WT초 누른 채 왼손을 모서리로.
//   발 구성(FEET): 12 = 왼발만 발12(카드 7 옛 시험의 엇갈린 자세 — 오른발은 뜸) · R12 = 오른발만 발12(같은 쪽) · L11 · 11+12 · 13+12 · 13+14 · 0 = 두 발 다 뜸. 첫 손이 안 잡히면 둘째 손은 보내지 않는다
// 사용: [WALL=벽.json] [FEET=12,11+12,13+12,13+14,0] [WT=0,0.3,0.6,1.2,2] [FIRST=1(먼저 보낼 손)] [W1=0(첫 손을 보내기 전에 W를 누르는 초 — 누른 채 보낸다)] [DX=0.2] [MODE=clip] [VERB=1] [TICK=n] node test/lip_second.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter } = await imp('rig.js'), { makeGymData } = await imp('world.js'), { makeSim } = await imp('sim.js'), THREE = await import('three');
const E = process.env, CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter();
const world = makeGymData(JSON.parse(fs.readFileSync(E.WALL || path.join(HERE, '../docs/벽_설계_p3d-0.17.1_GPT_수직수정.json'), 'utf8'))), C = world.courses.find(c => c.id === (E.COURSE || 'first_steps')), sim = makeSim(rig, world, CLIPS, null), V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => (+v).toFixed(2);
const top = C.holds.find(h => h.role === 'top'), wall = world.boxes.filter(b => b.kind === 'wall' && b.max.y > top.max.y && top.min.x > b.min.x && top.max.x < b.max.x).sort((a, b) => b.max.y - a.max.y)[0], x0 = (top.min.x + top.max.x) / 2;
const FEETS = (E.FEET || '12,11+12,13+12,13+14,0').split(','), WTS = (E.WT || '0,0.3,0.6,1.2,2').split(',').map(Number), FIRST = +(E.FIRST ?? 1), DX = +(E.DX || 0.2), W1 = +(E.W1 || 0);
const OPTS = { wallRest: false, footAssist: false, grabAssist: true, poseAssist: true, posture: 'fb', easy: true, press: true, autoBody: true, linkPose: true, planReach: true, autoGuard: true, bodyUse: true, bodyKeys: true, softGrip: true, bodyPass: true, sideStep: true, pickBack: true, kneeRoom: true, topClip: true, relJump: true, powerJump: true };
const tmpBox = o => { for (const w of [world, sim.world]) { const j = w.boxes.findIndex(b => b.name === '시험 발판'); if (j >= 0) w.boxes.splice(j, 1); if (o) w.boxes.push({ name: '시험 발판', min: V(...o.min), max: V(...o.max), kind: 'floor' }); w.edges = null; w.edgesN = -1; } };
const foothold = n => C.footholds.find(b => b.name.endsWith('발' + n)), fpt = b => [(b.min.x + b.max.x) / 2, b.max.y - 0.012, b.max.z], lip = dx => [x0 + dx, wall.max.y, wall.max.z];
console.log(provLine(prov())); let first = true; const K = () => sim.climb;
let inp = {}; const step = (k, cmd = []) => { for (let i = 0; i < k; i++) sim.step({ mx: 0, mz: 0, cxSign: 1, ...inp, cmd: i ? [] : cmd }); };
const sig = () => K().hands.map(h => (h.st === 'hold' ? (h.edge && h.edge.box === wall ? '모서리' : h.edge ? h.edge.box.name.replace('첫발 ', '') : 'hold') : h.st)).join('/') + ' · 발 ' + K().feet.map(f => (f.st === 'plant' && f.box ? f.box.name.replace('첫발 ', '') : f.st)).join('/');
const waitHand = (i, box, max = 480) => { let r = ''; const k0 = K().log.length; for (let k = 0; k < max && !r; k++) { step(1); const h = K().hands[i]; if (h.st === 'hold' && h.edge && h.edge.box === box) r = '잡음'; else if (k > 3 && h.st !== 'reach' && !h.arm && !h.planWait && !(h.use0 !== undefined && h.use0 !== null && !h.useDone)) r = (K().log.slice(k0).filter(e => e.limb === 'hand' && e.i === i && /reject|cancel|slip/.test(e.type)).pop() || {}).why || (h.st === 'hold' ? '옛 자리로 돌아감' : '빈손'); } return r || '시간 초과'; };
function prep(feet) { const plat = top.max.y - 1.84, z = top.max.z; tmpBox({ min: [x0 - 0.9, 0, z], max: [x0 + 0.9, plat, z + 1.6] }); sim.reset({ pos: [x0, plat, z + 0.42], yaw: C.startYaw }); Object.assign(sim.opt, OPTS); if (first) { console.log(provOptLine(sim)); first = false; } inp = {}; step(30);
  step(1, [{ type: 'hand', i: 0, p: [x0 - 0.15, top.max.y, top.max.z] }]); waitHand(0, top); step(1, [{ type: 'hand', i: 1, p: [x0 + 0.15, top.max.y, top.max.z] }]); waitHand(1, top); step(30);
  // 발 구성의 글자: 숫자만 = 왼발부터 차례로(12 = 왼발만 발12 · 11+12 = 왼발 발11 + 오른발 발12) · L·R을 붙이면 그 발(R12 = 오른발만 발12 · L11+R12)
  const plan = feet === '0' ? [] : feet.split('+').map((t, k) => (/^[LR]/.test(t) ? [t[0] === 'R' ? 1 : 0, +t.slice(1)] : [k, +t]));
  for (const [i, n] of plan) { const b = foothold(n); step(1, [{ type: 'foot', i, p: fpt(b) }]); for (let k = 0; k < 360 && !(K().feet[i].st === 'plant' && K().feet[i].box === b); k++) step(1); step(20); }
  tmpBox(null); const rel = [0, 1].filter(i => !plan.some(p => p[0] === i)).map(i => ({ type: 'release', limb: 'foot', i })); step(1, rel); step(90); return sig(); }
const tab = {};
for (const feet of FEETS) for (const wt of WTS) { const s0 = prep(feet), y0 = sim.body.pos.y, o = 1 - FIRST;
  inp = W1 ? { cy: 1 } : {}; step(Math.round(W1 * 120)); const k00 = K().log.length; step(1, [{ type: 'hand', i: FIRST, p: lip(FIRST ? DX : -DX) }]); const r1 = waitHand(FIRST, wall); inp = {}; step(24);
  const ev1 = K().log.slice(k00).filter(e => !/^(try|plan|bump)$/.test(e.type)).map(e => `${e.type}${e.limb ? '/' + e.limb + (e.i ?? '') : ''}${e.why ? ' ' + e.why : ''}${e.blk ? ' ' + JSON.stringify(e.blk).slice(0, 140) : ''}`); const y1 = sim.body.pos.y, s1 = sig();
  // W를 wt초 누른 채 다른 손을 보내고, 결과가 날 때까지 W를 누르고 있는다(카드 7의 시험과 같다)
  inp = { cy: 1 }; step(Math.round(wt * 120)); const y2 = sim.body.pos.y, pr = sim.probe ? sim.probe('hand', o, lip(o ? DX : -DX)) : null, k0 = K().log.length; if (r1 === '잡음') step(1, [{ type: 'hand', i: o, p: lip(o ? DX : -DX) }]); const r2 = r1 === '잡음' ? waitHand(o, wall) : '-'; inp = {}; step(60);
  const both = K().hands.every(h => h.st === 'hold' && h.edge && h.edge.box === wall), ev = K().log.slice(k0).filter(e => !/^(try|plan|blk|bump)$/.test(e.type)).map(e => `${e.type}${e.limb ? '/' + e.limb + (e.i ?? '') : ''}${e.why ? ' ' + e.why : ''}`);
  const key = feet; tab[key] = tab[key] || { ok: 0, n: 0 }; tab[key].n++; if (both) tab[key].ok++;
  const fell = !K().on && sim.body.pos.y < y0 - 0.5; if (fell) tab[key].fell = (tab[key].fell || 0) + 1;
  console.log(`[발 ${feet} · W ${wt}초] 준비 ${s0} · 몸 ${f2(y0)} → 첫 손 ${r1}(${f2(y1)}) → W 뒤 ${f2(y2)} → 둘째 손 ${r2} · 끝 ${sig()} 몸 ${f2(sim.body.pos.y)} · ${both ? '두 손 모서리' : '실패'}`);
  if (E.VERB) console.log('     첫 손: ' + ev1.slice(0, 8).join(' | ').slice(0, 500) + '\n     둘째 손: ' + ev.slice(0, 12).join(' | ').slice(0, 500)); }
console.log(Object.entries(tab).map(([k, v]) => `발 ${k}: 두 손 모서리 ${v.ok}/${v.n}${v.fell ? ' · 떨어짐 ' + v.fell : ''}`).join(' · '));
console.log(`[실제 설정] ${C.name || C.id} · 완등 홀드 윗면 ${f2(top.max.y)} · 모서리 ${f2(wall.max.y)}(${wall.name}) · 먼저 보낸 손 ${FIRST ? '오른손' : '왼손'} · 손 사이 ${DX * 2}m · 스크립트 입력(사람 손 아님)`);
