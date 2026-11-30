// 한 발 골반 끔·켬의 그림: 화면 빌드에서 봇 입력(REC)을 T걸음까지 다시 튼 뒤 옵션을 끔/켬으로 두고 2초 가만히 → 뒤·옆 그림. 스크립트 입력(사람 손 아님). node에서 만든 입력을 브라우저에서 트는 것이라 T의 상태가 같다는 보장은 없다 — 접촉을 적는다.
// 사용: node hip_still.mjs <빌드.html> <REC.json> <T,T,…> <출력 폴더>
import fs from 'fs'; import { createRequire } from 'module'; const require = createRequire(new URL('../../test/x.mjs', import.meta.url)); const { chromium } = require('playwright');
const [build, recF, Ts_, out] = process.argv.slice(2), R = JSON.parse(fs.readFileSync(recF, 'utf8')), I = R.inputs, Ts = Ts_.split(',').map(Number); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [];
for (const T of Ts) for (const knee of [false, true]) { const pg = await b.newPage({ viewport: { width: 520, height: 620 } }); pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + build + '?test&noshadow&posture=fb&world=gym'); await pg.waitForTimeout(1800);
  const ver = await pg.evaluate(([st, yaw, easy]) => { __p3.pause(true); __p3.setMode('clip'); for (const k of ['help', 'hud']) document.getElementById(k).style.display = 'none'; __p3.opt({ handMode: 1, footAssist: true, wallRest: false, diag: false, grabAssist: true, poseAssist: true, easy, press: true, autoBody: true, linkPose: true, planReach: true, autoGuard: true, bodyUse: false, sideStep: false, kneeRoom: false, hipOver: false }); __p3.reset({ pos: st, yaw }); return __p3.VERSION; }, [R.startPos, R.startYaw, R.easy]);
  for (let k = 0; k < T; k += 120) await pg.evaluate(xs => { for (const x of xs) { for (const c of x.cmd || []) __p3.cmd(c); __p3.run(1, { ...x, cmd: [] }); } }, I.slice(k, Math.min(k + 120, T)));
  await pg.evaluate(([knee]) => { __p3.opt({ hipOver: knee, footAssist: false }); __p3.run(420, { mx: 0, mz: 0, cxSign: 1, cmd: [] }); }, [knee]);
  const st = await pg.evaluate(() => { const L = __p3.climb(); return { h: L ? L.hands.map(h => h.st + (h.st === 'hold' ? ':' + h.box : '')) : null, f: L ? L.feet.map(f => f.st + (f.st === 'plant' ? ':' + f.box : '')) : null, eff: __p3.effect() }; });
  for (const [nm, off] of [['b', Math.PI], ['s', +(process.env.SIDECAM || -Math.PI / 2)]]) { await pg.evaluate(off => { const e = __p3.rig.bones.hips.matrixWorld.elements; __p3.shot({ off, dist: 2.6, pitch: 0.05, at: [e[12], e[13] + 0.15, e[14]] }); }, off); await pg.screenshot({ path: `${out}/T${T}_${knee ? '2켬' : '1끔'}_${nm}.jpg`, type: 'jpeg', quality: 84 }); }
  console.log(`${ver} T=${T} 한 발 골반 ${knee ? '켬' : '끔'}(effect.over=${st.eff.over}) · 손 ${st.h} · 발 ${st.f}`); await pg.close(); }
if (errs.length) console.log('페이지 오류', errs.slice(0, 3)); await b.close();
