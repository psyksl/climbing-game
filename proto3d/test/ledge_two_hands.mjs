// 가슴 높이 모서리를 두 손으로 직접 잡기(p3d-0.17.14 — GPT 0.17.13 검토 ① "낮은 대의 첫 잡기에서 실제 클릭 대상과 손의 목표, 몸에 막히는 부위를 기록").
//   **스크립트 입력(사람 손 아님)** — 멈춘 화면에서 명령을 넣고 계산 걸음만 돌린다(같은 입력이면 같은 결과). 클라이밍장의 누르기 대(윗면 1.55m) 앞에 서서
//   첫 손을 xL(몸 가운데 = 1.50)에, 이어서 둘째 손을 xR에 보낸다. 칸마다 O(두 손 잡음) / X(거부의 까닭 + 막힌 부위 — climb.js의 'blk' 기록).
//   찾은 것: 첫 손이 몸 가운데 앞(1.46~1.60)을 잡으면 가슴이 그 손 쪽으로 25° 돌고 30° 기울어, 둘째 팔의 팔뚝이 기운 가슴의 아래·옆 모서리에 2~8mm 걸린 채 0.9초 뒤 "몸에 막혀 닿지 않음"(21칸 가운데 9).
//   팔뚝이 몸의 겉을 따라 가게 한 뒤(OLDSELFSLIDE = 전처럼) 2칸(두 손이 8~9cm로 겹치는 자리).
// 사용: [BUILD=빌드.html(기본 climb3d_mocap.html)] [Q=topclip=1] [HOLD=1(손 조작 2의 빈손 — 누르고 있다 뗌)] [MIRROR=1(오른손 먼저 · 좌우 바꿈)] [XL=…] [XR=…] node test/ledge_two_hands.mjs      옛 규칙: Q='topclip=1&sw=OLDSELFSLIDE'
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env, build = path.resolve(E.BUILD || 'climb3d_mocap.html');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 640, height: 400 } }); pg.on('pageerror', e => console.log('오류', e.message));
await pg.goto('file://' + build + '?noshadow&' + (E.Q || 'topclip=1')); await pg.waitForTimeout(2000); const P = (f, a) => pg.evaluate(f, a);
const XL = (E.XL || '1.30,1.36,1.42,1.46,1.50,1.54,1.60').split(',').map(Number), XR = (E.XR || '1.62,1.69,1.76').split(',').map(Number), HOLD = E.HOLD === '1', MIR = E.MIRROR === '1';
console.log(await P(() => __p3.VERSION), E.Q || 'topclip=1', HOLD ? '누르고 있기(손 조작 2 빈손)' : '눌러 보내기', MIR ? '좌우 바꿈(오른손 먼저)' : '');
const rowsAll = [];
for (const xl of XL) { const row = []; rowsAll.push(row);
  for (const xr of XR) { const r = await P(([xl, xr, HOLD, MIR]) => { const run = n => __p3.run(n, { mx: 0, mz: 0, cxSign: 1, cmd: [] }), a = MIR ? 1 : 0, c = 1 - a, mx = x => (MIR ? 3.0 - x : x);
      __p3.pause(true); __p3.opt({ handMode: 2 }); __p3.reset({ pos: [1.5, 0, -1.28], yaw: Math.PI }); run(30);
      __p3.cmd({ type: 'hand', i: a, p: [mx(xl), 1.55, -1.7] }); run(240); const L1 = __p3.climb(); if (L1.hands[a].st !== 'hold') return { first: L1.hands[a].st };
      const L0 = __p3.climbLog().length; __p3.cmd({ type: 'hand', i: c, p: [mx(xr), 1.55, -1.7], ...(HOLD ? { hold: true } : {}) }); if (HOLD) { run(360); __p3.cmd({ type: 'handUp', i: c }); } run(300);
      const L = __p3.climb(), lg = __p3.climbLog().slice(L0).filter(e => /blk|reject/.test(e.type)).map(e => e.why || ''); return { st: L.hands[c].st, a: L.hands[a].st, lg }; }, [xl, xr, HOLD, MIR]);
    row.push(r.first ? `(첫 손 ${r.first})` : r.st === 'hold' && r.a === 'hold' ? 'O' : `X ${r.a !== 'hold' ? '[첫 손 풀림] ' : ''}${(r.lg || []).map(s => s.replace(/ · 손목.*/, '')).join(' / ')}`); }
  console.log(`첫 손 ${xl.toFixed(2)}: ` + XR.map((x, k) => `${x.toFixed(2)} → ${row[k]}`).join('  |  ')); }
const all = rowsAll.flat(), ok = all.filter(x => x === 'O').length; console.log(`두 손 잡음 ${ok}/${all.length}`); await b.close();
