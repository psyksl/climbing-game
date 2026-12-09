// p3d-0.19.1 점프 동작을 산 동작(UTA)으로(사용자 2026-12-09: "가능한 한 UTA 에셋을 이용" · "어디에서도 스파이더 맨 점프 모션은 사용하지 않는다").
// clips_uta.json의 jump·runJump를 UTA로 바꾸고 reachJump(제자리에서 두 손을 위로 뻗어 뛰는 동작 — 앞에 벽이 있을 때 · 매달려 뛴 공중)를 더한다.
// 옮기는 식은 mixamo_convert.mjs의 convert(UE 뼈 이름 — uta_convert.mjs의 ueName). **출력은 저장소 밖**(assets_local/uta/clips_uta.json) — 저장소·GPT 묶음·공개 빌드에 넣지 않는다. AI 학습 금지.
// 사용: node tools/uta_jumps.mjs [IN=…] [OUT=…]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { convert } from './mixamo_convert.mjs'; import { ueName, mainFiles } from './uta_convert.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), E = process.env, L = f => path.join(HERE, '../assets_local', f);
const inF = path.resolve(E.IN || L('uta/clips_uta.json')), base = JSON.parse(fs.readFileSync(inF, 'utf8')), files = mainFiles();
const find = n => { const f = files.find(x => path.basename(x).replace(/\.fbx$/i, '') === 'Traversal_' + n); if (!f) throw new Error('없음: ' + n); return f; };
const LIST = {
  jump: ['Movement_Jump_InPlace_WholeSequence', { marks: true }],
  // runJump: 앞 여섯 장 = 뛰기 전 오른발 걸음(그대로 두면 표시가 그 걸음을 뜸으로 읽음)
  runJump: ['Movement_Jump_fromRun_toRun', { marks: true, inplace: true, frames: [6, 41] }],
  reachJump: ['Movement_Jump_InPlace_to_Ledge_Climb_HangingIdle', {}],
};
for (const [k, [n, o]] of Object.entries(LIST)) { const r = convert(find(n), { ...o, boneName: ueName }); r.uta = 1; base.clips[k] = r;
  console.log(k.padEnd(9), n.padEnd(48), `${r.n}장 ${r.dur}초`, r.marks ? JSON.stringify(r.marks) : '', `다리 뻗음 ${r.legRatio}`, `뜸 ${r.flight}`); console.log('         ', r.con[0]); console.log('         ', r.con[1]); }
if (!/점프 = 산 동작/.test(base.note || '')) base.note = (base.note || '') + ' + 점프(jump·runJump·reachJump) = 산 동작 UTA.';
const out = path.resolve(E.OUT || inF); fs.writeFileSync(out, JSON.stringify(base)); console.log(out, fs.statSync(out).size, 'bytes');
