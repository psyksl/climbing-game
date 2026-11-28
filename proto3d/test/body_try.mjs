// 몸 쓰기로 살아나는 거부를 센다(p3d-0.16.0, 사용자 지시 2026-11-28: "상체·하체를 뒤로 빼면 갈 수 있는지, 몸을 틀면 갈 수 있는지 계산해서 보조가 동작해야 한다").
// **스크립트 입력이다(사람 손 아님).** 상태·표본 = limb_twist와 같다(코스의 시작 두 홀드 + 다음 홀드 d개를 잡은 상태에서, 둘레 안의 모든 홀드 × 두 손 · 모든 상자 윗면 × 두 발).
// 지금 판정(미리보기 probeHand·probeFoot = 명령과 같은 판정)이 거부하는 것만 골라, 몸을 쓴 자세를 전신 자세 풀이로 풀어 같은 판정으로 다시 본다(climb.js bodyTry — 상태를 바꾸지 않는다).
//   통로: 가 있는 자세(place — 몸 쓰기 없이 "그 손·발이 거기 있다"로 풀기) · 몸 전체 빼기(out) · 골반만 빼기(hip) · 가슴 숙임/젖힘(lean) · 틀기(tw) · 옆(side) · 위아래(up) · 묶음
//   "살아남" = 그 손·발의 판정이 통과하고, 버티던 다른 손·발도 길이·걸림·범위를 지킨다. **끝 자세만 본 것이다 — 가는 길과 그 뒤의 힘(버티는가)은 보지 않았다.** 실제로 되는지는 따로 잰다.
// 사용: [MODE=clip] [DEPTH=3] [COURSES=green,black] [FEET=0] [OUT=파일.jsonl] node test/body_try.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter } = await imp('rig.js'), { makeGym } = await imp('world.js'), { makeSim } = await imp('sim.js'), { probeHand, probeFoot, bodyTry } = await imp('climb.js'), THREE = await import('three');
const E = process.env, CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter();
const world = makeGym(), DEPTH = +(E.DEPTH || 3), R = +(E.R || 1.15);
console.log(provLine(prov()), `· 깊이 ${DEPTH} · 둘레 ${R}m · 스크립트 입력(사람 손 아님)`);
const IDS = (E.COURSES || world.courses.map(c => c.id).join(',')).split(',');
const front = (b, n) => { const c = b.min.clone().add(b.max).multiplyScalar(0.5), half = Math.abs(n.x) * (b.max.x - b.min.x) / 2 + Math.abs(n.z) * (b.max.z - b.min.z) / 2; return c.addScaledVector(n, half).setY(b.max.y); };
function state(C, d) { const sim = makeSim(rig, world, CLIPS), n = new THREE.Vector3(...C.frame.n), holds = world.boxes.filter(b => b.course === C.id && b.role !== 'foot').sort((a, b) => a.seq - b.seq);
  sim.reset({ pos: C.startPos, yaw: C.startYaw }); Object.assign(sim.opt, { posture: 'fb', grabAssist: true, poseAssist: true, easy: E.EASY === '1', press: true, footAssist: true, wallRest: false, linkPose: true, planReach: true, autoGuard: true });
  if (!globalThis.__optLine) console.log(globalThis.__optLine = provOptLine(sim));
  let look = null; const step = (k, cmd = []) => { for (let i = 0; i < k; i++) sim.step({ mx: 0, mz: 0, cxSign: 1, ...(look ? { look } : {}), cmd: i ? [] : cmd }); };
  step(12); for (let j = 0; j < 2 + d; j++) { if (j >= holds.length) return null; const p = front(holds[j], n), i = j % 2; look = p.toArray(); if (j >= 2) step(30); step(j < 2 ? 90 : 150, [{ type: 'hand', i, p: p.toArray() }]); const h = sim.climb.hands[i]; if (!(h.st === 'hold' && h.edge && h.edge.box === holds[j])) return null; }
  step(60); return { sim, n }; }
// 통로(이름 → 몸 쓰기 값들. 작은 것부터 — 처음 통과한 것을 적는다)
const D = Math.PI / 180, CH = {
  '가 있는 자세': [{}],
  '몸 빼기': [{ out: 0.08 }, { out: 0.16 }, { out: 0.24 }, { out: 0.32 }],
  '골반 빼기': [{ hip: 0.06 }, { hip: 0.12 }, { out: 0.08, hip: 0.10 }, { out: 0.16, hip: 0.12 }],
  '상체 젖힘·숙임': [{ lean: -15 * D }, { lean: -30 * D }, { lean: 15 * D }, { lean: 30 * D }, { out: 0.12, lean: -20 * D }, { out: 0.12, lean: 20 * D }],
  '왼쪽으로 틀기': [{ tw: 20 * D }, { tw: 40 * D }, { tw: 30 * D, out: 0.10 }, { tw: 45 * D, out: 0.18 }],
  '오른쪽으로 틀기': [{ tw: -20 * D }, { tw: -40 * D }, { tw: -30 * D, out: 0.10 }, { tw: -45 * D, out: 0.18 }],
  '옆으로(A·D)': [{ side: 0.08 }, { side: -0.08 }, { side: 0.16 }, { side: -0.16 }, { side: 0.26 }, { side: -0.26 }],
  '위아래(W·S)': [{ up: 0.08 }, { up: 0.16 }, { up: 0.26 }, { up: -0.08 }, { up: -0.16 }, { up: -0.26 }],
  '묶음': [{ up: 0.12, out: 0.12 }, { up: 0.12, tw: 30 * D }, { up: 0.12, tw: -30 * D }, { side: 0.12, tw: 30 * D }, { side: -0.12, tw: -30 * D }, { side: 0.12, out: 0.12 }, { side: -0.12, out: 0.12 }, { up: -0.12, out: 0.16 }, { up: 0.2, side: 0.15 }, { up: 0.2, side: -0.15 }] };
const POSE = ['가 있는 자세', '몸 빼기', '골반 빼기', '상체 젖힘·숙임', '왼쪽으로 틀기', '오른쪽으로 틀기'], rows = [], t0 = Date.now(); let nTry = 0;
const cls = w => (/^닿지 않음|^발이 닿지/.test(w) ? '거리' : /올라가지 않음|접을 수 없음/.test(w) ? '다리 범위' : /다른 팔|몸에 막혀|머리|몸통/.test(w) ? '제 몸·다른 팔' : /턱에 걸려|벽·턱|길이 막힘/.test(w) ? '지형' : /손목/.test(w) ? '손목' : '그 밖');
for (const id of IDS) { const C = world.courses.find(c => c.id === id); if (!C) continue;
  for (let d = 0; d <= DEPTH; d++) { const S0 = state(C, d); if (!S0) break; const sim = S0.sim, K = sim.climb, b0 = sim.body.pos, chest = b0.clone().add(new THREE.Vector3(0, 1.3, 0)), hip = b0.clone().add(new THREE.Vector3(0, 0.9, 0));
    const cand = world.boxes.filter(b => !b.stair && !b.hidden && b.kind !== 'floor' && b.kind !== 'wall' && b.max.y - b.min.y < 0.3), list = [];
    for (const b of cand.filter(b => front(b, S0.n).distanceTo(chest) < R)) for (const i of [0, 1]) list.push(['hand', i, b]);
    if (E.FEET !== '0') for (const b of cand.filter(b => front(b, S0.n).distanceTo(hip) < 1.05 && b.max.y < chest.y)) for (const i of [0, 1]) list.push(['foot', i, b]);
    for (const [limb, i, b] of list) { const L = limb === 'hand' ? K.hands[i] : K.feet[i]; if (limb === 'hand' ? (L.st === 'hold' && L.edge && L.edge.box === b) : (L.st === 'plant' && L.box === b)) continue;
      const p = limb === 'hand' ? front(b, S0.n) : b.min.clone().add(b.max).multiplyScalar(0.5).setY(b.max.y), pr = limb === 'hand' ? probeHand(sim, i, p) : probeFoot(sim, i, p), row = { course: id, d, limb, i, box: b.name, ok0: !!pr.ok, why0: pr.why || '', cls: pr.ok ? '' : cls(pr.why || ''), by: {}, first: null };
      if (!pr.ok && !/아님$/.test(pr.why || '')) { const t = bodyTry(sim, limb, i, p, {}, false); row.same = t ? (t.ok ? 'ok' : (t.why || t.others.join('/'))) : '-';
        for (const [nm, adjs] of Object.entries(CH)) for (const a of adjs) { const r = bodyTry(sim, limb, i, p, a, true); nTry++; if (r && r.ok) { row.by[nm] = a; if (!row.first) row.first = nm; break; } } }
      rows.push(row); } } }
if (E.OUT) fs.writeFileSync(E.OUT, rows.map(r => JSON.stringify(r)).join('\n') + '\n');
console.log(`표본 ${rows.length} · 몸 쓰기 시험 ${nTry}번 · ${((Date.now() - t0) / 1000).toFixed(0)}초`);
for (const limb of ['hand', 'foot']) { const rs = rows.filter(r => r.limb === limb), rej = rs.filter(r => !r.ok0 && !/아님$/.test(r.why0)); if (!rs.length) continue;
  console.log(`\n[${limb === 'hand' ? '손' : '발'}] 표본 ${rs.length} · 지금 판정 통과 ${rs.filter(r => r.ok0).length} · 거부 ${rej.length}(그 밖 ${rs.length - rs.filter(r => r.ok0).length - rej.length} = 잡을·디딜 자리가 아님)`);
  const any = r => Object.keys(r.by).length > 0, pose = r => POSE.some(k => r.by[k]);
  console.log(`  거부 ${rej.length} 가운데: 자세만 써서(몸의 자리는 그대로·빼기 포함) 살아남 ${rej.filter(pose).length} · 몸을 옮겨야(옆·위아래·묶음) 살아남 ${rej.filter(r => any(r) && !pose(r)).length} · 어느 것으로도 안 됨 ${rej.filter(r => !any(r)).length}`);
  console.log('  통로별(그 통로만으로 살아나는 수 — 겹친다): ' + Object.keys(CH).map(k => `${k} ${rej.filter(r => r.by[k]).length}`).join(' · '));
  for (const c of ['거리', '다리 범위', '제 몸·다른 팔', '지형', '손목', '그 밖']) { const g = rej.filter(r => r.cls === c); if (!g.length) continue; console.log(`  까닭 "${c}" ${g.length}: 자세만 ${g.filter(pose).length} · 몸 옮김 ${g.filter(r => any(r) && !pose(r)).length} · 안 됨 ${g.filter(r => !any(r)).length} | ` + Object.keys(CH).map(k => `${k} ${g.filter(r => r.by[k]).length}`).join(' · ')); }
  // 시험 함수가 지금 판정과 같은가(몸 쓰기 없이·가 있다고 치지 않고): 거부인데 통과로 나오는 수
  console.log(`  [확인] 몸 쓰기 없이 지금 자세 그대로 본 시험이 "통과"라고 한 것 ${rej.filter(r => r.same === 'ok').length} / ${rej.length}(0에 가까워야 한다 — 다르면 시험 함수가 판정과 어긋난 것)`); }
