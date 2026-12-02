// 얕고 좁은 턱 표(p3d-0.17.8, GPT 손목 검토 P3 · "다음 반송에 포함할 확인 자료" 3줄): 깊이(5·4·3.5·2cm·8mm) × 폭(32·12·9·4cm) 홀드를 하나씩 떨어뜨려 세운 시험 벽에서
//   그 앞에 서서 한 손을 앞 모서리 가운데로 보낸다(왼손·오른손 따로, 매번 처음부터) — 스크립트 입력(사람 손 아님).
//   적는 것: 미리보기(probe)의 판정 · 실제 결과(잡음/거부와 까닭) · 잡은 상자(면 ID = 상자 이름 + 모서리 법선) · 그림의 손 종류(저그/걸기)·턱에 얹은 손가락 수 · 얹은 손가락의 패드–턱 틈(mm) · 손가락이 든 깊이.
//   덧붙인 표본: 붙어 있는 두 홀드(폭 4cm, 사이 1cm — 겨눈 쪽을 잡는가) · 손이 들어갈 자리가 없는 홀드(윗면 1.2cm 위를 다른 상자가 덮음).
// 사용: BUILD=빌드.html(벽 자료 없이 — 이 도구가 시험 벽을 넣는다) [Q=...] [OUT=폴더] [SHOT=d8mm_w32cm,d20mm_w32cm] [VIEWS='[["이름",오른손 기준 off,pitch]]'] node test/edge_matrix.mjs
import fs from 'fs'; import path from 'path'; import os from 'os'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env;
const base = JSON.parse(fs.readFileSync(path.resolve('docs/벽_설계_p3d-0.17.1_GPT_수직수정.json'), 'utf8'));
const DEPTHS = [0.05, 0.04, 0.035, 0.02, 0.008], WIDTHS = [0.32, 0.12, 0.09, 0.04], X0 = -5.4, DX = 0.62, TOP = 1.72;
const cases = []; for (const d of DEPTHS) for (const w of WIDTHS) cases.push({ id: `d${Math.round(d * 1000)}mm_w${Math.round(w * 100)}cm`, d, w });
// 한 번에 8개씩 한 줄(윗면 TOP — 서서 닿는 높이)로 세운 시험 벽을 만들어 돈다(줄을 높이 쌓으면 서서 닿지 않는다)
const batches = []; for (let k = 0; k < cases.length; k += 8) batches.push(cases.slice(k, k + 8).map((c, j) => ({ ...c, hold: { 가로: j * DX, 윗면높이: TOP, 폭: c.w, 역할: 'hand', 깊이: c.d, 두께: Math.max(0.015, Math.min(0.035, c.d)) } })));
// 덧붙인 표본: 붙은 두 홀드(폭 4cm · 깊이 2cm, 사이 1cm) · 덮인 홀드(깊이 5cm 윗면 1.2cm 위를 다른 상자가 덮음)
batches.push([{ id: '붙은두홀드_왼쪽', hold: { 가로: 0, 윗면높이: TOP, 폭: 0.04, 역할: 'hand', 깊이: 0.02, 두께: 0.02 } }, { id: '붙은두홀드_오른쪽', hold: { 가로: 0.05, 윗면높이: TOP, 폭: 0.04, 역할: 'hand', 깊이: 0.02, 두께: 0.02 } },
  { id: '덮인홀드', hold: { 가로: 1.24, 윗면높이: TOP, 폭: 0.32, 역할: 'hand', 깊이: 0.05, 두께: 0.03 } }, { id: '(덮개)', skip: true, hold: { 가로: 1.24, 윗면높이: TOP + 0.042, 폭: 0.36, 역할: 'hand', 깊이: 0.08, 두께: 0.03 } }]);
const { makeGymData } = await import(pathToFileURL(path.resolve('src/world.js')).href);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'edgem-')), out = []; let VER = '';
const yaw = Math.PI; // 벽(−z)을 본다
for (const [bi, B] of batches.entries()) {
  const wall = { ...base, 코스: [{ id: `edge_${bi}`, 이름: `턱시험${bi}`, 난이도: '시험', 색: '#d9a441', 면: 'vertical', 기준가로: X0, 손홀드: [{ 가로: 4.75, 윗면높이: 1.40, 폭: 0.3, 역할: 'start' }, ...B.map(c => c.hold), { 가로: 4.75, 윗면높이: 3.2, 폭: 0.3, 역할: 'top' }], 발판: [{ 가로: 4.75, 윗면높이: 0.3, 폭: 0.23 }] }] }, W = makeGymData(wall), buildPath = path.join(tmp, `b${bi}.html`);
  { let h = fs.readFileSync(E.BUILD, 'utf8'); const i = h.indexOf('<script'); h = h.slice(0, i) + `<script>globalThis.P3D_WALL=${JSON.stringify(wall).replace(/</g, '\\u003c')};</script>\n` + h.slice(i); fs.writeFileSync(buildPath, h); }
  const pg = await b.newPage({ viewport: { width: 360, height: 360 } }); pg.on('pageerror', e => console.log('페이지 오류', String(e).slice(0, 300))); await pg.goto('file://' + buildPath + '?noshadow' + (E.Q ? '&' + E.Q : '')); await pg.waitForTimeout(2500);
  const P = (f, a) => pg.evaluate(f, a), run = n => P(n => { __p3.run(n, { mx: 0, mz: 0, cxSign: 1, cmd: [] }); }, n); VER = await P(() => __p3.VERSION);
  const boxAt = (x, y) => W.boxes.filter(q => q.kind === 'ledge' && x > q.min.x - 1e-3 && x < q.max.x + 1e-3 && Math.abs(q.max.y - y) < 0.004)[0];
  const one = async (name, bx, i, extra = {}) => { const x = (bx.min.x + bx.max.x) / 2, front = bx.max.z, pt = [x, bx.max.y, front];
    await P(([p, y]) => { __p3.pause(true); __p3.reset({ pos: p, yaw: y }); }, [[x + (i ? -0.12 : 0.12), 0, front + 0.42], yaw]); await run(30);
    const pr = await P(([i, p]) => { const r = __p3.probe('hand', i, p); return { ok: r.ok, why: r.why || '' }; }, [i, pt]);
    const L0 = (await P(() => __p3.climbLog())).length; await P(c => __p3.cmd(c), { type: 'hand', i, p: pt }); await run(160);
    const R = await P(([i, L0]) => { const L = __p3.climb(), h = L.hands[i], D = __p3.handDbg()[i], lg = __p3.climbLog().slice(L0).filter(e => e.i === i && /reject|grab|deny|release|slip/.test(e.type)).map(e => e.type + ':' + (e.why || '')); return { st: h.st, why: h.why || '', box: h.box, hp: D.hp ? { kind: D.hp.kind, depth: D.hp.depth, on: D.hp.on, f: D.hp.f } : null, log: lg, thumb: D.thumb || null }; }, [i, L0]);
    // SHOT=이름,이름 — 그 턱을 잡은 손을 가까이서(옆 · 위·앞) OUT 폴더에 찍는다(p3d-0.17.9, GPT "기본 8mm 턱의 왼손·오른손")
    if (E.SHOT && E.OUT && E.SHOT.split(',').includes(name) && R.st === 'hold') { fs.mkdirSync(E.OUT, { recursive: true }); for (const [vn, off, pitch] of (E.VIEWS ? JSON.parse(E.VIEWS).map(([n, o, p]) => [n, i ? o : -o, p]) : [['옆', i ? 1.5708 : -1.5708, 0.12], ['위', i ? 2.5 : -2.5, 0.8], ['엄지', i ? -0.75 : 0.75, 0.35]])) { await P(([hc, off, pitch]) => { document.querySelectorAll('body > div').forEach(d => { d.style.visibility = 'hidden'; }); const H = __p3.bonesWorld()[`hand.${hc}`]; __p3.shot({ off, dist: 0.42, pitch, at: [H[0], H[1] + 0.07, H[2] - 0.03], free: true }); }, [i ? 'R' : 'L', off, pitch]); await pg.screenshot({ path: path.join(E.OUT, `${name}_${i ? 'R' : 'L'}_${vn}.jpg`), type: 'jpeg', quality: 85 }); } }
    const pads = R.hp && R.hp.f ? Object.entries(R.hp.f).filter(([f, v]) => f !== 'thumb' && !v.off).map(([f, v]) => [f, +((v.gap || 0) * 1000).toFixed(1), +((v.pen || 0) * 1000).toFixed(1), ...(v.pb ? [v.pb] : [])]) : [];
    return { case: name, hand: i ? 'R' : 'L', ...extra, 미리보기: pr.ok ? '닿음' : pr.why, 결과: R.st === 'hold' ? '잡음' : (R.log.find(x => /reject|deny/.test(x)) || R.why || R.st), 잡은_상자: R.st === 'hold' ? R.box : '', 겨눈_상자: bx.name, 손: R.hp ? R.hp.kind || '' : '', 얹은_손가락: R.hp ? R.hp.on ?? null : null, 패드_틈_들어감mm: pads, 엄지: R.thumb ? { 솟음cm: R.thumb.rise, 옆cm: R.thumb.off, 들어감mm: R.thumb.pen } : null }; };
  for (const c of B) { if (c.skip) continue; const bx = boxAt(X0 + c.hold.가로 + 1e-4, c.hold.윗면높이); if (!bx) { out.push({ case: c.id, 결과: '상자 못 찾음' }); continue; } for (const i of [0, 1]) out.push(await one(c.id, bx, i, c.d ? { 깊이cm: +(c.d * 100).toFixed(1), 폭cm: +(c.w * 100).toFixed(0) } : {})); }
  await pg.close(); }
const res = { VERSION: VER, Q: E.Q || '', rows: out };
if (E.OUT) { fs.mkdirSync(E.OUT, { recursive: true }); fs.writeFileSync(path.join(E.OUT, 'edge_matrix.json'), JSON.stringify(res, null, 1)); }
console.log(res.VERSION, res.Q); for (const r of out) console.log([r.case, r.hand, r.미리보기, r.결과, r.잡은_상자 === r.겨눈_상자 ? '같은 상자' : r.잡은_상자 ? `다른 상자(${r.잡은_상자})` : '', r.손, r.얹은_손가락, JSON.stringify(r.패드_틈_들어감mm), r.엄지 ? `엄지 솟음 ${r.엄지.솟음cm}cm 옆 ${r.엄지.옆cm}cm 들어감 ${r.엄지.들어감mm}mm` : ""].join(' | '));
await b.close(); fs.rmSync(tmp, { recursive: true, force: true });
