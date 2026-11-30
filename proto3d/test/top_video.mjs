// 꼭대기 올라서기의 영상(받은 동작 재생 · 물리 방식) — **스크립트 입력(사람 손 아님)**. 화면 빌드에서 계산 걸음을 직접 돌리며(4걸음 = 1장, 초당 30장 → 1배속) 뒤·비스듬히 두 방향을 찍어 나란히 붙인다.
// 띠 그림: python3 test/top_video_strip.py <출력 폴더>/f_<이름> <출력.jpg> b|q 12 0.6 12  (0.2초마다 — 찍은 영상은 띠 그림으로 확인한다)
// 캡처 빌드로 찍은 것은 저장소에 넣지 않는다(GPT 묶음에는 넣는다 — 사용자 결정 2026-11-30).
// 사용: node test/top_video.mjs <빌드.html> <출력 폴더> <이름> [SCN=wall|press] [Q=topclip=1|top=1] [X] [GAP=0.4] [LABEL=화면 글]
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL, fileURLToPath } from 'url'; import { execFileSync } from 'child_process';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url), { chromium } = require('playwright');
const { makeGym } = await import(pathToFileURL(path.join(ROOT, 'src/world.js')).href);
const [build, out, name] = process.argv.slice(2), E = process.env, scn = E.SCN || 'wall', GAP = +(E.GAP || 0.4), fdir = path.join(out, 'f_' + name); fs.rmSync(fdir, { recursive: true, force: true }); fs.mkdirSync(fdir, { recursive: true });
const world = makeGym(), nm = { press: '누르기 대', wall: '볼더링 벽', lead: '리드 벽' }[scn], T = world.boxes.find(b => b.name === nm), x0 = E.X !== undefined ? +E.X : { press: 1.5, wall: -6.6, lead: 6 }[scn], lipY = T.max.y, plat = scn === 'press' ? 0 : lipY - 1.75;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 560, height: 640 } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto('file://' + build + '?test&noshadow&posture=fb&world=gym&' + (E.Q || 'topclip=1')); await pg.waitForTimeout(1800);
const P = (f, a) => pg.evaluate(f, a);
const ver = await P(([st, pb, label]) => { __p3.pause(true); __p3.setMode('clip'); for (const k of ['help', 'hud']) { const e = document.getElementById(k); if (e) e.style.display = 'none'; } __p3.opt({ handMode: 1, footAssist: false, wallRest: false, diag: false }); if (pb) __p3.tmpBox(pb); __p3.reset(st); __p3.setBanner(label); return __p3.VERSION; }, [{ pos: [x0, plat, T.max.z + 0.42], yaw: Math.PI }, plat ? { min: [x0 - 0.9, 0, T.max.z], max: [x0 + 0.9, plat, T.max.z + 1.6] } : null, E.LABEL || '']);
const run = (n, inp = {}, cmd = []) => P(([n, inp, cmd]) => { for (const c of cmd) __p3.cmd(c); __p3.run(n, inp); }, [n, { ...inp, look: [x0, lipY + 0.3, T.max.z] }, cmd]);
await run(30); for (const i of [0, 1]) { await run(1, {}, [{ type: 'hand', i, p: [x0 + (i ? 1 : -1) * GAP / 2, lipY, T.max.z] }]); await run(200); }
if (plat) { await P(() => __p3.tmpBox(null)); await run(1, {}, [{ type: 'release', limb: 'foot', i: 0 }, { type: 'release', limb: 'foot', i: 1 }]); }
await run(180);
const VIEWS = [['b', Math.PI, 0.12], ['q', Math.PI * 0.72, 0.38]], at = [x0, lipY - (scn === 'press' ? 0.35 : 0.25), T.max.z + 0.1], dist = +(E.DIST || 4.4);
let k = 0, doneAt = -1, tW = -1; const shot = async () => { for (const [v, off, pitch] of VIEWS) { await P(([off, pitch, dist, at]) => __p3.shot({ off: off - (__p3.body().yaw - Math.PI), dist, pitch, at }), [off, pitch, dist, at]); await pg.screenshot({ path: path.join(fdir, `${v}${String(k).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 86 }); } k++; };
for (let i = 0; i < 30; i++) { await run(4); await shot(); } // 매달린 채 1초
for (let i = 0; i < 30 * 14; i++) { await run(4, { cy: 1 }); await shot(); const on = await P(() => __p3.climb().on); if (!on && doneAt < 0) { doneAt = i; tW = (i + 1) * 4 / 120; } if (doneAt >= 0 && i - doneAt >= 45) break; }
const mp4 = path.join(out, `${name}_1배속_${ver}.mp4`);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', path.join(fdir, 'b%05d.jpg'), '-framerate', '30', '-i', path.join(fdir, 'q%05d.jpg'), '-filter_complex', 'hstack=inputs=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', mp4]);
console.log(`${ver} ${name}: ${k}장(${(k / 30).toFixed(1)}초) · W를 누른 지 ${tW > 0 ? tW.toFixed(1) + '초에 윗면에 섬' : '윗면에 서지 못함'} · ${path.basename(mp4)} ${(fs.statSync(mp4).size / 1e6).toFixed(1)}MB${errs.length ? ' · 페이지 오류 ' + errs[0] : ''}`); await b.close();
