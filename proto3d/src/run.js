// 한 판 진행(M1 — 2026-12-09): 시작 → 오르기 → 떨어짐 → 다시 → 도착. 화면과 떨어진 순수 상태(node 시험에서도 같은 함수).
//   phase: 'ready'(시작 자리에서 아직 움직이지 않음) → 'climb'(시간이 감) → 'done'(도착). 떨어지면 셈만 늘리고 안내를 FALL_WAIT초 보인다(fellT).
//   떨어짐 = 벽에 붙은 적이 있고, 몸 자리(body.pos — 선 자세면 발 높이쯤)가 공중에서 FALL_DROP 넘게 내려와 땅에 닿음. 바닥 가까이(발 0.55m 안)에서 내려서기는 공중이 아니다.
//   p3d-0.19.2(사용자 플레이): 땅에 떨어지면 그 자리에서 이어 한다 — 오르기 전 자리로 옮기지 않는다. stand(마지막으로 땅에 서 있던 자리)는 떨어질 곳이 땅이 아닌 맵(M2)에서 쓴다.
export const RUN = { FALL_DROP: 0.6, FALL_WAIT: 1.2, START_MOVE: 0.25 };
export function makeRun(mapId, spawn) { // spawn = { pos:[x,y,z], yaw }
  return { mapId, spawn: spawn.pos, spawn0: { pos: [...spawn.pos], yaw: spawn.yaw ?? 0 }, stand: { pos: [...spawn.pos], yaw: spawn.yaw ?? 0 }, phase: 'ready', t: 0, falls: 0, best: null, top: 0, airTop: null, wasWall: false, fellT: 0, doneT: null, newBest: false };
}
// 한 걸음(1/120초). s = { pos:[x,y,z], yaw, onGround, onWall(벽에 붙음 또는 받은 동작 중), arrived(도착 판정) }. 돌려주는 값 = 이번 걸음의 사건('start'·'fall'·'done') 또는 null
export function runStep(R, s, dt) {
  if (R.phase === 'done') return null;
  if (R.fellT > 0) R.fellT = Math.max(0, R.fellT - dt);
  let ev = null;
  if (R.phase === 'ready') {
    const moved = Math.hypot(s.pos[0] - R.spawn[0], s.pos[2] - R.spawn[2]) > RUN.START_MOVE || s.onWall;
    if (!moved) return null;
    R.phase = 'climb'; ev = 'start';
  }
  R.t += dt; if (s.pos[1] > R.top) R.top = s.pos[1];
  if (s.arrived) { R.phase = 'done'; R.doneT = R.t; R.newBest = R.best == null || R.t < R.best; if (R.newBest) R.best = R.t; return 'done'; }
  if (s.onWall) { R.wasWall = true; R.airTop = null; return ev; }
  if (!s.onGround) { R.airTop = R.airTop == null ? s.pos[1] : Math.max(R.airTop, s.pos[1]); return ev; }
  // 땅에 닿음: 벽에서 떨어져 높이 내려왔으면 떨어짐
  const drop = R.airTop == null ? 0 : R.airTop - s.pos[1]; R.airTop = null;
  if (R.wasWall && drop > RUN.FALL_DROP && s.pos[1] < 0.3) { R.falls++; R.fellT = RUN.FALL_WAIT; R.wasWall = false; return 'fall'; }
  if (s.pos[1] < 0.3) R.wasWall = false;
  if (!R.wasWall) R.stand = { pos: [...s.pos], yaw: s.yaw ?? R.stand.yaw };
  return ev;
}
export function runReset(R) { Object.assign(R, { stand: { pos: [...R.spawn0.pos], yaw: R.spawn0.yaw }, phase: 'ready', t: 0, falls: 0, top: 0, airTop: null, wasWall: false, fellT: 0, doneT: null, newBest: false }); }
export const fmtTime = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`; };
