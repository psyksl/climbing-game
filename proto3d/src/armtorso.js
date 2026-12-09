// 실제 흉곽 표면을 감싸는 볼록 충돌체. 어깨와 머리는 연결부에서 분리한다.
import { Vector3 } from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';

export function makeArmTorso(human) {
  const selected = [];
  for (const mesh of human.meshes) {
    const a = mesh.geometry.attributes, indices = mesh.geometry.index?.array;
    if (!indices) continue;
    const count = a.position.count, parent = Array.from({ length: count }, (_, i) => i);
    const find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
    const join = (i, j) => { parent[find(i)] = find(j); };
    const welded = new Map(), names = [];
    for (let i = 0; i < count; i++) {
      const key = [a.position.getX(i), a.position.getY(i), a.position.getZ(i)].map(v => v.toFixed(4)).join(',');
      if (welded.has(key)) join(i, welded.get(key)); else welded.set(key, i);
      let slot = 0;
      for (let k = 1; k < 4; k++) if (a.skinWeight.getComponent(i, k) > a.skinWeight.getComponent(i, slot)) slot = k;
      names[i] = mesh.skeleton.bones[a.skinIndex.getComponent(i, slot)].name;
    }
    for (let i = 0; i < indices.length; i += 3) { join(indices[i], indices[i + 1]); join(indices[i], indices[i + 2]); }
    const chest = new Set(names.flatMap((name, i) => name === 'spine_03' ? [find(i)] : []));
    for (let i = 0; i < count; i++) if (chest.has(find(i)) && /^(spine|clavicle)_/.test(names[i])) selected.push({ mesh, index: i });
  }
  const points = selected.map(() => new Vector3()), hull = new ConvexHull();
  let faces = [], bounds = null;
  return {
    refit() {
      selected.forEach((s, i) => s.mesh.getVertexPosition(s.index, points[i]).applyMatrix4(s.mesh.matrixWorld));
      if (points.length < 4) { faces = []; bounds = null; return false; }
      hull.setFromPoints(points); faces = hull.faces;
      const min = points[0].clone(), max = min.clone();
      for (const p of points) { min.min(p); max.max(p); }
      bounds = { min, max };
      return faces.length >= 4;
    },
    depth(point) {
      if (!bounds || point.x <= bounds.min.x || point.x >= bounds.max.x || point.y <= bounds.min.y || point.y >= bounds.max.y || point.z <= bounds.min.z || point.z >= bounds.max.z) return 0;
      let depth = Infinity;
      for (const face of faces) { const d = -face.distanceToPoint(point); if (d <= 0) return 0; depth = Math.min(depth, d); }
      return Number.isFinite(depth) ? depth : 0;
    },
    info() { return { vertices: points.length, faces: faces.length, bounds, maxOutside: faces.length ? Math.max(0, ...points.map(p => Math.max(...faces.map(f => f.distanceToPoint(p))))) : null }; },
  };
}
