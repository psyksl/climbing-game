// 두 손 놓고 발로 뛰기의 입력 계측(p3d-0.17.4 뒤, GPT 재답변 순서 1): rjump_browser와 같은 준비·같은 입력 순서를 **실제 키 이벤트**로 넣고(스크립트 입력, 사람 손 아님)
// 한 기록에 ① 브라우저 키 이벤트(창에 도착한 시각·포커스·그때의 게임 문맥) ② 화면 프레임마다 게임이 본 키(이번 프레임의 누름·문맥·버림)와 계산에 넘긴 점프 ③ 계산 걸음마다의 뛰기 조건(두 손 놓음 기록·Space 누름 기록·힘주기)을 남긴다.
// 실패마다 어디서 빠졌는지 가른다: 도착 안 함 / 도착했으나 프레임이 못 봄 / 프레임은 봤으나 점프로 안 넘김(문맥이 바뀐 누름 등) / 점프는 넘겼으나 뛰기 조건이 안 맞음.
// 사용: BUILD=빌드.html WALL=벽.json [ORD=same,relThen,jumpThen] [GAP=놓기를 뗀 뒤 Space까지 ms(relThen, 기본 20 — 놓기 누름 40ms 포함 약 60ms)] [N=반복] [Q=주소설정] [OUT=결과.json] node test/rjump_trace.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url), { chromium } = require('playwright'), THREE = await import('three');
const { makeGymData } = await import(pathToFileURL(path.join(HERE, '../src/world.js')).href);
const E = process.env, build = E.BUILD, world = makeGymData(JSON.parse(fs.readFileSync(E.WALL, 'utf8'))), C = world.courses.find(c => c.id === (E.COURSE || 'first_steps'));
const V = (x, y, z) => new THREE.Vector3(x, y, z), start = C.holds.find(h => h.role === 'start'), sx = C.startPos[0];
const FL = C.footholds.filter(b => (b.min.x + b.max.x) / 2 < sx).sort((a, b) => a.max.y - b.max.y)[0], FR = C.footholds.filter(b => (b.min.x + b.max.x) / 2 > sx).sort((a, b) => a.max.y - b.max.y)[0];
const top = b => V((b.min.x + b.max.x) / 2, b.max.y - 0.012, b.max.z), hx = t => V(start.min.x + (start.max.x - start.min.x) * t, start.max.y, start.max.z);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), out = [], q = E.Q || '', N = +(E.N || 1);
console.log(`빌드 ${path.basename(build)} · 주소 '${q}' · 코스 ${C.name}`);
const ords = (E.ORD || 'same').split(','), plan = []; for (let r = 0; r < N; r++) for (const o of ords) plan.push(o);
for (const ord of plan) { const pg = await b.newPage({ viewport: { width: 1280, height: 760 } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(() => { window.__DOMK = []; const rec = e => { if (!/^(Space|KeyQ|KeyE)$/.test(e.code)) return; let mode = null; try { mode = window.__p3 ? null : null; } catch (x) { mode = null; } window.__DOMK.push({ type: e.type, code: e.code, t: +performance.now().toFixed(2), rep: e.repeat, focus: document.hasFocus() }); }; addEventListener('keydown', rec, true); addEventListener('keyup', rec, true); });
  await pg.goto('file://' + path.resolve(build) + '?noshadow' + (q ? '&' + q : '')); await pg.waitForTimeout(2500);
  const P = (f, a) => pg.evaluate(f, a), st = () => P(() => { const L = __p3.climb(); return { on: L.on, h: L.hands.map(h => h.st), f: L.feet.map(f => (f.st === 'plant' ? f.box : f.st)), g: __p3.body().onGround, vy: __p3.body().vel[1] }; });
  const click = async (p, btn, shift) => { const s = await P(p => __p3.screenOf(p), p.toArray()); if (shift) await pg.keyboard.down('ShiftLeft'); await pg.mouse.move(s.x - 14, s.y + 10); await pg.mouse.move(s.x, s.y, { steps: 5 }); await pg.waitForTimeout(250);
    await pg.mouse.down({ button: btn }); await pg.waitForTimeout(70); await pg.mouse.up({ button: btn }); await pg.waitForTimeout(60); if (shift) await pg.keyboard.up('ShiftLeft'); };
  await pg.mouse.move(640, 380); await pg.keyboard.press('KeyT'); await pg.waitForTimeout(900);
  for (const [i, t] of [[0, 0.25], [1, 0.75]]) for (let tr = 0; tr < 3 && (await st()).h[i] !== 'hold'; tr++) { await click(hx(t), i ? 'right' : 'left', false); for (let n = 0; n < 80; n++) { await pg.waitForTimeout(50); if ((await st()).h[i] === 'hold') break; } }
  for (const [i, F] of [[0, FL], [1, FR]]) for (let tr = 0; tr < 3 && (await st()).f[i] !== F.name; tr++) { await click(top(F), i ? 'right' : 'left', true); for (let n = 0; n < 80; n++) { await pg.waitForTimeout(50); if ((await st()).f[i] === F.name) break; } }
  await pg.keyboard.down('KeyW'); await pg.waitForTimeout(250); await pg.keyboard.up('KeyW'); await pg.waitForTimeout(500);
  const s0 = await st(), ready = s0.on && s0.h.every(h => h === 'hold') && s0.f.every(f => f && f !== 'free' && f !== '바닥'), k0 = (await P(() => __p3.climbLog())).length;
  await P(() => { window.__DOMK.length = 0; globalThis.P3TRACE = []; });
  const watch = ms => pg.waitForTimeout(ms);
  if (ready) { const rel = async () => { await pg.keyboard.down('KeyQ'); await pg.keyboard.down('KeyE'); await pg.waitForTimeout(40); await pg.keyboard.up('KeyQ'); await pg.keyboard.up('KeyE'); };
    if (ord === 'same') { await pg.keyboard.down('KeyQ'); await pg.keyboard.down('KeyE'); await pg.keyboard.down('Space'); await pg.waitForTimeout(40); await pg.keyboard.up('KeyQ'); await pg.keyboard.up('KeyE'); await watch(210); await pg.keyboard.up('Space'); }
    else if (ord === 'relThen') { await rel(); await pg.waitForTimeout(+(E.GAP || 20)); await pg.keyboard.down('Space'); await watch(250); await pg.keyboard.up('Space'); }
    else if (ord === 'jumpThen') { await pg.keyboard.down('Space'); await pg.waitForTimeout(60); await rel(); await watch(150); await pg.keyboard.up('Space'); }
    await watch(900); }
  const dom = await P(() => window.__DOMK.slice()), tr = await P(() => { const t = globalThis.P3TRACE; globalThis.P3TRACE = null; return t; });
  const ev = (await P(() => __p3.climbLog())).slice(k0).filter(e => !/^(try|bump|plan|guard|blk)$/.test(e.type)).map(e => `${Math.round(e.t * 120)}:${e.type}${e.limb ? '/' + e.limb + (e.i ?? '') : ''} ${e.why || ''}`.trim()), s1 = await st();
  // 가르기
  const frames = tr.filter(x => x.f === 'frame'), ticks = tr.filter(x => x.f === 'tick'), jumped = ev.some(e => /^\d+:rjump/.test(e));
  const domSp = dom.find(d => d.type === 'keydown' && d.code === 'Space'), fSeen = frames.find(f => f.keys.pressed.some(k => k[0] === 'Space') || f.keys.down.some(k => k[0] === 'Space'));
  const fJump = frames.find(f => f.jump), tJump = ticks.find(t => t.jump), tRel = ticks.find(t => t.cmd.some(c => /^release/.test(c)) || t.h.every(h => h !== 'hold'));
  let why = jumped ? '뜀' : !ready ? '준비 안 됨' : !domSp ? '① Space 이벤트가 창에 도착하지 않음' : !fSeen ? '② 도착했으나 어느 프레임도 못 봄' : !fJump ? `③ 프레임은 봤으나 점프로 넘기지 않음(누름 문맥 ${JSON.stringify(fSeen.keys.pressed.concat(fSeen.keys.down).filter(k => k[0] === 'Space'))} · 그 프레임 문맥 ${fSeen.mode})` : '④ 점프는 넘겼으나 뛰기 조건이 안 맞음';
  // 놓기·점프의 프레임 차례
  const fOf = code => frames.findIndex(f => f.keys.pressed.some(k => k[0] === code));
  const row = { 순서: ord, 준비: ready, 결과: why, 프레임수: frames.length, 프레임간격ms: frames.slice(1).map((f, i) => +(f.now - frames[i].now).toFixed(0)), 키도착: dom.map(d => `${d.type === 'keydown' ? '↓' : '↑'}${d.code.replace('Key', '')}@${d.t}${d.focus ? '' : '(포커스없음)'}`), 누름프레임: { Q: fOf('KeyQ'), E: fOf('KeyE'), Space: fOf('Space') },
    점프첫걸음: tJump ? tJump.tick : null, 놓기첫걸음: tRel ? tRel.tick : null, 걸음요약: ticks.filter((t, i) => i === 0 || t.jump !== ticks[i - 1].jump || t.snap !== ticks[i - 1].snap || t.on !== ticks[i - 1].on || t.h.join() !== ticks[i - 1].h.join() || t.cmd.length).slice(0, 14).map(t => `${t.tick}:${t.jump ? 'J' : '-'}${t.held ? 'H' : ''} ${t.h.map(h => h[0]).join('')}/${t.ft.map(f => f[0]).join('')} on${+t.on} snap${t.snap ?? '-'} push${t.push ?? '-'} ${t.cmd.join(',')}`), 기록: ev.slice(0, 10), 끝: s1, 오류: errs, trace: E.FULL ? tr : undefined };
  out.push(row); console.log(`[${ord}] ${why} · 프레임 ${frames.length}(간격 ${row.프레임간격ms.slice(0, 6).join('/')}ms) · 누름 프레임 Q${row.누름프레임.Q} E${row.누름프레임.E} Sp${row.누름프레임.Space} · 놓기 걸음 ${row.놓기첫걸음} · 점프 걸음 ${row.점프첫걸음}`);
  if (!jumped) { console.log('   키: ' + row.키도착.join(' ')); console.log('   걸음: ' + row.걸음요약.join(' | ')); console.log('   기록: ' + row.기록.join(' / ')); }
  await pg.close(); }
await b.close(); if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify(out, null, 1));
const cnt = {}; for (const r of out) { const k = r.순서 + ' · ' + r.결과.replace(/\(.*$/, ''); cnt[k] = (cnt[k] || 0) + 1; } console.log('집계', JSON.stringify(cnt, null, 1));
console.log('[실제 설정] 실제 키 이벤트(스크립트 입력, 사람 손 아님) · 주소 ' + q);
