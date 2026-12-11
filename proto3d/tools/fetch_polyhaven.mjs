// p3d-0.23.3 Poly Haven(CC0 — https://polyhaven.com/license) 스캔 바위 받기 → proto3d/assets_local/polyhaven/<이름>/ (저장소에 넣지 않음 — 크기)
//   받은 파일의 sha256을 찍는다(docs/스캔바위_p3d-0.23.3.md의 표와 견줌). 받기는 curl(프록시 설정을 따름).
// 사용: node tools/fetch_polyhaven.mjs [해상도=2k] [이름 ...]   (이름 없으면 SCAN_ASSETS)
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
export const SCAN_ASSETS = ['mountainside', 'namaqualand_cliff_02'];
const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, '../assets_local/polyhaven');
const get = url => execFileSync('curl', ['-sfL', '--max-time', '600', url], { maxBuffer: 1 << 30 });
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [res = '2k', ...names] = process.argv.slice(2);
  for (const a of names.length ? names : SCAN_ASSETS) { const files = JSON.parse(get(`https://api.polyhaven.com/files/${a}`)), g = files.gltf[res].gltf, dir = path.join(OUT, a);
    const list = [[g.url, `${a}_${res}.gltf`], ...Object.entries(g.include).map(([rel, v]) => [v.url, rel])];
    for (const [url, rel] of list) { const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); const b = get(url); fs.writeFileSync(f, b);
      console.log(`${a}/${rel}  ${(b.length / 1e6).toFixed(2)}MB  sha256 ${crypto.createHash('sha256').update(b).digest('hex')}`); } } }
