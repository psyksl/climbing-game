// 손가락 → 손바닥 누르기 재기(p3d-0.17.8, GPT 손목 검토 "다음 반송에 포함할 확인 자료" 1줄): 첫발 시작 홀드를 두 손으로 잡고 같은 발판 둘에 두 발을 올린 뒤 W — 스크립트 입력(사람 손 아님).
//   0.1초마다 손마다: 상태 · 손바닥 몫(palmS)·들어감·막힌 까닭 · 물리 손목 자리(모서리 기준 위·앞) · 어깨–모서리 높이 · 그림의 손목 각(굽힘·꺾임·비틀림 — 쉬는 자세 0) · 손바닥이 홀드에 든 깊이 · 발 상태, 그리고 사건(손바닥 시작·누름·돌아옴·막힘·놓침).
//   단계: 당김(palmS 0) → 손바닥 처음 닿음(그림의 손바닥 겉이 윗면 2mm 안) → 하중 옮김(0.5) → 누르기 끝(0.98). DOWN=초 — W 다음에 S를 눌러 내려오며 되돌아오는지(경계 근처에서 멈췄다 내려오기).
// 사용: BUILD=벽을 넣은 빌드.html WALL=벽.json [Q='palm=1&grip=frame'] [OUT=폴더] [WSEC=4] [DOWN=0] [HOLDAT=초 — W를 이 초에 떼고 멈춤] [MIRROR=1 — 좌우를 뒤집은 벽에서 차례도 뒤집음] [SHOTS='[[초,"이름",off,pitch,dist]]'] node test/palm_press.mjs
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env;
const { makeGymData } = await import(pathToFileURL(path.resolve('src/world.js')).href), world = makeGymData(JSON.parse(fs.readFileSync(E.WALL, 'utf8')));
const C = world.courses.find(c => c.id === (E.COURSE || 'first_steps')), st = C.holds.find(h => h.role === 'start'), OUT = E.OUT || null; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 560, height: 560 } });
await pg.goto('file://' + path.resolve(E.BUILD) + '?noshadow' + (E.Q ? '&' + E.Q : '')); await pg.waitForTimeout(2500);
await pg.addStyleTag({ content: '#help,#hud,#toast,#banner,.tag{display:none !important}' });
const P = (f, a) => pg.evaluate(f, a), run = (n, inp = {}) => P(([n, inp]) => { __p3.run(n, { mx: 0, mz: 0, cxSign: 1, cmd: [], ...inp }); }, [n, inp]);
const top = st.max.y, front = st.max.z, r1 = x => +x.toFixed(1), cm = x => r1(x * 100);
await P(([p, y]) => { __p3.pause(true); __p3.reset({ pos: p, yaw: y }); }, [C.startPos, C.startYaw]); await run(30);
// MIRROR=1(p3d-0.17.12, GPT 0.17.9 검토 ③ '좌우를 바꿔'): 좌우를 뒤집은 벽에서 손·발을 보내는 차례도 뒤집는다(오른손 먼저 · 오른발 먼저) — FEET의 짝은 그대로 [오른발 발판, 왼발 발판]
const MIR = E.MIRROR === '1';
for (const [i, t] of (MIR ? [[1, 0.75], [0, 0.25]] : [[0, 0.25], [1, 0.75]])) { await P(c => __p3.cmd(c), { type: 'hand', i, p: [st.min.x + (st.max.x - st.min.x) * t, st.max.y, st.max.z] }); await run(150); }
// 발판 짝마다: 두 발을 올리고(직접 보낸 발) W를 WSEC초 — 마지막 짝 뒤에 DOWN초 S. 기록은 W를 누른 시간 줄로 잇는다(짝이 바뀐 때는 사건 'feet')
const pairs = JSON.parse(E.FEET || '[["첫발 발2","첫발 발1"]]'), feetAt = [];
//   짝 = [오른발 발판, 왼발 발판]. 왼발을 먼저 옮긴다(오른발을 먼저 들면, 첫 W 동안 왼발이 떨어져 있던 몸이 받칠 발 없이 내려앉았다 — 0.17.7 빌드도 같음)
const putFeet = async pr => { for (const j of (MIR ? [0, 1] : [1, 0])) { const nm = pr[j]; if (!nm) continue; const bx = world.boxes.find(x => x.name === nm); await P(c => __p3.cmd(c), { type: 'foot', i: j === 0 ? 1 : 0, p: [(bx.min.x + bx.max.x) / 2, bx.max.y, bx.max.z - 0.01] }); await run(150); } };
await putFeet(pairs[0]);
const log0 = (await P(() => __p3.climbLog())).length, rows = [], shots = JSON.parse(E.SHOTS || '[]'), WSEC = +(E.WSEC || 4), DOWN = +(E.DOWN || 0), HOLDAT = E.HOLDAT ? +E.HOLDAT : null;
const snap = async t => P(([t, top, front]) => { const L = __p3.climb(), D = __p3.handDbg(), B = __p3.bonesWorld();
  return { t, hands: L.hands.map((h, i) => ({ st: h.st, box: h.box, palm: h.palm ? { s: +h.palm.s.toFixed(3), on: h.palm.on, why: h.palm.why, ok: h.palm.ok, gwhy: h.palm.gwhy, th: h.palm.th, sg: h.palm.sg, cand: h.palm.cand, half: h.palm.half, cw: h.palm.cw, D: h.palm.D, up: +((h.palm.goal[1] - top) * 100).toFixed(1), out: +((h.palm.goal[2] - front) * 100).toFixed(1) } : null,
    w: [+((h.w[1] - top) * 100).toFixed(1), +((h.w[2] - front) * 100).toFixed(1)], dy: +((B[i ? 'upperArm.R' : 'upperArm.L'][1] - top) * 100).toFixed(1), load: +(h.load || 0).toFixed(2),
    hp: D[i].hp ? { wF: D[i].hp.wF && +D[i].hp.wF.toFixed(2), pS: D[i].hp.pS || 0, wa: D[i].hp.wa || null, pen: D[i].hp.palmPen !== undefined ? +(D[i].hp.palmPen * 1000).toFixed(1) : null, pK: D[i].hp.pK, tilt: D[i].hp.tilt, rot: D[i].hp.palmRot || null, press: D[i].hp.press ? Object.fromEntries(Object.entries(D[i].hp.press).map(([k, v]) => [k, [v.m !== undefined ? +v.m.toFixed(1) : +(v.t || 0).toFixed(2), +((v.gap || 0) * 1000).toFixed(1), +((v.pen || 0) * 1000).toFixed(1)]])) : null } : null,
    arm: (() => { const U = i ? 'R' : 'L', w = B[`hand.${U}`], r = n => B[n].map((v, j) => Math.round((v - w[j]) * 100)); return { sh: r(`upperArm.${U}`), el: r(`foreArm.${U}`), x: +w[0].toFixed(3) }; })(), rigW: D[i].rigW || null, humW: D[i].humW || null,
    gw: [+((D[i].wrist[1] - top) * 100).toFixed(1), +((D[i].wrist[2] - front) * 100).toFixed(1)], gm: [+((D[i].mid[1] - top) * 100).toFixed(1), +((D[i].mid[2] - front) * 100).toFixed(1)] })),
    feet: L.feet.map(f => f.st === 'plant' ? f.box : f.st), hip: +B.hips[1].toFixed(3) }; }, [t, top, front]);
const WALL_T = WSEC * pairs.length, total = Math.round((WALL_T + DOWN) * 120); let shotI = 0;
for (let k = 0; k <= total; k += 12) {
  const t = k / 120, pi = Math.floor((t - 1e-6) / WSEC); if (k && pi > 0 && pi < pairs.length && Math.floor((t - 0.1 - 1e-6) / WSEC) < pi) { await putFeet(pairs[pi]); feetAt.push([+t.toFixed(2), pairs[pi].join('+')]); }
  if (k) await run(12, t <= WALL_T ? (HOLDAT !== null && t > HOLDAT ? {} : { cy: 1 }) : { cy: -1 }); rows.push(await snap(+t.toFixed(2)));
  while (OUT && shotI < shots.length && shots[shotI][0] <= t + 1e-6) { const [ts, nm, off, pitch, dist, at] = shots[shotI++]; const Bw = await P(() => __p3.bonesWorld()); await P(([at, off, pitch, dist]) => __p3.shot({ off, dist, pitch, at, free: true }), [Bw[at || 'hand.R'], off, pitch, dist]); await pg.screenshot({ path: path.join(OUT, `${nm}.jpg`), type: 'jpeg', quality: 88 }); }
}
const ev = (await P(() => __p3.climbLog())).slice(log0).filter(e => /palm|release|slip|reject|grab/.test(e.type)).map(e => ({ t: e.t !== undefined ? e.t : null, type: e.type, i: e.i, why: e.why, s: e.s, th: e.th, sg: e.sg, dy: e.dy }));
// 단계(손마다): 처음 손바닥 닿음 = 그림의 손바닥 겉이 윗면에서 2mm 안(pen ≥ −) 대신 palmPen이 처음 0보다 크거나 손목이 윗면 위 4cm 안 + pS > 0.5 · 하중 옮김 = palmS 0.5 · 끝 = 0.98
const stage = [0, 1].map(i => { const f = cond => { const r = rows.find(cond); return r ? r.t : null; }; return { 시작: f(r => r.hands[i].palm && r.hands[i].palm.s >= 0.02), 손바닥_닿음: f(r => r.hands[i].hp && r.hands[i].hp.pS > 0.3 && r.hands[i].hp.pen !== null && r.hands[i].hp.pen > 0), 하중_옮김: f(r => r.hands[i].palm && r.hands[i].palm.s >= 0.5), 끝: f(r => r.hands[i].palm && r.hands[i].palm.s >= 0.98),
  최대_펴짐: Math.min(...rows.map(r => r.hands[i].hp && r.hands[i].hp.wa ? r.hands[i].hp.wa.flex : 0)), 최대_꺾임: Math.max(...rows.map(r => r.hands[i].hp && r.hands[i].hp.wa ? Math.abs(r.hands[i].hp.wa.dev) : 0)), 최대_손바닥_듦mm: Math.max(0, ...rows.map(r => r.hands[i].hp && r.hands[i].hp.pen !== null ? r.hands[i].hp.pen : 0)), 끝_상태: rows[rows.length - 1].hands[i].st }; });
const lostFeet = rows.some(r => r.feet.some(f => f === 'free'));
const res = { VERSION: await P(() => __p3.VERSION), Q: E.Q || '', 코스: C.id, 시작홀드: st.name, 발판: pairs, 발판_바꾼_때: feetAt, WSEC, DOWN, 단계: stage, 발_뗌: lostFeet, 사건: ev, rows };
if (OUT) fs.writeFileSync(path.join(OUT, 'palm_press.json'), JSON.stringify(res, null, 1));
console.log(JSON.stringify({ VERSION: res.VERSION, Q: res.Q, 단계: stage, 발_뗌: lostFeet, 사건: ev.slice(0, 20) }, null, 0));
for (const r of rows.filter((_, j) => j % +(E.EVERY || 5) === 0)) console.log(r.t.toFixed(1), r.hands.map(h => `${h.st}${h.palm ? ` s${h.palm.s} ${h.palm.why || ''}` : ''} dy${h.dy} w${h.w} ${h.hp && h.hp.wa ? `굽${h.hp.wa.flex} 꺾${h.hp.wa.dev} 비${h.hp.wa.twW}/${h.hp.wa.twF}` : ''} pen${h.hp ? h.hp.pen : ''}`).join(' | '), r.feet.join('/'), 'hip', r.hip);
await b.close();
