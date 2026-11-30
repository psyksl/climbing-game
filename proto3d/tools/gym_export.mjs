// 지금의 클라이밍장(world.js의 makeGym)을 "벽 자료" 한 파일로 내보낸다(p3d-0.17.0 — 사용자: "벽도 GPT한테 해 달라고 하는 건 어때?").
// GPT(그래픽·기획)가 이 양식을 고치거나 새로 채워 돌려주면 개발 쪽이 그대로 읽어 들인다(world.js의 makeGymData · 검사 tools/gym_check.mjs · 양식의 뜻과 엔진의 한계: docs/벽_제작_요청_p3d-0.17.1.md).
// 사용: node tools/gym_export.mjs [출력.json]
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), { makeGym, GYM_VOLUMES } = await import(pathToFileURL(path.resolve(HERE, '../src/world.js')).href);
const out = process.argv[2] || path.resolve(HERE, '../docs/벽_자료_p3d-0.17.1.json'), W = makeGym(), r = v => +v.toFixed(3), a3 = p => [r(p.x), r(p.y), r(p.z)];
const data = { 판: 'p3d-0.17.1', 단위: '미터 · 색은 #RRGGBB · 높이는 바닥에서', 좌표: 'x 오른쪽 · y 위 · z 방 쪽(벽 정면은 z = -7에서 +z를 본다)',
  시작자리: { 자리: W.spawn.pos, 방향_도: r(W.spawn.yaw * 180 / Math.PI) },
  벽: W.boxes.filter(b => b.kind === 'wall' && !b.stair).map(b => ({ 이름: b.name, 최소: a3(b.min), 최대: a3(b.max) })),
  면: Object.fromEntries(Object.entries(W.faces).map(([k, F]) => [k, { 원점: F.o, 오른쪽: F.t, 바깥: F.n, 가로범위: F.u, 높이: F.h, 기울기_도: F.tilt || 0, ...(F.tilt ? { 조각높이: F.step } : {}) }])),
  볼륨: GYM_VOLUMES.map(([f, u, y, w, h, d, c]) => ({ 면: f, 가로: u, 아래높이: y, 폭: w, 높이: h, 깊이: d, 색: c })),
  코스: W.courses.map(C => ({ id: C.id, 이름: C.name, 난이도: C.grade, 색: C.color, 면: C.face, 기준가로: C.at,
    손홀드: C.hands.map(([u, y, w, role = 'hand', how]) => ({ 가로: r(u), 윗면높이: r(y), 폭: r(w), 역할: role, ...(how ? { 방법: how } : {}) })), 발판: C.feet.map(([u, y, w]) => ({ 가로: r(u), 윗면높이: r(y), 폭: r(w) })) })),
  코스밖홀드: W.boxes.filter(b => b.free).map(b => ({ 면: b.spec.f, 가로: r(b.spec.u), 윗면높이: r(b.spec.y), 폭: r(b.spec.w), 두께: r(b.spec.th), 깊이: r(b.spec.d), 색: b.spec.color })),
  따로선것: W.boxes.filter(b => b.piece).map(b => ({ 이름: b.name, 종류: b.kind, 조각: b.piece, 최소: a3(b.min), 최대: a3(b.max), ...(b.color ? { 색: b.color } : {}), ...(b.colorTop ? { 윗면색: b.colorTop } : {}), ...(b.edgeTop ? { 모서리색: b.edgeTop } : {}), ...(b.face ? { 바깥: b.face.toArray() } : {}) })),
  칠: W.paint.map(q => ({ 면: q.face, 꼭짓점: q.pts, 색: q.color })), 매트: W.mats.map(q => ({ 최소: q.min, 최대: q.max, 색: q.color, 높이: q.y })) };
fs.writeFileSync(out, JSON.stringify(data, null, 1));
console.log(out, `벽 ${data.벽.length} · 면 ${Object.keys(data.면).length} · 볼륨 ${data.볼륨.length} · 코스 ${data.코스.length}(손 홀드 ${data.코스.reduce((s, c) => s + c.손홀드.length, 0)} · 발판 ${data.코스.reduce((s, c) => s + c.발판.length, 0)}) · 코스 밖 홀드 ${data.코스밖홀드.length}`);
