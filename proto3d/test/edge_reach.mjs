// 얕은 턱의 닿는 경계(p3d-0.17.13, GPT 0.17.9 검토 — 기획·UI 답 "얕은 턱의 도달 거리 +6cm는 손목 자리에서 나온 예상치다. 8mm·2cm·3.5cm 홀드를 같은 몸 위치에서 비교해
//   실제 도달 경계, 몸 충돌, 손끝이 잡히는 위치를 기록하고, 3.5cm 바로 아래와 위에서 갈리는지, 선택한 홀드는 닿지 않는데 이웃 홀드가 대체로 잡히는 경우를 따로 기록").
//   **스크립트 입력(사람 손 아님).** 깊이(8mm · 2cm · 3.4cm · 3.5cm · 3.6cm · 5cm) × 윗면 높이(H0~H1, 2cm마다)의 홀드를 한 줄에 세운 시험 벽에서,
//   바닥에 선 몸(그 홀드 앞 42cm · 손 쪽으로 12cm 비켜)이 한 손을 앞 모서리 가운데로 보낸다(매번 처음부터, 왼손·오른손).
//   각 홀드의 30cm 아래 · 18cm 옆(몸 가운데 쪽)에 이웃 홀드(깊이 14cm)를 둔다 — 겨눈 홀드가 아닌 이웃을 잡으면 "다른 상자"로 적는다.
//   적는 것: 미리보기 · 결과(잡음/거부와 까닭) · 잡은 상자 · 손목(제어 뼈)의 높이 − 윗면 · 얹은 손가락의 패드–턱 틈. 끝에 깊이별 "잡힌 가장 높은 윗면"(손마다).
// 사용: BUILD=빌드.html(벽 자료 없이) [Q=설정(예: 드릴 끔 설정 · sw=SHALLOW_BLEND=0.02)] [H0=1.96 H1=2.36 DH=0.02] [DEPTHS=0.03,0.035,…(m)] [PRE=30(보내기 전 선 걸음 — 서 있는 동작의 때)] [OUT=폴더] node test/edge_reach.mjs
import fs from 'fs'; import path from 'path'; import os from 'os'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env;
const base = JSON.parse(fs.readFileSync(path.resolve('docs/벽_설계_p3d-0.17.1_GPT_수직수정.json'), 'utf8'));
const DEPTHS = process.env.DEPTHS ? process.env.DEPTHS.split(',').map(Number) : [0.008, 0.02, 0.034, 0.035, 0.036, 0.05], X0 = -5.4, DX = 0.62, H0 = +(E.H0 || 1.96), H1 = +(E.H1 || 2.36), DH = +(E.DH || 0.02);
const heights = []; for (let h = H0; h <= H1 + 1e-9; h += DH) heights.push(+h.toFixed(3));
const { makeGymData } = await import(pathToFileURL(path.resolve('src/world.js')).href);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'edger-')), out = []; let VER = '';
for (const [hi, H] of heights.entries()) {
  const holds = []; DEPTHS.forEach((d, j) => { holds.push({ 가로: j * DX, 윗면높이: H, 폭: 0.32, 역할: 'hand', 깊이: d, 두께: Math.max(0.015, Math.min(0.035, d)) }); holds.push({ 가로: j * DX + 0.18, 윗면높이: +(H - 0.30).toFixed(3), 폭: 0.12, 역할: 'hand' }); });
  const wall = { ...base, 코스: [{ id: `reach_${hi}`, 이름: `경계${hi}`, 난이도: '시험', 색: '#d9a441', 면: 'vertical', 기준가로: X0, 손홀드: [{ 가로: 4.75, 윗면높이: 1.40, 폭: 0.3, 역할: 'start' }, ...holds, { 가로: 4.75, 윗면높이: 3.2, 폭: 0.3, 역할: 'top' }], 발판: [{ 가로: 4.75, 윗면높이: 0.3, 폭: 0.23 }] }] }, W = makeGymData(wall), buildPath = path.join(tmp, `b${hi}.html`);
  { let h = fs.readFileSync(E.BUILD, 'utf8'); const i = h.indexOf('<script'); h = h.slice(0, i) + `<script>globalThis.P3D_WALL=${JSON.stringify(wall).replace(/</g, '\\u003c')};</script>\n` + h.slice(i); fs.writeFileSync(buildPath, h); }
  const pg = await b.newPage({ viewport: { width: 320, height: 320 } }); pg.on('pageerror', e => console.log('페이지 오류', String(e).slice(0, 300))); await pg.goto('file://' + buildPath + '?noshadow' + (E.Q ? '&' + E.Q : '')); await pg.waitForTimeout(2500);
  const P = (f, a) => pg.evaluate(f, a), run = n => P(n => { __p3.run(n, { mx: 0, mz: 0, cxSign: 1, cmd: [] }); }, n); VER = await P(() => __p3.VERSION);
  for (const [j, d] of DEPTHS.entries()) { const bx = W.boxes.find(q => q.kind === 'ledge' && Math.abs((q.min.x + q.max.x) / 2 - (X0 + j * DX)) < 0.01 && Math.abs(q.max.y - H) < 0.004); if (!bx) { out.push({ H, d, 결과: '상자 못 찾음' }); continue; }
    for (const i of [0, 1]) { const x = (bx.min.x + bx.max.x) / 2, front = bx.max.z, pt = [x, bx.max.y, front];
      await P(([p]) => { __p3.pause(true); __p3.reset({ pos: p, yaw: Math.PI }); }, [[x + (i ? -0.12 : 0.12), 0, front + 0.42]]); await run(+(E.PRE || 30));
      const pr = await P(([i, p]) => { const r = __p3.probe('hand', i, p); return { ok: r.ok, why: r.why || '' }; }, [i, pt]);
      // 어깨: 보내기 전(미리보기가 쓰는 자리)과 뻗는 동안 손목이 목표에 가장 가까웠던 걸음의 자리(p3d-0.17.14 — 미리보기와 실제의 차이를 가른다)
      const L0 = (await P(() => __p3.climbLog())).length, SH = await P(([c, i]) => { const bn = `upperArm.${i ? 'R' : 'L'}`, s0 = __p3.bonesWorld()[bn]; __p3.cmd(c); let best = 9, s1 = s0; for (let k = 0; k < 160; k++) { __p3.run(1, { mx: 0, mz: 0, cxSign: 1, cmd: [] }); const h = __p3.climb().hands[i]; if (h.st !== 'reach') { if (h.st === 'hold') s1 = __p3.bonesWorld()[bn]; continue; } const d = Math.hypot(h.w[0] - c.p[0], h.w[1] - c.p[1], h.w[2] - c.p[2]); if (d < best) { best = d; s1 = __p3.bonesWorld()[bn]; } } return [s1[0] - s0[0], s1[1] - s0[1], s1[2] - s0[2]].map(v => +(v * 100).toFixed(1)); }, [{ type: 'hand', i, p: pt }, i]);
      const R = await P(([i, L0]) => { const L = __p3.climb(), h = L.hands[i], D = __p3.handDbg()[i], lg = __p3.climbLog().slice(L0).filter(e => e.i === i && /reject|deny/.test(e.type)).map(e => e.why || ''); return { st: h.st, box: h.box, why: h.why || '', rw: D.rw, f: D.hp && D.hp.f ? D.hp.f : null, log: lg }; }, [i, L0]);
      const pads = R.f ? Object.entries(R.f).filter(([f, v]) => f !== 'thumb' && !v.off).map(([f, v]) => +((v.gap || 0) * 1000).toFixed(1)) : [];
      out.push({ H, 깊이mm: Math.round(d * 1000), 손: i ? 'R' : 'L', 미리보기: pr.ok ? '닿음' : pr.why, 결과: R.st === 'hold' ? (R.box === bx.name ? '잡음' : `다른 상자(${R.box})`) : (R.log[0] || R.why || R.st), 손목_윗면cm: R.st === 'hold' ? +((R.rw[1] - H) * 100).toFixed(1) : null, 패드틈mm: pads, 어깨옮김cm: SH }); } }
  await pg.close(); }
const res = { VERSION: VER, Q: E.Q || '', heights, rows: out };
if (E.OUT) { fs.mkdirSync(E.OUT, { recursive: true }); fs.writeFileSync(path.join(E.OUT, 'edge_reach.json'), JSON.stringify(res, null, 1)); }
console.log(res.VERSION, res.Q || '(Q 없음)'); for (const r of out) console.log([r.H, `${r.깊이mm}mm`, r.손, r.미리보기, r.결과, r.손목_윗면cm ?? '', JSON.stringify(r.패드틈mm || []), '어깨 ' + JSON.stringify(r.어깨옮김cm || [])].join(' | '));
console.log('[경계] 깊이별 잡힌 가장 높은 윗면(같은 상자) · 그보다 높은데 다른 상자를 잡은 수:');
for (const d of DEPTHS.map(x => Math.round(x * 1000))) for (const hnd of ['L', 'R']) { const R = out.filter(r => r.깊이mm === d && r.손 === hnd), ok = R.filter(r => r.결과 === '잡음').map(r => r.H), top = ok.length ? Math.max(...ok) : null, other = R.filter(r => /^다른 상자/.test(r.결과)).length, holes = top ? R.filter(r => r.H < top && r.결과 !== '잡음').map(r => `${r.H}(${r.결과})`) : [];
  console.log(`  ${String(d).padStart(2)}mm ${hnd}: ${top ?? '없음'}m${other ? ` · 다른 상자 ${other}` : ''}${holes.length ? ` · 그 아래 못 잡은 것 ${holes.join(', ')}` : ''} · 그 위 첫 거부 ${(R.find(r => top && r.H > top) || {}).결과 || '-'}`); }
await b.close(); fs.rmSync(tmp, { recursive: true, force: true });
