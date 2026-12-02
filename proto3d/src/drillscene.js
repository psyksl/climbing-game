// 카드별 시험 장면(p3d-0.17.13 — 사용자 지시 2026-12-02: "T를 누르면 늘 첫 블록 앞에 선다 → 카드별로 시작 위치를 다르게 · T를 누르면 테스트할 구간으로 이동하고,
//   턱을 잡고 있어야 하면 잡은 상태에서, 어떻게 동작해야 하는지 표시 · 벽이랑 턱에 표시해도 좋다").
//   장면의 자료는 tools/training_build.mjs가 벽 자료로 숫자로 정해 P3D_DRILL.modes[].scene에 넣는다: setup(준비 동작) · cam · marks(벽·턱 표시) · ready · steps · see.
//   준비는 **실제 계산 걸음으로** 한다(손·발 명령을 보내고 잡힐 때까지 걸음을 돌린다 — 판정은 게임 그대로, 몸을 순간 이동시키지 않는다. 디딜 발판은 '시험 발판'을 잠깐 두었다 치운다).
//   준비하는 동안 사용자 입력은 받지 않는다. 표시(테두리·글)와 안내는 읽기만 한다(그리기는 상태를 바꾸지 않는다).
// p3d-0.17.15 화면(GPT 0.17.13 검토의 "카드 화면 시안" — GPT_검토_p3d-0.17.13.md): 오른쪽 위 = "다음 동작" 한 줄 + 키 + "전체 순서" 펼침 · 벽에는 **지금 목표에만** 노란 테두리와 단계 숫자
//   (펼치면 모두 — 끝낸 것은 초록, 남은 것은 흐리게) · 화면 아래 = T·Esc·Enter·V 한 줄(키는 실제 배정에서) · 준비 중/실패 한 줄(상세 사유는 저장 기록 — record()) · 색은 GPT 시작값.
//   진행 ✓는 그 잡기·디딤·완료 조건이 실제로 채워질 때만. "볼 것"에는 ✓를 붙이지 않는다. 조작 안내 띠(#help)는 오른쪽 위 안내와 겹치지 않게 화면 아래로(개발 쪽 임시 배치 — GPT 확인 대기).
import * as THREE from 'three';

const STEPS_PER_FRAME = 48, WAIT_MAX = 3.5, TRIES = 3, AFTER_READY_T = 10;
const C = { bg: '#1C241F', fg: '#F2F4ED', goal: '#F6CC67', done: '#85D7A1', dim: '#9aa59c', dark: '#111611' };
const CIRC = n => (n >= 1 && n <= 20 ? String.fromCharCode(0x2460 + n - 1) : '');
const LIMB = (limb, i) => (limb === 'hand' ? (i ? '오른손' : '왼손') : i ? '오른발' : '왼발');

export function makeDrillScene(api, def, title) {
  const { sim, scene: S3, reset, push, step, tmpBox, setCam, screenOf, keyOf, helpFolded } = api;
  let job = null, ready = false, fail = '', failDetail = [], done = [], open = false, readyT = -1, after = [], seen = new Set();
  const steps = def.steps || [];
  // 표시: 상자 테두리(앞에 그려 가려지지 않게 — 노랑 위에 어두운 외곽선을 덧댄다) + 번호·글 꼬리표
  const group = new THREE.Group(); group.visible = false; S3.add(group);
  const marks = (def.marks || []).map(m => { const mn = new THREE.Vector3(...m.min), mx = new THREE.Vector3(...m.max), c = mn.clone().add(mx).multiplyScalar(0.5), sz = mx.clone().sub(mn);
    const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(sz.x, sz.y, sz.z)), mat = new THREE.LineBasicMaterial({ color: C.goal, depthTest: false, transparent: true, opacity: 0.95 });
    const ln = new THREE.LineSegments(geo, mat); ln.position.copy(c); ln.renderOrder = 999; group.add(ln);
    const out = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(sz.x + 0.014, sz.y + 0.014, sz.z + 0.014)), new THREE.LineBasicMaterial({ color: C.dark, depthTest: false, transparent: true, opacity: 0.8 }));
    out.position.copy(c); out.renderOrder = 998; group.add(out);
    const tag = document.createElement('div'); tag.className = 'scnmark'; tag.innerHTML = `${m.n ? `<span class=n>${m.n}</span>` : ''}${m.text}`; tag.style.display = 'none'; document.body.appendChild(tag);
    return { m, ln, out, anchor: new THREE.Vector3(c.x, mx.y, mx.z), tag }; });
  const panel = document.createElement('div'); panel.id = 'scnpanel'; panel.style.display = 'none'; document.body.appendChild(panel);
  const keysBar = document.createElement('div'); keysBar.id = 'drillkeys'; keysBar.style.display = 'none'; document.body.appendChild(keysBar);
  // "전체 순서" 펼침 단추 — 화면(canvas)이 아닌 요소라 게임의 마우스 입력(손)으로 가지 않는다
  panel.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('.more')) { e.preventDefault(); e.stopPropagation(); open = !open; } });
  const st = document.createElement('style'); st.textContent = `
#scnpanel{position:fixed;right:16px;top:16px;width:330px;max-width:calc(100vw - 32px);box-sizing:border-box;background:${C.bg}eb;color:${C.fg};font:13px/1.5 system-ui,'Noto Sans KR',sans-serif;padding:9px 12px 10px;border-radius:8px;border:1px solid ${C.goal}88;z-index:40;pointer-events:auto;overflow-y:auto;overscroll-behavior:contain}
#scnpanel .lab{font-size:11.5px;color:${C.dim};letter-spacing:.02em}#scnpanel .now{font-size:16px;font-weight:800;color:${C.goal};margin:1px 0 2px}#scnpanel .key{font-size:12.5px;color:${C.fg}}
#scnpanel .key .k,#drillkeys .k{display:inline-block;padding:0 6px;margin:0 2px;border-radius:4px;background:${C.fg};color:${C.bg};font-weight:800;font-size:11.5px}
#scnpanel .opt{display:inline-block;margin-left:6px;padding:0 6px;border-radius:4px;border:1px solid ${C.goal};color:${C.goal};font-size:11px;font-weight:700}
#scnpanel .more{pointer-events:auto;cursor:pointer;margin-top:7px;display:inline-block;font-size:12px;color:${C.fg};border:1px solid ${C.dim};border-radius:5px;padding:1px 8px;background:transparent}
#scnpanel ol{margin:6px 0 0;padding-left:20px}#scnpanel li{margin:3px 0;color:${C.dim}}#scnpanel li.ok{color:${C.done}}#scnpanel li.ok::marker{content:'✓ '}#scnpanel li.cur{color:${C.fg};font-weight:700}
#scnpanel ul{margin:6px 0 0;padding-left:18px;color:${C.fg};font-size:12px}#scnpanel .rdy{margin-top:6px;font-size:12px;color:${C.done}}#scnpanel .busy{font-size:15px;font-weight:700;color:${C.goal}}
#scnpanel .bad{font-size:14px;font-weight:700;color:#ffb4a6}#scnpanel .fin{font-size:15px;font-weight:800;color:${C.done}}
#drillkeys{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;gap:3px 16px;max-width:calc(100vw - 32px);box-sizing:border-box;background:${C.bg}e0;color:${C.fg};font:12.5px/1.6 system-ui,'Noto Sans KR',sans-serif;padding:4px 12px;border-radius:7px;z-index:35;pointer-events:none}
.scnmark{position:fixed;pointer-events:none;background:${C.bg}e6;color:${C.fg};font:12px/1.4 system-ui,'Noto Sans KR',sans-serif;padding:2px 7px 2px 3px;border-radius:11px;border:2px solid ${C.goal};box-shadow:0 0 0 1px ${C.dark};white-space:nowrap;transform:translate(-50%,-130%);z-index:30}
.scnmark .n{display:inline-block;min-width:17px;height:17px;border-radius:9px;background:${C.goal};color:${C.bg};font-weight:800;text-align:center;line-height:17px;margin-right:5px}
.scnmark.ok{border-color:${C.done}}.scnmark.ok .n{background:${C.done}}.scnmark.later{opacity:.55;border-color:${C.dim}}.scnmark.later .n{background:${C.dim}}
body.drill #help{top:auto;right:auto;left:50%;transform:translateX(-50%);max-width:calc(100vw - 32px);box-sizing:border-box;background:${C.bg}cc}
body.drill #hud:not(.dev){width:auto;max-width:min(360px,calc(100vw - 32px));background:${C.bg}e0;color:${C.fg}}body.drill #hud .dtitle{font-size:15px;font-weight:800}body.drill #hud .ok{color:${C.done};font-weight:700}body.drill #hud .ver{font-size:11px;opacity:.7}
@media (max-width:690px){#scnpanel{top:84px}}`;
  document.head.appendChild(st); document.body.classList.add('drill');
  const holdOn = (i, name) => { const h = sim.climb.hands[i]; return h.st === 'hold' && h.edge && h.edge.box && h.edge.box.name === name; };
  const footOn = (i, name) => { const f = sim.climb.feet[i]; return f.st === 'plant' && f.box && f.box.name === name; };
  const condOk = c => { if (!c) return false; const K = sim.climb, b = sim.body;
    if (c.top !== undefined) return !K.on && b.onGround && b.pos.y > c.top - 0.12;
    // 올라서다 W를 떼어 멈춘 상태(p3d-0.17.14)
    if (c.held) return !!(K.act && K.act.held);
    if (c.palm !== undefined) return K.hands.some(h => h.st === 'hold' && (h.palmS || 0) >= c.palm);
    if (c.feet) return c.feet.every(n => K.feet.some(f => f.st === 'plant' && f.box && f.box.name === n));
    if (c.hand) return holdOn(c.hand[0], c.hand[1]);
    if (c.hands) return c.hands.every((n, i) => holdOn(i, n));
    if (c.anyHand) return [0, 1].some(i => holdOn(i, c.anyHand));
    // 파워 점프(p3d-0.17.17): 마지막 뜀이 지상/벽에서 짧게(tap) 또는 게이지 min 넘게였나
    if (c.pj) { const L = sim.pjLast; return !!L && L.ctx === c.pj[0] && (c.pj[1] === 'tap' ? L.tap : !L.tap && L.k >= (c.pj[2] ?? 0)); }
    if (c.anyFoot) return K.feet.some(f => f.st === 'plant' && f.box && f.box.kind !== 'floor' && f.box.kind !== 'wall');
    return false; };
  function start() { job = { k: 0, t: 0, tries: 0, sent: false }; ready = false; fail = ''; failDetail = []; done = steps.map(() => false); readyT = -1; after = []; seen = new Set(); group.visible = false; tmpBox(null); }
  // 준비에 실패한 손·발의 상세 사유(저장 기록에 남긴다): 그 손·발의 마지막 거부·풀림 기록
  const lastWhy = (limb, i) => { const L = sim.climb.log; for (let k = L.length - 1; k >= 0; k--) { const e = L[k]; if (e.limb === limb && e.i === i && /reject|slip|cancel|lift/.test(e.type)) return `${e.type} ${e.why || ''}`.trim(); } return ''; };
  const failText = (a, box) => { const nm = box || ''; const where = /벽|대$/.test(nm) ? `‘${nm}’ 모서리를` : a.do === 'hand' ? `‘${nm}’ 홀드를` : `‘${nm}’ 발판을`; return `${LIMB(a.do, a.i)}이 ${where} ${a.do === 'hand' ? '잡지' : '디디지'} 못했어요`; };
  // 한 화면 프레임에 몇 걸음씩: 동작 하나를 끝내면 다음으로(손·발은 잡힐(디딜) 때까지 기다리고, 안 되면 다시 보내고, 세 번 안 되면 그 까닭을 적고 계속)
  function tick() { if (!job) return; const L = def.setup; let n = STEPS_PER_FRAME;
    while (n > 0 && job) { const a = L[job.k]; if (!a) { finish(); break; }
      if (a.do === 'reset') { reset({ pos: a.pos, yaw: a.yaw }); setCam(def.cam); next(); continue; }
      if (a.do === 'release') { push({ type: 'release', limb: a.limb, i: a.i }); next(); continue; }
      if (a.do === 'plat') { tmpBox(a.min ? { min: a.min, max: a.max } : null); next(); continue; }
      if (a.do === 'expect') { const bad = (a.hands || []).map((s, i) => (sim.climb.hands[i].st === s ? '' : `${LIMB('hand', i)}이 ${s === 'hold' ? '잡고 있지 않아요' : s}`)).filter(Boolean); if (bad.length && !fail) fail = bad[0]; if (bad.length) failDetail.push(`expect: ${bad.join(' · ')}`); next(); continue; }
      if ((a.do === 'hand' || a.do === 'foot') && !job.sent) { push({ type: a.do, i: a.i, p: a.p }); job.sent = true; job.t = 0; }
      step(a.do === 'w' ? { cy: 1 } : {}); job.t += 1 / 120; n--;
      if (a.do === 'idle' || a.do === 'w') { if (job.t >= a.s - 1e-9) next(); continue; }
      const ok = a.do === 'hand' ? holdOn(a.i, a.box) : footOn(a.i, a.box);
      if (ok && job.t > 0.2) { next(); continue; }
      if (job.t > WAIT_MAX) { if (++job.tries < TRIES) { job.sent = false; continue; } if (!fail) fail = failText(a, a.box); failDetail.push(`${a.do} ${a.i} → ${a.box}: ${lastWhy(a.do, a.i) || '까닭 기록 없음'}`); next(); } } }
  function next() { job.k++; job.t = 0; job.tries = 0; job.sent = false; }
  function finish() { job = null; ready = true; tmpBox(null); setCam(def.cam); group.visible = true; readyT = (sim.climb.tick || 0) / 120; }
  const keyCap = id => `<span class=k>${keyOf(id)}</span>`;
  // 안내 글의 {키 id}는 실제 배정의 키캡으로 바꾼다(글자를 고정해 적지 않는다 — 키를 바꿔도 맞게)
  const fillKeys = t => String(t || '').replace(/\{(\w+)\}/g, (_, id) => keyCap(id));
  // 그리기(읽기만): 다음 동작 · 전체 순서 · 표시의 꼬리표 · 아래 키 줄
  function draw() { const busy = !!job; panel.style.display = 'block'; keysBar.style.display = 'flex';
    if (ready) steps.forEach((s, i) => { if (!done[i] && condOk(s.cond)) done[i] = true; });
    // 준비 직후 AFTER_READY_T초 안의 기록을 따로 모은다(GPT: 카드 5의 왼손 보정 반복을 준비 완료 직후 별도로 기록 — 저장 기록의 scene.after)
    if (ready && readyT >= 0) for (const e of sim.climb.log) if (!seen.has(e) && e.t >= readyT - 1e-6 && e.t <= readyT + AFTER_READY_T) { seen.add(e); if (after.length < 400) after.push({ t: +e.t.toFixed(3), type: e.type, limb: e.limb, i: e.i, name: e.name, why: e.why }); }
    const cur = done.findIndex(d => !d), S = cur >= 0 ? steps[cur] : null;
    let h = '';
    if (busy) h = `<div class=busy>시험 자리 준비 중…</div>`;
    else if (fail) h = `<div class=bad>${fail}</div><div class=key>${keyCap('wallStart')} 다시 준비</div>`;
    else if (S) h = `<div class=lab>다음 동작</div><div class=now>${S.mark ? CIRC(S.mark) + ' ' : ''}${fillKeys(S.now)}${def.opt ? `<span class=opt>${def.opt}</span>` : ''}</div>${S.key ? `<div class=key>${fillKeys(S.key)}</div>` : ''}`;
    else h = `<div class=fin>✓ 다 했어요</div><div class=key>${keyCap('wallStart')} 다시 해 보기 · ${keyCap('modeCards')} 다른 훈련</div>`;
    if (!busy) h += `<div class=more role=button>${open ? '전체 순서 접기 ▴' : '전체 순서 ▾'}</div>`;
    if (!busy && open) h += (def.ready ? `<div class=rdy>● 준비: ${def.ready}</div>` : '') + `<ol>${steps.map((s, i) => `<li class="${done[i] ? 'ok' : i === cur ? 'cur' : ''}">${s.mark ? CIRC(s.mark) + ' ' : ''}${fillKeys(s.now)}${s.more ? ` — ${fillKeys(s.more)}` : ''}</li>`).join('')}</ol>` + (def.see && def.see.length ? `<ul>${def.see.map(t => `<li>${fillKeys(t)}</li>`).join('')}</ul>` : '');
    if (h !== panel._h) { panel.innerHTML = h; panel._h = h; }
    // p3d-0.17.16(GPT 0.17.15 검토 "좁은 창"): 좁은 화면(가로 760px 아래)에서는 상세 조작 띠를 접고(K로 펼침) 아래 키 줄에 "조작 보기"를 더한다 ·
    //   오른쪽 위 목록은 아래 줄(펼친 조작 띠가 있으면 그 위)까지만 커지고 안에서 스크롤한다. 목록은 화면(canvas) 밖 요소라 누르기·휠이 손·카메라로 가지 않는다
    const narrow = innerWidth < 760 && !globalThis.OLDNARROWUI, folded = helpFolded ? helpFolded() : true;
    const kb = [['wallStart', '다시 시작'], ['modeCards', '훈련 선택'], ['saveRec', '기록 저장'], ['viewMode', '시점 보기'], ...(narrow ? [['helpAll', folded ? '조작 보기' : '조작 접기']] : [])].map(([id, t]) => `<span>${keyCap(id)} ${t}</span>`).join('');
    if (kb !== keysBar._h) { keysBar.innerHTML = kb; keysBar._h = kb; }
    // 조작 안내 띠는 아래 키 줄 바로 위에(아래 줄이 두 줄로 접히면 그만큼 올린다)
    const help = document.getElementById('help'), kr = keysBar.getBoundingClientRect();
    if (help) { help.style.bottom = `${kr.height + 16}px`; help.style.display = narrow && folded ? 'none' : '';
      // 좁은 창에서 K로 펼친 조작 띠는 화면 높이의 45%까지만(안에서 스크롤 — 위로 넘쳐 목록을 덮던 것)
      //   낮은 창이면 오른쪽 위의 "다음 동작"·"전체 순서" 단추가 가려지지 않는 만큼만(목록은 그 아래에서 스크롤)
      const cap = narrow && !folded, mo = panel.querySelector('.more'), headB = mo ? mo.getBoundingClientRect().bottom + panel.scrollTop * 0 + 8 : panel.getBoundingClientRect().top + 60;
      help.style.maxHeight = cap ? `${Math.max(60, Math.min(Math.round(innerHeight * 0.45), kr.top - 16 - headB - 8))}px` : ''; help.style.overflowY = cap ? 'auto' : ''; help.style.pointerEvents = cap ? 'auto' : ''; }
    const floor = help && help.style.display !== 'none' && help.offsetHeight ? help.getBoundingClientRect().top : kr.top, pt = panel.getBoundingClientRect().top;
    panel.style.maxHeight = `${Math.max(60, floor - 8 - pt)}px`;
    // 벽의 표시: 지금 단계의 표시만(펼치면 모두 — 끝낸 단계는 초록, 남은 단계는 흐리게). 단계 번호가 없는 표시는 펼쳤을 때만
    const nowN = S && S.mark ? S.mark : -1, doneN = new Set(steps.filter((s, i) => done[i] && s.mark).map(s => s.mark));
    for (const M of marks) { const isNow = M.m.n === nowN && !busy && !fail, show = group.visible && (isNow || open), cls = isNow ? '' : doneN.has(M.m.n) ? 'ok' : 'later';
      M.ln.visible = M.out.visible = show; M.ln.material.color.set(cls === 'ok' ? C.done : cls === 'later' ? C.dim : C.goal);
      if (!show) { M.tag.style.display = 'none'; continue; } const s = screenOf(M.anchor); M.tag.style.display = s.front ? 'block' : 'none'; M.tag.style.left = `${s.x}px`; M.tag.style.top = `${s.y}px`; const cn = `scnmark ${cls}`; if (M.tag.className !== cn) M.tag.className = cn; } }
  function hide() { panel.style.display = 'none'; keysBar.style.display = 'none'; for (const M of marks) M.tag.style.display = 'none'; }
  // 저장 기록에 남길 것(GPT: "일반 UI에는 한 줄 실패 문구, 상세 사유는 저장 기록에")
  const record = () => ({ ready, fail, failDetail: failDetail.slice(), done: done.slice(), cur: done.findIndex(d => !d), readyT, after: after.slice() });
  return { start, tick, draw, hide, record, busy: () => !!job, state: () => ({ busy: !!job, ready, fail, done: done.slice(), k: job ? job.k : -1, open, cur: done.findIndex(d => !d), marksShown: marks.filter(M => M.ln.visible).map(M => M.m.n) }) };
}
