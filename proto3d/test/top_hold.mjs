// 꼭대기 올라서기의 조작권(p3d-0.17.14 — GPT 0.17.13 검토 "정상의 3.5초 잠금은 최종 조작으로 유지하지 않는다 · W를 떼어 요청 → 유효 지지 → 조작권 복귀 시점을 기록").
//   **스크립트 입력(사람 손 아님)** — 명령을 계산에 바로 넣는다(test/top_out.mjs의 runTop). 장면마다 먼저 W를 누른 채 끝까지 가서 사건의 때(첫 손 뗌 · 둘째 손 뗌 · 윗면에 올라섬)를 재고,
//   그 사이사이에서 W를 뗀다: ① 첫 손이 떠나기 전 → 되돌아가 매달림(전과 같음) ② 첫 손과 둘째 손 사이 ③ 둘째 손 바로 뒤 ④ 올라서기 전 ⑤ 일어서는 중.
//   ②③④는 멈춰야 하고(떨어지지 않음 · 요청 뒤 HOLD_MAX초 안), W를 다시 누르면 윗면에 서야 한다. ④에서 멈춘 뒤 옆 이동 키면 그 자리에서 지상 조작으로. OLDACTHOLD = 전처럼 끝까지 간다.
// 사용: MODE=clip [SCNS=wall,lead,press] [WALL=벽.json → SCNS=jwall,over] node test/top_hold.mjs
import { prov, provLine } from './provenance.mjs'; import { runTop } from './top_out.mjs';
const E = process.env, SCNS = (E.SCNS || (E.WALL ? 'jwall,over' : 'wall,lead,press')).split(','), OPT = { topClip: true }, HOLD_MAX = 0.8; let fails = 0, n = 0;
const check = (name, ok, d = '') => { n++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${d}`); if (!ok) fails++; };
console.log(provLine(prov())); console.log('꼭대기 올라서기의 조작권 · 캡처 동작 · 받은 동작 방식(topClip) · 스크립트 입력(사람 손 아님)');
const evT = (R, re) => { const e = R.ev.find(x => re.test(x)); return e ? +(parseFloat(e) - R.t0).toFixed(2) : null; }, mt = (R, re) => R.mtLog.filter(x => re.test(x)).map(x => +(parseFloat(x) - R.t0).toFixed(2));
for (const scn of SCNS) { const base = runTop({ scn, w: 9, opt: OPT }), c = base.ev.filter(x => /올라서며 손을 뗌/.test(x)).map(x => +(parseFloat(x) - base.t0).toFixed(2)), top = evT(base, /윗면에 올라섬/), end = evT(base, /일어섬\(받은 동작\)/);
  console.log(`\n■ ${scn} — W를 누른 채: 첫 손 뗌 ${c[0]}초 · 둘째 손 뗌 ${c[1]}초 · 윗면에 올라섬 ${top}초 · 일어섬 ${end}초 · 끝 ${base.onTop ? '윗면에 섬' : '윗면에 서지 못함'} (${base.actClip})`);
  check(`${scn}: W를 누른 채 윗면에 선다`, base.onTop && c.length === 2 && top !== null); if (!(c.length === 2 && top !== null)) continue;
  // 두 손이 함께 떠나는 동작(낮은 턱의 뛰어오르기 — 공중에서는 멈출 수 없다)은 ②가 없고, ③④는 착지한 자리에서 멈춘다
  const hop = c[1] - c[0] < 0.2, T = [['① 첫 손이 떠나기 전', +(c[0] * 0.6).toFixed(2)], ...(hop ? [] : [['② 한 손이 떠난 뒤', +((c[0] + c[1]) / 2).toFixed(2)]]), ['③ 두 손이 떠난 바로 뒤', +(c[1] + 0.12).toFixed(2)], ['④ 올라서기 전', +((c[1] + top) / 2 + 0.2).toFixed(2)], ['⑤ 일어서는 중', +(top + 0.3).toFixed(2)]];
  for (const [nm, t] of T) { const hold = runTop({ scn, w: t + 4, rel: [t, 99], opt: OPT }), req = mt(hold, /W를 뗌/)[0], sup = mt(hold, /유효 지지가 생김/)[0], got = mt(hold, /멈춤 — 조작권/)[0], supN = (hold.mtLog.find(x => /멈춤 — 조작권/.test(x)) || '').replace(/^.*지지: /, '').replace(/\).*/, '');
    const st = hold.onTop ? '윗면에 섬' : hold.tFall !== undefined ? '떨어짐' : hold.end.on ? `벽(멈춤) 손 ${hold.end.hands} · 골반−모서리 ${hold.end.hip.toFixed(2)}m` : hold.end.ground ? '땅' : '공중';
    console.log(`   ${nm}(W를 ${t}초에 뗌): ${req !== undefined ? `요청 ${req}초 → ${sup !== undefined ? `유효 지지 ${sup}초 → ` : ''}${got !== undefined ? `조작권 ${got}초(요청 뒤 ${(got - req).toFixed(2)}초 · 지지: ${supN})` : '멈추지 않음'}` : hold.mtLog.some(x => /그만둠/.test(x)) ? '되돌아가 매달림' : '요청 기록 없음(일어서는 중 — 끝까지 일어섬)'} · 끝 ${st}`);
    if (nm[0] === '①') check(`${scn} ①: 첫 손이 떠나기 전에 떼면 되돌아가 매달린다(전과 같음)`, hold.mtLog.some(x => /그만둠/.test(x)) && hold.end.on && hold.tFall === undefined, st);
    else if (nm[0] === '⑤') check(`${scn} ⑤: 일어서는 중에 떼면 그대로 일어선다`, hold.onTop, st);
    else { check(`${scn} ${nm[0]}: 떼면 유효 지지에서 멈춘다(${hop ? '뛰어오르는 동작 — 착지한 자리에서' : `요청 뒤 ${HOLD_MAX}초 안`} · 떨어지지 않음)`, got !== undefined && (hop ? got <= top + 0.3 : got - req <= HOLD_MAX) && hold.end.on && hold.tFall === undefined && !hold.onTop, st);
      const again = runTop({ scn, w: t + 7, rel: [t, t + 1.5], opt: OPT }); check(`${scn} ${nm[0]}: 멈춘 뒤 W를 다시 누르면 윗면에 선다`, again.onTop && again.mtLog.some(x => /다시 올라감/.test(x)), again.onTop ? `W를 누른 지 ${again.tOut?.toFixed(2) ?? '-'}초` : '서지 못함');
      if (nm[0] === '④') { const side = runTop({ scn, w: t + 4, keys: [[0, { cy: 1 }], [t, {}], [t + 1.2, { cx: 1 }], [t + 1.4, {}]], opt: OPT }), walk = side.mtLog.some(x => /윗면에서 조작으로 넘김/.test(x)); check(`${scn} ④: 두 발이 윗면에 멈춘 뒤 옆 이동 키 → 그 자리에서 지상 조작`, side.onTop && walk, side.onTop ? (walk ? '넘김' : '끝까지 가서 섬') : '윗면에 서지 못함'); }
      if (nm[0] === (hop ? '③' : '②')) { globalThis.OLDACTHOLD = 1; const old = runTop({ scn, w: t + 6, rel: [t, 99], opt: OPT }); globalThis.OLDACTHOLD = 0; check(`${scn} ${nm[0]}: OLDACTHOLD = 전처럼 끝까지(스위치가 실제로 들어가는가)`, old.onTop && !old.mtLog.some(x => /멈춤/.test(x)), old.onTop ? '윗면에 섬' : '서지 못함'); } } } }
console.log(`\n${n - fails}/${n} 통과`); process.exit(fails ? 1 : 0);
