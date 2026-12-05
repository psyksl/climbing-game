// 지상 동작(clips.json — idle·walk·run …)에서 서 있기·걷기·달리기를 산 동작(UTA)으로 바꾼 자료를 만든다(p3d-0.17.37 — GPT 0.17.34 순서 ② · 사용자 "산 동작(UTA)을 적극 활용").
// 나머지(웅크림·살금·점프·떨어짐)는 Mixamo 그대로(점프는 다음 순서). 옮기는 식은 mixamo_convert.mjs의 convert(UE 뼈 이름 — uta_convert.mjs의 ueName).
// **출력은 저장소 밖**(assets_local/uta/clips_uta.json) — 이 자료가 든 빌드는 사용자에게만 준다(Unity EULA · AI 학습 금지).
// 사용: node tools/uta_clips.mjs [OUT=…] [WALK=파일 이름] [RUN=…] [IDLE=…]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { convert } from './mixamo_convert.mjs'; import { ueName, mainFiles } from './uta_convert.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), E = process.env, L = f => path.join(HERE, '../assets_local', f);
const base = JSON.parse(fs.readFileSync(L('clips.json'), 'utf8')), files = mainFiles(), find = n => { const f = files.find(x => path.basename(x).replace(/\.fbx$/i, '') === 'Traversal_' + n); if (!f) throw new Error('없음: ' + n); return f; };
const LIST = { idle: [E.IDLE || 'Movement_Idle', { loop: true }], walk: [E.WALK || 'Movement_Walk_Forward', { loop: true }], run: [E.RUN || 'Movement_Run_Forward', { loop: true }] };
for (const [k, [n, o]] of Object.entries(LIST)) { const r = convert(find(n), { ...o, boneName: ueName }); r.uta = 1; base.clips[k] = r;
  console.log(k.padEnd(6), n.padEnd(26), `${r.n}장 ${r.dur}초`, r.loop ? `보폭 ${r.stride}m · ${r.speed}m/s(원본 ${r.srcSpeed})` : '', `다리 뻗음 ${r.legRatio}`, `닿은 몫 L ${r.duty[0]} R ${r.duty[1]} · 뜸 ${r.flight}`); console.log('       ', r.contact[0]); console.log('       ', r.contact[1]); }
base.note = (base.note || '') + ' + 서 있기·걷기·달리기 = 산 동작 Ultimate Traversal Anims(Unity 상점) — 저장소·GPT 묶음·공개 빌드에 넣지 않는다. AI 학습 금지.';
const out = path.resolve(E.OUT || L('uta/clips_uta.json')); fs.writeFileSync(out, JSON.stringify(base)); console.log(out, fs.statSync(out).size, 'bytes');
