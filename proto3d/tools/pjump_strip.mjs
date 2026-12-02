// 파워 점프의 띠 그림(p3d-0.17.17 — 앉기 → 밀기 → 뜸 → 내려섬을 EVERY초마다). 한 파일 훈련 빌드를 카드의 시험 자리로 열고, 멈춘 화면에서 계산 걸음만 돌리며 찍는다(**스크립트 입력, 사람 손 아님**).
// 사용: node tools/pjump_strip.mjs <한파일빌드.html> <출력 폴더> [CARD=pjump|press|overhang] [HOLD=1.1(Space를 누르는 초)] [T=2.6] [EVERY=0.1] [VIEW='1.571:3.0:0.12'(옆 각:거리:올려봄)] [DIR='{"cx":-1}']
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), [build, out] = process.argv.slice(2), E = process.env, CARD = E.CARD || 'pjump', HOLD = +(E.HOLD || 1.1), TT = +(E.T || 2.6), EVERY = Math.round(+(E.EVERY || 0.1) * 120), [off, dist, pitch] = (E.VIEW || '1.571:3.0:0.12').split(':').map(Number), DIR = E.DIR ? JSON.parse(E.DIR) : {};
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 420, height: 520 } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto('file://' + path.resolve(build) + '?noshadow&drill=' + CARD); await pg.waitForTimeout(1500);
for (let k = 0; k < 120; k++) { await pg.waitForTimeout(500); const s = await pg.evaluate(() => __p3.scene()); if (s && s.ready) break; } await pg.waitForTimeout(600);
await pg.addStyleTag({ content: '.tag{display:none !important} #help,#hud,#toast,#banner,#scnpanel,#drillkeys{display:none !important}' });
await pg.evaluate(() => __p3.pause(true)); const log = []; let n = 0;
const y0 = await pg.evaluate(() => __p3.body().pos[1]), at0 = await pg.evaluate(() => __p3.body().pos);
for (let k = 0; k < TT * 120; k += EVERY) { const t = k / 120, inp = t < HOLD ? { jump: true, ...DIR } : t < HOLD + 0.3 ? { ...DIR } : {};
  const s = await pg.evaluate(([n, inp, v, at0]) => { __p3.run(n, { mx: 0, mz: 0, cxSign: 1, ...inp, cmd: [] }); const B = __p3.body(), p = __p3.pj(), L = __p3.climb(); __p3.shot({ off: v[0], dist: v[1], pitch: v[2], at: [at0[0], at0[1] + 1.05, at0[2]] }); return { y: B.pos[1], vy: B.vel[1], g: B.onGround, on: L.on, h: L.hands.map(h => h.st[0]).join(''), f: L.feet.map(f => f.st[0]).join(''), pj: p.hold, shown: p.shown }; }, [EVERY, inp, [off, dist, pitch], at0]);
  await pg.screenshot({ path: path.join(out, `f_${String(n++).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 80 });
  log.push(`${(t + EVERY / 120).toFixed(2)} ${s.on ? '벽' : s.g ? '땅' : '공중'} 손 ${s.h} 발 ${s.f} 몸 ${(s.y - y0 >= 0 ? '+' : '') + (s.y - y0).toFixed(2)} vy ${s.vy.toFixed(2)}${s.pj ? ` 앉음 ${s.pj.d ?? '-'} 게이지 ${s.pj.g === null ? '없음' : s.pj.g.toFixed(2)}${s.pj.lim ? ' (한계)' : ''}` : ''}${inp.jump ? ' [Space]' : ''}`); }
fs.writeFileSync(path.join(out, 'log.txt'), log.join('\n')); console.log(log.join('\n')); console.log(`그림 ${n}장 · ${out}${errs.length ? ' · 페이지 오류 ' + errs[0] : ''}`); await b.close();
