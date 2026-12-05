// p3d-0.17.39 동작 중심 등반(사용자 결정 2026-12-05 "1번으로 진행해")의 재료 가르기: 산 동작(UTA) 가운데 매달림·옆 이동·뛰어 잡기·벽 오르기의
//   길이 · 골반이 옮겨 간 양(오른쪽 x · 위 y · 앞 z — 동작 첫 장면의 몸 방향 기준) · 손바닥·발볼이 옮겨 간 양 · 손발이 붙어 있는 구간(eff)을 적는다.
// 출력은 요약 수치뿐(동작 값 없음). 사용: GAL=assets_local/uta/gallery_uta.json node tools/uta_moves.mjs [이름 정규식]
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.resolve(HERE, '../src', f)).href);
const THREE = await import('three'); const { buildCharacter, DIM } = await imp('rig.js'), { poseRaw } = await imp('clipmotion.js');
const G = JSON.parse(fs.readFileSync(path.resolve(process.env.GAL || path.join(HERE, '../assets_local/uta/gallery_uta.json')), 'utf8'));
const rig = buildCharacter(), B = rig.bones, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wp = n => B[n].getWorldPosition(V());
const RX = new RegExp(process.argv[2] || '^(Climb_|Ledge_|Wall_Climb_)');
const fr = (c, f) => { poseRaw(rig, G.bones, c, f / c.fps, V(), 0); rig.root.updateMatrixWorld(true);
  return { hips: wp('hips'), palm: ['L', 'R'].map(s => B[`hand.${s}`].localToWorld(V(0, -0.08, 0))), ball: ['L', 'R'].map(s => B[`foot.${s}`].localToWorld(V(0, -(DIM.ankleY - 0.02), DIM.ballZ))), q: B.hips.getWorldQuaternion(new THREE.Quaternion()) }; };
const f2 = v => (v >= 0 ? '+' : '') + v.toFixed(2);
for (const [nm, c] of Object.entries(G.clips)) { if (!RX.test(nm)) continue;
  const a = fr(c, 0), b = fr(c, c.n - 1), fw = V(0, 0, 1).applyQuaternion(a.q); fw.y = 0; fw.normalize(); const rt = V(fw.z, 0, -fw.x);
  const loc = v => [v.dot(rt), v.y, v.dot(fw)], d = (p, q) => loc(q.clone().sub(p)).map(f2).join(' ');
  const eff = (c.eff || []).map(s => { let o = '', p = null; for (let i = 0; i < s.length; i++) if (s[i] !== p) { o += (o ? ' ' : '') + `${s[i] === '1' ? '붙' : '뗌'}${(i / c.fps).toFixed(2)}`; p = s[i]; } return o; });
  console.log(`${nm} ${c.dur.toFixed(2)}초${c.loop ? ' 되풀이' : ''} · 골반 ${d(a.hips, b.hips)} · 왼손 ${d(a.palm[0], b.palm[0])} · 오른손 ${d(a.palm[1], b.palm[1])} · 왼발 ${d(a.ball[0], b.ball[0])} · 오른발 ${d(a.ball[1], b.ball[1])}`);
  if (process.env.EFF) console.log('    ' + ['왼손', '오른손', '왼발', '오른발'].map((n, i) => `${n}[${eff[i] || '-'}]`).join(' ')); }
