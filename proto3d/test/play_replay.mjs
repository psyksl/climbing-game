// 플레이 기록(화면에서 Enter로 저장한 climb_record_….json — p3d-0.17.3)을 **같은 빌드의 브라우저에서** 한 걸음씩 다시 튼다(node에서 다시 튼 것은 브라우저 기록의 재현이 아니다 — 수학 함수의 마지막 자리).
// 기록의 걸음마다의 상태 요약(trace)과 견줘 처음 어긋나는 걸음을 알리고, 고른 구간의 걸음마다 상태·사건을 적는다. 그림은 SHOTS=폴더(EVERY초마다, VIEW=back|side|both).
// 사용: REC=기록.json BUILD=같은_빌드.html [SEG=구간 번호(기본 마지막)] [FROM=초 TO=초] [OUT=결과.json] [SHOTS=폴더 EVERY=0.1 VIEW=both DIST=3.4] [SW=이름,이름=값(견주기 스위치를 더 켬)] [OPT='{"footHolds":false}'(옵션을 바꿔 다시 틂)] [JAM=1(잡은 손의 걸림 시간·까닭을 걸음마다)] node test/play_replay.mjs
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env;
const R = JSON.parse(fs.readFileSync(E.REC, 'utf8')), build = path.resolve(E.BUILD), si = E.SEG !== undefined ? +E.SEG : R.segs.length - 1, G = R.segs[si];
const inputs = []; for (const [n, js] of G.inputs) { const x = JSON.parse(js); for (let i = 0; i < n; i++) inputs.push(x); }
const T0 = +(E.FROM || 0), T1 = E.TO !== undefined ? +E.TO : inputs.length / 120, K0 = Math.round(T0 * 120), K1 = Math.min(inputs.length, Math.round(T1 * 120));
const tr = new Map(G.trace.map(t => [t[0], t]));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 1280, height: 760 } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
const q = new URLSearchParams(R.search || ''); q.set('noshadow', ''); if (E.SW) q.set('sw', [q.get('sw'), E.SW].filter(Boolean).join(','));
await pg.goto('file://' + build + '?' + q.toString().replace(/=(&|$)/g, '$1')); await pg.waitForTimeout(2500);
// 켤 때의 구간(why 'load')도 그 시작 자리로 되돌리고 걸음 0부터 튼다(p3d-0.17.15 #137 — 전에는 되돌리지 않아 페이지가 2.5초 동안 혼자 돈 걸음 위에서 이어 틀었다: 걸음 번호가 밀려 걷는 첫 걸음에 0.278mm로 어긋나 보였다).
//   0.17.14까지의 기록은 켤 때의 자리를 적지 않았다(null) → 켤 때의 몸 자리(controller.js makeBody의 기본값 0,0,4 · 0°)로 되돌린다
const ver = await pg.evaluate(([opt, reset, mode, over]) => { __p3.pause(true); __p3.opt({ ...opt, ...over }); if (__p3.hasClips()) __p3.setMode(mode); __p3.reset(reset || { pos: [0, 0, 4], yaw: 0 }); return __p3.VERSION; }, [G.opt, G.reset, G.mode, E.OPT ? JSON.parse(E.OPT) : {}]);
console.log(`기록 ${path.basename(E.REC)} · 기록한 판 ${R.version} · 지금 빌드 ${ver}${ver !== R.version ? ' (다름!)' : ''} · 설정 '${R.profile}' ${R.search} · 지형 ${R.world}${R.drill ? ` · 모드: ${R.drill.no ? R.drill.no + '번 ' : ''}${R.drill.title || '-'}(${R.drill.mode || '-'}) · ${R.drill.wallLabel} · 손 옵션 ${R.drill.handsLabel}` : ''} · 구간 ${si}/${R.segs.length - 1}(${G.why}) · ${inputs.length}걸음(${(inputs.length / 120).toFixed(1)}초)${G.cut ? ' · 기록이 잘림' : ''} · 상태 요약 ${G.trace.length}걸음${E.SW ? ` · 더 켠 스위치 ${E.SW}` : ''}${E.OPT ? ` · 바꾼 옵션 ${E.OPT}` : ''}`);
if (E.SHOTS) { fs.mkdirSync(E.SHOTS, { recursive: true }); await pg.addStyleTag({ content: '.tag{display:none !important} #help,#hud,#toast{display:none !important}' }); }
const EV = Math.max(1, Math.round(+(E.EVERY || 0.1) * 120)), VIEWS = (E.VIEW || 'both') === 'both' ? ['back', 'side'] : [E.VIEW], DIST = +(E.DIST || 3.4), rows = []; let div = null, evK = 0, shotN = 0;
const optEv = new Map(G.optEv.map(e => [e.k, e.opt]));
for (let k = 0; k < K1; ) { const n = Math.min(k < K0 ? 240 : EV - (k % EV) || EV, K1 - k), part = inputs.slice(k, k + n), oe = []; for (let j = 0; j < n; j++) if (optEv.has(k + j)) oe.push([j, optEv.get(k + j)]);
  const res = await pg.evaluate(([xs, oe, detail]) => { const out = []; for (let j = 0; j < xs.length; j++) { for (const [jj, o] of oe) if (jj === j) __p3.opt(o); const x = xs[j]; for (const c of x.cmd || []) __p3.cmd(c); __p3.run(1, { ...x, cmd: [] });
      const B = __p3.body(), L = detail ? __p3.climb() : null; out.push({ k: __p3.tick(), p: B.pos, v: B.vel, on: L ? L.on : undefined, g: B.onGround, h: L ? L.hands.map(h => [h.st, h.box || '', h.why || '', h.jam || 0, h.jamWhy || '']) : null, f: L ? L.feet.map(f => [f.st, f.box || '', f.kind || '', f.why || '']) : null }); } return out; }, [part, oe, k + n > K0]);
  for (let j = 0; j < res.length; j++) { const r = res[j], t = tr.get(r.k); if (t && !div) { const d = Math.hypot(r.p[0] - t[1], r.p[1] - t[2], r.p[2] - t[3]); if (d > 2e-6) div = { k: r.k, d, rec: t.slice(1, 4), now: r.p }; } if (k + j >= K0) rows.push({ ...r, inp: part[j] }); }
  k += n;
  if (E.SHOTS && k > K0 && k % EV === 0) for (const v of VIEWS) { await pg.evaluate(([v, dist]) => { const B = __p3.body(); __p3.shot({ off: v === 'side' ? Math.PI / 2 : Math.PI, dist, pitch: 0.12, at: [B.pos[0], B.pos[1] + 0.9, B.pos[2]] }); }, [v, DIST]); await pg.screenshot({ path: path.join(E.SHOTS, `${v}_${String(Math.round(k / 1.2)).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 80 }); shotN++; } }
const log = await pg.evaluate(() => __p3.climbLog().map(e => ({ k: e.k, t: e.t, type: e.type, name: e.name, why: e.why, cause: e.cause })));
console.log(div ? `기록과 처음 어긋난 걸음: ${div.k}(${(div.k / 120).toFixed(2)}초) · ${(div.d * 1000).toFixed(3)}mm — 기록 ${div.rec.map(v => v.toFixed(4))} / 지금 ${div.now.map(v => v.toFixed(4))}` : `기록의 상태 요약과 같다(견준 걸음 ${[...tr.keys()].filter(k => k <= K1).length})`);
// 구간의 사건 줄과 상태가 바뀐 걸음
const keys = x => [x.cy > 0 ? 'W' : '', x.cy < 0 ? 'S' : '', x.cx > 0 ? 'D' : '', x.cx < 0 ? 'A' : '', x.mz ? `앞뒤${x.mz}` : '', x.mx ? `옆${x.mx}` : '', x.jump ? 'Space' : '', x.run ? 'Shift' : '', x.bu && (x.bu.hip || x.bu.lean || x.bu.tw) ? `몸쓰기${JSON.stringify(x.bu)}` : ''].filter(Boolean).join('+') || '-';
let last = '';
for (const r of rows) { const st = `${r.on ? '벽' : r.g ? '땅' : '공중'} 손 ${r.h.map(h => h[0] + (h[1] ? ':' + h[1] : '')).join(' / ')} · 발 ${r.f.map(f => f[0] + (f[1] ? ':' + f[1] : '') + (f[2] === 'smear' ? '(벽면)' : '')).join(' / ')} · 키 ${keys(r.inp)}${E.JAM ? r.h.map((h, i) => (h[3] ? ` · ${i ? '오른' : '왼'}손 걸림 ${(+h[3]).toFixed(3)}초 "${h[4]}"` : '')).join('') : ''}`, cmd = (r.inp.cmd || []).map(c => `${c.type}${c.limb ? ':' + c.limb : ''}${c.i !== undefined ? c.i : ''}`).join(',');
  const ev = log.filter(e => e.k === r.k).map(e => `${e.type} ${e.name || ''} ${e.why || ''}`.trim()).join(' | ');
  if (st !== last || cmd || ev) console.log(`${(r.k / 120).toFixed(2)} y ${r.p[1].toFixed(2)} vy ${r.v[1].toFixed(2)} · ${st}${cmd ? ' · 명령 ' + cmd : ''}${ev ? ' · ' + ev : ''}`); last = st; }
if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify({ rec: path.basename(E.REC), seg: si, div, rows, log }));
console.log(`[실제 설정] 판 ${ver} · 구간 ${T0}~${T1.toFixed(1)}초 · 그림 ${shotN}장${errs.length ? ' · 페이지 오류 ' + errs[0] : ''}`); await b.close();
