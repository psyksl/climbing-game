// 카드 화면의 좁은 창(p3d-0.17.16 — GPT 0.17.15 검토 "640×560에서 전체 순서와 하단 키가 모두 보이고 조작이 섞이지 않는지").
//   **스크립트가 넣는 실제 키·마우스 이벤트(사람 손 아님).** 보는 것: 좁은 창에서 조작 띠가 접히고 아래 키 줄에 "조작 보기"가 있는가 · 펼친 "전체 순서"가 아래 줄과 겹치지 않는가(안에서 스크롤) ·
//   목록 위에서 누르기·휠을 해도 손·카메라가 움직이지 않는가 · K로 조작 띠를 펼치면 목록이 그 위까지만 · 넓은 창에서는 전과 같은가 · 정상 멈춤 문구(카드 1).
// 사용: BUILD=한파일빌드.html [OUT=그림 폴더] node test/drill_narrow.mjs
import fs from 'fs'; import path from 'path'; import os from 'os'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env, build = path.resolve(E.BUILD), OUT = E.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'narrow-')); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [];
const res = [], ok = (name, cond, note = '') => { res.push(cond); console.log(`${cond ? '통과' : '실패'} · ${name}${note ? ' · ' + note : ''}`); };
const R = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.style.display === 'none' || !e.offsetHeight) return null; const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, sh: e.scrollHeight, ch: e.clientHeight }; }, id);
const over = (a, c) => a && c && a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b;
async function open(W, H, id) { const pg = await b.newPage({ viewport: { width: W, height: H } }); pg.on('pageerror', e => errs.push(String(e).slice(0, 200))); await pg.goto('file://' + build + '?noshadow&drill=' + id); await pg.waitForTimeout(1500);
  for (let k = 0; k < 90; k++) { await pg.waitForTimeout(500); const s = await pg.evaluate(() => __p3.scene()); if (s && s.ready) break; } await pg.waitForTimeout(600); return pg; }
// 좁은 창(640×560 · 640×460 — 낮은 창은 목록이 넘쳐 스크롤) · 카드 4(목록이 긴 카드)
for (const [W, H] of [[640, 560], [640, 460]]) { const pg = await open(W, H, 'edge-press'), keys = await pg.evaluate(() => document.getElementById('drillkeys').innerText.replace(/\n/g, ' '));
  ok(`${W}×${H}: 조작 띠는 접힘 · 아래 키 줄에 "조작 보기"`, !(await R(pg, 'help')) && /조작 보기/.test(keys), keys);
  const q = await pg.evaluate(() => { const r = document.querySelector('#scnpanel .more').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  const before = await pg.evaluate(() => ({ h: __p3.climb().hands.map(h => h.st + ':' + (h.box || '')), cam: (c => [c.yaw, c.pitch, c.dist].map(v => +v.toFixed(4)).join())(__p3.cam()) }));
  await pg.mouse.click(q[0], q[1]); await pg.waitForTimeout(700);
  const p1 = await R(pg, 'scnpanel'), k1 = await R(pg, 'drillkeys'); await pg.screenshot({ path: path.join(OUT, `${W}x${H}_펼침.png`) });
  ok(`${W}×${H}: 펼친 목록이 아래 키 줄과 겹치지 않음(안에서 스크롤)`, p1 && k1 && p1.b <= k1.t + 1, `목록 ${Math.round(p1.t)}~${Math.round(p1.b)} · 키 줄 ${Math.round(k1.t)} · 내용 ${p1.sh} / 보이는 ${p1.ch}`);
  // 목록 위에서 휠·누르기(왼쪽·오른쪽 버튼) — 손·카메라가 움직이면 안 된다
  await pg.mouse.move(p1.l + 30, p1.t + 60); await pg.mouse.wheel(0, 400); await pg.waitForTimeout(300);
  for (const button of ['left', 'right']) { await pg.mouse.down({ button }); await pg.waitForTimeout(80); await pg.mouse.up({ button }); await pg.waitForTimeout(500); }
  const after = await pg.evaluate(() => ({ h: __p3.climb().hands.map(h => h.st + ':' + (h.box || '')), cam: (c => [c.yaw, c.pitch, c.dist].map(v => +v.toFixed(4)).join())(__p3.cam()), top: document.getElementById('scnpanel').scrollTop }));
  ok(`${W}×${H}: 목록 위의 휠·누르기가 손·카메라로 가지 않음 · 휠은 목록을 스크롤`, after.h.join() === before.h.join() && after.cam === before.cam && (p1.sh <= p1.ch + 1 || after.top > 0), `손 ${after.h.join(' / ')} · 목록 스크롤 ${after.top}px(내용이 넘칠 때만 스크롤)`);
  await pg.keyboard.press('KeyK'); await pg.waitForTimeout(700); const h2 = await R(pg, 'help'), p2 = await R(pg, 'scnpanel'); await pg.screenshot({ path: path.join(OUT, `${W}x${H}_조작펼침.png`) });
  ok(`${W}×${H}: K로 조작 띠를 펼치면 목록은 그 위까지만`, h2 && p2 && p2.b <= h2.t + 1, h2 ? `조작 띠 ${Math.round(h2.t)} · 목록 끝 ${Math.round(p2.b)}` : '조작 띠 안 보임');
  ok(`${W}×${H}: 왼쪽 위 제목과 목록이 겹치지 않음`, !over(await R(pg, 'hud'), p2));
  await pg.close(); }
// 넓은 창(1280×760): 조작 띠가 보이고 "조작 보기"는 없다
{ const pg = await open(1280, 760, 'edge-press'), keys = await pg.evaluate(() => document.getElementById('drillkeys').innerText.replace(/\n/g, ' '));
  ok('넓은 창: 조작 띠가 보이고 아래 줄에 "조작 보기" 없음', !!(await R(pg, 'help')) && !/조작 보기/.test(keys), keys); await pg.close(); }
// 정상 멈춤 문구(카드 1): W를 누르다 첫 손이 떠난 뒤 떼면 "멈췄어요 · W로 다시 올라가기"
{ const pg = await open(1280, 760, 'top'); await pg.keyboard.down('KeyW'); for (let k = 0; k < 220; k++) { await pg.waitForTimeout(60); const a = await pg.evaluate(() => __p3.actInfo()); if (a && a.commit && a.t - a.from > 1.6) break; } await pg.keyboard.up('KeyW');
  let seen = ''; for (let k = 0; k < 30; k++) { await pg.waitForTimeout(100); const t = await pg.evaluate(() => document.getElementById('hud').innerText); if (/멈췄어요|윗면에 도착/.test(t)) { seen = t.split('\n').find(l => /멈췄어요|윗면에 도착/.test(l)); break; } }
  await pg.screenshot({ path: path.join(OUT, '카드1_멈춤.png') }); ok('카드 1: 멈추면 "멈췄어요 · W로 다시 올라가기"(또는 윗면이면 "윗면에 도착 …")', !!seen, seen); await pg.close(); }
ok('페이지 오류 없음', !errs.length, errs.join(' | '));
console.log(`${res.filter(Boolean).length}/${res.length} · 그림 ${OUT}`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
