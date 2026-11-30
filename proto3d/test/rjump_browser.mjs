// 두 손 놓고 발로 뛰기(옵션 relJump, p3d-0.17.3)를 **실제 키·마우스 이벤트**로 넣어 본다. 스크립트가 넣는 실제 입력이며 사람 손이 아니다.
// 벽 자료가 든 빌드를 열고 T로 첫 코스의 시작 자리에 서서 두 손으로 시작 홀드를 잡고, 두 발을 가장 낮은 발판 둘에 Shift+클릭으로 올린 뒤(W를 조금) 입력 순서를 넣는다.
// 순서: same = Q·E·Space를 한 화면 프레임 안에 누름 · relThen = Q·E → 60ms 뒤 Space · jumpThen = Space → 60ms 뒤 Q·E · rel = Q·E만. Space는 250ms 누르고 뗀다. 장면마다 페이지를 새로 연다.
// 사용: BUILD=벽이_든_빌드.html WALL=벽.json [COURSE=first_steps] [Q='rjump=1'] [ORD=same,relThen,jumpThen,rel] [OUT=결과.json] node test/rjump_browser.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url), { chromium } = require('playwright'), THREE = await import('three');
const { makeGymData } = await import(pathToFileURL(path.join(HERE, '../src/world.js')).href);
const E = process.env, build = E.BUILD, world = makeGymData(JSON.parse(fs.readFileSync(E.WALL, 'utf8'))), C = world.courses.find(c => c.id === (E.COURSE || 'first_steps'));
const V = (x, y, z) => new THREE.Vector3(x, y, z), start = C.holds.find(h => h.role === 'start'), sx = C.startPos[0];
const FL = C.footholds.filter(b => (b.min.x + b.max.x) / 2 < sx).sort((a, b) => a.max.y - b.max.y)[0], FR = C.footholds.filter(b => (b.min.x + b.max.x) / 2 > sx).sort((a, b) => a.max.y - b.max.y)[0];
const top = b => V((b.min.x + b.max.x) / 2, b.max.y - 0.012, b.max.z), hx = t => V(start.min.x + (start.max.x - start.min.x) * t, start.max.y, start.max.z);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), out = [], q = E.Q || '';
console.log(`빌드 ${path.basename(build)} · 주소 설정 '${q}' · 코스 ${C.name} · 발판 ${FL.name}·${FR.name}`);
for (const ord of (E.ORD || 'same,relThen,jumpThen,rel').split(',')) { const pg = await b.newPage({ viewport: { width: 1280, height: 760 } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(build) + '?noshadow' + (q ? '&' + q : '')); await pg.waitForTimeout(2500);
  const P = (f, a) => pg.evaluate(f, a), st = () => P(() => { const L = __p3.climb(); return { on: L.on, h: L.hands.map(h => h.st), f: L.feet.map(f => (f.st === 'plant' ? f.box : f.st)), g: __p3.body().onGround, y: __p3.body().pos[1], vy: __p3.body().vel[1], t: __p3.tick() }; });
  const click = async (p, btn, shift) => { const s = await P(p => __p3.screenOf(p), p.toArray()); if (shift) await pg.keyboard.down('ShiftLeft'); await pg.mouse.move(s.x - 14, s.y + 10); await pg.mouse.move(s.x, s.y, { steps: 5 }); await pg.waitForTimeout(250);
    await pg.mouse.down({ button: btn }); await pg.waitForTimeout(70); await pg.mouse.up({ button: btn }); await pg.waitForTimeout(60); if (shift) await pg.keyboard.up('ShiftLeft'); };
  await pg.mouse.move(640, 380); await pg.keyboard.press('KeyT'); await pg.waitForTimeout(900);
  const opt = await P(() => __p3.opt()), ver = await P(() => __p3.VERSION);
  for (const [i, t] of [[0, 0.25], [1, 0.75]]) for (let tr = 0; tr < 3 && (await st()).h[i] !== 'hold'; tr++) { await click(hx(t), i ? 'right' : 'left', false); for (let n = 0; n < 80; n++) { await pg.waitForTimeout(50); if ((await st()).h[i] === 'hold') break; } }
  for (const [i, F] of [[0, FL], [1, FR]]) for (let tr = 0; tr < 3 && (await st()).f[i] !== F.name; tr++) { await click(top(F), i ? 'right' : 'left', true); for (let n = 0; n < 80; n++) { await pg.waitForTimeout(50); if ((await st()).f[i] === F.name) break; } }
  await pg.keyboard.down('KeyW'); await pg.waitForTimeout(250); await pg.keyboard.up('KeyW'); await pg.waitForTimeout(500);
  const s0 = await st(), ready = s0.on && s0.h.every(h => h === 'hold') && s0.f.every(f => f && f !== 'free' && f !== '바닥'), k0 = (await P(() => __p3.climbLog())).length;
  let vyMax = -9; const watch = async ms => { const t1 = Date.now(); while (Date.now() - t1 < ms) { const s = await st(); vyMax = Math.max(vyMax, s.vy); await pg.waitForTimeout(16); } };
  if (ready) { const rel = async () => { await pg.keyboard.down('KeyQ'); await pg.keyboard.down('KeyE'); await pg.waitForTimeout(40); await pg.keyboard.up('KeyQ'); await pg.keyboard.up('KeyE'); };
    if (ord === 'same') { await pg.keyboard.down('KeyQ'); await pg.keyboard.down('KeyE'); await pg.keyboard.down('Space'); await pg.waitForTimeout(40); await pg.keyboard.up('KeyQ'); await pg.keyboard.up('KeyE'); await watch(210); await pg.keyboard.up('Space'); }
    else if (ord === 'relThen') { await rel(); await pg.waitForTimeout(20); await pg.keyboard.down('Space'); await watch(250); await pg.keyboard.up('Space'); }
    else if (ord === 'jumpThen') { await pg.keyboard.down('Space'); await pg.waitForTimeout(60); await rel(); await watch(150); await pg.keyboard.up('Space'); }
    else await rel();
    await watch(900); }
  const ev = (await P(() => __p3.climbLog())).slice(k0).filter(e => !/^(try|bump|plan|guard|blk)$/.test(e.type)).map(e => `${Math.round(e.t * 120)}:${e.type}${e.limb ? "/" + e.limb + (e.i ?? "") : ""} ${e.why || ""}`.trim()), s1 = await st();
  const row = { 순서: ord, 판: ver, 발로뛰기_옵션: !!opt.relJump, 준비: ready, 시작: s0, 끝: s1, 위속도최대: +vyMax.toFixed(2), 발로뛰기: ev.some(e => /^\d+:rjump/.test(e)), 도약힘주기: ev.some(e => /^\d+:push /.test(e)), 기록: ev, 오류: errs };
  out.push(row); console.log(`[${ord}] 준비 ${ready ? 'O' : 'X'}(손 ${s0.h.join('/')} 발 ${s0.f.join('/')}) → 발로 뛰기 ${row.발로뛰기 ? 'O' : '-'} · 도약 힘주기 ${row.도약힘주기 ? 'O' : '-'} · 위 속도 최대 ${row.위속도최대} · 끝 ${s1.on ? '벽' : s1.g ? '땅' : '공중'} · 기록 ${ev.slice(0, 8).join(' / ')}${errs.length ? ' · 오류 ' + errs.join(';') : ''}`);
  await pg.close(); }
await b.close(); if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify(out, null, 1));
console.log(`[실제 설정] 판 ${out[0] ? out[0].판 : '-'} · 발로 뛰기 옵션 ${out[0] && out[0].발로뛰기_옵션 ? '켬' : '끔'} · 실제 키·마우스 이벤트(스크립트 입력, 사람 손 아님)`);
