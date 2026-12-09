// 파워 점프 — 바닥의 입력 순서(p3d-0.17.17, 스크립트 입력 — 사람 손 아님). 장면마다 골반이 한 걸음에 가장 크게 옮겨 간 양(튐)과 그 걸음, 오른 높이를 잰다.
//   tap = 짧게 · full = 1.1초 · airHold = 뛰어 떠 있는 동안 다시 눌러 착지를 지나 1초 누름 · landTap = 착지 직후 짧게 · walkHold = 걸으며 1.1초 · runTap = 달리며 짧게 · crouchHold = 웅크린 채(C) 1.1초 · dropHold = 누른 채 걸어서 발판 끝에서 떨어짐
// 사용: [MODE=clip] [POWERJUMP=1] [SCN=…] [VERB=1] node test/pjump_ground.mjs
import { prov, provLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter } = await imp('rig.js'), { makeGymData } = await imp('world.js'), { makeSim } = await imp('sim.js'), THREE = await import('three');
const E = process.env, CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter();
const world = makeGymData(JSON.parse(fs.readFileSync(path.join(HERE, '../docs/벽_설계_p3d-0.17.1_GPT_수직수정.json'), 'utf8'))), C = world.courses[0], sim = makeSim(rig, world, CLIPS, null), V = (x, y, z) => new THREE.Vector3(x, y, z), f2 = v => (+v).toFixed(2);
console.log(provLine(prov()));
const SC = { tap: [[6, { jump: true }], [200, {}]], full: [[132, { jump: true }], [220, {}]], airHold: [[6, { jump: true }], [40, {}], [150, { jump: true }], [200, {}]], landTap: [[6, { jump: true }], [62, {}], [6, { jump: true }], [200, {}]],
  walkHold: [[60, { mz: 1 }], [132, { mz: 1, jump: true }], [200, { mz: 1 }]], runTap: [[120, { mz: 1, run: true }], [6, { mz: 1, run: true, jump: true }], [200, { mz: 1, run: true }]], crouchHold: [[60, { crouch: true }], [132, { crouch: true, jump: true }], [200, {}]],
  holdRelWalk: [[60, { jump: true }], [60, { jump: true, mz: 1 }], [200, { mz: 1 }]], twice: [[60, { jump: true }], [50, {}], [60, { jump: true }], [200, {}]] };
let bad = 0;
for (const name of (E.SCN || Object.keys(SC).join(',')).split(',')) { sim.reset({ pos: [C.startPos[0], 0, C.startPos[2] + 3], yaw: 0 }); Object.assign(sim.opt, { powerJump: E.POWERJUMP === '1' }); for (let i = 0; i < 60; i++) sim.step({ mx: 0, mz: 0, cmd: [] });
  const B = rig.bones, hip = () => B.hips.getWorldPosition(V(0, 0, 0)), b = sim.body; let hp = hip(), hop = 0, hopAt = '', top = 0, k = 0, vmax = 0, air = 0, slide = 0, hz0 = null, rel = null, dist = 0;
  for (const [n, inp] of SC[name]) for (let i = 0; i < n; i++, k++) { sim.step({ mx: 0, mz: 0, ...inp, cmd: [] }); const h = hip(), d = Math.abs(h.y - hp.y); if (d > hop) { hop = d; hopAt = `${k}걸음 ${b.onGround ? '땅' : '공중'}${b.push ? ' 밀기' : ''}${b.charging ? ' 앉기' : ''} ${sim.clip && sim.clip.act ? sim.clip.act.kind : ''}`; } hp = h; top = Math.max(top, b.pos.y); vmax = Math.max(vmax, b.vel.y); if (!b.onGround) air++;
    if (inp.jump && b.onGround && rel === null) { if (!hz0) hz0 = [b.pos.x, b.pos.z]; slide = Math.max(slide, Math.hypot(b.pos.x - hz0[0], b.pos.z - hz0[1])); } else if (hz0 && rel === null) rel = [b.pos.x, b.pos.z]; if (rel && !b.onGround) dist = Math.max(dist, Math.hypot(b.pos.x - rel[0], b.pos.z - rel[1]));
    if (E.VERB && E.VERB === name) console.log(`   ${k} 골반 ${f2(h.y)} Δ${(d * 100).toFixed(1)} 몸 ${f2(b.pos.y)} vy ${f2(b.vel.y)} ${b.onGround ? '땅' : '공중'} 앉기 ${f2(b.charge)} ${b.push ? '밀기 ' + f2(b.push.t) : ''} land ${f2(b.landImpact)} ${sim.clip && sim.clip.act ? `act ${sim.clip.act.kind} w ${f2(sim.clip.act.w)} tt ${f2(sim.clip.act.tt)}` : ''}`); }
  const okHop = hop < 0.045; if (!okHop) bad++;
  console.log(`${okHop ? '통과' : '실패'} · ${name}: 오른 높이 ${f2(top)}m · 위 속도 최대 ${f2(vmax)} · 뜬 걸음 ${air} · 골반이 한 걸음에 위아래로 가장 크게 ${(hop * 100).toFixed(1)}cm(${hopAt}) · 누르는 동안 땅에서 옮겨 감 ${(slide * 100).toFixed(1)}cm · 뗀 뒤 수평 ${f2(dist)}m`); }
console.log(`${bad ? '실패 ' + bad : '모두 통과'} · 기준: 골반 한 걸음 4.5cm 아래(초속 5.4m) · 스크립트 입력(사람 손 아님)`);
