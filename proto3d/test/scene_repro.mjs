// 사용자 영상 장면의 고정 재현(p3d-0.17.5 뒤, GPT 재답변 순서 3): 같은 명령 입력을 빌드(옛 판·지금 판)에 넣고, 멈춘 화면에서 계산 걸음을 한 걸음씩 돌리며
// 0.1초마다 그림을 찍고 걸음마다 몸의 수치를 적는다. **스크립트 입력(사람 손 아님)이며, 사용자의 실제 입력을 되살린 것이 아니다** — 영상 프레임에서 읽은 상태(어느 손이 어느 턱, 발이 어디)를
// 명령으로 만들어 그 상태에 들어가게 한 것이다(0.17.2 영상에는 입력 기록이 없다).
//   c37 = 0.17.2 영상 C 00:37.4–42.2(한 칸 옆): 두 손·두 발로 시작 → 왼손을 낮은 왼쪽 턱(약 1m)으로 떼어 보냄 · 오른발을 오른쪽 발판으로 · 오른손 놓음 → 4초 → 왼손을 시작 홀드로 떼어 보냄 → 2초
//   a05 = 0.17.2 영상 A 00:04.2–09.4(첫발 꼭대기): 시험 발판에서 벽 윗모서리를 두 손으로 잡고 두 발을 아래 홀드에 → 발판을 치움 → 왼발을 한 단 위로 → W를 누른 채(받은 동작 올라서기)
// 사용: BUILD=빌드.html WALL=벽.json SCN=c37|a05 OUT=폴더 [EVERY=0.1] [VIEW='off:dist:pitch'] [HANDCAM=L|R] [FREE=1] node test/scene_repro.mjs
// FREE=1(p3d-0.17.8): 지형에 막혀도 시점을 당기지 않는다(0.17.8 빌드부터 — 옛 빌드는 무시하고 당긴다)
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env;
const { makeGymData } = await import(pathToFileURL(path.join(HERE, '../src/world.js')).href), world = makeGymData(JSON.parse(fs.readFileSync(E.WALL, 'utf8'))), SCN = E.SCN || 'c37', OUT = E.OUT, EVERY = Math.round(+(E.EVERY || 0.1) * 120);
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 560, height: 520 } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto('file://' + path.resolve(E.BUILD) + '?noshadow' + (E.Q ? '&' + E.Q : '')); await pg.waitForTimeout(2500);
await pg.addStyleTag({ content: '#help,#hud,#toast,#banner{display:none !important}' });
const P = (f, a) => pg.evaluate(f, a);
// 걸음마다 잴 것(페이지 안에서): 골반 높이(바닥 위), 두 무릎의 안쪽 각, 다리 뼈의 가장 낮은 높이, 두 발의 앞뒤 기울기(발목 → 발가락, + = 발끝이 위), 손 높이, 상태
await P(() => { window.__m = () => { const B = __p3.bonesWorld(), L = __p3.climb(), v = (a, c) => [c[0] - a[0], c[1] - a[1], c[2] - a[2]], ang = (a, o, c) => { const p = v(o, a), q = v(o, c), d = p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; return Math.acos(Math.max(-1, Math.min(1, d / Math.hypot(...p) / Math.hypot(...q)))) * 180 / Math.PI; };
  const pitch = s => { const f = B[`foot.${s}`], t = B[`toe.${s}`]; return Math.atan2(t[1] - f[1], Math.hypot(t[0] - f[0], t[2] - f[2])) * 180 / Math.PI; };
  return { hip: B.hips[1], kL: ang(B['upLeg.L'], B['leg.L'], B['foot.L']), kR: ang(B['upLeg.R'], B['leg.R'], B['foot.R']), low: Math.min(...['leg.L', 'foot.L', 'toe.L', 'leg.R', 'foot.R', 'toe.R'].map(n => B[n][1])),
    pL: pitch('L'), pR: pitch('R'), hL: B['hand.L'], hR: B['hand.R'], fL: B['foot.L'], fR: B['foot.R'], tR: B['toe.R'], tL: B['toe.L'], on: L.on, h: L.hands.map(h => h.st), f: L.feet.map(f => f.st === 'plant' ? (f.box || 'plant') : f.st), act: __p3.actInfo(), pos: __p3.body().pos, g: __p3.body().onGround, ...(window.__ht ? { hd: __p3.handDbg().map(o => ({ st: o.st, palm: +(+o.palm).toFixed(2), rigW: o.rigW, humW: o.humW, rw: o.rw, wrist: o.wrist, tip: o.tip, n: o.n, curl: o.curl, kind: o.hp && o.hp.kind, wa: o.hp && o.hp.wa, hpPalm: o.hp && o.hp.palmK, wF: o.hp && o.hp.wF, wP: o.hp && o.hp.wP, palmTilt: o.hp && o.hp.palmTilt, palmWhy: o.hp && o.hp.palmWhy, rn: o.rn, rf: o.rf, gw: o.gw, fing: o.fing, humEl: o.humEl, rigEl: o.rigEl, sh: o.sh })) } : {}) }; }; });
// HANDTICK=1(p3d-0.17.12): 걸음마다 두 손의 손목 각(제어 뼈·보이는 몸) · 손목 자리 · 손가락 굽힘을 rows[].hd에 적는다(그림 없이 — 이음새를 걸음 단위로 찾는다)
if (E.HANDTICK) await P(() => { window.__ht = 1; });
const rows = []; let T = 0;
const tick = async (n, inp = {}) => { const r = await P(([n, inp]) => { const out = []; for (let i = 0; i < n; i++) { __p3.run(1, { mx: 0, mz: 0, cxSign: 1, ...inp, cmd: [] }); out.push(window.__m()); } return out; }, [n, inp]); for (const x of r) rows.push({ t: +(T += 1 / 120).toFixed(3), ...x }); return r[r.length - 1]; };
const cmd = c => P(c => __p3.cmd(c), c);
const V = E.VIEW ? E.VIEW.split(':').map(Number) : SCN === 'a05' ? [1.571, 2.0, 0.12] : [3.4, 3.2, 0.22];
// HANDCAM=L|R(p3d-0.17.7): 그 손을 가까이 따라가며 찍는다(VIEW의 dist를 짧게 — 예 VIEW=1.571:0.4:0.3). 칸마다 그 손의 손바닥 짚기 무게(act.palm)를 적는다
const handRows = []; let shotN = 0; const shot = async (at) => { if (E.HANDCAM) handRows.push({ t: T, f: shotN, ...(await P(i => { const o = __p3.handDbg()[i]; return { palm: o.palm, st: o.st, n: o.n, fing: o.fing, gw: o.gw, rigW: o.rigW, humW: o.humW, rigEl: o.rigEl, humEl: o.humEl, rw: o.rw, wrist: o.wrist, sh: o.sh, hsh: o.hsh, hp: o.hp && { wF: o.hp.wF, wP: o.hp.wP, kind: o.hp.kind, tilt: o.hp.tilt, palmTilt: o.hp.palmTilt, palmK: o.hp.palmK, palmWhy: o.hp.palmWhy, palmFit: o.hp.palm, wa: o.hp.wa, pen: o.hp.palmPen } }; }, E.HANDCAM === 'L' ? 0 : 1)) }); await P(([v, at, hc]) => { const B = __p3.body().pos, H = hc ? __p3.bonesWorld()[`hand.${hc}`] : null; __p3.shot({ off: v[0], dist: v[1], pitch: v[2], at: H ? [H[0], H[1] + 0.04, H[2]] : at || [B[0], B[1] + 0.9, B[2]], free: v[3] }); }, [[...V, !!E.FREE], at || null, E.HANDCAM || null]); await pg.screenshot({ path: path.join(OUT, `f_${String(shotN++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 80 }); };
const ver = await P(() => __p3.VERSION), front = bx => [(bx.min.x + bx.max.x) / 2, bx.max.y - 0.012, bx.max.z];
let rec = async (sec, inp, at) => { const n = Math.round(sec * 120); for (let k = 0; k < n; k += EVERY) { await tick(Math.min(EVERY, n - k), inp); await shot(at); } };
let mark = {};
if (SCN === 'c37') {
  const C = world.courses.find(c => c.id === 'side_shift'), st = C.holds.find(h => h.role === 'start'), sx = C.startPos[0];
  await P(([p, y]) => { __p3.pause(true); __p3.reset({ pos: p, yaw: y }); }, [C.startPos, C.startYaw]); await tick(30);
  for (const [i, t] of [[0, 0.25], [1, 0.75]]) for (let tr = 0; tr < 3; tr++) { await cmd({ type: 'hand', i, p: [st.min.x + (st.max.x - st.min.x) * t, st.max.y, st.max.z] }); let s; for (let k = 0; k < 40; k++) { s = await tick(6); if (s.h[i] === 'hold') break; } if (s.h[i] === 'hold') break; }
  const side = s => C.footholds.filter(bx => ((bx.min.x + bx.max.x) / 2 - sx) * s > 0).sort((a, c) => a.max.y - c.max.y);
  for (const [i, F] of [[0, side(-1)[0]], [1, side(1)[0]]]) { await cmd({ type: 'foot', i, p: front(F) }); for (let k = 0; k < 40; k++) { const s = await tick(6); if (s.f[i] === F.name) break; } }
  await tick(30, { cy: 1 }); await tick(60);
  // 영상 37.4–38.0: 왼손은 낮은 턱으로 가는 중 · 오른손 놓음 · 오른발은 오른쪽으로 · 몸이 내려앉음 → 38.0 왼손이 낮은 턱(무릎 꿇은 몸의 어깨 높이)을 잡음.
  //   왼손을 먼저 낮은 턱에 붙인다(거부되면 다음 후보 — 영상에서 왼손이 잡은 높이 근처의 턱들). 그 뒤 오른손 놓기 · 오른발을 오른쪽 아래 바닥 쪽으로 · 왼발 놓기(몸이 그 손에 걸려 내려앉음)
  const cands = [...C.footholds, ...C.holds].filter(bx => bx.max.y > 0.6 && bx.max.y < 1.35).sort((a, c) => Math.abs(a.max.y - 0.95) + Math.abs((a.min.x + a.max.x) / 2 - (sx - 0.35)) - Math.abs(c.max.y - 0.95) - Math.abs((c.min.x + c.max.x) / 2 - (sx - 0.35)));
  let low = null; mark = { 시작: rows[rows.length - 1] };
  for (const bx of cands.slice(0, 6)) { await cmd({ type: 'hand', i: 0, p: front(bx), pick: true }); let s; for (let k = 0; k < 25; k++) { s = await tick(6); const L = await P(() => __p3.climb().hands[0]); if (s.h[0] === 'hold' && (L.box === bx.name || (L.grip && Math.abs(L.grip[1] - bx.max.y) < 0.06))) { low = bx; break; } } if (low) break; }
  mark.낮은턱 = low ? low.name + '@' + low.max.y.toFixed(2) : '못 잡음'; T = 0; rows.length = 0;
  await cmd({ type: 'release', limb: 'hand', i: 1 }); await cmd({ type: 'foot', i: 1, p: [sx + 0.75, 0.02, st.max.z + 0.25] }); await rec(0.1);
  await cmd({ type: 'release', limb: 'foot', i: 0 }); await rec(0.3);
  // 몸이 내려앉는 몫: 영상에서는 입력을 알 수 없다 — S(몸 아래로)를 SDOWN초 누른다고 가정(SDOWN=0이면 누르지 않음)
  const sd = +(E.SDOWN ?? 1.5); if (sd > 0) await rec(sd, { cy: -1 }); mark.S = sd; await rec(Math.max(0.1, 3.6 - sd));
  await cmd({ type: 'hand', i: 0, p: [st.min.x + (st.max.x - st.min.x) * 0.25, st.max.y, st.max.z], pick: true }); mark.옮김 = T; await rec(2.0);
} else {
  const C = world.courses.find(c => c.id === 'first_steps'), wall = world.boxes.filter(bx => bx.kind === 'wall' && !bx.stair).sort((a, c) => a.min.x - c.min.x)[0], x0 = C.holds[0] ? (C.holds.find(h => h.role === 'start').min.x + C.holds.find(h => h.role === 'start').max.x) / 2 : -4.46;
  const lip = wall.max.y, z = wall.max.z, plat = lip - 1.75;
  await P(([plat, x0, z]) => { __p3.pause(true); __p3.tmpBox({ min: [x0 - 0.9, 0, z], max: [x0 + 0.9, plat, z + 1.6] }); __p3.reset({ pos: [x0, plat, z + 0.42], yaw: Math.PI }); }, [plat, x0, z]); await tick(30);
  for (const i of [0, 1]) { await cmd({ type: 'hand', i, p: [x0 + (i ? 1 : -1) * 0.2, lip, z] }); for (let k = 0; k < 60; k++) { const s = await tick(6); if (s.h[i] === 'hold') break; } }
  const all = [...C.holds, ...C.footholds].filter(bx => bx.max.y < lip - 0.3), pick = (s, lo, hi) => all.filter(bx => ((bx.min.x + bx.max.x) / 2 - x0) * s >= -0.05 && bx.max.y > lip - hi && bx.max.y < lip - lo).sort((a, c) => c.max.y - a.max.y)[0];
  const FL = pick(-1, 1.25, 1.75), FR = pick(1, 1.25, 1.75);
  for (const [i, F] of [[0, FL], [1, FR]]) if (F) { await cmd({ type: 'foot', i, p: front(F) }); for (let k = 0; k < 40; k++) { const s = await tick(6); if (s.f[i] === F.name) break; } }
  await P(() => __p3.tmpBox(null)); await tick(120);
  const up = pick(-1, 0.75, 1.2); mark = { 모서리: lip, 왼발: FL && FL.name, 오른발: FR && FR.name, 올린발: up && up.name, 시작: rows[rows.length - 1] }; T = 0; rows.length = 0;
  if (up) { await cmd({ type: 'foot', i: 0, p: front(up) }); await rec(0.6, {}, [x0, lip - 0.2, z]); }
  mark.W = T; await rec(6.0, { cy: 1 }, [x0, lip - 0.1, z]);
}
const log = (await P(() => __p3.climbLog())).filter(e => !/^(try|bump|plan|guard|blk)$/.test(e.type)).map(e => `${(+e.t).toFixed(2)} ${e.type}${e.limb ? ' ' + e.limb + (e.i ?? '') : ''} ${e.name || ''} ${e.why || ''}`.trim());
fs.writeFileSync(path.join(OUT, 'rows.json'), JSON.stringify({ ver, scn: SCN, mark, rows, log, errs, handRows }));
if (E.LOG) console.log(log.join('\n'));
const f2 = v => (+v).toFixed(2), last = rows[rows.length - 1];
console.log(`${ver} · ${SCN} · ${JSON.stringify({ ...mark, 시작: undefined })} · 그림 ${shotN}장 · 끝 ${last.on ? '벽' : last.g ? '땅' : '공중'} 손 ${last.h.join('/')} 발 ${last.f.join('/')}${errs.length ? ' · 페이지 오류 ' + errs[0] : ''}`);
console.log('[실제 설정] 스크립트 입력(사람 손 아님) · 영상의 상태를 명령으로 만든 재현');
await b.close();
