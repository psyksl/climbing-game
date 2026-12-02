// 카드별 시험 장면(p3d-0.17.13 — 사용자 지시 2026-12-02: "T를 누르면 늘 첫 블록 앞에 선다 → 카드별로 시작 위치를 다르게 · T를 누르면 테스트할 구간으로 이동하고,
//   턱을 잡고 있어야 하면 잡은 상태에서, 어떻게 동작해야 하는지 표시 · 벽이랑 턱에 표시해도 좋다").
//   장면의 자료는 tools/training_build.mjs가 벽 자료로 숫자로 정해 P3D_DRILL.modes[].scene에 넣는다: setup(준비 동작) · cam · marks(벽·턱 표시) · steps(해 볼 것).
//   준비는 **실제 계산 걸음으로** 한다(손·발 명령을 보내고 잡힐 때까지 걸음을 돌린다 — 판정은 게임 그대로, 몸을 순간 이동시키지 않는다. 디딜 발판은 '시험 발판'을 잠깐 두었다 치운다).
//   준비하는 동안 사용자 입력은 받지 않는다. 표시(테두리·글)와 "해 볼 것"은 읽기만 한다(그리기는 상태를 바꾸지 않는다). 문구·모양은 임시(GPT 시안 대기).
import * as THREE from 'three';

const STEPS_PER_FRAME = 48, WAIT_MAX = 3.5, TRIES = 3;

export function makeDrillScene(api, def, title) {
  const { sim, scene: S3, reset, push, step, tmpBox, setCam, screenOf } = api;
  let job = null, ready = false, fail = '', done = [];
  // 표시: 상자 테두리(앞에 그려 가려지지 않게) + 번호·글 꼬리표
  const group = new THREE.Group(); group.visible = false; S3.add(group);
  const cols = ['#ffd54a', '#ff8a3d', '#4fd1ff', '#9dff6a', '#ff6ad5'];
  const marks = (def.marks || []).map(m => { const mn = new THREE.Vector3(...m.min), mx = new THREE.Vector3(...m.max), c = mn.clone().add(mx).multiplyScalar(0.5), sz = mx.clone().sub(mn);
    const ln = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(sz.x, sz.y, sz.z)), new THREE.LineBasicMaterial({ color: cols[(m.n || 0) % cols.length], depthTest: false, transparent: true, opacity: 0.95 }));
    ln.position.copy(c); ln.renderOrder = 998; group.add(ln);
    const tag = document.createElement('div'); tag.className = 'scnmark'; tag.innerHTML = `${m.n ? `<span class=n>${m.n}</span>` : ''}${m.text}`; tag.style.borderColor = cols[(m.n || 0) % cols.length]; tag.style.display = 'none'; document.body.appendChild(tag);
    return { m, anchor: new THREE.Vector3(c.x, mx.y, mx.z), tag }; });
  const panel = document.createElement('div'); panel.id = 'scnpanel'; panel.style.display = 'none'; document.body.appendChild(panel);
  const st = document.createElement('style'); st.textContent = `#scnpanel{position:fixed;right:16px;top:50px;width:340px;max-width:calc(100vw - 32px);background:rgba(22,28,23,.9);color:#f3ecd6;font:13px/1.5 system-ui,'Noto Sans KR',sans-serif;padding:9px 12px 10px;border-radius:8px;border:1px solid #f4d68a;z-index:40;pointer-events:none}
#scnpanel h3{margin:0 0 5px;font-size:14px;color:#f4d68a}#scnpanel ol{margin:0;padding-left:20px}#scnpanel li{margin:3px 0}#scnpanel li.ok{color:#9fe39a}#scnpanel li.ok::marker{content:'✓ '}#scnpanel li.now{color:#fff}#scnpanel .keys{margin-top:6px;color:#bbc4b2;font-size:12px}#scnpanel .busy{color:#ffd54a}#scnpanel .bad{color:#ff9a8a}
.scnmark{position:fixed;pointer-events:none;background:rgba(22,28,23,.86);color:#fff6d6;font:12px/1.4 system-ui,'Noto Sans KR',sans-serif;padding:2px 7px 2px 3px;border-radius:11px;border:2px solid #ffd54a;white-space:nowrap;transform:translate(-50%,-130%);z-index:30}.scnmark .n{display:inline-block;min-width:17px;height:17px;border-radius:9px;background:#ffd54a;color:#1d251f;font-weight:800;text-align:center;line-height:17px;margin-right:5px}`;
  document.head.appendChild(st);
  const holdOn = (i, name) => { const h = sim.climb.hands[i]; return h.st === 'hold' && h.edge && h.edge.box && h.edge.box.name === name; };
  const footOn = (i, name) => { const f = sim.climb.feet[i]; return f.st === 'plant' && f.box && f.box.name === name; };
  const condOk = c => { if (!c) return false; const K = sim.climb, b = sim.body;
    if (c.top !== undefined) return !K.on && b.onGround && b.pos.y > c.top - 0.12;
    if (c.held) return !!(K.act && K.act.held); // 올라서다 W를 떼어 멈춘 상태(p3d-0.17.14)
    if (c.palm !== undefined) return K.hands.some(h => h.st === 'hold' && (h.palmS || 0) >= c.palm);
    if (c.feet) return c.feet.every(n => K.feet.some(f => f.st === 'plant' && f.box && f.box.name === n));
    if (c.hand) return holdOn(c.hand[0], c.hand[1]);
    if (c.anyFoot) return K.feet.some(f => f.st === 'plant' && f.box && f.box.kind !== 'floor' && f.box.kind !== 'wall');
    return false; };
  function start() { job = { k: 0, t: 0, tries: 0, sent: false }; ready = false; fail = ''; done = (def.steps || []).map(s => !!s.pre); group.visible = false; tmpBox(null); }
  // 한 화면 프레임에 몇 걸음씩: 동작 하나를 끝내면 다음으로(손·발은 잡힐(디딜) 때까지 기다리고, 안 되면 다시 보내고, 세 번 안 되면 그 까닭을 적고 계속)
  function tick() { if (!job) return; const L = def.setup; let n = STEPS_PER_FRAME;
    while (n > 0 && job) { const a = L[job.k]; if (!a) { finish(); break; }
      if (a.do === 'reset') { reset({ pos: a.pos, yaw: a.yaw }); setCam(def.cam); next(); continue; }
      if (a.do === 'release') { push({ type: 'release', limb: a.limb, i: a.i }); next(); continue; }
      if (a.do === 'plat') { tmpBox(a.min ? { min: a.min, max: a.max } : null); next(); continue; }
      if (a.do === 'expect') { const bad = (a.hands || []).map((s, i) => (sim.climb.hands[i].st === s ? '' : `${i ? '오른손' : '왼손'}이 ${s === 'hold' ? '잡고 있지 않아요' : s}`)).filter(Boolean); if (bad.length) fail = bad.join(' · '); next(); continue; }
      if ((a.do === 'hand' || a.do === 'foot') && !job.sent) { push({ type: a.do, i: a.i, p: a.p }); job.sent = true; job.t = 0; }
      step(a.do === 'w' ? { cy: 1 } : {}); job.t += 1 / 120; n--;
      if (a.do === 'idle' || a.do === 'w') { if (job.t >= a.s - 1e-9) next(); continue; }
      const ok = a.do === 'hand' ? holdOn(a.i, a.box) : footOn(a.i, a.box);
      if (ok && job.t > 0.2) { next(); continue; }
      if (job.t > WAIT_MAX) { if (++job.tries < TRIES) { job.sent = false; continue; } fail = `${a.do === 'hand' ? (a.i ? '오른손' : '왼손') : a.i ? '오른발' : '왼발'}을 ${a.box}에 못 붙였어요`; next(); } } }
  function next() { job.k++; job.t = 0; job.tries = 0; job.sent = false; }
  function finish() { job = null; ready = true; tmpBox(null); setCam(def.cam); group.visible = true; }
  // 그리기(읽기만): 표시의 꼬리표 자리 · "해 볼 것"의 ✓
  function draw() { const busy = !!job; panel.style.display = 'block';
    if (ready) (def.steps || []).forEach((s, i) => { if (!done[i] && condOk(s.cond)) done[i] = true; });
    const cur = done.findIndex((d, i) => !d && def.steps[i].cond);
    panel.innerHTML = `<h3>${title} · 해 볼 것</h3>` + (busy ? '<div class=busy>시험 자리로 옮기는 중… (손·발을 실제로 붙이고 있어요)</div>' : `<ol>${(def.steps || []).map((s, i) => `<li class="${done[i] ? 'ok' : i === cur ? 'now' : ''}">${s.text}</li>`).join('')}</ol>`)
      + (fail ? `<div class=bad>준비가 덜 됐어요: ${fail} — T로 다시 해 보세요.</div>` : '') + (def.keys ? `<div class=keys>${def.keys} · <b>T</b> = 이 자리로 다시</div>` : '');
    for (const M of marks) { if (!group.visible) { M.tag.style.display = 'none'; continue; } const s = screenOf(M.anchor); M.tag.style.display = s.front ? 'block' : 'none'; M.tag.style.left = `${s.x}px`; M.tag.style.top = `${s.y}px`; } }
  function hide() { panel.style.display = 'none'; for (const M of marks) M.tag.style.display = 'none'; }
  return { start, tick, draw, hide, busy: () => !!job, state: () => ({ busy: !!job, ready, fail, done: done.slice(), k: job ? job.k : -1 }) };
}
