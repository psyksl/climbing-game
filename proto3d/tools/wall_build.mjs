// 벽 자료를 적어 넣은 한 파일 빌드(p3d-0.17.1): 빌드 HTML에 벽 자료(JSON)를 넣은 사본을 만든다(P3D_WALL — main.js가 클라이밍장 대신 그 벽을 연다. 주소에 ?world=gym이면 원래 벽).
// 사용: node tools/wall_build.mjs <빌드.html> <벽.json> <출력.html>   (먼저 node tools/gym_check.mjs <벽.json>)
import fs from 'fs';
const [src, wall, out] = process.argv.slice(2); if (!out) { console.log('사용: node tools/wall_build.mjs <빌드.html> <벽.json> <출력.html>'); process.exit(2); }
let h = fs.readFileSync(src, 'utf8'); const D = JSON.parse(fs.readFileSync(wall, 'utf8')), i = h.indexOf('<script'); if (i < 0) throw new Error('script 없음');
h = h.slice(0, i) + `<script>globalThis.P3D_WALL=${JSON.stringify(D).replace(/</g, '\\u003c')};</script>\n` + h.slice(i); fs.writeFileSync(out, h); console.log(out, `${(h.length / 1e6).toFixed(1)}MB · 벽 자료 ${D.판 || ''} 코스 ${(D.코스 || []).length}`);
