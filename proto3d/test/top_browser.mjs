// 꼭대기 올라서기(p3d-0.17.0)의 실제 키·마우스 이벤트 시험(**스크립트 — 사람 손 아님**): 누르기 대(윗면 1.55m)의 윗모서리를 마우스로 두 손 잡고, W 키를 누르고 있어 윗면에 서는지.
//   실제 시간으로 넣는다(이 기계는 게임/실제 ≈ 0.5~0.6). 자리 잡기만 시험 도우미(__p3.reset)로 하고 손·W는 실제 이벤트다. 실행마다 갈릴 수 있으니 여러 번 돌린다.
// 사용: [MODE=clip] [BUILD=빌드.html] [Q=topclip=1(주소에 붙일 옵션 — 받은 동작) | top=1(물리 방식)] [HMODE=2] [GAP=0.4] [X=1.5] [REL=1(W를 1초 눌렀다 0.5초 뗐다 다시)] [VIDEO=폴더] node test/top_browser.mjs
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url), { chromium } = require('playwright');
const { makeGym } = await import(pathToFileURL(path.join(HERE, '../src/world.js')).href);
const E = process.env, clip = E.MODE === 'clip', build = E.BUILD || path.join(HERE, '..', clip ? 'climb3d_mocap.html' : 'climb3d.html'), HMODE = +(E.HMODE || 2), GAP = +(E.GAP || 0.4), X0 = +(E.X || 1.5);
const world = makeGym(), T = world.boxes.find(b => b.name === '누르기 대'), PP = world.pressPiece, lip = x => [x, T.max.y, T.max.z];
let fails = 0; const say = s => console.log(s), check = (name, ok, d = '') => { say(`${ok ? 'PASS' : 'FAIL'}  ${name} ${d}`); if (!ok) fails++; };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 1280, height: 760 }, ...(E.VIDEO ? { recordVideo: { dir: E.VIDEO, size: { width: 1280, height: 760 } } } : {}) }), errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto('file://' + build + (/\?/.test(build) ? '' : '?' + (E.Q || 'topclip=1'))); await pg.waitForTimeout(2500);
const P = (f, a) => pg.evaluate(f, a), tick = () => P(() => __p3.tick());
const st = () => P(() => { const L = __p3.climb(), B = __p3.body(); return { h: L.hands.map(h => ({ st: h.st, box: h.box || '' })), f: L.feet.map(f => ({ st: f.st, box: f.box || '' })), on: L.on, y: B.pos[1], ground: B.onGround, t: __p3.tick(), txt: document.body.innerText }; });
const until = async (f, maxTicks = 420) => { const t0 = await tick(); for (let i = 0; i < 900; i++) { const s = await st(); if (f(s)) return s; if (s.t - t0 > maxTicks) return s; await pg.waitForTimeout(40); } return st(); };
const aimAt = async p => { const s = await P(p => __p3.screenOf(p), p); await pg.mouse.move(s.x - 18, s.y + 12); await pg.mouse.move(s.x, s.y, { steps: 5 }); await pg.waitForTimeout(250); return s; };
const BTN = ['left', 'right'], hs = s => s.h.map(h => (h.st === 'hold' ? h.box : h.st)).join(' / ');
say(`빌드 ${path.basename(build)} · ${await P(() => __p3.VERSION)} · 동작 ${await P(() => __p3.mode())} · 실제 키·마우스 이벤트(스크립트 — 사람 손 아님)`);
await P(([hm]) => __p3.opt({ handMode: hm }), [HMODE]); await P(() => __p3.setCam({ yaw: 0.35, pitch: 0.28, dist: 4.2 })); await P(([p, y]) => __p3.reset({ pos: p, yaw: y }), [[X0, 0, PP.startPos[2]], PP.startYaw]); await pg.waitForTimeout(600);
say(`설정 ${JSON.stringify(await P(() => { const o = __p3.opt(), e = __p3.effect(); return { 손_조작: o.handMode, 발_보조: o.footAssist, 꼭대기_올라서기: e.top, 받은_동작: e.topc, 쉬운_조작: e.easy, 전신_연결: e.link }; }))} · 두 손 사이 ${GAP}m`);
{ const e = await P(() => __p3.effect()); check('올라서기 옵션이 켜져 있다(주소의 ?topclip=1 또는 ?top=1)', e.top === true || e.topc === true, `받은 동작 ${e.topc ? '켬' : '끔'} · 물리 ${e.top ? '켬' : '끔'}`); }
// 두 손: 빈손은 누르는 동안 뻗고 떼면 잡는다(손 조작 2 — 손이 모서리 12cm 안에 올 때까지 누르고 있는다. 처음에는 0.9초로 정해 두어 기계가 느릴 때 손이 닿기 전에 떼었다) / 눌러 보낸다(손 조작 1)
for (const i of [0, 1]) { await aimAt(lip(X0 + (i ? 1 : -1) * GAP / 2)); await pg.mouse.down({ button: BTN[i] }); if (HMODE === 2) { const tgt = lip(X0 + (i ? 1 : -1) * GAP / 2); for (let k = 0; k < 60; k++) { await pg.waitForTimeout(50); const d = await P(([i, t]) => { const h = __p3.climb().hands[i]; return h.st === 'hold' ? 0 : Math.hypot(h.w[0] - t[0], h.w[1] - t[1], h.w[2] - t[2]); }, [i, tgt]); if (d < 0.12 && k > 6) break; } } else await pg.waitForTimeout(120); await pg.mouse.up({ button: BTN[i] }); await until(s => s.h[i].st === 'hold', 360); }
let s = await st(); check('두 손으로 대의 윗모서리를 잡았다', s.h.every(h => h.st === 'hold' && h.box === '누르기 대'), hs(s)); if (!s.h.every(h => h.st === 'hold')) say('  잡기 기록: ' + (await P(() => __p3.climbLog().slice(-12).map(x => `${x.t.toFixed(2)} ${x.type} ${x.name || ''} ${x.why || ''}`))).join(' ; '));
await pg.waitForTimeout(700); s = await st(); check('안내가 보인다("W를 누르고 있으면 위로 올라서요." — 문구 임시)', /W를 누르고 있으면 위로 올라서요/.test(s.txt));
// W를 누르고 있는다
const t0 = await tick(); await pg.keyboard.down('KeyW');
if (E.REL) { await until(() => false, 120); await pg.keyboard.up('KeyW'); await until(() => false, 60); const m = await st(); say(`  W를 뗀 동안: 손 ${hs(m)} · 몸 ${m.y.toFixed(2)}m · ${m.on ? '벽' : '지상'}`); check('W를 뗀 동안 떨어지지 않는다', m.on && m.h.some(h => h.st === 'hold')); await pg.keyboard.down('KeyW'); }
const e = await until(s => !s.on && s.ground && Math.abs(s.y - T.max.y) < 0.03, 1800); await pg.keyboard.up('KeyW'); const dt = (e.t - t0) / 120;
check('W를 누르고 있어 윗면에 섰다', !e.on && e.ground && Math.abs(e.y - T.max.y) < 0.03, `${dt.toFixed(1)}초(게임 시간) · 몸 ${e.y.toFixed(2)}m · ${e.on ? '벽 · 손 ' + hs(e) : e.ground ? '지상' : '공중'}`);
const log = await P(() => __p3.climbLog().filter(x => /mantle|slip|exit/.test(x.type)).map(x => `${x.t.toFixed(2)} ${x.type} ${x.why || ''}${x.clip ? '(' + x.clip + ')' : ''}`)); say('  사건: ' + log.join(' ; '));
// 올라선 뒤 지상 조작: 누르고 있던 W를 뗀 뒤 다시 눌러 앞으로 걷는다(윗면 위에서). 카메라가 캐릭터 앞에 있으면 W는 왔던 쪽으로 걷는다 — 처음 판은 그래서 대에서 걸어 내려갔다
await pg.waitForTimeout(800); const p0 = await P(() => __p3.body()); await pg.keyboard.down('KeyW'); let p1 = p0, moved = 0; for (let k = 0; k < 40 && moved < 0.15; k++) { await pg.waitForTimeout(50); p1 = await P(() => __p3.body()); moved = Math.hypot(p1.pos[0] - p0.pos[0], p1.pos[2] - p0.pos[2]); } await pg.keyboard.up('KeyW'); await pg.waitForTimeout(400); p1 = await P(() => __p3.body());
check('올라선 뒤 윗면 위에서 걸을 수 있다(카메라는 캐릭터 뒤 — 15cm 갈 때까지 W, 길어야 2초)', Math.abs(p1.pos[1] - T.max.y) < 0.03 && p1.onGround && moved > 0.1 && p1.pos[2] < p0.pos[2], `몸 높이 ${p1.pos[1].toFixed(2)}m · 옮겨 간 거리 ${moved.toFixed(2)}m(벽 안쪽으로 ${(p0.pos[2] - p1.pos[2]).toFixed(2)})`);
check('페이지 오류 없음', errs.length === 0, errs.slice(0, 2).join(' | '));
say(`실패 ${fails}`); await b.close(); process.exit(fails ? 1 : 0);
