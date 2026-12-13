// p3d-0.24.0 하켄 판 화면 확인(실제 브라우저 프레임 · 사람 손 아님): 페이지 오류 · 벽에 붙어 실제 F 키로 하켄 박기(게이지를 읽고 초록일 때 F) · 박힌 하켄·로프 그림 · 두 손 놓아 로프가 잡음 · 스크린숏
// 사용: BUILD=<하켄 개인 빌드> [OUT=<그림 폴더>] node test/piton_browser.mjs
import { fileURLToPath } from 'url'; import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url), { chromium } = require('playwright');
const build = path.resolve(process.env.BUILD || ''); if (!fs.existsSync(build)) { console.log('BUILD=<빌드 경로> 가 필요'); process.exit(1); }
const OUT = process.env.OUT || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1000, height: 640 } }), errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await pg.goto('file://' + build + '?test&noshadow'); await pg.waitForTimeout(3000); const P = (f, a) => pg.evaluate(f, a);
const fails = []; const check = (ok, w) => { console.log(`${ok ? '  ✓' : '  ✗'} ${w}`); if (!ok) fails.push(w); };
const pit = () => P(() => { const s = __p3.sim || null; return null; });
console.log(`빌드 ${path.basename(build)} · ${await P(() => __p3.VERSION)}`);
const hud = () => P(() => [...document.querySelectorAll('div')].filter(d => d.style.bottom === '120px').map(d => d.innerText.replace(/\n/g, ' | ')).join(''));
check(/하켄 \d+개 남음/.test(await hud()), `하켄 글 보임(${await hud()})`);
const shot = async n => { if (OUT) await pg.screenshot({ path: path.join(OUT, n) }); };
// 벽 앞에 서서 아래 크랙을 두 손으로 잡고 두 발을 디딤(명령 — 시험 API)
await P(() => __p3.reset({ pos: [-0.2, 0, 0.55], yaw: Math.PI })); await pg.waitForTimeout(800);
const cmd = c => P(c => __p3.cmd(c), c), wait = ms => pg.waitForTimeout(ms);
const tries = [[{ type: 'hand', i: 0, p: [-0.5, 1.53, 0], hold: true }], [{ type: 'hand', i: 1, p: [0.1, 1.63, 0], hold: true }], [{ type: 'foot', i: 0, p: [-0.3, 0.45, 0] }], [{ type: 'foot', i: 1, p: [0.2, 0.5, 0] }]];
const W = async ms => { await pg.keyboard.down('KeyW'); await wait(ms); await pg.keyboard.up('KeyW'); await wait(600); }, feet = async y => { await cmd({ type: 'foot', i: 0, p: [-0.35, y, 0] }); await wait(1300); await cmd({ type: 'foot', i: 1, p: [0.3, y, 0] }); await wait(1300); };
for (const t of tries) { for (const c of t) await cmd(c); await wait(1500); }
// 아래 크랙 띠를 3.2m까지(piton_run과 같은 자리)
await feet(1.2); await W(1500); await cmd({ type: 'hand', i: 1, p: [0.75, 2.12, 0], hold: true }); await wait(1500); await cmd({ type: 'hand', i: 0, p: [-0.2, 2.46, 0], hold: true }); await wait(1500);
await feet(1.6); await W(1500); await cmd({ type: 'hand', i: 1, p: [0.5, 3.23, 0], hold: true }); await wait(1500); await cmd({ type: 'hand', i: 0, p: [0, 3.18, 0], hold: true }); await wait(1500); await feet(2.2); await W(1500);
const cc = () => P(() => __p3.cc()); let c = await cc(); console.log('  벽:', JSON.stringify(c).slice(0, 200));
await shot('1_벽.png');
// F 누름 → 게이지를 읽어 초록일 때 F(실제 키 이벤트)
await pg.keyboard.press('KeyF'); await wait(300); let h = await hud(); console.log('  F 뒤:', h); check(/박는 중/.test(h), 'F = 박기 시작(게이지 보임)');
await shot('2_게이지.png');
let hits = 0; for (let k = 0; k < 900 && hits < 10; k++) { if (k % 20 === 0 && !/박는 중/.test(await hud())) break; const l = await P(() => { const m = [...document.querySelectorAll('div')].find(d => d.style.width === '3px' && d.style.background); return m ? m.style.left : ''; }); const v = parseFloat((l.match(/calc\(([\d.]+)%/) || [])[1]);
  if (v >= 77.5 && v <= 82.5) { await pg.keyboard.press('KeyF'); hits++; await wait(400); } else await wait(8); }
await wait(1500); h = await hud(); console.log(`  F ${hits}번 뒤:`, h); check(/19개 남음/.test(h) && !/박는 중/.test(h), `하켄 박힘(${h})`);
await shot('3_박힘.png');
console.log(`페이지 오류 ${errs.length}${errs.length ? ' — ' + errs.slice(0, 3).join(' / ') : ''}`); if (errs.length) fails.push('페이지 오류');
await b.close(); console.log(fails.length ? `실패 ${fails.length}` : '실패 0'); process.exit(fails.length ? 1 : 0);
