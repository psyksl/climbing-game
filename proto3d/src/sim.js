// 고정 간격(1/120초) 계산 한 걸음: 이동(controller) → 상태(motion, clipmotion) → 자세·접촉 확정(poseProc → poseClip) → 측정.
// 실제 실행 루프와 시험 도구가 모두 이 step()만 부른다(W1.1, GPT 검토: 그리기 빈도에 따라 결과가 달라지던 문제).
// 다음 계산이 읽는 값(IK 결과, 발목 자리, 발끝/뒤꿈치 축, 다리가 닿는지, 엉덩이 높이)은 모두 여기서 정해진다.
// 그리기는 이렇게 확정된 뼈 자세를 보여 주기만 하고, 계산 상태를 바꾸지 않는다.
import * as THREE from 'three';
import { groundWalk as groundAt } from './world.js'; // 지상의 발·몸은 설 수 있는 윗면만 본다(얕은 홀드는 아니다 — world.js의 walkable)
import { makeBody, stepBody, PHY } from './controller.js';
import { makeMotion, stepMotion, poseProc, measure } from './motion.js';
import { makeClipSet, makeClipState, stepClip, poseClip } from './clipmotion.js';
import { makeClimb, command, stepClimb, poseClimb, groundHands, outBlend, afterPose, torsoClear, optEffect, relJumpTick , downTick, downGuard, ccEnter } from './climb.js';
import {observeImpact,watchImpact,stepImpact,clearImpact} from './impact.js';
import {impactGrabTick} from './impactgrab.js';
import { DIM } from './rig.js';
import { snapSave, snapLoad } from './simsnap.js';
import { pitReset, pitCommand, pitStep, pitInput, pitRope } from './piton.js';

// clips = 캡처 동작 자료(없으면 null → 자작 모션만). S.useClip으로 두 모션을 바꾼다(자료가 있을 때만).
// 벽 문맥(W2): 손이 턱을 잡으면 S.climb.on. 그동안은 지상 이동 대신 climb.js의 물리·자세가 돈다. 손을 다 놓으면 속도를 그대로 가지고 지상 이동으로 돌아온다.
// inp.cmd = 이 걸음에 한 번만 들어오는 명령 목록({ type: 'hand'|'foot'|'release', limb, i, p }). inp.cx·cy = 벽에서 몸 옮기기(좌우·위아래)
export function makeSim(rig, world, clips = null, acts = null) {
  // opt.footAssist = 발 보조(간편 조작). 시험의 기본값은 끔(직접 보낸 발만) — 화면 쪽이 켠다
  // p3d-0.14.0: 상자가 많은 지형(클라이밍장)에서는 계산에 몸 둘레 3.4m(위 4.6m·아래 2m) 안의 상자만 넘긴다(S.world = 그 목록을 담은 같은 틀의 보기, S.worldAll = 모두).
  //   계산이 지형을 보는 곳(팔·몸의 겹침, 길 막힘, 발 디딜 곳, 머리 여유 …)은 모두 몸에서 2m 안이라 결과는 같다 — 홀드 300개를 더한 벽에서 같은 오름이 3.4배 느려졌다(1배속 아래).
  //   몸이 0.4m 움직일 때마다 고친다(그래서 늘 3.0m 안은 들어 있다). 손 명령이 겨눈 턱을 찾는 것과 미리보기는 모든 상자에서 찾는다(climb.js — 먼 턱도 "닿지 않음"으로 알리게). 상자 60개 이하(옛 벽)는 그대로. NOCULL = 끔
  const big = world.boxes.length > 60 && !globalThis.NOCULL, view = big ? { ...world, boxes: [], edges: null, edgesN: -1, full: world } : world; let viewAt = null;
  const cull = () => { if (!big) return; const p = S.body.pos; if (viewAt && viewAt.distanceTo(p) < 0.4) return; viewAt = p.clone(); const R2 = 3.4 * 3.4;
    view.boxes = world.boxes.filter(b => b.kind === 'floor' || (Math.max(b.min.x - p.x, 0, p.x - b.max.x) ** 2 + Math.max(b.min.z - p.z, 0, p.z - b.max.z) ** 2 < R2 && b.min.y < p.y + 4.6 && b.max.y > p.y - 2)); view.edges = null; view.edgesN = -1; };
  const S = { rig, world: view, worldAll: world, opt: { footAssist: false, wallRest: false, rockOver: true }, inp: null, body: null, motion: null, clip: null, climb: null, clipSet: clips ? makeClipSet(clips) : null, useClip: !!clips, tick: 0, acts: acts && acts.clips ? acts : null }; // acts = 받은 동작 전부(동작 보기용 자료) — 동작 재생 전환(clipact.js)이 쓴다. 캡처 빌드에만 있다
  const ground = () => { S.motion = makeMotion(rig, S.body); S.clip = S.clipSet ? makeClipState(S.clipSet, rig, S.body) : null; if (S.clip) S.clip.world = view; if (S.clip && S.useClip) { S.clip.w = 1; S.clip.on = true; S.clip.init = true; } };
  // 계산 자세와 손가락 상태를 모두 확정한 뒤 시각 모델에 한 번 알린다.
  const poseReaders = new Set();
  S.onPose = reader => { poseReaders.add(reader); reader(S); return () => poseReaders.delete(reader); };
  const publishPose = () => { for (const reader of poseReaders) reader(S); };
  const pose = dt => {
    const K = S.climb;
    if (K.on) { poseClimb(S); if (S.tc) S.tc.a = 0; }
    else { poseProc(S.motion, S.body); if (S.clip) { S.clip.reach = S.climb.hands.map(h => h.st === 'reach'); poseClip(S.clip, S.motion, S.body, view, groundAt, dt); } outBlend(S, dt); torsoClear(S, dt); groundHands(S, dt); measure(S.motion, S.body); }
    afterPose(S);
  };
  S.reset = o => { clearImpact(S); S.lastImpactGrab=null; S.body = o ? makeBody(new THREE.Vector3(...o.pos), o.yaw ?? 0) : makeBody(); viewAt = null; cull(); S.climb = makeClimb(); ground(); S.tick = 0; S.jPressK = null; S.jPrev = false; S.pjLast = null; S.pw = null; S.poleS = null; S.tc = null; S.fing = [0.3, 0.3]; S.pron = [1, 1]; S.gw = [0, 0]; pitReset(S); pose(0); publishPose(); };
  S.step = inp => {
    if(S.impact){ S.body.t+=PHY.DT; S.climb.tick=S.tick; S.inp=inp; S.body.events.length=0; S.climb.events.length=0; cull(); if(impactGrabTick(S,inp)){stepClimb(S,inp,PHY.DT);pose(PHY.DT);fingStep(PHY.DT);}else stepImpact(S,PHY.DT); S.tick++; publishPose(); return; }
    const impactBefore=S.opt.impactPhysics?watchImpact(S):null;
    // p3d-0.17.17 파워 점프(옵션 powerJump): 지상 계산(controller.js)은 설정을 보지 않으므로 입력에 표시를 실어 넘긴다. 벽에 있는 동안에는 지상의 앉기 상태를 지운다(벽에서 돌아와 저절로 뛰지 않게)
    if (optEffect(S.opt).pjump) { inp = { ...inp, pj: true }; if (S.climb.on) { S.body.pj = null; S.body.charging = false; S.body.charge = 0; } }
    cull(); const K = S.climb; K.events.length = 0; K.tick = S.tick; K.exited = false; S.inp = inp;
    // p3d-0.24.0 하켄(piton.js — 실금이 있는 맵만): F 명령 · 박는 동안은 몸을 옮기지 않음 · 로프에 매달린 동안은 이동·점프를 받지 않음
    for (const c of inp.cmd || []) if (!pitCommand(S, c)) command(S, c);
    if (S.pit) { pitStep(S, PHY.DT); if (S.pit.ham) inp = { ...inp, cx: 0, cy: 0, jump: false }; inp = pitInput(S, inp); S.inp = inp; }
    // 받은 동작으로 꼭대기에 올라선 직후(clipact.js가 K.walkHold를 켠다): 누르고 있던 이동 키는 한 번 뗄 때까지 걷기로 읽지 않는다(점프는 그대로)
    if (K.walkHold) { if (K.on || !((inp.mx || 0) || (inp.mz || 0) || (inp.cx || 0) || (inp.cy || 0))) K.walkHold = false; else inp = { ...inp, mx: 0, mz: 0 }; }
    // p3d-0.17.3 두 손 놓고 발로 뛰기(옵션 relJump): 명령 다음, 벽·지상 계산 전에. 뛰면 벽에서 나간 몸이 이 걸음부터 공중 계산을 탄다(뜬 속도는 공중 동작의 '뜸'으로 알린다)
    // p3d-0.17.3: 벽에서 지상으로 넘어갈 때 지상의 점프 누름 기록(b.jumpHeld)을 앞 걸음의 Space로 맞춘다 — 벽 계산은 그 값을 고치지 않아, Space를 누른 채 벽에서 떨어지면
    //   착지하는 걸음에 새로 누른 것으로 읽혀 저절로 뛰었다(실제 키 이벤트: 두 손 놓기 + Space → 0.24m 아래 바닥에 내려서자마자 위 속도 2.94). 같은 걸음에 누른 Space는 그대로 새 누름이다(바닥에 선 채 놓고 뛰기). OLDJUMPHELD = 전처럼
    //   0.15초 안에 새로 누른 Space도 새 누름으로 둔다(Space를 손 놓기보다 한 걸음 먼저 눌러도 바닥에 선 채 뛴다 — 순서에 따라 무반응이 되지 않게).
    const jPrev = !!S.jPrev; if (inp.jump && !jPrev) S.jPressK = S.tick; S.jPrev = !!inp.jump;
    const toGround = () => { ground(); K.pj = null; if (!globalThis.OLDJUMPHELD) S.body.jumpHeld = jPrev && S.tick - (S.jPressK ?? -999) > 18; };
    const rj = relJumpTick(S, inp); if (rj && K.exited) { ground(); S.body.jumpHeld = true; }
    // 꼭대기에서 내려가 매달리기(옵션 topDown — climb.js downTick): 시작하면 이 걸음부터 벽 문맥(받은 동작의 재생)
    if (!K.on && !rj) downTick(S, inp);
    // p3d-0.18.0 동작 중심 등반(옵션 clipClimb — clipclimb.js): 벽 쪽으로 걸어 붙으면 이 걸음부터 벽 문맥(받은 동작의 재생)
    if (!K.on && !rj) ccEnter(S, inp);
    let bodyStepped=false;
    if (K.on) { stepClimb(S, inp, PHY.DT); if (K.exited) toGround(); }
    // B3: 웅크린 채 점프도 0.08초에 뜬다. 자작 모션은 p3d-0.8.0, 캡처 모션은 p3d-0.8.2(엉덩이 오름을 늦추는 처리, clipmotion.js)에서 풀었다
    // p3d-0.17.31 높은 모서리에서 멈춤(옵션 topDown — climb.js downGuard): 걸음 계산 뒤에 자리를 고치고 동작 계산은 고친 자리로
    else { bodyStepped=true; const p0 = S.body.pos.clone(), on0 = S.body.onGround; stepBody(S.body, inp, view); downGuard(S, p0, on0); if (rj) S.body.events.push({ type: 'takeoff', t: S.body.t, vy: rj.vy }); stepMotion(S.motion, S.body, inp, view, groundAt, PHY.DT); if (S.clip) { S.clip.holdIdle = !globalThis.OLDGNDSH && !!S.climb && !S.climb.on && S.climb.hands.some(h => h.st === 'reach'); stepClip(S.clip, S.motion, S.body, inp, PHY.DT, S.useClip); } }
    // 파워 점프의 마지막 뜀(화면·시험이 읽는다 — 계산은 읽지 않는다): 지상 = 밀기 시작 사건, 벽 = 밀기가 시작된 걸음
    { const e = !K.on && S.body.events.find(x => x.type === 'push' && x.pj); if (e) S.pjLast = { ctx: 'ground', k: e.k, tap: !!e.tap, tick: S.tick }; else if (K.on && K.push && K.push.pj && !K.push.seen) { K.push.seen = true; S.pjLast = { ctx: 'wall', k: K.push.k, tap: !!K.push.tap, sit: K.push.sit, tick: S.tick }; } }
    if(bodyStepped && impactBefore && observeImpact(S,impactBefore)){ stepImpact(S,PHY.DT); S.tick++; publishPose(); return; }
    if (S.pit) pitRope(S, PHY.DT);
    pose(PHY.DT); fingStep(PHY.DT); S.tick++; publishPose();
  };
  // 손가락의 굽힘(0 = 편 손, 0.3 = 쉬는 손, 1 = 잡은 손). 제어 뼈대에는 손가락이 없어 그림(human.js)이 이 값을 읽는다. 계산 걸음에서만 바뀐다(그리기 빈도와 무관)
  // S.pron = 놓인 손의 아래팔 비틀기(0 = 손바닥이 팔꿈치 안쪽 쪽 = 잡을 때의 방향, 1 = 손바닥이 몸 쪽 = 늘어뜨린 손의 편한 방향). 제어 뼈대의 손은 늘 앞 방향이라 그림에서만 돌린다
  const fingStep = dt => { const K = S.climb; for (let i = 0; i < 2; i++) { const st = K.hands[i].st, pal = K.act && K.act.palm ? K.act.palm[i] : 0, want = pal > 0.25 ? 0 : st === 'hold' ? 1 : st === 'reach' ? 0 : 0.3, r = want > S.fing[i] ? 28 : 10; S.fing[i] += (want - S.fing[i]) * (1 - Math.exp(-r * dt));
    // p3d-0.17.3: 받은 동작으로 올라서는 동안(K.act) 손의 방향은 그 동작이 정한다 — 놓인 손 돌리기(80°)와 턱에 맞춰 세우기가 그 위에 걸려 손등·옆면으로 짚는 것처럼 보였다(사용자 영상 A 5.6~6.8초).
    //   돌리기는 손바닥으로 짚는 동안(act.palm)에는 0(짚은 손을 아래팔 축으로 돌리면 손가락이 옆을 본다), 세우기는 손이 모서리에 붙어 있는 만큼(act.hw)만. OLDACTPALM = 전처럼
    const act = K.act && !globalThis.OLDACTPALM ? K.act : null;
    const pw = act ? (st === 'free' && pal < 0.05 ? 1 : 0) : st === 'free' ? 1 : 0; S.pron[i] += (pw - S.pron[i]) * (1 - Math.exp(-(pw > S.pron[i] ? 5 : 14) * dt));
    // 잡은 손을 턱 앞면에 맞춰 세우는 정도(그림, human.js). 0.4초쯤에 오른다 — 손가락(0.1초)만큼 빨리 세우면 잡는 걸음 둘레에서 아래팔이 초속 1,000° 넘게 돌았다
    // 뻗는 손은 턱에 30cm 안으로 다가가면 미리 세운다(닿기 전에 손 모양을 만든다)
    // p3d-0.10.2(사람형 몸): 놓은 손도 턱에서 멀어질 때까지 세운 모양을 둔다(손바닥이 모서리를 쓸고 지나가 놓은 직후 손이 턱에 31mm 들었다 — grip_check). 뻗는 손은 45cm 안에서 미리 세운다(30cm로는 잡기 0.1초 전에 13%밖에 세워지지 않았다)
    const Hh = K.hands[i], hb = DIM.grip, d = Hh.edge ? Hh.w.distanceTo(Hh.goal) : 9, gwT = st === 'hold' ? 1 : st === 'reach' && Hh.edge ? Math.min(1, Math.max(0, 1 - (d - 0.03) / (hb ? 0.42 : 0.27))) : hb && st === 'free' && Hh.edge ? Math.min(1, Math.max(0, 1 - (d - 0.03) / 0.12)) * (act ? Math.min(1, Math.max(0, act.hw ? act.hw[i] : 0)) : 1) : 0;
    S.gw[i] += (gwT - S.gw[i]) * (1 - Math.exp(-(gwT > S.gw[i] ? 12 : 20) * dt)); } };
  // 설정이 실제로 켜는 것(계산과 같은 식 — climb.js optEffect). 화면 표시와 시험 기록이 읽는다
  S.effect = () => ({ ...optEffect(S.opt), posture: S.climb ? S.climb.post : null });
  // p3d-0.22.9 계산 상태 저장·되돌리기(맵 검사기 — 시험 도구만). 시야 상자 목록(cull)도 같이 — 되돌린 뒤 같은 걸음이 같은 결과
  S.save = () => snapSave(S, { viewAt, boxes: view.boxes });
  S.load = s => { const x = snapLoad(S, s); viewAt = x.viewAt; if (big) { view.boxes = x.boxes; view.edges = null; view.edgesN = -1; } };
  S.reset();
  return S;
}
