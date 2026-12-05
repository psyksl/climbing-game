// 카드 7 "바닥에서 꼭대기까지"를 **실제 키·마우스 이벤트**로 끝까지(p3d-0.17.16 — GPT 0.17.15 검토 ① "카드 7의 일반 키·마우스 완주").
//   **스크립트가 넣는 실제 입력이며 사람 손이 아니다.** 한 파일 훈련 빌드를 카드 7로 열고(drill=climb-top — 드릴 설정 그대로), 첫발 코스를 바닥부터 오른다.
//   손 = 좌·우 클릭(손 조작 2: 누르고 바로 뗌) · 발 = Shift + 클릭 · 몸 = W. 사람이 하듯이 손을 보내기 전에 미리보기가 "안 닿음"이면 W를 눌러 몸을 올리고(최대 1.2초) 보낸다.
//   손을 보낼 때마다 적는 것: 겨눈 점(화면에 누른 자리의 세계 좌표) · 쉬운 조작이 맞춘 자리(aimGrip)와 그 상자 · 보이는 미리보기 문구 · 미리보기 판정(probe) · 실제 손 목표(grip)와 손목 자리 · 첫 거부 까닭.
//   마지막: 꼭대기 모서리를 두 손 → W를 누르다 첫 손이 떠난 뒤 떼어 멈추는지(카드 1과 같은 시험) → 다시 W로 올라섬.
// 사용: BUILD=한파일빌드.html [Q='&hip=0'(주소에 덧붙임 — 같은 빌드에서 옵션 켬·끔을 번갈아 잴 때)] [ROUTE=old(0.17.16의 엇갈린 발 순서)] [SEEDOFF=0.08(겨누는 자리를 흔드는 크기 m — 0이면 정확히)] [SEED=1] [HOLDW=0(W를 떼고 누름)] [OUT=결과.json] [SAVEREC=폴더(정상까지 못 가면 입력 기록 저장)] node test/card7_browser.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url), { chromium } = require('playwright'), THREE = await import('three');
const { makeGymData } = await import(pathToFileURL(path.join(HERE, '../src/world.js')).href);
const E = process.env, build = path.resolve(E.BUILD), NOISE = +(E.SEEDOFF || 0); let seed = +(E.SEED || 1); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const W3 = makeGymData(JSON.parse(fs.readFileSync(path.join(HERE, '../docs/벽_설계_p3d-0.17.1_GPT_수직수정.json'), 'utf8'))), box = nm => { const b = W3.boxes.find(x => x.name === nm); if (!b) throw new Error('상자 없음 ' + nm); return b; };
// 앞 모서리의 점(t = 왼쪽 끝 0 ~ 오른쪽 끝 1). 이 벽은 앞면이 +z
const front = (nm, t = 0.5, dy = 0) => { const b = box(nm); return [b.min.x + (b.max.x - b.min.x) * t + NOISE * rnd(), b.max.y + dy + NOISE * 0.5 * rnd(), b.max.z]; };
let fails = 0; const log = [], say = s => { log.push(s); console.log(s); }, check = (name, ok, d = '') => { say(`${ok ? 'PASS' : 'FAIL'}  ${name} ${d}`); if (!ok) fails++; };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 1280, height: 760 } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto('file://' + build + '?noshadow&drill=climb-top' + (E.Q || '')); await pg.waitForTimeout(2000);
const P = (f, a) => pg.evaluate(f, a), tick = () => P(() => __p3.tick());
for (let k = 0; k < 60; k++) { await pg.waitForTimeout(500); const s = await P(() => __p3.scene()); if (s && s.ready) break; }
const st = () => P(() => { const L = __p3.climb(); return { on: L.on, h: L.hands.map(h => ({ st: h.st, box: h.box || '', why: h.why || '', grip: h.grip, w: h.w })), f: L.feet.map(f => ({ st: f.st, box: f.box || '', why: f.why || '' })), y: __p3.body().pos[1], pos: __p3.body().pos, yaw: L.yaw, t: __p3.tick(), gnd: __p3.body().onGround }; });
const untilTicks = async k => { const t0 = await tick(); for (let i = 0; i < 600; i++) { await pg.waitForTimeout(40); if (await tick() - t0 >= k) return; } };
const lastReject = (limb, i, k0) => P(([limb, i, k0]) => { const L = __p3.climbLog().filter(e => e.k >= k0 && e.limb === limb && e.i === i && /reject|deny|slip|cancel/.test(e.type)); return L.length ? `${L[0].type} ${L[0].why || ''}` : ''; }, [limb, i, k0]);
const r3 = a => (a ? a.map(v => +v.toFixed(3)) : null);
say(`빌드 ${path.basename(build)} · ${await P(() => __p3.VERSION)} · 카드 7 · 겨눔 흔들기 ${NOISE * 100}cm · 씨앗 ${E.SEED || 1}`);
const steps = [];
// 겨누기: 카메라가 멈출 때까지 기다리고 화면 좌표를 다시 잰다(0.17.14 — 움직이는 카메라로 잰 좌표는 9~34cm 빗나갔다)
async function aimAt(p) { let s = null; for (let k = 0; k < 8; k++) { const s1 = await P(p => __p3.screenOf(p), p); await pg.waitForTimeout(120); const s2 = await P(p => __p3.screenOf(p), p); s = s2; if (Math.hypot(s1.x - s2.x, s1.y - s2.y) < 1.5) break; }
  await pg.mouse.move(s.x - 16, s.y + 10); await pg.mouse.move(s.x, s.y, { steps: 5 }); await pg.waitForTimeout(260); return s; }
async function hand(i, nm, t = 0.5, dy = 0) { const p = front(nm, t, dy);
  // 사람이 하듯: 미리보기가 안 닿음이면 W로 몸을 올린다(최대 1.2초)
  let pr = await P(([i, p]) => __p3.probe('hand', i, p), [i, p]), wT = 0;
  // 몸을 올려도 놓은 뒤 가라앉으면(한 발로 선 때) 다시 모자란다 → 사람이 하듯 W를 누른 채 겨누고 누른다(HOLDW=0이면 0.17.15까지처럼 떼고 누름)
  let wDown = false;
  if (!pr.ok && pr.short !== undefined) { await pg.keyboard.down('KeyW'); wDown = true; const t0 = await tick(); for (let k = 0; k < 40; k++) { await pg.waitForTimeout(60); pr = await P(([i, p]) => __p3.probe('hand', i, p), [i, p]); if (pr.ok || (await tick()) - t0 > 144) break; } wT = +(((await tick()) - t0) / 120).toFixed(2); if (E.HOLDW === '0') { await pg.keyboard.up('KeyW'); wDown = false; await untilTicks(24); pr = await P(([i, p]) => __p3.probe('hand', i, p), [i, p]); } }
  // 사람이 하듯: 맞춰진 자리(화면의 조준 표시)가 겨눈 홀드가 아니면 다시 겨눈다(0.17.23 — W를 누른 채 겨누면 화면이 움직여 커서가 10cm쯤 위로 가고, 위 홀드의 밑면에 닿아 그 홀드의 옆 모서리로 맞춰졌다: 첫발 6 → 첫발 7). REAIM=0 = 전처럼 한 번만
  await aimAt(p); let reaim = 0; { const b = box(nm), on = g => g && g[0] > b.min.x - 0.03 && g[0] < b.max.x + 0.03 && g[1] > b.min.y - 0.03 && g[1] < b.max.y + 0.03; for (; reaim < (E.REAIM === undefined ? 3 : +E.REAIM) && !on(await P(() => __p3.aimGrip())); reaim++) await aimAt(p); }
  const x0s = await st(), ag = await P(() => __p3.aimGrip()), tip = (await P(() => __p3.tagsText())).filter(x => /왼손|오른손/.test(x)).join(' ').replace(/\s+/g, ' ').slice(0, 80), k0 = await tick();
  await pg.mouse.down({ button: i ? 'right' : 'left' }); await pg.waitForTimeout(70); await pg.mouse.up({ button: i ? 'right' : 'left' });
  let r = null, goal = null; for (let k = 0; k < 140; k++) { await pg.waitForTimeout(50); const x = await st(), h = x.h[i]; if (h.st === 'reach' && !goal) goal = h.grip; if (h.st === 'hold' && h.box === nm) { r = '잡음'; break; } if (x.t - k0 > 60 && h.st !== 'reach' && !(h.st === 'hold' && h.box !== nm && x.t - k0 < 120)) { r = `못 잡음(${h.why || '-'})`; break; } if (x.t - k0 > 480) { r = `못 잡음(시간 · ${h.st})`; break; } }
  if (wDown) await pg.keyboard.up('KeyW');
  await untilTicks(24); const x = await st();
  // 잡았다가 곧 풀린 것(잡기 보정이 새 잡기를 취소 등)은 잡음으로 세지 않는다(0.17.16: 꼭대기의 둘째 손이 그랬다)
  if (r === '잡음' && !(x.h[i].st === 'hold' && x.h[i].box === nm)) r = '잡았다가 풀림';
  steps.push({ step: `${i ? '오른손' : '왼손'} → ${nm}`, res: r, wT, aim: r3(p), aimGrip: r3(ag), probe: { ok: pr.ok, why: pr.why || '', short: pr.short }, tip, goal: r3(goal), wrist: r3(x.h[i].w), rej: await lastReject('hand', i, k0), hands: x.h.map(h => h.box || h.st), feet: x.f.map(f => f.box || f.st), y: +x.y.toFixed(2), at: +(x.t / 120).toFixed(2), pos0: r3(x0s.pos), yaw0: +x0s.yaw.toFixed(3), grips0: x0s.h.map(h => r3(h.grip)), reaim });
  return r === '잡음'; }
async function foot(i, nm) { const p = front(nm, 0.5, -0.012);
  // 사람이 하듯: 미리보기가 "다리가 그렇게는 올라가지 않음"이면 W로 몸을 올리고(최대 1.2초) 디딘다
  let pr = await P(([i, p]) => __p3.probe('foot', i, p), [i, p]), wT = 0;
  if (!pr.ok && /올라가지/.test(pr.why || '')) { await pg.keyboard.down('KeyW'); const t0 = await tick(); for (let k = 0; k < 40; k++) { await pg.waitForTimeout(60); pr = await P(([i, p]) => __p3.probe('foot', i, p), [i, p]); if (pr.ok || (await tick()) - t0 > 144) break; } await pg.keyboard.up('KeyW'); wT = +(((await tick()) - t0) / 120).toFixed(2); await untilTicks(24); pr = await P(([i, p]) => __p3.probe('foot', i, p), [i, p]); }
  await pg.keyboard.down('ShiftLeft'); await aimAt(p); const k0 = await tick();
  await pg.mouse.down({ button: i ? 'right' : 'left' }); await pg.waitForTimeout(70); await pg.mouse.up({ button: i ? 'right' : 'left' }); await pg.waitForTimeout(60); await pg.keyboard.up('ShiftLeft');
  let r = null; for (let k = 0; k < 110; k++) { await pg.waitForTimeout(50); const x = await st(), f = x.f[i]; if (f.st === 'plant' && f.box === nm) { r = '디딤'; break; } if (x.t - k0 > 40 && f.st !== 'move') { r = `못 디딤(${f.why || '-'})`; break; } if (x.t - k0 > 360) { r = '못 디딤(시간)'; break; } }
  await untilTicks(24); const x = await st(); steps.push({ step: `${i ? '오른발' : '왼발'} → ${nm}`, res: r, wT, fprobe: pr.ok ? '닿음' : pr.why || '', rej: await lastReject('foot', i, k0), hands: x.h.map(h => h.box || h.st), feet: x.f.map(f => f.box || f.st), y: +x.y.toFixed(2), at: +(x.t / 120).toFixed(2) }); return r === '디딤'; }
// 첫발 코스(봇의 정확 조준 길과 같은 차례 — test/gym_bot.mjs TRACE=1, 씨앗 1). 같은 홀드를 두 손이 잡는 곳은 왼쪽 0.25 · 오른쪽 0.75
const L = box('입문 벽'), x0 = (box('첫발 시작').min.x + box('첫발 시작').max.x) / 2;
// 발의 차례(p3d-0.17.19에서 고침): 0.17.16의 순서는 **발이 좌우로 엇갈려 있었다**(왼발 = 0을 오른쪽 발판 발6·8·10·12에, 오른발 = 1을 왼쪽 발판 발5·7에 — 발의 거부 대부분과 꼭대기에서 한 발로 선 자세가 여기서 나왔다).
//   지금: 왼발은 왼쪽(홀수) · 오른발은 오른쪽(짝수) 발판, 꼭대기 모서리로 가기 전에 두 발을 발11·발12에. ROUTE=old = 0.17.16의 순서 그대로(앞 판의 수와 견줄 때)
const ROUTE_OLD = [['h', 1, '첫발 시작', 0.75], ['h', 0, '첫발 시작', 0.25], ['h', 0, '첫발 2', 0.25], ['h', 1, '첫발 2', 0.75], ['h', 0, '첫발 3'], ['h', 1, '첫발 4'], ['f', 0, '첫발 발6'], ['h', 0, '첫발 5'], ['f', 1, '첫발 발5'], ['f', 1, '첫발 발7'], ['h', 1, '첫발 6'], ['f', 0, '첫발 발8'], ['h', 0, '첫발 7'], ['f', 0, '첫발 발10'], ['f', 0, '첫발 발12'], ['h', 1, '첫발 완등', 0.75], ['h', 0, '첫발 완등', 0.25]];
const ROUTE_NEW = [['h', 1, '첫발 시작', 0.75], ['h', 0, '첫발 시작', 0.25], ['h', 0, '첫발 2', 0.25], ['h', 1, '첫발 2', 0.75], ['h', 0, '첫발 3'], ['h', 1, '첫발 4'], ['f', 1, '첫발 발6'], ['f', 0, '첫발 발5'], ['h', 0, '첫발 5'], ['f', 0, '첫발 발7'], ['h', 1, '첫발 6'], ['f', 1, '첫발 발8'], ['h', 0, '첫발 7'], ['f', 0, '첫발 발9'], ['f', 1, '첫발 발10'], ['h', 1, '첫발 완등', 0.75], ['h', 0, '첫발 완등', 0.25], ['f', 0, '첫발 발11'], ['f', 1, '첫발 발12']];
const ROUTE = E.ROUTE === 'old' ? ROUTE_OLD : ROUTE_NEW;
let stop = '';
for (const [k, i, nm, t] of ROUTE) { let ok = k === 'h' ? await hand(i, nm, t ?? 0.5) : await foot(i, nm); if (!ok && k === 'f') { await pg.waitForTimeout(300); ok = await foot(i, nm); steps[steps.length - 1].step += ' (다시)'; } const x = await st(); if (!x.on && x.gnd && x.y < 0.3 && steps.length > 3) { stop = `${steps[steps.length - 1].step} 뒤 바닥으로 떨어짐`; break; } if (!ok && k === 'h') { await pg.waitForTimeout(300); const again = await hand(i, nm, t ?? 0.5); steps[steps.length - 1].step += ' (다시)'; if (!again) { stop = `${nm}을(를) 두 번 못 잡음`; break; } } }
// 꼭대기 모서리: 오른손 → 왼손(입문 벽 윗모서리, 몸 가운데 ±0.2m)
let lipOk = false;
if (!stop) { const tr = (L.max.x - L.min.x), tR = (x0 + 0.2 - L.min.x) / tr, tL = (x0 - 0.2 - L.min.x) / tr; const a = await hand(1, '입문 벽', tR); const c = a ? await hand(0, '입문 벽', tL) : false; lipOk = a && c; if (!lipOk) stop = '꼭대기 모서리를 두 손으로 못 잡음'; }
check('코스 마지막 홀드까지(실제 키·마우스)', !stop || /꼭대기/.test(stop), stop || '');
check('꼭대기 모서리를 두 손으로 잡음', lipOk, stop);
// 정상: W를 누르다 첫 손이 떠난 뒤(동작 시각 1.6초) 떼면 멈추고, 다시 W로 올라선다(카드 1과 같은 시험 — 시각은 실제 시간이 아니라 동작의 시각)
let held = null, top = null;
const hudSeen = new Set();
if (lipOk) { await pg.keyboard.down('KeyW'); for (let k = 0; k < 220; k++) { await pg.waitForTimeout(60); const a = await P(() => __p3.actInfo()); hudSeen.add((await P(() => document.getElementById('hud').innerText)).split('\n').slice(1).join(' / ').slice(0, 160)); if (a && a.commit && a.t - a.from > 1.6) break; } await pg.keyboard.up('KeyW');
  await pg.waitForTimeout(1500); held = await P(() => { const a = __p3.actInfo(); return a ? { held: !!a.held, walk: !!a.walk, sup: a.sup || '', t: +(a.t - a.from).toFixed(2) } : null; });
  await pg.keyboard.down('KeyW'); for (let k = 0; k < 300; k++) { await pg.waitForTimeout(100); const x = await st(); if (!x.on && x.gnd && x.y > L.max.y - 0.12) { top = x; break; } } await pg.keyboard.up('KeyW'); }
check('정상: 첫 손이 떠난 뒤 W를 떼면 멈춤', !!(held && held.held), JSON.stringify(held));
if (lipOk && !held) say(`  꼭대기에서 W를 누르는 동안 화면 왼쪽 위: ${[...hudSeen].join(' ‖ ') || '-'} · 마지막 몸 ${JSON.stringify(await st())}`);
check('다시 W로 윗면에 섬', !!top, top ? `몸 높이 ${top.y.toFixed(2)}m` : '');
for (const s of steps) say(`  ${String(s.at).padStart(6)}초 ${s.step}: ${s.res}${s.wT ? ` · 먼저 W ${s.wT}초` : ''}${s.reaim ? ` · 다시 겨눔 ${s.reaim}번` : ''}${s.rej ? ` · 첫 거부 "${s.rej}"` : ''}${s.aim ? ` · 겨눈 ${s.aim} · 맞춘 ${s.aimGrip} · 미리보기 ${s.probe.ok ? '닿음' : s.probe.why}${s.tip ? ` "${s.tip}"` : ''} · 손 목표 ${s.goal} · 손목 ${s.wrist}` : ''} · 손 ${s.hands.join('/')} · 발 ${s.feet.join('/')} · 몸 ${s.y}m`);
check('페이지 오류 없음', !errs.length, errs.join(' / '));
// EVDUMP=1 — 거부·보호·놓침·막힘 기록을 모두(걸린 팔·까닭까지 — p3d-0.17.19 뒤: 어느 팔이 왜 걸려 뻗기를 그만뒀는지)
if (E.EVDUMP) for (const l of await P(() => __p3.climbLog().filter(e => /reject|deny|guard|slip|blk|cancel|plan/.test(e.type)).map(e => `${e.t.toFixed(2)} ${e.type}${e.limb ? '/' + e.limb + (e.i ?? '') : ''} ${e.name || ''} ${e.why || ''}${e.jamWhy !== undefined ? ` · 검사: ${e.act} · ${e.lose ? '오른' : '왼'}팔 ${e.when} ${(+e.at).toFixed(2)}초 "${e.jamWhy}" 모자람 ${(+e.far).toFixed(3)}` : ''}${e.other !== undefined ? ' · 걸린 팔 ' + e.other + ' ' + (e.jam ?? '') + ' ' + (typeof e.why === 'string' ? '' : JSON.stringify(e.why)) : ''}${e.blk ? ' ' + JSON.stringify(e.blk).slice(0, 160) : ''}`))) say('    ev ' + l.slice(0, 300));
// SAVEREC=폴더 — 정상까지 못 가면 게임의 입력 기록(Enter = 기록 저장)을 그 폴더에 card7_씨앗.json으로(같은 빌드의 브라우저에서 play_replay로 다시 틀어 걸음마다 볼 때 — p3d-0.17.31 뒤 #155). SAVEREC_ALL=1 = 통과한 판도
if (E.SAVEREC && (!top || E.SAVEREC_ALL)) { try { const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 15000 }), pg.keyboard.press('Enter')]); const f = path.join(path.resolve(E.SAVEREC), `card7_${E.SEED || 1}.json`); await dl.saveAs(f); say(`  입력 기록: ${f}`); } catch (e) { say(`  입력 기록을 못 받음: ${e.message}`); } }
if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify({ build: path.basename(build), noise: NOISE, seed: E.SEED || 1, stop, lipOk, held, top: !!top, steps, log }, null, 1));
await b.close(); say(`실패 ${fails}`); process.exit(fails ? 1 : 0);
