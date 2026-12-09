// 낙하 초기 상태를 배치하는 시험이다. 지상에서 여기까지 오른 플레이가 아니다.
export const catchOptions = { clipClimb: true, ccPick: true, topUta: true, topClip: true, relJump: true, powerJump: true, footAssist: false, bodyKeys: true };
export function catchWall({ width = 2, height = 3.15 } = {}) {
  return { 면: {}, 벽: [{ 이름: '낙하 시험 벽', 최소: [-2, 0, -.4], 최대: [2, 5, 0] }],
    따로선것: [{ 이름: '구조 턱', 최소: [-width / 2, height - .15, -.05], 최대: [width / 2, height, .3], 종류: 'ledge', 바깥: [0, 0, 1], 색: '#4f796d' }] };
}
export const fallingStart = { pos: [0, 1.8, .65], yaw: Math.PI };
export function prepareFalling(sim, { start = fallingStart, vy = -1 } = {}) {
  sim.reset(start); Object.assign(sim.opt, catchOptions); sim.body.onGround = false; sim.body.vel.set(0, vy, 0);
}
export const catchHand = (i, p = [i ? .18 : -.18, 3.15, .3]) => ({ type: 'hand', i, p, hold: true });
