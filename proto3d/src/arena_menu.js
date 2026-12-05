// 능선 컵의 코스 고르기(p3d-0.17.26 — GPT가 만든 arena-menu.mjs를 옮김 · 화면 왼쪽 아래)
// p3d-0.17.35(GPT 0.17.34 검토 · 시안 Ridge_Cup_HUD_Mock.html — 모양·문구는 GPT 시안): "코스 선택 · <코스>" 단추 → 위로 펼쳐지는 목록(지금 코스 = aria-current · 열면 지금 코스에 포커스 ·
//   ↑/↓/Home/End로 옮기고 Enter/Space로 고름 · Esc로 닫음). 메뉴는 누름만 게임으로 넘기지 않는다 — 뗌(keyup·mouseup)은 막지 않는다
//   (전에는 뗌까지 막아 누른 채 메뉴로 간 W가 눌린 채로 남았다: 사용자 "방향키를 살짝만 눌러도 계속 걸어감" — GPT 재현). 연 동안 입력은 메뉴가 가진다(onOpen → main.js가 input.setUi).
//   OLDINPUTOWN이면 뗌도 막던 옛 메뉴 그대로(비교용).
/** Mount only when the arena is selected. selectCourse(id) = the game's course-start action (false = refused). onOpen(open) = the menu took / gave back input. */
export function mountArenaMenu(art, selectCourse, onOpen = () => {}) {
  const old = !!globalThis.OLDINPUTOWN;
  const style = document.createElement("style");
  style.textContent = `
    .ridge-cup-menu{position:fixed;z-index:15;left:16px;bottom:16px;max-width:calc(100vw - 32px);color:#f3f0e3;font:13px/1.45 system-ui,sans-serif}
    .ridge-cup-menu button{font:inherit;color:inherit;background:#27342d;border:1px solid #708076;border-radius:6px;padding:7px 10px;cursor:pointer}
    .ridge-cup-menu button:hover{background:#34433a}
    .ridge-cup-menu button:focus-visible{outline:2px solid #f4d081;outline-offset:2px}
    .ridge-cup-menu .picker{background:#1b2421;border-color:#65746b;font-weight:650}
    .ridge-cup-menu .routes{position:absolute;bottom:calc(100% + 8px);left:0;width:min(19rem,calc(100vw - 32px));max-height:calc(100vh - 7rem);overflow:auto;
      background:#1b2421;border:1px solid #65746b;border-radius:9px;padding:8px;box-sizing:border-box}
    .ridge-cup-menu .routes button{width:100%;text-align:left;margin:2px 0;display:flex;gap:9px;align-items:center}
    .ridge-cup-menu .routes button[aria-current="true"]{border-color:#f4d081}
    .ridge-cup-menu .dot{display:inline-block;border-radius:50%;height:.66rem;width:.66rem;flex:none;outline:1px solid #eee8c777}
    .ridge-cup-menu .routes small{margin-left:auto;color:#c7d0c5}
    .ridge-cup-menu [hidden]{display:none!important}
  `;
  document.head.appendChild(style);
  const menu = document.createElement("div");
  menu.className = "ridge-cup-menu";
  const picker = document.createElement("button");
  picker.type = "button"; picker.className = "picker";
  picker.setAttribute("aria-expanded", "false"); picker.setAttribute("aria-controls", "ridge-cup-routes");
  const list = document.createElement("div");
  list.id = "ridge-cup-routes"; list.className = "routes"; list.hidden = true;
  list.setAttribute("aria-label", "코스");
  menu.append(list, picker);
  // 자유 등반(시안의 마지막 줄) = 코스를 고르지 않은 상태(자리는 옮기지 않는다)
  const items = [...art.routes.map(r => ({ id: r.id, name: r.name, grade: r.grade, color: r.color })), { id: null, name: "자유 등반", grade: "", color: "#b9c2bd" }];
  let cur = null;
  const buttons = items.map(it => {
    const b = document.createElement("button");
    b.type = "button";
    const dot = document.createElement("span"); dot.className = "dot"; dot.style.background = it.color; dot.setAttribute("aria-hidden", "true");
    const label = document.createElement("span"); label.textContent = it.name;
    b.append(dot, label);
    if (it.grade) { const g = document.createElement("small"); g.textContent = it.grade; b.append(g); }
    b.addEventListener("click", () => { if (selectCourse(it.id) === false) return; setCurrent(it.id); show(false); });
    list.append(b);
    return b;
  });
  const setCurrent = id => { cur = id ?? null; const it = items.find(x => x.id === cur) || items[items.length - 1]; picker.textContent = `코스 선택 · ${it.name}`; buttons.forEach((b, i) => b.setAttribute("aria-current", String(items[i].id === cur))); };
  const isOpen = () => !list.hidden;
  // 열면 지금 코스에 포커스(키보드로 바로 고른다). 닫으면 포커스를 게임 화면으로 돌려준다(단추에 남으면 Space·Enter가 단추를 다시 누른다)
  const show = open => {
    if (open === isOpen()) return;
    list.hidden = !open; picker.setAttribute("aria-expanded", String(open));
    if (open) (buttons[items.findIndex(x => x.id === cur)] || buttons[0]).focus();
    else if (menu.contains(document.activeElement)) document.activeElement.blur();
    onOpen(open);
  };
  picker.addEventListener("click", () => show(!isOpen()));
  list.addEventListener("keydown", e => {
    const k = buttons.indexOf(document.activeElement);
    const to = e.key === "ArrowDown" ? k + 1 : e.key === "ArrowUp" ? k - 1 : e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : null;
    if (to !== null) { e.preventDefault(); buttons[(to + buttons.length) % buttons.length].focus(); }
  });
  // 누름은 게임으로 넘기지 않는다(메뉴를 누른 것이 손 뻗기·점프가 되지 않게). 뗌은 막지 않는다
  for (const name of old ? ["mousedown","mouseup","pointerdown","pointerup","keydown","keyup","click","wheel","contextmenu"] : ["mousedown","pointerdown","keydown","click","wheel","contextmenu"]) {
    menu.addEventListener(name, e => e.stopPropagation());
  }
  setCurrent(null);
  document.body.appendChild(menu);
  return { el: menu, show, isOpen, setCurrent, focusFirst: () => show(true) };
}
