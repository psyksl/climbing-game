// 맵 그림에 표시를 얹어 찍기(p3d-0.22.2): 보이는 GLB를 열고 상자·선·글자를 얹어 PNG로 찍는다. GPT에 보내는 맵 수정 요청의 "막힌 곳" 그림, 받은 수정본을 다시 볼 때 쓴다.
// 게임 빌드를 열지 않는다(받은 동작이 들지 않는다). 좌표는 모두 게임 좌표(Y-up, 미터).
// 사용: node tools/map_shots.mjs <장면.json> <출력 폴더>
// 장면.json = { shots: [{ name, glb, w?, h?, cam: { pos, target, fov? }, title?, boxes?: [{ min, max, color, opacity? }], segs?: [{ a, b, r?, color, depth?(가려지면 숨김) }], dots?: [{ p, r?, color }], labels?: [{ p, text, color?, dx?, dy?(화면 px) }] }] }
import fs from 'fs'; import path from 'path'; import http from 'http'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright');
const [specFile, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const spec = JSON.parse(fs.readFileSync(specFile, 'utf8')), threeDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../node_modules/three');
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;background:#cfd8e0;overflow:hidden;font-family:'WenQuanYi Zen Hei',sans-serif}
.lb{position:absolute;transform:translate(-50%,-100%);padding:2px 6px;border-radius:4px;background:rgba(255,255,255,.88);font-size:15px;font-weight:bold;white-space:pre;border:2px solid currentColor}
#tt{position:absolute;left:12px;top:10px;font-size:20px;font-weight:bold;background:rgba(255,255,255,.9);padding:4px 10px;border-radius:5px}
</style><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></head><body>
<script type="module">
import * as THREE from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
window.draw = async (s) => {
  const W = s.w || 1400, H = s.h || 900, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); document.body.appendChild(r.domElement);
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0xcfd8e0);
  sc.add(new THREE.HemisphereLight(0xffffff, 0x667766, 1.6)); const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(-8, 20, 14); sc.add(d);
  const g = await new GLTFLoader().loadAsync(s.glb); sc.add(g.scene);
  const V = a => new THREE.Vector3(...a), mat = (c, o = 1, dt = false) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthTest: dt });
  for (const b of s.boxes || []) { const mn = V(b.min), mx = V(b.max), m = new THREE.Mesh(new THREE.BoxGeometry(...mx.clone().sub(mn).toArray().map(v => Math.max(v, 0.02))), mat(b.color, b.opacity ?? 0.45)); m.position.copy(mn.add(mx).multiplyScalar(0.5)); m.renderOrder = 2; sc.add(m);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: b.color, depthTest: false })); e.position.copy(m.position); e.renderOrder = 3; sc.add(e); }
  for (const q of s.segs || []) { const a = V(q.a), b = V(q.b), L = a.distanceTo(b); if (L < 1e-4) continue; const m = new THREE.Mesh(new THREE.CylinderGeometry(q.r || 0.04, q.r || 0.04, L, 8), mat(q.color, q.opacity ?? 1, !!q.depth)); m.position.copy(a.clone().add(b).multiplyScalar(0.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); m.renderOrder = 4; sc.add(m); }
  for (const q of s.dots || []) { const m = new THREE.Mesh(new THREE.SphereGeometry(q.r || 0.12, 12, 8), mat(q.color)); m.position.copy(V(q.p)); m.renderOrder = 5; sc.add(m); }
  const cam = new THREE.PerspectiveCamera(s.cam.fov || 40, W / H, 0.1, 500); cam.position.copy(V(s.cam.pos)); cam.lookAt(V(s.cam.target)); cam.updateMatrixWorld(); r.render(sc, cam);
  for (const l of s.labels || []) { const p = V(l.p).project(cam); if (p.z > 1) continue; const e = document.createElement('div'); e.className = 'lb'; e.textContent = l.text; e.style.color = l.color || '#222'; e.style.left = ((p.x + 1) / 2 * W + (l.dx || 0)) + 'px'; e.style.top = ((1 - p.y) / 2 * H + (l.dy || 0)) + 'px'; document.body.appendChild(e); }
  if (s.title) { const e = document.createElement('div'); e.id = 'tt'; e.textContent = s.title; document.body.appendChild(e); }
  return [W, H];
};
window.ready = true;
</script></body></html>`;
const srv = http.createServer((q, res) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(PAGE); }
  const f = u.startsWith('/three/') ? path.join(threeDir, u.slice(7)) : u.startsWith('/fs/') ? u.slice(3) : null;
  if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(0, '127.0.0.1');
await new Promise(r => srv.once('listening', r));
const port = srv.address().port, br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [];
for (const s of spec.shots) {
  const pg = await br.newPage({ viewport: { width: s.w || 1400, height: s.h || 900 } }); pg.on('pageerror', e => errs.push(s.name + ': ' + e.message));
  await pg.goto(`http://127.0.0.1:${port}/`); await pg.waitForFunction(() => window.ready);
  await pg.evaluate(x => window.draw(x), { ...s, glb: '/fs' + path.resolve(s.glb) });
  const f = path.join(out, s.name + '.png'); await pg.screenshot({ path: f }); console.log(f); await pg.close();
}
console.log(errs.length ? '페이지 오류 ' + errs.join(' / ') : '오류 없음'); await br.close(); srv.close();
