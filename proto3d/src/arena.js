// 능선 컵 경기장(p3d-0.17.26 — GPT가 만든 벽 "Ridge_Cup_Angled"의 arena-contact.mjs를 그대로 옮김. 고친 곳은 아래 "고침" 주석만).
//   벽 자료(docs/벽_능선컵_GPT_p3d-0.17.26.json)의 홀드 형태(형태)·돌림(회전_도)·발판 깊이/두께·코스의 카메라(카메라_옆)·시작 여유(시작_여유)를 몸이 쓰는 상자에 얹는다.
//   돌린 홀드 = 방향이 있는 상자(box.arenaRotation: 원점·u(돌린 모서리)·v(돌린 윗면 쪽)·normal(벽 바깥)·half). min/max는 그것을 감싸는 상자(후보 찾기 — 넓은 단계)이고,
//   실제 판정(손 모서리 · 공 겹침 · 점 안 · 반직선 · 발 윗면 · 손가락 자리)은 climb.js·world.js·handfit.js·human.js에서 이 함수들로 돌린 틀 안에서 잰다.
//   일반 벽에는 걸지 않는다: 벽 자료에 형태·회전_도가 있을 때만(makeGymData — isArenaData). 비교 스위치: OLDARENA = 이 파일의 것 전부 끔(상자는 makeGymData가 읽은 그대로) · OLDARENAROT = 돌림만 끔(가로로 둠)
/**
 * Ridge Cup's playable hold dimensions and pad widths for the existing box solver.
 * The map continues to load with the original defaults when these hooks are absent.
 */
const PAD_WIDTH = {jug:.80, rail:.82, crimp:.858, pocket:.764, sloper:.652, pinch:.86, mini:.736, dish:.788, plate:.686};
const installedWorlds = new WeakSet();
const DEFAULT_FOOT_DEPTH = .14;
const DEFAULT_FOOT_THICKNESS = .05;

export function applyArenaContacts(world, map, faceStepOffset) {
  if (installedWorlds.has(world) || globalThis.OLDARENA) return world;
  const byId = new Map(map.코스.map(course => [course.id, course]));
  for (const course of world.courses) {
    const source = byId.get(course.id);
    if (!source) continue;
    course.arenaCameraYaw = source.카메라_옆 ?? .25;
    if (source.시작_여유) {
      course.startPos=course.startPos.map((value,index)=>value+course.frame.n[index]*source.시작_여유);
    }
    for (const hold of course.holds) {
      const type = source.손홀드[hold.seq].형태;
      if (type in PAD_WIDTH) hold.arenaPad = PAD_WIDTH[type];
      addArenaRotation(hold,source.손홀드[hold.seq].회전_도);
    }
    for (const foot of course.footholds) {
      const sourceFoot = source.발판[foot.seq];
      const depth = sourceFoot.깊이 ?? DEFAULT_FOOT_DEPTH;
      const thickness = sourceFoot.두께 ?? DEFAULT_FOOT_THICKNESS;
      const top = foot.max.y;
      const priorOffset = Math.max(faceStepOffset(course.frame, foot.min.y+.0001),faceStepOffset(course.frame, top-.0001));
      const nextOffset = Math.max(faceStepOffset(course.frame, top-thickness+.0001),faceStepOffset(course.frame, top-.0001));
      foot.min.y = top-thickness;
      for (const [axis, index] of [["x",0],["z",2]]) {
        const n = course.frame.n[index];
        const shift = n * (nextOffset-priorOffset);
        foot.min[axis] += shift+Math.min(0,n)*(depth-DEFAULT_FOOT_DEPTH);
        foot.max[axis] += shift+Math.max(0,n)*(depth-DEFAULT_FOOT_DEPTH);
      }
      // Tiny toe chips have no hand edge. Wide toe blocks have a short rim.
      const width = sourceFoot.폭;
      foot.arenaFootOnly = width < .21 || depth < .12;
      if (!foot.arenaFootOnly) foot.arenaPad = .802;
      addArenaRotation(foot,sourceFoot.회전_도);
    }
  }
  let freeIndex=0, volumeIndex=0;
  for (const box of world.boxes) {
    if (box.free) {
      const design=map.코스밖홀드[freeIndex++];
      if (!design?.회전_도) continue;
      box.arenaPad=.736;
      addArenaRotation(box, design.회전_도);
    } else if (box.volume) {
      const design=map.볼륨[volumeIndex++];
      if (!design?.회전_도) continue;
      // The tapered exposed crest is shorter and shallower than the whole volume.
      box.arenaPad=.24;
      addArenaRotation(box,design.회전_도);
    }
  }
  delete world.edges;
  installedWorlds.add(world);
  return world;
}

/** Return the visible front lip for shaped arena holds. Undefined keeps the standard edges. */
export function arenaHandEdges(box) {
  if (box.arenaFootOnly) return [];
  if (box.arenaPad === undefined) return undefined;
  if (box.arenaRotation) {
    const f=box.arenaRotation;
    const half=f.half.x*box.arenaPad;
    const a=arenaGripPoint(box,-half);
    const b=arenaGripPoint(box,half);
    if (box.volume) {
      a.addScaledVector(f.normal,-.25*f.half.z*2);
      b.addScaledVector(f.normal,-.25*f.half.z*2);
    }
    return [{box,n:f.normal.clone(),a,b,up:f.v}];
  }
  const face = box.face;
  const middle = box.min.clone().add(box.max).multiplyScalar(.5);
  const tangent = face.clone().set(face.z,0,-face.x);
  const length = Math.abs(tangent.x)*(box.max.x-box.min.x)+Math.abs(tangent.z)*(box.max.z-box.min.z);
  const depth = Math.abs(face.x)*(box.max.x-box.min.x)+Math.abs(face.z)*(box.max.z-box.min.z);
  const front = middle.addScaledVector(face,depth*.5).setY(box.max.y);
  const half = length*box.arenaPad*.5;
  return [{ box, n:face.clone(), a:front.clone().addScaledVector(tangent,-half), b:front.clone().addScaledVector(tangent,half) }];
}

// Hold-local X follows the rotated lip, Y points toward the rotated support face,
// and Z points off the wall. AABB bounds stay available for the native broad phase.
function addArenaRotation(box, degrees) {
  if (!degrees || !box.face || globalThis.OLDARENAROT) return;
  const angle=degrees*Math.PI/180;
  const cosine=Math.cos(angle), sine=Math.sin(angle);
  const normal=box.face.clone();
  const tangent=normal.clone().set(normal.z,0,-normal.x);
  const vertical=normal.clone().set(0,1,0);
  const u=tangent.clone().multiplyScalar(cosine).addScaledVector(vertical,sine);
  const v=vertical.clone().multiplyScalar(cosine).addScaledVector(tangent,-sine);
  const size=box.max.clone().sub(box.min);
  const width=Math.abs(tangent.x)*size.x+Math.abs(tangent.z)*size.z;
  const depth=Math.abs(normal.x)*size.x+Math.abs(normal.z)*size.z;
  const center=box.min.clone().add(box.max).multiplyScalar(.5);
  const hx=width/2, hy=size.y/2, hz=depth/2;
  // Pivot at the usual grip point. Setting an angle preserves the intended reach position.
  const origin=center.addScaledVector(vertical,hy).addScaledVector(v,-hy);
  const half=origin.clone().set(hx,hy,hz);
  const bounds=origin.clone().set(
    Math.abs(u.x)*hx+Math.abs(v.x)*hy+Math.abs(normal.x)*hz,
    Math.abs(u.y)*hx+Math.abs(v.y)*hy,
    Math.abs(u.z)*hx+Math.abs(v.z)*hy+Math.abs(normal.z)*hz,
  );
  box.arenaRotation={
    angle, origin, u, v, normal, half,
    localBox:{min:half.clone().negate(),max:half},
  };
  box.min.copy(origin).sub(bounds);
  box.max.copy(origin).add(bounds);
}

// p3d-0.24.2 돌린 상자를 공·법선으로 재는 셋(몸통 판정 — clipclimb·clipact): 공(가운데 point, 반지름 r)이 상자에 닿는가 · 법선 n 쪽으로 가장 나온 자리(n·p) · 가장 들어온 자리
export function arenaSphereHit(box, point, r) { const F = box.arenaRotation, q = arenaLocal(box, point), h = F.half, dx = Math.max(Math.abs(q.x) - h.x, 0), dy = Math.max(Math.abs(q.y) - h.y, 0), dz = Math.max(Math.abs(q.z) - h.z, 0); return dx * dx + dy * dy + dz * dz < r * r; }
export function arenaFront(box, n) { const F = box.arenaRotation, h = F.half; return F.origin.dot(n) + Math.abs(F.u.dot(n)) * h.x + Math.abs(F.v.dot(n)) * h.y + Math.abs(F.normal.dot(n)) * h.z; }
export function arenaBack(box, n) { const F = box.arenaRotation, h = F.half; return F.origin.dot(n) - Math.abs(F.u.dot(n)) * h.x - Math.abs(F.v.dot(n)) * h.y - Math.abs(F.normal.dot(n)) * h.z; }
export function arenaLocal(box, world) {
  const frame=box.arenaRotation;
  const delta=world.clone().sub(frame.origin);
  return delta.set(delta.dot(frame.u),delta.dot(frame.v),delta.dot(frame.normal));
}

export function arenaVector(box, local) {
  const {u,v,normal}=box.arenaRotation;
  return u.clone().multiplyScalar(local.x).addScaledVector(v,local.y).addScaledVector(normal,local.z);
}

export function arenaInside(box, point, margin=0) {
  if (!box.arenaRotation) {
    return point.x>box.min.x+margin && point.x<box.max.x-margin &&
           point.y>box.min.y+margin && point.y<box.max.y-margin &&
           point.z>box.min.z+margin && point.z<box.max.z-margin;
  }
  const local=arenaLocal(box,point), half=box.arenaRotation.half;
  return Math.min(half.x-Math.abs(local.x),half.y-Math.abs(local.y),half.z-Math.abs(local.z))>margin;
}

export function arenaRay(box, start, delta) {
  const rotation=box.arenaRotation;
  const origin=arenaLocal(box,start);
  const direction=delta.clone().set(delta.dot(rotation.u),delta.dot(rotation.v),delta.dot(rotation.normal));
  let entry=0, exit=1;
  for (const axis of ["x","y","z"]) {
    const range=rotation.half[axis];
    const from=origin[axis], step=direction[axis];
    if (Math.abs(step)<1e-10) {
      if (Math.abs(from)>range+1e-8) return 1;
      continue;
    }
    const lo=(-range-from)/step, hi=(range-from)/step;
    entry=Math.max(entry,Math.min(lo,hi));
    exit=Math.min(exit,Math.max(lo,hi));
    if (entry>exit+1e-8) return 1;
  }
  return entry>0 && entry<1 ? entry : 1;
}

export function arenaSupport(box, point, tolerance=.071) {
  const rotation=box.arenaRotation;
  if (rotation.v.y<.66) return null;
  const local=arenaLocal(box,point);
  const {half}=rotation;
  const clamp=(value,limit)=>Math.min(limit,Math.max(-limit,value));
  const supported=rotation.origin.clone().addScaledVector(rotation.u,clamp(local.x,Math.max(0,half.x-.008)))
    .addScaledVector(rotation.v,half.y)
    .addScaledVector(rotation.normal,clamp(local.z,Math.max(0,half.z-.008)));
  const distance=supported.distanceTo(point);
  return distance<=tolerance ? {d:distance,p:supported,n:rotation.v.clone(),kind:"top",box} : null;
}

export function arenaGripPoint(box, offset=0) {
  const {origin,u,v,normal,half}=box.arenaRotation;
  return origin.clone().addScaledVector(u,offset).addScaledVector(v,half.y).addScaledVector(normal,half.z);
}

// Local-space versions of the finger pose's box margin and surface distance.
export function arenaPosePenetration(box, point, padding) {
  const p=arenaLocal(box,point), h=box.arenaRotation.half;
  return Math.max(0,padding+Math.min(h.x-Math.abs(p.x),h.y-Math.abs(p.y),h.z-Math.abs(p.z)));
}

export function arenaPoseDistance(box, point) {
  const p=arenaLocal(box,point), h=box.arenaRotation.half;
  return Math.hypot(Math.max(0,Math.abs(p.x)-h.x),Math.max(0,Math.abs(p.y)-h.y),Math.max(0,Math.abs(p.z)-h.z));
}

// 고침(옮길 때 더함): 이 자료가 능선 컵 꼴(홀드에 형태나 회전_도가 있음)인가 — 다른 벽 자료(훈련벽 등)에는 위의 것을 걸지 않는다(발판의 손 모서리를 지우고 홀드 모서리를 줄이므로)
export const isArenaData = D => !!D && (D.코스 || []).some(C => (C.손홀드 || []).some(h => h.형태 !== undefined || h.회전_도 !== undefined));
