// 지상 걷기·달리기·돌기·멈춤 비교 영상(p3d-0.17.37 — GPT 0.17.34 검토 6절: "걷기 시작·멈춤·90° 방향 전환을 같은 시점·속도로"). **스크립트 입력(사람 손 아님)**.
// 한 파일 빌드를 옛 작은 벽 지형(넓은 바닥)으로 열고, 멈춘 화면에서 계산 걸음만 돌리며 초당 30장을 찍어 mp4로 묶는다. 시점은 세계에 고정한 옆(몸이 돌아도 시점은 돌지 않는다)·몸을 따라감.
// 순서: 서 있기 0.5 → W 걷기 2.5 → 뗌 1.0 → 서서 90° 돌아 걷기 1.5 → 걷던 채 90° 1.2 → 뗌 1.0 → 달리기 2.0 → 달리며 90° 1.2 → 뗌 1.2
// 사용: node tools/loco_video.mjs <빌드.html> <출력.mp4> [Q='&sw=OLDWALK'] [LABEL='글'] [W=640 H=400]
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), [build, outMp4] = process.argv.slice(2), E = process.env, WD = +(E.W || 640), HT = +(E.H || 400);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'loco_'));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: WD, height: HT } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto('file://' + path.resolve(build) + '?noshadow&world=old&quiet=1' + (E.Q || '')); await pg.waitForTimeout(2500);
await pg.addStyleTag({ content: '.tag,#help,#hud,#toast,#banner,#scnpanel,#drillkeys,#arenaMenu{display:none !important}' });
const ver = await pg.evaluate(() => __p3.VERSION);
await pg.evaluate(() => { __p3.pause(true); __p3.reset({ pos: [-8, 0, 7], yaw: Math.PI / 2 }); });
const SEQ = [[0.5, {}], [2.5, { mx: 1, mz: 0 }], [1.0, {}], [1.5, { mx: 0, mz: -1 }], [1.2, { mx: 1, mz: 0 }], [1.0, {}], [2.0, { mx: 1, mz: 0, run: true }], [1.2, { mx: 0, mz: -1, run: true }], [1.2, {}]];
const label = (E.LABEL || '') + ` · ${ver} · 스크립트 입력`;
await pg.evaluate(t => { const d = document.createElement('div'); d.id = 'lv'; d.style.cssText = 'position:fixed;left:8px;top:6px;font:13px system-ui;color:#fff;background:rgba(0,0,0,.55);padding:3px 8px;border-radius:4px;z-index:9'; d.textContent = t; document.body.appendChild(d);
  const k = document.createElement('div'); k.id = 'lk'; k.style.cssText = 'position:fixed;left:8px;bottom:6px;font:13px system-ui;color:#fff;background:rgba(0,0,0,.55);padding:3px 8px;border-radius:4px;z-index:9'; document.body.appendChild(k); }, label);
let n = 0, t = 0; const log = [];
for (const [dur, inp] of SEQ) { const keys = inp.run ? 'Shift+' : ''; const kname = inp.mx ? (inp.run ? 'Shift+W 달리기' : 'W 걷기 (→)') : inp.mz ? (inp.run ? '달리며 옆으로 (↑ 90°)' : '옆으로 (↑ 90°)') : '뗌';
  for (let k = 0; k < Math.round(dur * 30); k++) { t += 1 / 30;
    const s = await pg.evaluate(([inp, kname, t]) => { __p3.run(4, { mx: 0, mz: 0, ...inp, cmd: [] }); const B = __p3.body(); document.getElementById('lk').textContent = `${t.toFixed(1)}초 · ${kname} · ${Math.hypot(B.vel[0], B.vel[2]).toFixed(2)}m/s`;
      __p3.shot({ off: Math.PI - B.yaw, dist: 4.2, pitch: 0.12, at: [B.pos[0], B.pos[1] + 0.9, B.pos[2]] }); return { x: B.pos[0], z: B.pos[2], v: Math.hypot(B.vel[0], B.vel[2]), yaw: B.yaw }; }, [inp, kname + (keys ? '' : ''), t]);
    await pg.screenshot({ path: path.join(tmp, `f_${String(n++).padStart(4, '0')}.png`) }); if (k % 15 === 0) log.push(`${t.toFixed(2)} ${kname} v ${s.v.toFixed(2)} yaw ${(s.yaw * 180 / Math.PI).toFixed(0)}`); } }
await b.close();
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(tmp, 'f_%04d.png'), '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', outMp4]);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(log.join('\n')); console.log(`${outMp4} · ${n}장${errs.length ? ' · 페이지 오류 ' + errs[0] : ''}`);
