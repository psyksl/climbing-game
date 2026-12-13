// p3d-0.23.9 카메라가 바위(면 지형) 속에 드는가(사용자 "벽을 관통해" — 협곡 R5 영상): 바위 곁 여러 자리에 서서 카메라를 한 바퀴 돌리고, 그린 카메라 자리가 바위 안인지 센다.
//   판정 = 이 시험이 맵 자료(docs/자연지형/gorge)로 terrSolid를 직접 부른다(빌드의 camInside에 기대지 않음 — 옛 빌드도 같은 잣대로 잼).
// 사용: BUILD=<협곡 개인 빌드> node test/cam_rock_browser.mjs   (화면 쪽 시험 · 실제 브라우저 프레임 · 사람 손 아님)
import { pathToFileURL, fileURLToPath } from 'url'; import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url), { chromium } = require('playwright');
const THREE = await import('three'); const { makeTerrainWorld, terrSolid, terrGround, terrRay } = await import(pathToFileURL(path.join(HERE, '../src/terrain.js')).href), { terrainFromFolder } = await import(pathToFileURL(path.join(HERE, '../tools/terrain_lib.mjs')).href);
const build = path.resolve(process.env.BUILD || ''); if (!fs.existsSync(build)) { console.log('BUILD=<빌드 경로> 가 필요'); process.exit(1); }
const T = makeTerrainWorld(terrainFromFolder(path.join(HERE, '../docs/자연지형/gorge')).out).terrain;
// 바위 곁 자리(x, z, 몸이 볼 방향) — 왼쪽 절리 입구 · 경사 암반 입구 · 벽 밑 둘
const SPOTS = [[-11.2, 6, Math.PI], [4.8, 11.8, Math.PI], [-5.9, 3.9, Math.PI], [-10.2, 0.6, Math.PI]];
const YAWS = 16, PITCH = [0.05, 0.35];
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 960, height: 600 } }), errs = []; pg.on('pageerror', e => errs.push(String(e)));
await pg.goto('file://' + build + '?test&noshadow'); await pg.waitForTimeout(3000); const P = (f, a) => pg.evaluate(f, a);
console.log(`빌드 ${path.basename(build)} · ${await P(() => __p3.VERSION)} · 자리 ${SPOTS.length} × 방향 ${YAWS} × 높이 ${PITCH.length}`);
let n = 0, bad = 0, hid = 0, worst = 0, worstAt = ''; const per = [];
for (const [x, z, yaw] of SPOTS) { const g = terrGround(T, x, z, 30), y = g ? g.y : 0; let sb = 0;
  await P(([x, y, z, yaw]) => __p3.reset({ pos: [x, y, z], yaw }), [x, y + 0.05, z, yaw]); await pg.waitForTimeout(500);
  for (const pitch of PITCH) for (let i = 0; i < YAWS; i++) { const cy = 2 * Math.PI * i / YAWS;
    await P(([cy, pitch]) => __p3.setCam({ yaw: cy, pitch, dist: 3.6 }), [cy, pitch]); await pg.waitForTimeout(350);
    const c = await P(() => __p3.cam()), p = new THREE.Vector3(...c.pos), s = terrSolid(T, p, 0), tg = new THREE.Vector3(...c.target); n++;
    // 가림 = 카메라 → 보는 점(몸) 사이에 바위가 있음(카메라가 바위 너머로 나감 — 화면에 바위 속·뒤가 보임)
    if (terrRay(T, p, tg) < 0.98) { hid++; sb += 100; }
    if (s && s.inside) { bad++; sb++; if (s.d > worst) { worst = s.d; worstAt = `(${x}, ${z}) 카메라 방향 ${(cy * 180 / Math.PI).toFixed(0)}° · 높이 ${pitch} · 바위 속 ${(s.d * 100).toFixed(0)}cm`; } } }
  per.push(`(${x}, ${z}) 속 ${sb % 100} · 가림 ${Math.floor(sb / 100)} /${YAWS * PITCH.length}`); }
console.log(`카메라가 바위 속: ${bad}/${n} 프레임 · 바위에 가림: ${hid}/${n} · 자리별 ${per.join(' · ')}${worstAt ? ' · 가장 깊음 ' + worstAt : ''} · 페이지 오류 ${errs.length}`);
await b.close();
