// 바닥에 선 채 시작 홀드의 첫 잡기(p3d-0.17.18 — 카드 7 실제 키·마우스의 "팔이 턱에 걸려 닿지 않음" 7/26). 명령 수준(스크립트 입력 — 사람 손 아님).
//   손 조작 2의 빈손은 "누르는 동안 뻗기"다: 누름 = { type: 'hand', hold: true } + 걸음마다 reach(겨눈 곳), 뗌 = { type: 'handUp' }. 누르는 길이(UP걸음)와 겨눈 곳 넘김(look)·서 있던 시간(WAIT)을 바꿔 가며 잡히는지 센다.
// 사용: [WALL=벽.json] [HAND=1] [AT=0.75] [UPS=0,1,2,4,8,12,18,24,36,60 — 999 = 떼지 않음(손 조작 2의 빈손은 떼는 때 잡는다: 손이 목표에 머문 채 '시간 초과'가 정상)] [WAITS=30,45,…] [LOOK=1] [MODE=clip] [VERB=1] node test/first_grab.mjs
import { prov, provLine, provOptLine } from './provenance.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.join(HERE, '../src', f)).href);
const { buildCharacter } = await imp('rig.js'), { makeGymData } = await imp('world.js'), { makeSim } = await imp('sim.js'), THREE = await import('three');
const E = process.env, CLIPS = E.MODE === 'clip' ? JSON.parse(fs.readFileSync(path.join(HERE, '../assets_local/clips.json'), 'utf8')) : null, rig = buildCharacter();
const world = makeGymData(JSON.parse(fs.readFileSync(E.WALL || path.join(HERE, '../docs/벽_설계_p3d-0.17.1_GPT_수직수정.json'), 'utf8'))), C = world.courses.find(c => c.id === (E.COURSE || 'first_steps')), sim = makeSim(rig, world, CLIPS, null), V = (x, y, z) => new THREE.Vector3(x, y, z);
const st = C.holds.find(h => h.role === 'start'), HAND = +(E.HAND ?? 1), AT = +(E.AT ?? (HAND ? 0.75 : 0.25)), p = [st.min.x + (st.max.x - st.min.x) * AT, st.max.y, st.max.z];
const UPS = (E.UPS || '0,1,2,4,8,12,18,24,36,60').split(',').map(Number), WAITS = (E.WAITS || '30,37,45,52,60,75,90,120').split(',').map(Number), LOOK = E.LOOK !== '0';
const OPTS = { wallRest: false, footAssist: false, grabAssist: true, poseAssist: true, posture: 'fb', easy: true, press: true, autoBody: true, linkPose: true, planReach: true, autoGuard: true, bodyUse: true, bodyKeys: true, softGrip: true, bodyPass: true, sideStep: true, pickBack: true, kneeRoom: true, topClip: true, relJump: true, powerJump: true };
if (!E.KNEE_OUT_MAX) globalThis.KNEE_OUT_MAX = 0.36;
console.log(provLine(prov())); let first = true; const tab = {};
for (const up of UPS) { tab[up] = { ok: 0, n: 0, why: {} }; for (const w of WAITS) { sim.reset({ pos: C.startPos, yaw: C.startYaw }); Object.assign(sim.opt, OPTS); if (first) { console.log(provOptLine(sim)); first = false; }
    const base = () => ({ mx: 0, mz: 0, cxSign: 1, ...(LOOK ? { look: p, aimHand: p } : {}) }); for (let k = 0; k < w; k++) sim.step({ ...base(), cmd: [] });
    const K = sim.climb, H = K.hands[HAND], k0 = K.log.length; let res = '', t = 0;
    for (let k = 0; k < 360 && !res; k++, t++) { const held = k < up, cmd = k === 0 ? [{ type: 'hand', i: HAND, p, hold: up > 0 }] : k === up && up > 0 ? [{ type: 'handUp', i: HAND }] : []; if (up === 0 && k === 0) cmd[0].hold = false;
      const inp = base(); inp.reach = [null, null]; if (held) inp.reach[HAND] = p; sim.step({ ...inp, cmd });
      if (E.TCDBG && k % +E.TCDBG === 0) console.log(`      ${k} ${H.st} 손목–목표 ${H.goal ? (H.w.distanceTo(H.goal) * 100).toFixed(1) : '-'}cm · 몸 걸림 ${(H.selfBlock || 0).toFixed(2)}초 ${H.selfAt || ''} · 가까운 턱 ${!!H.tcNear} · 세움 청함 ${!!H.tcNeed} · 세운 각 ${(sim.tc ? sim.tc.a : 0).toFixed(3)}`);
      if (H.st === 'hold') res = '잡음'; else if (k > 2 && H.st === 'free') res = (K.log.slice(k0).filter(e => e.limb === 'hand' && e.i === HAND && /reject|cancel/.test(e.type)).pop() || {}).why || '빈손'; }
    // SECOND=1: 첫 손이 잡히면 0.25초 뒤 다른 손을 시작 홀드의 반대쪽으로(두 손 모두 잡혔는지)
    if (E.SECOND && res === '잡음') { const o = 1 - HAND, p2 = [st.min.x + (st.max.x - st.min.x) * (o ? 0.75 : 0.25), st.max.y, st.max.z], H2 = K.hands[o], k1 = K.log.length; for (let k = 0; k < 30; k++) sim.step({ ...base(), cmd: [] }); let r2 = '';
      for (let k = 0; k < 360 && !r2; k++) { sim.step({ mx: 0, mz: 0, cxSign: 1, ...(LOOK ? { look: p2, aimHand: p2 } : {}), cmd: k === 0 ? [{ type: 'hand', i: o, p: p2 }] : [] }); if (H2.st === 'hold') r2 = '잡음'; else if (k > 2 && H2.st !== 'reach' && !H2.arm && !H2.planWait) r2 = (K.log.slice(k1).filter(e => e.limb === 'hand' && e.i === o && /reject|cancel/.test(e.type)).pop() || {}).why || '빈손'; }
      tab[up].two = (tab[up].two || 0) + (r2 === '잡음' && H.st === 'hold' ? 1 : 0); if (r2 !== '잡음' || H.st !== 'hold') { const w2 = '둘째 손: ' + (r2 !== '잡음' ? r2 || '시간 초과' : '첫 손이 풀림'); tab[up].why[w2] = (tab[up].why[w2] || 0) + 1; } }
    tab[up].n++; if (res === '잡음') tab[up].ok++; else tab[up].why[res || '시간 초과'] = (tab[up].why[res || '시간 초과'] || 0) + 1;
    if (E.VERB) console.log(`   누름 ${up} · 선 시간 ${w}: ${res || '시간 초과'}(${t}걸음)`); } }
for (const up of UPS) console.log(`누른 길이 ${up === 0 ? '0(눌러 보내기 — 손 조작 1)' : up === 999 ? '잡힐 때까지' : up + '걸음(' + (up / 120).toFixed(2) + '초)'}: 잡음 ${tab[up].ok}/${tab[up].n}${E.SECOND ? ` · 두 손 ${tab[up].two || 0}/${tab[up].n}` : ''}${Object.keys(tab[up].why).length ? ' · ' + Object.entries(tab[up].why).map(([k, v]) => `${k} ${v}`).join(' · ') : ''}`);
console.log(`[실제 설정] ${C.name} 시작 홀드 · ${HAND ? '오른손' : '왼손'} · 겨눈 곳 넘김 ${LOOK ? '켬' : '끔'} · 스크립트 입력(사람 손 아님)`);
