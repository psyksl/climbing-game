// 동작 보기(G)의 동작을 띠 그림으로 찍는다(2026-12-04 — 산 동작 UTA를 이 뼈대로 옮긴 뒤 자연스러운지 보려고). 동작마다 한 장: 줄 = 보는 방향, 칸 = 시각.
// 사용: node tools/gallery_strip.mjs <동작 보기가 든 빌드.html> <출력 폴더> [NAMES=정규식] [N=8(칸 수)] [VIEWS='옆:1.571:3.6:0.1;뒤비스듬:2.55:3.8:0.25'] [FIXED=1(원점 고정 — 옮겨 가는 거리를 보려면)] [PROPS=0]
// 빌드에 받은 동작이 들어 있으면 그림도 저장소 밖(assets_local 등)에 둔다 — 캡처 화면은 저장소에 넣지 않는다.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), [build, out] = process.argv.slice(2), E = process.env;
const N = +(E.N || 8), VIEWS = (E.VIEWS || '옆:1.571:3.6:0.1;뒤비스듬:2.55:3.8:0.25').split(';').map(v => { const [n, off, d, p] = v.split(':'); return { n, off: +off, dist: +d, pitch: +p }; });
fs.mkdirSync(out, { recursive: true }); const tmp = path.join(out, '_t'); fs.mkdirSync(tmp, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 300, height: 380 } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto('file://' + path.resolve(build) + '?noshadow'); await pg.waitForTimeout(2500);
await pg.addStyleTag({ content: '.tag{display:none !important} #help,#hud,#toast,#banner{display:none !important} body>div{display:none !important}' });
const list = await pg.evaluate(() => __p3.galleryList()); if (!list) throw new Error('빌드에 동작 보기 자료가 없다');
const re = E.NAMES ? new RegExp(E.NAMES, 'i') : null, pick = list.filter(c => !re || re.test(c.name)); if (E.PROPS === '0') await pg.evaluate(() => __p3.galleryProps(false));
console.log(`동작 ${pick.length} / ${list.length} · 칸 ${N} · 방향 ${VIEWS.map(v => v.n).join('·')}`);
for (const c of pick) { const files = [];
  // FIXED: 먼저 골반의 길을 재어 그 가운데를 보고, 길의 크기만큼 물러난다
  let at = null, far = 1; if (E.FIXED) { const hs = []; for (let k = 0; k < N; k++) hs.push((await pg.evaluate(([n, t]) => __p3.gallery(n, t), [c.name, c.dur * k / (N - 1)])).hip);
    const lo = [0, 1, 2].map(i => Math.min(...hs.map(h => h[i]))), hi = [0, 1, 2].map(i => Math.max(...hs.map(h => h[i])));
    at = [0, 1, 2].map(i => (lo[i] + hi[i]) / 2); at[1] += 0.1; far = Math.max(1, (Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) + 2.0) / 2.6); }
  for (const v of VIEWS) for (let k = 0; k < N; k++) { const t = c.dur * k / (N - 1);
    await pg.evaluate(([n, t, v, at, far]) => __p3.gallery(n, t, { off: v.off, dist: v.dist * far, pitch: v.pitch, at }), [c.name, t, v, at, far]);
    const f = path.join(tmp, `${v.n}_${k}.png`); await pg.screenshot({ path: f }); files.push({ f, lbl: `${v.n} ${t.toFixed(2)}s` }); }
  const dst = path.join(out, c.name.replace(/[^\w.-]+/g, '_') + '.jpg');
  execFileSync('montage', [...files.flatMap(x => ['-label', x.lbl, x.f]), '-tile', `${N}x${VIEWS.length}`, '-geometry', '+2+2', '-pointsize', '13', '-title', `${c.name} · ${c.dur.toFixed(2)}초 · ${c.kind}`, '-quality', '84', dst]);
  console.log(dst); }
fs.rmSync(tmp, { recursive: true, force: true }); if (errs.length) console.log('페이지 오류', errs[0]); await b.close();
