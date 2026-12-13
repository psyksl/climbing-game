// 입력: 동작 표(BIND)와 문맥. 키 이름을 코드에 고정해 쓰지 않고 이 표에서 읽는다(2D판의 원칙을 이어받음).
// 문맥: ground = 지상 이동, wall = 벽 등반(벽 문맥인 동안), view = 시점 보기(조작 멈춤), gallery = 동작 보기, any = 언제나.
//   - 동작은 자기 문맥이 지금 문맥일 때만 눌린 것으로 본다(isDown·wasPressed·wasReleased가 한곳에서 정한다).
//   - 키를 누른 채 문맥이 바뀌면 그 키는 다시 누를 때까지 새 문맥의 동작을 일으키지 않는다.
//   - 포커스를 잃으면 눌린 키를 모두 뗀 것으로 본다.
// p3d-0.6.0(사용자 의견): Alt를 쓰지 않는다(브라우저 메뉴로 넘어간다). 시점 돌리기 = 지상에서는 우클릭을 누른 채 끌기, 벽에서는 시점 보기 모드(V)에 들어가서 우클릭 끌기.
//   시점 보기 모드에서는 지상·벽 동작이 모두 듣지 않는다(문맥이 view라서) → 시점을 보다가 실수로 뛰거나 손을 놓지 않는다.
//   우클릭은 지상에서 "끌기 = 시점"과 "짧게 누르기 = 오른손"을 나눠 쓴다(drag 표시가 있는 동작과 없는 동작은 같은 단추여도 겹침이 아니다).
// 같은 키를 두 동작에 쓰면, 두 동작이 쓰이는 문맥이 겹칠 때만 겹침이다(겹침 검사와 실제 실행이 같은 기준 = ctxOverlap).
// dev = 개발·시험용 키(조작 안내에서 접어 둔다).
const DEFAULT = [
  { id: 'moveF', ctx: ['ground'], keys: ['KeyW'], label: '앞으로' },
  { id: 'moveB', ctx: ['ground'], keys: ['KeyS'], label: '뒤로' },
  { id: 'moveL', ctx: ['ground'], keys: ['KeyA'], label: '왼쪽' },
  { id: 'moveR', ctx: ['ground'], keys: ['KeyD'], label: '오른쪽' },
  { id: 'run', ctx: ['ground'], keys: ['ShiftLeft'], label: '달리기(누른 채)' },
  // p3d-0.8.1(GPT 결정): 달리기는 발 지정을 겸하지 않는다. 지상에서 발부터 올리려면 따로 둔 이 동작을 누른 채 클릭한다(벽에서는 footMod)
  // p3d-0.8.3(GPT 답): 이름은 "발 선택". 지상(footGround)과 벽(footMod)은 같은 논리 동작이다. 기본 키는 그대로(지상 X, 벽 Shift)이고, 둘 다 X로 쓰는 시범 프로필은 주소에 ?footx(저장하지 않는다)
  { id: 'footGround', ctx: ['ground'], keys: ['KeyX'], label: '발 선택(누른 채 클릭 = 손 대신 발 · 땅에 서서 발부터 올리기)' },
  { id: 'crouch', ctx: ['ground'], keys: ['KeyC'], label: '웅크리기(누른 채)' },
  { id: 'jump', ctx: ['ground', 'wall'], carry: { wall: 'ground' }, keys: ['Space'], label: '점프 — 서서 누르면 앉고 떼면 뜀(0.1초 넘게 누르면 세기 게이지) · 걷거나 달리며 누르면 바로 멀리 · 벽에서는 함께 누른 방향 키로 8방향' },
  { id: 'limbL', ctx: ['ground', 'wall'], keys: ['Mouse0'], contact: true, label: '왼손 보내기(겨눈 턱으로)' },
  { id: 'limbR', ctx: ['ground', 'wall'], keys: ['Mouse2'], contact: true, label: '오른손 보내기(지상에서는 짧게 누르기)' },
  { id: 'relL', ctx: ['ground', 'wall'], keys: ['KeyQ'], contact: true, label: '왼손 놓기' },
  { id: 'relR', ctx: ['ground', 'wall'], keys: ['KeyE'], contact: true, label: '오른손 놓기' },
  { id: 'footMod', ctx: ['wall'], keys: ['ShiftLeft'], label: '발 선택(누른 채 클릭·놓기 = 손 대신 발)' },
  { id: 'bodyU', ctx: ['wall'], keys: ['KeyW'], label: '몸 위로' },
  { id: 'bodyD', ctx: ['wall'], keys: ['KeyS'], label: '몸 아래로' },
  { id: 'bodyL', ctx: ['wall'], keys: ['KeyA'], label: '몸 왼쪽(화면 기준)' },
  { id: 'bodyR', ctx: ['wall'], keys: ['KeyD'], label: '몸 오른쪽(화면 기준)' },
  // 수동 몸 쓰기(p3d-0.16.0, 옵션 bodyKeys — 키 배치 임시. 누르는 동안): 엉덩이 뒤로 · 상체 뒤로 · 몸 틀기
  { id: 'useHip', ctx: ['wall'], keys: ['KeyX'], label: '엉덩이 뒤로 빼기(누르는 동안)' },
  { id: 'useLean', ctx: ['wall'], keys: ['KeyC'], label: '상체 뒤로 빼기(누르는 동안)' },
  { id: 'useTwL', ctx: ['wall'], keys: ['Digit1'], label: '몸 왼쪽으로 틀기(누르는 동안)' },
  { id: 'useTwR', ctx: ['wall'], keys: ['Digit2'], label: '몸 오른쪽으로 틀기(누르는 동안)' },
  { id: 'camDrag', ctx: ['ground', 'view'], keys: ['Mouse2'], drag: true, label: '누른 채 끌기 = 시점 돌리기' },
  { id: 'viewMode', ctx: ['any'], keys: ['KeyV'], label: '시점 보기 모드(조작 멈춤) 켬·끔' },
  { id: 'camZoom', ctx: ['any'], keys: ['Wheel'], label: '시점 가까이·멀리' },
  { id: 'handMode', ctx: ['any'], keys: ['KeyH'], label: '손 조작 방식 바꾸기(눌러 보내기 ↔ 누르는 동안 뻗기)' },
  // p3d-0.15.2(GPT의 0.15.1 재검토): 조작표에서 일반 조작과 개발 항목을 나눈다 — 잡기 보정(U)·자세 보조(Y)·누르기(P)도 개발 항목으로(조작표에서 K를 눌러야 보인다. 키는 그대로 듣는다)
  // p3d-0.24.0 벽의 F = 하켄 박기(하켄 판에서만 뜻이 있음) — 발 보조 켬·끔은 땅에서만
  { id: 'footAssist', ctx: ['ground', 'view'], keys: ['KeyF'], label: '발 보조(자동 발) 켬·끔' },
  { id: 'piton', ctx: ['wall'], keys: ['KeyF'], label: '하켄 박기(하켄 판 — 게이지가 초록일 때 F)' },
  { id: 'poseAssist', ctx: ['any'], keys: ['KeyY'], dev: true, label: '자세 보조 켬·끔(엉덩이 빼기 등)' },
  { id: 'press', ctx: ['any'], keys: ['KeyP'], dev: true, label: '누르기 켬·끔(낮은 손 위로 몸 올리기)' },
  { id: 'easy', ctx: ['any'], keys: ['KeyL'], label: '쉬운 조작 켬·끔(조준 맞춤 등)' },
  { id: 'autoBody', ctx: ['any'], keys: ['KeyZ'], label: '자동 몸 맞추기 켬·끔(쉬운 조작이 켜져 있을 때만 듣는다 · 실험)' },
  { id: 'grabAssist', ctx: ['any'], keys: ['KeyU'], dev: true, label: '잡기 보정 켬·끔' }, // p3d-0.11.4(임시 키)
  { id: 'wallRest', ctx: ['any'], keys: ['KeyJ'], dev: true, label: '실험: 벽 딛기(매달리면 발을 벽에 대고 버팀) 켬·끔 · 기본 끔' },
  { id: 'poseMode', ctx: ['any'], keys: ['KeyO'], dev: true, label: '비교: 몸 자세(전신 자세 풀이 ↔ 옛 규칙 0.10.4) · 기본 전신 자세 풀이' },
  { id: 'wallStart', ctx: ['any'], keys: ['KeyT'], label: '코스 시작 자리로(누를 때마다 다음 코스 · 옛 벽에서는 작은 벽 앞)' },
  { id: 'reset', ctx: ['any'], keys: ['KeyR'], label: '처음 자리로' },
  // p3d-0.15.3(GPT의 0.15.2 검토 "숨긴 개발 키가 일반 플레이에서 계속 동작하는 것은 정리한다. 도움말 접힘·펼침은 접근 가능하게 남긴다" — 임시 배치): K = 조작표 접기·펼치기, F2 = 개발 모드.
  //   dev 표시가 붙은 동작(잡기 보정·자세 보조·누르기·전신 연결·벽 딛기·몸 자세·진단·뼈대·느리게·모션·동작 보기)은 개발 모드에서만 듣는다(makeInput의 active). 조작표도 개발 모드에서만 그 줄을 보인다 — 보이는 것과 듣는 것이 같다
  { id: 'saveRec', ctx: ['any'], keys: ['Enter'], label: '기록 저장(방금 한 입력을 파일로 — 이상한 동작이 나온 직후에)' },
  { id: 'helpAll', ctx: ['any'], keys: ['KeyK'], label: '조작표 접기·펼치기' },
  { id: 'devMode', ctx: ['any'], keys: ['F2'], label: '개발 모드 켬·끔(개발 키·진단 정보)' },
  { id: 'linkPose', ctx: ['any'], keys: ['Digit9'], dev: true, label: '비교 후보: 전신 연결 켬·끔(몸의 깊이·팔 힘을 손발 접촉에서 함께 정함) · 기본 끔' },
  { id: 'diag', ctx: ['any'], keys: ['KeyI'], dev: true, label: '진단 정보(하중·오차·실행 성능)' },
  { id: 'bones', ctx: ['any'], keys: ['KeyB'], dev: true, label: '뼈대 보기' },
  { id: 'slow', ctx: ['any'], keys: ['KeyN'], dev: true, label: '느리게(0.25배)' },
  { id: 'motionMode', ctx: ['any'], keys: ['KeyM'], dev: true, label: '모션 바꾸기(캡처 ↔ 자작)' },
  { id: 'gallery', ctx: ['any'], keys: ['KeyG'], dev: true, label: '동작 보기 켬·끔' },
  { id: 'galPrev', ctx: ['gallery'], keys: ['BracketLeft'], dev: true, label: '동작 보기: 앞 동작' },
  { id: 'galNext', ctx: ['gallery'], keys: ['BracketRight'], dev: true, label: '동작 보기: 다음 동작' },
  { id: 'galCatPrev', ctx: ['gallery'], keys: ['Minus'], dev: true, label: '동작 보기: 앞 지형' },
  { id: 'galCatNext', ctx: ['gallery'], keys: ['Equal'], dev: true, label: '동작 보기: 다음 지형' },
  { id: 'galProps', ctx: ['gallery'], keys: ['Digit0'], dev: true, label: '동작 보기: 지형 조각 보임·숨김' },
];
export const BIND = DEFAULT.map(b => ({ ...b, keys: b.keys.slice(), ctx: b.ctx.slice() }));
const STORE = 'p3dBind_v2';
const ctxOverlap = (a, b) => a.includes('any') || b.includes('any') || a.some(c => b.includes(c));
export function conflicts() { const out = []; for (let i = 0; i < BIND.length; i++) for (let j = i + 1; j < BIND.length; j++) { const a = BIND[i], b = BIND[j]; if (!!a.drag !== !!b.drag) continue; for (const k of a.keys) if (b.keys.includes(k) && ctxOverlap(a.ctx, b.ctx)) out.push({ key: k, a: a.id, b: b.id }); } return out; }
export const keyName = c => ({ Space: 'Space', ShiftLeft: 'L Shift', Wheel: '휠', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Mouse0: '좌클릭', Mouse1: '휠클릭', Mouse2: '우클릭', Mouse3: '옆 버튼 1', Mouse4: '옆 버튼 2' }[c] || c.replace(/^Key|^Digit/, ''));
// 키 다시 정하기(설정 화면은 아직 없다. 저장·복원·겹침 검사까지의 경로만 잇는다)
export function setKeys(id, keys, save = true) { const b = BIND.find(q => q.id === id); if (!b) return false; b.keys = keys.slice(); if (save) try { localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(BIND.map(q => [q.id, q.keys])))); } catch (e) { return true; } return true; }
export function resetKeys() { BIND.forEach((b, i) => { b.keys = DEFAULT[i].keys.slice(); }); try { localStorage.removeItem(STORE); } catch (e) { return; } }
export function loadKeys() { try { const o = JSON.parse(localStorage.getItem(STORE) || 'null'); if (o) for (const b of BIND) if (Array.isArray(o[b.id])) b.keys = o[b.id].filter(k => typeof k === 'string'); } catch (e) { return; } }
export const TAP = { PX: 6, T: 0.35 };

export function makeInput(el) {
  // down: 키 → 누른 순간의 { mode, x, y, t, moved }. pressed·released: 이번 화면 프레임에 새로 눌린·떼어진 키
  const down = new Map(), pressed = new Map(), released = new Map(), st = { mdx: 0, mdy: 0, wheel: 0, mx: 0, my: 0, moved: false, mode: 'ground', has: false, dev: false, ui: false };
  // fresh = 실제로 새로 도착한 누름(마우스 단추의 mousedown, 반복이 아닌 keydown). 그 키가 아직 "눌린 채"로 남아 있으면(밖에서 떼어 뗌을 듣지 못했거나, 취소로 버린 누름이 남아 있거나)
  // 옛 기록을 치우고 새 누름으로 받는다(p3d-0.8.4, GPT P1: 취소 뒤 화면 밖에서 떼고 돌아와 누른 첫 클릭이 사라졌다). 키보드의 자동 반복(e.repeat)은 새 누름이 아니다
  // p3d-0.17.35 입력 소유권(GPT 0.17.34 검토 — 사용자 "방향키를 살짝만 눌러도 계속 걸어감"): 화면의 메뉴·일시정지가 입력을 가진 동안(st.ui)에는 새 누름을 게임에 만들지 않는다.
  //   UI가 입력을 가져가는 순간 눌려 있던 키·단추는 모두 버린다(take — 떼어도 동작이 되지 않는다). UI가 닫힌 뒤에는 새로 누른 것부터 받는다. OLDINPUTOWN = 전처럼
  const own = () => !globalThis.OLDINPUTOWN;
  const press = (code, fresh = false) => { if (st.ui && own()) return; const old = down.get(code); if (old && fresh) { if (!old.dead) { old.dur = (performance.now() - old.t) / 1000; released.set(code, old); } down.delete(code); } if (!down.has(code)) { const rec = { mode: st.mode, x: st.mx, y: st.my, t: performance.now(), moved: 0, with: new Map([...down].filter(([, r]) => !own() || !r.dead).map(([c, r]) => [c, r.mode])) }; pressed.set(code, rec); down.set(code, rec); } }; // with = 이 키를 누른 순간(이벤트 시각)에 눌려 있던 다른 키와 그 키를 누른 문맥
  const lift = code => { const rec = down.get(code); if (rec) { rec.dur = (performance.now() - rec.t) / 1000; released.set(code, rec); down.delete(code); } };
  addEventListener('keydown', e => { if (!(st.ui && own()) && (e.code === 'Space' || e.code === 'Tab' || e.code === 'F2')) e.preventDefault(); press(e.code, !e.repeat); }); // UI가 입력을 가진 동안엔 Space·Tab을 막지 않는다(창의 단추를 Tab으로 옮기고 Space로 누른다)
  addEventListener('keyup', e => { lift(e.code); });
  // p3d-0.17.35: 뗌은 창의 잡는 단계에서 먼저 듣는다 — 코스 메뉴가 메뉴 안에서 난 keyup·mouseup을 막아(stopPropagation) 누른 채 메뉴로 간 W가 눌린 채로 남았다(GPT 재현). 뗌을 두 번 들어도 두 번째는 할 일이 없다
  addEventListener('keyup', e => { if (own()) lift(e.code); }, true);
  // 모든 누름을 버린다(UI가 입력을 가져갈 때·창이 포커스를 잃을 때): 기록은 남기고 버림 표시만 — 누른 채 돌아온 키의 자동 반복이 새 누름이 되지 않는다(새로 눌러야 한다)
  const take = () => { let n = 0; for (const m of [down, pressed, released]) for (const r of m.values()) if (!r.dead) { r.dead = true; n++; } return n; };
  const drop = () => { if (own()) { take(); return; } down.clear(); pressed.clear(); released.clear(); };
  addEventListener('blur', drop); document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); });
  // 돌아왔을 때의 단추 상태(e.buttons): 눌린 것으로 남아 있는 마우스 단추가 실제로는 떼어져 있으면 그 기록을 치운다. 버린 누름(dead)은 조용히, 살아 있는 누름은 보통의 뗌으로.
  // 누른 채 돌아온 것(buttons에 그 단추가 남아 있음)은 그대로 둔다 — 버린 누름은 버린 채로 남아 새 명령이 되지 않는다
  const MASK = [1, 4, 2, 8, 16], syncButtons = e => { if (typeof e.buttons !== 'number') return; for (let b = 0; b < 5; b++) { const code = `Mouse${b}`, rec = down.get(code); if (rec && !(e.buttons & MASK[b])) { if (rec.dead) down.delete(code); else lift(code); } } };
  document.documentElement.addEventListener('mouseenter', syncButtons);
  el.addEventListener('mousemove', e => { st.mdx += e.movementX || 0; st.mdy += e.movementY || 0; st.mx = e.clientX; st.my = e.clientY; st.has = true; st.moved = true; for (const rec of down.values()) rec.moved = Math.max(rec.moved, Math.hypot(e.clientX - rec.x, e.clientY - rec.y)); syncButtons(e); });
  el.addEventListener('mousedown', e => { e.preventDefault(); st.mx = e.clientX; st.my = e.clientY; st.has = true; press(`Mouse${e.button}`, true); });
  addEventListener('mouseup', e => { lift(`Mouse${e.button}`); });
  addEventListener('mouseup', e => { if (own()) lift(`Mouse${e.button}`); }, true);
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('wheel', e => { e.preventDefault(); st.wheel += Math.sign(e.deltaY); }, { passive: false });
  // 그 키 누름이 이 동작을 일으키는가: 문맥이 맞고, 누른 뒤로 문맥이 바뀌지 않았을 때
  // p3d-0.17.4 뒤(입력 계측 test/rjump_trace.mjs): 벽에서 새로 누른 점프가 읽히기 전에 문맥이 땅으로 바뀌면(앞 프레임의 계산에서 두 손을 놓아 벽 등반이 끝남) 그 누름이 버려졌다 —
  //   "두 손 놓기 → 60ms 뒤 Space"의 실제 키 이벤트 5번 가운데 2번. 묶음에 carry({누른 문맥: 읽는 문맥})를 둔 동작은 이번 프레임에 새로 도착한 누름(fresh)만 그 문맥 바뀜을 넘긴다.
  //   누르고 있는 상태(isDown)는 넘기지 않는다(눌린 채 떨어져 땅에서 저절로 뛰지 않게). OLDJUMPCARRY = 전처럼
  const active = (b, rec, fresh) => !!rec && !rec.dead && (!b.dev || st.dev) && (b.ctx.includes('any') || (b.ctx.includes(st.mode) && (rec.mode === st.mode || (fresh && b.carry && b.carry[rec.mode] === st.mode && !globalThis.OLDJUMPCARRY))));
  const find = id => BIND.find(q => q.id === id);
  const isDown = id => { const b = find(id); return !!b && b.keys.some(k => active(b, down.get(k))); };
  // 그 동작의 키가 지금 눌려 있고 그 누름이 문맥 m에서 시작되었는가(p3d-0.17.29 — 꼭대기에서 내려가기: 지상에서 누른 C가 동작이 시작돼 문맥이 바뀐 뒤에도 그 동작에서만 읽힌다)
  const heldFrom = (id, m) => { const b = find(id); return !!b && b.keys.some(k => { const r = down.get(k); return !!r && !r.dead && r.mode === m; }); };
  const wasPressed = id => { const b = find(id); return !!b && b.keys.some(k => active(b, pressed.get(k), true)); };
  const wasReleased = id => { const b = find(id); return !!b && b.keys.some(k => active(b, released.get(k))); };
  // 이 동작의 키를 누른 순간에 다른 동작(mod)의 키가 눌려 있었는가(p3d-0.8.2). 화면 프레임이 아니라 이벤트 시각으로 본다:
  // 한 프레임 안에 "발 지정 키 누름 → 단추 누름 → 발 지정 키 뗌"이 다 들어오면 프레임 끝의 상태로는 순서를 잃는다(느린 화면에서 발 명령이 손 명령으로 나갔다)
  const pressedWith = (id, modId) => { const b = find(id), m = find(modId); return !!b && !!m && b.keys.some(k => { const r = pressed.get(k); return active(b, r) && (m.ctx.includes('any') || m.ctx.includes(r.mode)) && m.keys.some(k2 => r.with.get(k2) === r.mode); }); };
  // 끌고 있는가(누른 뒤 TAP.PX 넘게 움직임) / 짧게 눌렀다 뗐는가(움직이지 않고 TAP.T초 안에 뗌)
  const dragging = id => { const b = find(id); return !!b && b.keys.some(k => { const r = down.get(k); return active(b, r) && r.moved > TAP.PX; }); };
  const tapped = id => { const b = find(id); return !!b && b.keys.some(k => { const r = released.get(k); return active(b, r) && r.moved <= TAP.PX && r.dur <= TAP.T; }); };
  // 그 동작의 지금 눌려 있는(또는 이번 프레임에 눌렸다 떼어진) 누름을 버린다(p3d-0.8.3, 취소): 아직 읽지 않은 누름도 명령이 되지 않고, 누른 채 돌아와도 같은 누름이 다시 쓰이지 않는다.
  // 단추를 뗐다가 다시 눌러야 새 누름이다(눌린 채인 키는 press가 새 기록을 만들지 않는다)
  const kill = id => { const b = find(id); let n = 0; if (b) for (const k of b.keys) for (const m of [down, pressed, released]) { const r = m.get(k); if (r && !r.dead) { r.dead = true; n++; } } return n > 0; };
  return {
    down, isDown, heldFrom, wasPressed, wasReleased, pressedWith, dragging, tapped, kill, take, st,
    // UI가 입력을 가져감(why = 'menu' | 'pause' …) / 돌려줌(false). 가져가는 순간 눌린 것을 모두 버린다. 돌려받은 뒤엔 새 누름부터
    setUi(why) { const was = st.ui; st.ui = why || false; return !was && st.ui && own() ? take() : 0; },
    setMode(m) { st.mode = m; }, setDev(v) { st.dev = !!v; },
    // 읽기만(p3d-0.17.4 뒤, 입력 계측): 이번 화면 프레임에 새로 눌린·떼어진 키와 그 누름의 문맥·버림 표시
    peek: () => ({ pressed: [...pressed].map(([k, r]) => [k, r.mode, !!r.dead]), released: [...released.keys()], down: [...down].map(([k, r]) => [k, r.mode, !!r.dead]) }),
    endFrame() { pressed.clear(); released.clear(); st.mdx = 0; st.mdy = 0; st.wheel = 0; st.moved = false; },
  };
}
