// 화면 팔의 마지막 보정은 이곳에서 한 번만 확정한다.
// 접점은 호출자가 고정한다. 후보는 최종 손목·지형·관절 검사를 통과해야 하며,
// 같은 계산 걸음을 다시 그릴 때 시간이나 팔꿈치 방향을 진행시키지 않는다.
const RATE = 300 * Math.PI / 180;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export function makeArmResolver() {
  let owner = null;
  const state = {};
  function resolve(side, context) {
    const { identity, tick, root, axis, pole, preferred, candidates, evaluate, put } = context;
    if (owner !== identity) { owner = identity; delete state.l; delete state.r; }
    const prior = state[side], timed = Number.isFinite(tick);
    let center = preferred, limit = Infinity, continuity = false;
    if (timed && prior && tick > prior.tick && tick - prior.tick <= 12) {
      const p = prior.elbow.clone().sub(root); p.addScaledVector(axis, -p.dot(axis));
      if (p.lengthSq() > 1e-8 && pole.lengthSq() > 1e-8) {
        p.normalize();
        center = Math.atan2(axis.dot(pole.clone().cross(p)), pole.dot(p));
        limit = RATE * (tick - prior.tick) / 120;
        continuity = true;
      }
    }
    const desired = continuity ? center + Math.max(-limit, Math.min(limit, wrap(preferred - center))) : preferred;
    const choices = [desired, center, ...candidates];
    if (continuity) for (const f of [-1, -.5, .5, 1]) choices.push(center + limit * f);
    const scored = choices.map(angle => ({ angle, ...evaluate(angle) }));
    let pool = scored.filter(c => c.valid && (!continuity || Math.abs(wrap(c.angle - center)) <= limit + 1e-6));
    let escaped = false;
    if (!pool.length) {
      pool = scored.filter(c => c.valid); escaped = continuity;
      if (continuity && pool.length) {
        // 제약 때문에 속도 범위를 벗어나야 하면 가장 가까운 유효 경계까지만 이동한다.
        const nearest = pool.reduce((a, b) => Math.abs(wrap(a.angle - center)) <= Math.abs(wrap(b.angle - center)) ? a : b);
        let good = center + wrap(nearest.angle - center), bad = center;
        for (let i = 0; i < 10; i++) {
          const mid = (good + bad) * .5, result = evaluate(mid);
          if (result.valid) good = mid; else bad = mid;
        }
        pool = [{ angle: good, ...evaluate(good) }];
      }
    }
    // 조건을 만족하는 후보가 없으면 원래 자세를 유지하고 미해결 상태를 보고한다.
    if (!pool.length) { put(0); const out = evaluate(0); return { ...out, angle: 0, escaped: true }; }
    const best = pool.reduce((a, b) => {
      const cost = c => c.cost + Math.abs(wrap(c.angle - desired)) * .006;
      return cost(a) <= cost(b) ? a : b;
    });
    put(best.angle);
    if (timed) state[side] = { tick, elbow: best.elbow.clone() };
    return { ...best, escaped, continuity };
  }
  resolve.reset = () => { owner = null; delete state.l; delete state.r; };
  resolve.observe = (side, identity, tick, elbow) => {
    if (owner !== identity) { owner = identity; delete state.l; delete state.r; }
    if (Number.isFinite(tick)) state[side] = { tick, elbow: elbow.clone() };
  };
  return resolve;
}
