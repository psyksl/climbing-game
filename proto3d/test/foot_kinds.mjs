// 발의 목표 풀기(resolveFoot)를 지형 종류별로(p3d-0.17.2): 끔(only=false)과 "발은 발판만"(only=true)이 무엇을 고르는지. 사용: node test/foot_kinds.mjs src <벽.json>
import fs from 'fs'; import { pathToFileURL } from 'url'; import path from 'path';
const [src, wall] = process.argv.slice(2), THREE = await import('three'), { makeGymData, makeGym } = await import(pathToFileURL(path.resolve(src, 'world.js')).href), { resolveFoot } = await import(pathToFileURL(path.resolve(src, 'climb.js')).href);
for (const [nm, W] of [['받은 벽', makeGymData(JSON.parse(fs.readFileSync(wall, 'utf8')))], ['클라이밍장', makeGym()]]) { const T = {};
  for (const b of W.boxes) { if (b.hidden) continue; const n = b.face || new THREE.Vector3(0, 0, 1), c = b.min.clone().add(b.max).multiplyScalar(0.5), kind = b.kind === 'ledge' ? '손 홀드 윗면' : b.kind === 'foothold' ? '발판 윗면' : b.volume ? '볼륨' : b.kind === 'wall' ? (b.stair ? '기운 벽 조각' : '벽') : b.kind === 'floor' ? '바닥' : '그밖(' + b.kind + ')';
    const pts = b.kind === 'wall' || b.volume || b.kind === 'block' ? [['앞면', c.clone().addScaledVector(n, (Math.abs(n.x) * (b.max.x - b.min.x) + Math.abs(n.z) * (b.max.z - b.min.z)) / 2)], ['윗면', c.clone().setY(b.max.y)]] : [['', c.clone().setY(b.max.y)]];
    for (const [w, p] of pts) { const k = kind + (w ? ' ' + w : ''), t = T[k] || (T[k] = { n: 0, 끔: {}, 켬: {} }); t.n++;
      for (const [o, only] of [['끔', false], ['켬', true]]) { const g = resolveFoot(W, p, Math.PI, only), r = !g ? '디딜 수 없음' : g.box === b ? (g.kind === 'top' ? '그 윗면' : '그 옆면') : `다른 것(${g.box.kind}${g.kind === 'smear' ? ' 옆면' : ' 윗면'})`; t[o][r] = (t[o][r] || 0) + 1; } } }
  console.log(`== ${nm}(상자 ${W.boxes.length})`); for (const [k, t] of Object.entries(T)) console.log(`  ${k} ${t.n}곳: 끔 ${JSON.stringify(t.끔)} → 발은 발판만 ${JSON.stringify(t.켬)}`); }
