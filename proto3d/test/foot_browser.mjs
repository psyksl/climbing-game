// 발 옵션(발은 발판만 `footHolds` · 발 조준 맞춤 `footSnap`, p3d-0.17.2)을 **실제 키·마우스 이벤트**로 넣어 본다. 스크립트가 넣는 실제 입력이며 사람 손이 아니다.
// 벽 자료가 든 빌드(tools/wall_build.mjs)를 열고 T로 첫 코스의 시작 자리에 서서 두 손으로 시작 홀드를 잡은 뒤, 왼발을 Shift+좌클릭으로 보낸다. 장면마다 페이지를 새로 연다(앞 장면의 상태가 섞이지 않게).
// 장면(g만 오른발 — Shift+우클릭): a 발판을 바로 겨눔 · b 발판 옆 9cm의 벽면 · c 발판 위 5cm의 벽면 · d 발판 위 9cm의 벽면 · e 발판을 디딘 뒤 빈 벽(가까운 발판 없음) · f 발판을 디딘 뒤 두 발판의 한가운데(겹쳐 보임)
// 사용: BUILD=벽이_든_빌드.html WALL=벽.json [COURSE=first_steps] [Q='footholds=1&footsnap=1'] [OUT=결과.json] node test/foot_browser.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url), { chromium } = require('playwright'), THREE = await import('three');
const { makeGymData } = await import(pathToFileURL(path.join(HERE, '../src/world.js')).href);
const E = process.env, build = E.BUILD, world = makeGymData(JSON.parse(fs.readFileSync(E.WALL, 'utf8'))), C = world.courses.find(c => c.id === (E.COURSE || 'first_steps')), box = nm => world.boxes.find(b => b.name === nm);
const V = (x, y, z) => new THREE.Vector3(x, y, z), wallZ = C.footholds[0].min.z;
// 왼발 쪽(몸이 -z를 보므로 화면 왼쪽 = -x)의 가장 낮은 발판 둘과 그 사이
const FL = C.footholds.filter(b => (b.min.x + b.max.x) / 2 < C.startPos[0]).sort((a, b) => a.max.y - b.max.y), FR = C.footholds.filter(b => (b.min.x + b.max.x) / 2 > C.startPos[0]).sort((a, b) => a.max.y - b.max.y);
const A = FL[0], B = FL[1], top = b => V((b.min.x + b.max.x) / 2, b.max.y, b.max.z), start = C.holds.find(h => h.role === 'start');
const SC = {
  a: { 이름: '발판을 바로 겨눔', at: top(A).add(V(0, -0.012, 0)) },
  b: { 이름: '발판 옆 9cm의 벽면', at: V(A.max.x + 0.09, A.max.y, wallZ) },
  c: { 이름: '발판 위 5cm의 벽면', at: V((A.min.x + A.max.x) / 2, A.max.y + 0.05, wallZ) },
  d: { 이름: '발판 위 9cm의 벽면', at: V((A.min.x + A.max.x) / 2, A.max.y + 0.09, wallZ) },
  e: { 이름: '발판을 디딘 뒤 빈 벽', pre: true, at: V(C.startPos[0], A.max.y + 0.16, wallZ) },
  f: { 이름: '발판을 디딘 뒤 두 발판의 한가운데', pre: true, at: V((A.max.x + B.max.x) / 2 + 0.02, (A.max.y + B.max.y) / 2, wallZ) },
  g: { 이름: '오른발로 발판 위 9cm의 벽면(가까운 발판이 여럿으로 보이는 자리)', foot: 1, at: V((A.min.x + A.max.x) / 2, A.max.y + 0.09, wallZ) },
};
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), out = [], q = E.Q || '';
console.log(`빌드 ${path.basename(build)} · 주소 설정 '${q}' · 코스 ${C.name} · 발판 ${A.name}(${A.max.y.toFixed(2)}m)·${B.name}(${B.max.y.toFixed(2)}m)`);
for (const k of (E.SCENES || 'abcdefg').split('')) { const S = SC[k], pg = await b.newPage({ viewport: { width: 1280, height: 760 } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + build + '?noshadow' + (q ? '&' + q : '')); await pg.waitForTimeout(2500);
  const P = (f, a) => pg.evaluate(f, a), tick = () => P(() => __p3.tick()), st = () => P(() => { const L = __p3.climb(); return { on: L.on, h: L.hands.map(h => ({ st: h.st, box: h.box || '' })), f: L.feet.map(f => ({ st: f.st, box: f.box || '', kind: f.kind || '', why: f.why || '', p: f.p })), t: __p3.tick() }; });
  const untilTicks = async n => { const t0 = await tick(); for (let i = 0; i < 400; i++) { await pg.waitForTimeout(40); if (await tick() - t0 >= n) return; } };
  const click = async (p, btn, shift) => { const s = await P(p => __p3.screenOf(p), p.toArray()); if (shift) await pg.keyboard.down('ShiftLeft'); await pg.mouse.move(s.x - 14, s.y + 10); await pg.mouse.move(s.x, s.y, { steps: 5 }); await pg.waitForTimeout(300);
    const tip = (await P(() => __p3.tagsText())).filter(t => (shift ? /왼발|오른발/ : /왼손|오른손/).test(t)).join(' ').replace(/\s+/g, ' ').slice(0, 120);
    await pg.mouse.down({ button: btn }); await pg.waitForTimeout(70); await pg.mouse.up({ button: btn }); await pg.waitForTimeout(60); if (shift) await pg.keyboard.up('ShiftLeft'); return tip; };
  await pg.mouse.move(640, 380); await pg.keyboard.press('KeyT'); await pg.waitForTimeout(900);
  const opt = await P(() => __p3.opt()), ver = await P(() => __p3.VERSION), gym = await P(() => __p3.gym());
  // 두 손으로 시작 홀드(왼손 = 왼쪽 1/4 자리, 오른손 = 오른쪽 1/4 자리)
  const hx = t => V(start.min.x + (start.max.x - start.min.x) * t, start.max.y, start.max.z);
  for (const [i, t] of [[0, 0.25], [1, 0.75]]) for (let tr = 0; tr < 3 && (await st()).h[i].st !== 'hold'; tr++) { await click(hx(t), i ? 'right' : 'left', false); for (let n = 0; n < 80; n++) { await pg.waitForTimeout(50); if ((await st()).h[i].st === 'hold') break; } }
  await untilTicks(40); let x = await st(); const ready = x.on && x.h.every(h => h.st === 'hold');
  const fi = S.foot || 0, send = async p => { const t0 = await tick(), k0 = (await P(() => __p3.climbLog())).length, tip = await click(p, fi ? 'right' : 'left', true); let y = null; for (let n = 0; n < 100; n++) { await pg.waitForTimeout(50); y = await st(); if (y.t - t0 > 40 && y.f[fi].st !== 'move') break; } await untilTicks(40); y = await st();
    const ev = (await P(() => __p3.climbLog())).slice(k0).filter(e => !/^(try|bump)$/.test(e.type) && e.limb !== 'hand').map(e => `${e.type} ${e.name || ''} ${e.why || ''}`.trim()); return { tip, f: y.f[fi], f1: y.f[1 - fi], h: y.h, ev }; };
  let pre = null; if (ready && S.pre) pre = await send(top(A).add(V(0, -0.012, 0)));
  const before = (await st()).f[fi], r = ready ? await send(S.at) : null, kindOf = f => { if (f.st !== 'plant') return '디디지 않음'; const bx = box(f.box); return !bx ? f.box : bx.kind === 'floor' ? '바닥' : f.kind === 'smear' || bx.kind === 'wall' ? `벽면(${f.box})` : bx.kind === 'foothold' ? `발판 ${f.box}` : bx.kind === 'ledge' ? `손홀드 ${f.box}` : f.box; };
  const row = { 장면: k, 이름: S.이름, 판: ver, 코스: gym.course, 발은_발판만: !!opt.footHolds, 발_조준_맞춤: !!opt.footSnap, 손조작: opt.handMode, 발보조: !!opt.footAssist, 준비: ready, 겨눈자리: S.at.toArray().map(v => +v.toFixed(3)), 보내기_전: kindOf(before), 미리보기: r ? r.tip : '', 결과: r ? kindOf(r.f) : '준비 실패', 까닭: r ? r.f.why : '', 두손유지: r ? r.h.every(h => h.st === 'hold') : false, 다른발: r ? kindOf(r.f1) : '', 기록: r ? r.ev : [], 오류: errs };
  out.push(row); console.log(`[${k}] ${S.이름}: 보내기 전 ${row.보내기_전} → ${row.결과}${row.까닭 ? ` (${row.까닭})` : ''} · 두 손 ${row.두손유지 ? '유지' : '잃음'} · 미리보기 "${row.미리보기}" · 기록 ${row.기록.join(' / ')}${errs.length ? ' · 오류 ' + errs.join(';') : ''}`);
  await pg.close(); }
await b.close(); if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify(out, null, 1));
console.log(`[실제 설정] ${out[0] ? `판 ${out[0].판} · 손 조작 ${out[0].손조작} · 발 보조 ${out[0].발보조 ? '켬' : '끔'} · 발은 발판만 ${out[0].발은_발판만 ? '켬' : '끔'} · 발 조준 맞춤 ${out[0].발_조준_맞춤 ? '켬' : '끔'}` : '-'} · 실제 키·마우스 이벤트(스크립트 입력)`);
