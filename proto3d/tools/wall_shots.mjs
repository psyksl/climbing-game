// 벽의 화면 그림(p3d-0.17.1): 빌드를 열어 정한 자리에서 벽을 찍는다(사람은 크기를 견주게 정면 벽 앞에 세워 둔다). GPT에 보내는 벽 제작 요청의 "지금 벽" 그림, 받은 벽 자료를 넣은 빌드의 확인에 쓴다.
// 카메라가 보는 자리(at)는 벽의 겉에서 조금 앞에 둔다 — 겉 위에 두면 카메라가 벽에 막힌 것으로 읽혀 당겨진다.
// 사용: node tools/wall_shots.mjs <빌드.html> <출력 폴더> <이름 앞머리> [world=gym|wall(벽 자료를 넣은 빌드)] [VIEWS='이름:x,y,z:거리:숙임:돌림도;…'] [Q='shape=1'(주소에 더할 설정)]
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), [build, out, pre, wq = 'gym'] = process.argv.slice(2), E = process.env; fs.mkdirSync(out, { recursive: true });
const VIEWS = E.VIEWS ? E.VIEWS.split(';').map(v => { const [n, at, d, p, o] = v.split(':'); return [n, at.split(',').map(Number), +d, +p, +o]; })
  : [['전체', [0, 4.5, -7], 21, 0.10, 0], ['볼더링_벽', [-4.8, 2.2, -7], 8.5, 0.08, 0], ['리드_벽', [3.8, 5.5, -7], 15, 0.12, 0], ['오버행_오른쪽', [7.9, 2.2, -4.2], 6.5, 0.08, -70], ['슬랩_왼쪽', [-7.9, 2.2, 0.3], 6.5, 0.08, 70], ['비스듬히', [-2, 3, -7], 16, 0.25, 35]];
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 1280, height: 800 } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto('file://' + path.resolve(build) + '?test&posture=fb&world=' + wq + (E.Q ? '&' + E.Q : '')); await pg.waitForTimeout(2500);
await pg.addStyleTag({ content: '.tag{display:none !important}' });
const info = await pg.evaluate(() => { __p3.pause(true); for (const k of ['help', 'hud']) { const e = document.getElementById(k); if (e) e.style.display = 'none'; } __p3.reset({ pos: [-2, 0, -6.2], yaw: Math.PI }); __p3.setBanner(''); return __p3.VERSION; });
for (const [n, at, dist, pitch, deg] of VIEWS) { await pg.evaluate(([at, dist, pitch, off]) => { __p3.shot({ off, dist, pitch, at }); for (const e of document.querySelectorAll('.tag')) e.style.display = 'none'; }, [at, dist, pitch, Math.PI + deg * Math.PI / 180]); const f = path.join(out, `${pre}_${n}.jpg`); await pg.screenshot({ path: f, type: 'jpeg', quality: 88 }); console.log(f); }
console.log(info, errs.length ? '페이지 오류 ' + errs[0] : '오류 없음'); await b.close();
