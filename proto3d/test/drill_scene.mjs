// 카드별 시험 장면(p3d-0.17.13)을 실제 화면에서 확인한다: 카드를 고르면 준비가 끝나는가(손·발이 장면대로 붙었나) · 표시·"해 볼 것"이 보이는가 · 손·발 이름표가 숨었나 ·
//   T로 다시 준비되는가 · 첫 "해 볼 것"을 스크립트가 해 보면(W 누르기 등 — 실제 키 이벤트, 사람 손 아님) ✓가 붙는가. 그림을 OUT에 남긴다.
// 사용: BUILD=한파일빌드.html [OUT=폴더] [ONLY=top,press] node test/drill_scene.mjs
import fs from 'fs'; import path from 'path'; import os from 'os'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env, build = path.resolve(E.BUILD), OUT = E.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'scene-')); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 1280, height: 760 } }), errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
const res = [], ok = (name, cond, note = '') => { res.push(cond); console.log(`${cond ? '통과' : '실패'} · ${name}${note ? ' · ' + note : ''}`); };
const st = () => pg.evaluate(() => { const L = __p3.climb(), S = __p3.scene(), tagsShown = [...document.querySelectorAll('.tag')].filter(d => d.style.display === 'block' && /잡고 있음|디딤|닿아만|보내는 중/.test(d.textContent)).length;
  return { S, hands: L.hands.map(h => h.st + ':' + (h.box || '')), feet: L.feet.map(f => (f.st === 'plant' ? f.box : f.st)), on: L.on, marks: [...document.querySelectorAll('.scnmark')].filter(d => d.style.display === 'block').length, panel: (document.getElementById('scnpanel') || {}).innerText || '', tagsShown, y: __p3.body().pos[1] }; });
const waitReady = async (max = 90) => { for (let k = 0; k < max; k++) { await pg.waitForTimeout(500); const s = await st(); if (s.S && !s.S.busy && s.S.ready) return s; } return st(); };
const hold = async (key, ms) => { await pg.keyboard.down(key); await pg.waitForTimeout(ms); await pg.keyboard.up(key); };
const EXPECT = { top: { hands: ['hold:입문 벽', 'hold:입문 벽'], act: async () => hold('KeyW', 9000), step: 1 }, press: { hands: ['hold:첫발 시작', 'hold:첫발 시작'], act: async () => hold('KeyW', 2500), step: 1 },
  edge: { hands: ['hold:첫발 시작', 'hold:첫발 시작'] }, 'edge-press': { hands: ['hold:첫발 시작', 'hold:첫발 시작'] }, overhang: { hands: ['hold:다시 디디기 5', 'hold:다시 디디기 6'], feetFree: true } };
for (const id of (E.ONLY ? E.ONLY.split(',') : Object.keys(EXPECT))) { const X = EXPECT[id];
  await pg.goto('file://' + build + '?noshadow&drill=' + id); await pg.waitForTimeout(1500);
  let s = await waitReady(); await pg.screenshot({ path: path.join(OUT, `${id}_1_준비.png`) });
  ok(`${id}: 준비가 끝남(손 ${X.hands.join(' / ')})`, !!s.S && s.S.ready && !s.S.fail && s.hands.join() === X.hands.join() && (!X.feetFree || s.feet.every(f => f === 'free')), `손 ${s.hands.join(' / ')} · 발 ${s.feet.join(' / ')}${s.S && s.S.fail ? ' · ' + s.S.fail : ''}`);
  ok(`${id}: 벽·턱 표시와 "해 볼 것"이 보임 · 손·발 이름표는 숨김`, s.marks > 0 && /해 볼 것/.test(s.panel) && s.tagsShown === 0, `표시 ${s.marks} · 이름표 ${s.tagsShown}`);
  if (X.act) { await X.act(); await pg.waitForTimeout(1500); s = await st(); await pg.screenshot({ path: path.join(OUT, `${id}_2_해봄.png`) });
    ok(`${id}: 첫 "해 볼 것"을 해 보면 ✓(스크립트 입력)`, !!s.S && s.S.done[X.step], `해 볼 것 ${JSON.stringify(s.S && s.S.done)} · 손 ${s.hands.join(' / ')} · 몸 높이 ${s.y.toFixed(2)}`); }
  await pg.keyboard.press('KeyT'); await pg.waitForTimeout(300); s = await st(); const busyAfterT = !!(s.S && s.S.busy); s = await waitReady();
  ok(`${id}: T로 다시 준비`, busyAfterT && s.S.ready && s.hands.join() === X.hands.join(), `손 ${s.hands.join(' / ')}`); }
ok('페이지 오류 없음', errs.length === 0, errs.join(' | '));
console.log(`${res.filter(Boolean).length}/${res.length} · 그림 ${OUT}`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
