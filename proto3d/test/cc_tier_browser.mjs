// p3d-0.22.13 맵 계획 4단계 — 손발 고르기 미리보기의 닿는 범위 단계가 실제로 누른 결과와 같은가(실제 키·마우스 이벤트 · 스크립트 — 사람 손 아님).
//   골목 빌드에서 창턱을 좌클릭해 붙은 뒤, 창턱 띠를 따라 여러 자리를 겨누고(마우스 이동) 미리보기 꼬리표의 왼손 줄을 읽는다 → 그 자리를 좌클릭해 "옮김 끝 / 못 옮김"을 본다.
//   같음 = ●(바로)·◐(몸을 당겨) ⇔ 옮김 끝 · ○(몸을 먼저 옮기면)·✕ ⇔ 못 옮김. 겨눈 자리마다 그때 자세에서 본다(앞 클릭으로 손이 옮겨 가면 자세가 바뀐다).
// HAND=1 = 오른손(우클릭) · DX = 창턱 왼끝에서 겨눌 자리(m)
// 사용: BUILD=assets_local/uta/climb3d_uta_골목_p3d-0.22.13.html [SHOTS=폴더] node test/cc_tier_browser.mjs
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env;
const build = path.resolve(E.BUILD || ''); if (!fs.existsSync(build)) { console.log('빌드 없음(BUILD=받은 동작 든 골목 빌드)'); process.exit(0); }
const H = +(E.HAND || 0), HN = H ? '오른손' : '왼손', G0 = [-1.84, 1.49, 0.29], DX = (E.DX || '0.35,0.7,1.05,1.4,1.8,2.3,-0.5,-1.0').split(',').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1280, height: 760 } }), errs = []; pg.on('pageerror', e => errs.push(String(e)));
await pg.goto('file://' + build); await pg.waitForTimeout(3000); const P = (f, a) => pg.evaluate(f, a);
const e0 = await P(() => __p3.effect()); console.log(`빌드 ${path.basename(build)} · ${await P(() => __p3.VERSION)} · 동작 중심 ${e0.cc ?? '?'} · 손발 고르기 ${e0.ccpick ?? '?'} · 실제 키·마우스 이벤트(스크립트 — 사람 손 아님)`);
await P(() => { __p3.reset({ pos: [-1.85, 0, 0.75], yaw: Math.PI }); __p3.setCam({ yaw: 0, pitch: 0.25, dist: 3.6 }); }); await pg.waitForTimeout(600);
const st = () => P(() => ({ cc: __p3.cc(), on: __p3.climb().on }));
const wait = ms => pg.waitForTimeout(ms);
const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await st(); if (fn(s)) return s; await wait(40); } return st(); };
const aimAt = async p => { let s = null; for (let k = 0; k < 8; k++) { const s1 = await P(p => __p3.screenOf(p), p); await wait(120); s = await P(p => __p3.screenOf(p), p); if (Math.hypot(s1.x - s.x, s1.y - s.y) < 1.5) break; }
  await pg.mouse.move(s.x - 16, s.y + 10); await pg.mouse.move(s.x, s.y, { steps: 5 }); await wait(350); return s; };
const tipText = () => P(() => [...document.querySelectorAll('.tag.pv')].filter(d => d.style.display !== 'none').map(d => d.innerText).join(' / '));
const click = async (btn = 'left') => { await pg.mouse.down({ button: btn }); await wait(70); await pg.mouse.up({ button: btn }); };
// 붙기: 창턱 좌클릭
await aimAt(G0); await click(); await until(s => s.on && s.cc && s.cc.mode === 'idle', 8000);
for (let t = Date.now(), prev = ''; Date.now() - t < 8000; await wait(250)) { const s = await st(); const k = s.cc ? JSON.stringify([s.cc.hw, s.cc.fb]) : ''; if (s.cc && s.cc.mode === 'idle' && k === prev) break; prev = k; }
if (!(await st()).on) { console.log('창턱에 못 붙음'); process.exit(1); }
const dir = E.SHOTS; if (dir) fs.mkdirSync(dir, { recursive: true });
let same = 0, n = 0; const rows = [];
for (const [j, dx] of DX.entries()) { const p = [G0[0] + dx, G0[1], G0[2]]; await aimAt(p); const tip = await tipText(), m = tip.match(new RegExp(`([●◐○✕·]) ${HN} ([^●◐○✕·]*)`)), line = m ? `${m[1]} ${HN} ${m[2].trim()}` : '';
  if (dir) await pg.screenshot({ path: path.join(dir, `tier_${j}.png`) });
  // 꼬리표가 없으면(턱이 아닌 곳) 누름도 "잡을 곳 없음"이어야 같음 · '·' = 이미 잡고 있음 → 못 옮김
  const sym = line[0] || '', want = /[●◐]/.test(sym) ? 'ok' : 'no';
  const n0 = (await P(() => __p3.climbLog())).length; await click(H ? 'right' : 'left'); let L = [];
  for (let t = Date.now(); Date.now() - t < 6000; await wait(60)) { L = (await P(() => __p3.climbLog())).slice(n0).filter(e => e.type === 'cc').map(e => e.why); if (L.some(l => /못 옮김|옮김 끝/.test(l))) break; }
  await until(s => s.cc && s.cc.mode === 'idle', 6000); await wait(300);
  const got = L.some(l => /옮김 끝/.test(l)) ? 'ok' : L.some(l => /못 옮김/.test(l)) ? 'no' : '?'; n++; if (want === got) same++;
  rows.push(`x ${(p[0]).toFixed(2)} · 미리보기 "${line || '없음(턱 아님)'}" · 누름 ${got === 'ok' ? '옮김 끝' : got === 'no' ? '못 옮김' : '기록 없음'}${L.length ? ` (${L.filter(l => /못 옮김|옮김 끝/.test(l)).slice(-1)[0]})` : ''} · ${want === got ? '같음' : '다름'}`); }
for (const r of rows) console.log('  ' + r);
console.log(`미리보기 = 누른 결과 ${same}/${n}${errs.length ? ` · 페이지 오류 ${errs.length}: ${errs[0]}` : ' · 페이지 오류 0'}`);
await b.close(); process.exit(same === n && n > 0 && !errs.length ? 0 : 1);
