// 받은 동작 전부(assets_local/gallery.json — 저장소에 없다)를 이 뼈대로 틀어 "게임의 상황에 맞춰 쓸 수 있는가"를 잰다(p3d-0.17.0, 사용자 지시 "수치만 갖다 쓰지 말고 상황에 맞게 쓸 수 있는지 확인").
// 출력은 동작마다의 요약(길이·옮겨 간 거리·시작과 끝의 자세·접촉 수·지형에 맞춘 어긋남)뿐이다. 동작 값(뼈의 회전·자리의 흐름)은 넣지 않는다.
// 사용: node tools/clip_use.mjs [출력.json] [CSV=파일.csv]
//   ① 모든 동작: 길이, 골반이 옮겨 간 거리·돈 각, 시작·끝 자세의 종류(선·웅크림·매달림·낮음), 처음과 끝이 이어지는가(되풀이), 좌우를 뒤집은 짝
//   ② 손으로 잡는 동작(턱·벽): 처음 잡은 높이를 게임의 모서리(윗면 Y · 벽면 z)로 놓고 —
//      손바닥이 모서리에서 벗어나는 거리(손을 붙이려면 IK가 메워야 할 양), 몸이 벽·윗면에 묻히는 깊이(부위별), 윗면을 디딘 발의 높이 어긋남, 벽에 댄 발과 벽면의 틈,
//      끝 자세(윗면에 섰는가 · 골반의 자리), **손 사이 간격을 바꿔도 팔이 닿는가**(게임에서는 플레이어가 잡은 간격이 동작과 다르다 — 어깨에서 실제 잡은 자리까지가 팔 길이 안인 장면의 비율)
//   ③ 손을 옮겨 가며 오르는 동작: 손·발을 한 번에 옮기는 거리(옆·위)와 걸리는 시간 — 게임 코스의 홀드 간격과 견줄 재료
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), imp = f => import(pathToFileURL(path.resolve(HERE, '../src', f)).href);
const THREE = await import('three');
const { buildCharacter, DIM } = await imp('rig.js'), { poseRaw } = await imp('clipmotion.js');
// GAL=다른 동작 보기 자료(2026-12-04: assets_local/uta/gallery_uta.json — 산 동작 UTA). 출력도 저장소 밖에 둔다
const G = JSON.parse(fs.readFileSync(process.env.GAL ? path.resolve(process.env.GAL) : path.resolve(HERE, '../assets_local/gallery.json'), 'utf8'));
const out = process.argv[2] || path.resolve(HERE, '../assets_local/clip_use.json');
const rig = buildCharacter(), B = rig.bones, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), r3 = v => +v.toFixed(3), r2 = v => +v.toFixed(2), r1 = v => +v.toFixed(1), deg = r => r * 180 / Math.PI;
const wp = n => B[n].getWorldPosition(V()), ARM = DIM.arm ?? (DIM.upperArm + DIM.foreArm), med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
// 몸의 점(이름 · 반지름): 관통을 잴 때 쓴다. 손목·손바닥은 접촉하는 부위라 뺀다
const PARTS = [['머리', () => B.head.localToWorld(V(0, DIM.headR * 0.9, 0.01)), DIM.headR], ['가슴', () => B.chest.localToWorld(V(0, DIM.chest * 0.45, 0)), 0.12], ['골반', () => wp('hips'), 0.11],
  ['팔꿈치', () => [wp('foreArm.L'), wp('foreArm.R')], 0.04], ['무릎', () => [wp('leg.L'), wp('leg.R')], 0.055], ['발목', () => [wp('foot.L'), wp('foot.R')], 0.045], ['발끝', () => [B['toe.L'].localToWorld(V(0, 0, 0.06)), B['toe.R'].localToWorld(V(0, 0, 0.06))], 0.03]];
function frameOf(c, f) { poseRaw(rig, G.bones, c, f / c.fps, V(), 0); rig.root.updateMatrixWorld(true);
  const palm = ['L', 'R'].map(s => B[`hand.${s}`].localToWorld(V(0, -0.08, 0))), sh = ['L', 'R'].map(s => wp(`upperArm.${s}`)), ball = ['L', 'R'].map(s => B[`foot.${s}`].localToWorld(V(0, -(DIM.ankleY - 0.02), DIM.ballZ))), ank = ['L', 'R'].map(s => wp(`foot.${s}`));
  const hips = wp('hips'), qH = B.hips.getWorldQuaternion(new THREE.Quaternion()), fwd = V(0, 0, 1).applyQuaternion(qH), head = B.head.localToWorld(V(0, DIM.headR * 0.9, 0.01));
  const parts = PARTS.map(([nm, fn, r]) => ({ nm, r, p: [fn()].flat() })), all = rig.list.map(b => b.getWorldPosition(V()));
  return { palm, sh, ball, ank, hips, head, yaw: Math.atan2(fwd.x, fwd.z), parts, all, con: (c.eff || ['', '', '', '']).map(s => s[f] === '1') }; }
// 자세의 종류: 매달림(두 손이 어깨보다 위 · 손이 서 있음) / 선 / 웅크림 / 낮음(앉음·엎드림)
function poseKind(F, lowY) { const up = [0, 1].map(i => F.palm[i].y - F.sh[i].y), h = F.hips.y - lowY;
  if (up[0] > 0.10 && up[1] > 0.10 && (F.con[0] || F.con[1])) return '매달림'; if ((up[0] > 0.10 && F.con[0]) || (up[1] > 0.10 && F.con[1])) return '한 손 매달림';
  return h > 0.80 ? '선' : h > 0.45 ? '웅크림' : '낮음'; }
const rows = {}, FR = {};
for (const [name, c] of Object.entries(G.clips)) { const F = []; for (let f = 0; f < c.n; f++) F.push(frameOf(c, f)); FR[name] = F;
  const a = F[0], z = F[c.n - 1], d = z.hips.clone().sub(a.hips), lowY = f => Math.min(f.ank[0].y, f.ank[1].y) - DIM.ankleY;
  let pathLen = 0, hipLo = 9, hipHi = -9; for (let f = 0; f < c.n; f++) { if (f) pathLen += F[f].hips.distanceTo(F[f - 1].hips); hipLo = Math.min(hipLo, F[f].hips.y); hipHi = Math.max(hipHi, F[f].hips.y); }
  let turn = deg(z.yaw - a.yaw); turn = ((turn + 540) % 360) - 180;
  // 되풀이: 골반의 수평 이동을 뺀 뒤 처음과 끝의 모든 관절 자리의 가장 큰 차
  let loopErr = 0; for (let i = 0; i < a.all.length; i++) loopErr = Math.max(loopErr, Math.hypot(a.all[i].x - a.hips.x - (z.all[i].x - z.hips.x), a.all[i].y - z.all[i].y, a.all[i].z - a.hips.z - (z.all[i].z - z.hips.z)));
  const H = c.holds || [], hands = H.filter(h => h.e < 2 && (h.r ?? 1) >= 0.15), feet = H.filter(h => h.e >= 2);
  rows[name] = { name, cat: c.cat, kind: c.kind, dur: r2(c.dur), move: [r2(d.x), r2(d.y), r2(d.z)], path: r2(pathLen), hipRange: [r2(hipLo), r2(hipHi)], turn: r1(turn), start: poseKind(a, 0), end: poseKind(z, lowY(z) > 0.3 ? lowY(z) : 0), endLift: r2(lowY(z)), loopErr: r3(loopErr), handHolds: hands.length, footHolds: feet.length }; }
// 좌우를 뒤집은 짝: 이름이 같은 계열(… (n)) 안에서, 한쪽을 좌우로 뒤집은 손발 자리가 다른 쪽과 5cm 안
const base = n => n.replace(/ \(\d+\)$/, ''), fam = {}; for (const n of Object.keys(rows)) (fam[base(n)] = fam[base(n)] || []).push(n);
for (const ns of Object.values(fam)) for (let i = 0; i < ns.length; i++) for (let j = 0; j < i; j++) { const A = FR[ns[i]], Bq = FR[ns[j]]; if (A.length !== Bq.length || rows[ns[i]].same || rows[ns[i]].mirror) continue;
  let eS = 0, eM = 0; for (let f = 0; f < A.length; f += 2) for (const k of ['palm', 'ball']) for (const s of [0, 1]) { const p = A[f][k][s]; eS = Math.max(eS, p.distanceTo(Bq[f][k][s])); const q = Bq[f][k][1 - s]; eM = Math.max(eM, Math.hypot(p.x + q.x, p.y - q.y, p.z - q.z)); }
  if (eS < 0.05) rows[ns[i]].same = ns[j]; else if (eM < 0.05) rows[ns[i]].mirror = ns[j]; }
// ② 턱(모서리)에 맞춰 보기: 손이 처음 잡은 자리(두 손의 평균 높이·깊이)를 게임의 모서리로 둔다. 벽은 z > zw · y < Y를 채운다(게임의 벽 꼭대기·누르기 대와 같다)
for (const [name, c] of Object.entries(G.clips)) { const R = rows[name], F = FR[name], H = (c.holds || []).filter(h => h.e < 2 && (h.r ?? 1) >= 0.15); if (!H.length || !['ledge', 'wall'].includes(c.kind)) continue;
  const first = [0, 1].map(e => H.filter(h => h.e === e).sort((x, y) => x.f0 - y.f0)[0]).filter(Boolean), Y = first.reduce((s, h) => s + h.p[1], 0) / first.length, zw = first.reduce((s, h) => s + h.p[2], 0) / first.length;
  // 한 모서리의 동작인가: 손이 서 있던 자리가 모두 처음 높이·깊이에서 12cm 안(윗면을 짚는 손 = 높이 +12cm 안 · 안쪽은 허용)
  const off = H.map(h => ({ dy: h.p[1] - Y, dz: h.p[2] - zw })), one = off.every(o => Math.abs(o.dy) < 0.12 && o.dz > -0.12), levels = [...new Set(H.map(h => Math.round(h.p[1] / 0.15)))].length;
  const L = { Y: r2(Y), zw: r2(zw), one, levels, handGap: first.length === 2 ? r2(Math.abs(first[0].p[0] - first[1].p[0])) : null, handDy: first.length === 2 ? r2(first[0].p[1] - first[1].p[1]) : null };
  // 손바닥의 어긋남(손이 서 있는 장면만): 모서리 선(높이 Y · 깊이 zw)에서의 거리
  let pe = [], slide = [0, 0]; for (const e of [0, 1]) { const xs = []; F.forEach((fr, f) => { if (!fr.con[e] || fr.palm[e].y - fr.hips.y < 0.15) return; pe.push(Math.hypot(fr.palm[e].y - Y, Math.min(0, fr.palm[e].z - zw))); xs.push(fr.palm[e].x); }); if (xs.length) slide[e] = Math.max(...xs) - Math.min(...xs); }
  L.palmErr = pe.length ? [r3(med(pe)), r3(Math.max(...pe))] : null; L.handSlide = slide.map(r2);
  // 몸의 관통(벽이 모서리 아래를 채울 때): 부위마다 가장 깊은 값과 2cm 넘게 묻힌 장면의 비율
  const pen = {}; let deepF = 0; F.forEach(fr => { let deep = 0; for (const q of fr.parts) for (const p of q.p) { const d = Math.min(Y - p.y, p.z - zw) + q.r; if (d > 0) { pen[q.nm] = Math.max(pen[q.nm] || 0, d); deep = Math.max(deep, d); } } if (deep > 0.02) deepF++; });
  L.pen = Object.fromEntries(Object.entries(pen).filter(([, v]) => v > 0.02).map(([k, v]) => [k, r2(v)])); L.penFrames = r2(deepF / F.length); L.penMax = r2(Math.max(0, ...Object.values(pen)));
  // 발: 윗면을 디딘 발(발볼이 윗면 높이 ±15cm · 벽면 안쪽)의 높이 어긋남, 벽에 댄 발(모서리보다 15cm 넘게 아래)과 벽면의 틈(+ = 떨어져 있음 · − = 묻힘)
  const top = [], wall = []; for (const e of [0, 1]) F.forEach(fr => { if (!fr.con[2 + e]) return; const p = fr.ball[e]; if (p.z > zw - 0.02 && Math.abs(p.y - Y) < 0.18) top.push(p.y - 0.02 - Y); else if (p.y < Y - 0.15) wall.push(zw - (p.z + (DIM.toeZ - DIM.ballZ))); });
  L.footTop = top.length ? [top.length, r3(med(top)), r3(Math.min(...top)), r3(Math.max(...top))] : null; L.footWall = wall.length ? [wall.length, r3(med(wall)), r3(Math.min(...wall)), r3(Math.max(...wall))] : null;
  // 시작·끝: 골반의 자리(모서리 기준 높이 · 벽면에서 떨어진 거리 — 뒤가 +)
  const a = F[0], z = F[F.length - 1]; L.hip0 = [r2(a.hips.y - Y), r2(zw - a.hips.z)]; L.hip1 = [r2(z.hips.y - Y), r2(zw - z.hips.z)];
  L.endOnTop = z.hips.z > zw && Math.min(z.ank[0].y, z.ank[1].y) > Y - 0.05 && Math.max(z.ank[0].y, z.ank[1].y) < Y + 0.25; L.headUp = r2(Math.max(...F.map(fr => fr.head.y + DIM.headR - Y))); L.back = r2(Math.max(...F.map(fr => zw - fr.hips.z)));
  // 손 사이 간격을 바꿔 본다: 게임에서 잡은 두 손의 자리 = 모서리 위 · 몸의 가운데에서 ±gap/2. 손이 서 있는 장면마다 어깨에서 그 자리까지가 팔 길이(98%) 안인가
  //   (어깨는 동작 그대로 둔다 — 손만 실제 자리에 IK로 붙이는 가장 단순한 쓰임. 닿지 않는 장면이 있으면 그 간격에서는 그대로 틀 수 없다)
  if (first.length === 2) { const cx = (first[0].p[0] + first[1].p[0]) / 2, sgn = Math.sign(first[0].p[0] - first[1].p[0]) || 1; L.gapOK = {};
    for (const gap of [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) { let n = 0, bad = 0, worst = 0; F.forEach(fr => { for (const e of [0, 1]) { if (!fr.con[e] || fr.palm[e].y - fr.hips.y < 0.15) continue; n++; const tgt = V(cx + (e ? -1 : 1) * sgn * gap / 2, Y, zw), dd = fr.sh[e].distanceTo(tgt) - 0.08; worst = Math.max(worst, dd - ARM); if (dd > 0.98 * ARM) bad++; } }); L.gapOK[gap] = [n ? r2(1 - bad / n) : null, r2(worst)]; } }
  R.ledge = L; }
// ③ 손·발을 옮기는 거리: 같은 손(발)의 잇따른 접촉 사이의 옮김(옆 · 위 · 앞뒤)과 걸린 시간
for (const [name, c] of Object.entries(G.clips)) { const H = c.holds || [], mv = { hand: [], foot: [] }; for (const e of [0, 1, 2, 3]) { const hs = H.filter(h => h.e === e && (e >= 2 || (h.r ?? 1) >= 0.15)).sort((x, y) => x.f0 - y.f0); for (let i = 1; i < hs.length; i++) { const d = [0, 1, 2].map(k => hs[i].p[k] - hs[i - 1].p[k]), len = Math.hypot(...d); if (len < 0.10) continue; mv[e < 2 ? 'hand' : 'foot'].push({ e, d: d.map(r2), t: r2((hs[i].f0 - hs[i - 1].f1) / c.fps) }); } }
  if (mv.hand.length || mv.foot.length) rows[name].moves = mv; }
fs.writeFileSync(out, JSON.stringify({ note: (process.env.GAL ? '받은 동작(' + path.basename(process.env.GAL) + ')' : '받은 동작(Mixamo)') + '을 이 뼈대로 틀어 잰 요약. 동작 값은 없다.', dim: { hipY: DIM.hipY, arm: ARM, leg: DIM.thigh + DIM.shin }, rows }, null, 0));
console.log(out, Object.keys(rows).length, '동작 · 턱에 맞춰 본 것', Object.values(rows).filter(r => r.ledge).length, '· 뒤집은 짝', Object.values(rows).filter(r => r.mirror).length, '· 같은 것', Object.values(rows).filter(r => r.same).length);
