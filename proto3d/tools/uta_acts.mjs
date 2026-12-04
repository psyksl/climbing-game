// 게임의 동작 재생(clipact.js — S.acts)이 쓸 자료에 산 동작(UTA)을 더한다(2026-12-04, 사용자 "1번부터 적용할 수 있는거 다 적용해").
// 지금의 받은 동작 자료(assets_local/gallery.json — Mixamo)에 UTA를 옮긴 값(assets_local/uta/gallery_uta.json)의 동작을 이름 그대로 'UTA ' 를 앞에 붙여 더한다(Mixamo와 같은 이름이 있다 — Idle 등).
// **출력은 저장소 밖**(assets_local/uta/acts_merged.json) — 이 자료가 든 빌드는 사용자에게만 준다(Unity EULA · AI 학습 금지).
// 사용: node tools/uta_acts.mjs [ONLY=정규식(UTA에서 더할 것 — 기본 전부)] [OUT=…]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), E = process.env, L = f => path.join(HERE, '../assets_local', f);
const A = JSON.parse(fs.readFileSync(L('gallery.json'), 'utf8')), U = JSON.parse(fs.readFileSync(L('uta/gallery_uta.json'), 'utf8')), only = E.ONLY ? new RegExp(E.ONLY) : null;
if (JSON.stringify(A.bones) !== JSON.stringify(U.bones)) throw new Error('뼈 목록이 다르다');
let n = 0; for (const [k, c] of Object.entries(U.clips)) { if (only && !only.test(k)) continue; const nm = 'UTA ' + k; if (A.clips[nm]) throw new Error('이름이 겹침: ' + nm); A.clips[nm] = { ...c, uta: 1 }; n++; }
A.note = (A.note || '') + ' + 산 동작 Ultimate Traversal Anims(Unity 상점) ' + n + '개 — 저장소·GPT 묶음·공개 빌드에 넣지 않는다. AI 학습 금지.';
const out = path.resolve(E.OUT || L('uta/acts_merged.json')); fs.writeFileSync(out, JSON.stringify(A)); console.log(out, Object.keys(A.clips).length, '개(UTA', n + ')', fs.statSync(out).size, 'bytes');
