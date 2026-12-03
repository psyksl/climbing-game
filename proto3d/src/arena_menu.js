// 능선 컵의 코스 고르기 상자(p3d-0.17.26 — GPT가 만든 arena-menu.mjs를 그대로 옮김. 화면 왼쪽 아래 · 모양·문구는 GPT 시안)
/** Mount only when the arena is selected. Pass the game's existing course-start action. */
export function mountArenaMenu(art, selectCourse) {
  const style = document.createElement("style");
  style.textContent = `
    .ridge-cup-menu{position:fixed;z-index:15;left:16px;bottom:16px;max-width:calc(100vw - 32px);
      color:#f2e9d4;background:#1a2731f2;border:1px solid #aa9a77;border-radius:8px;
      box-shadow:0 8px 24px #10181d44;font:13px/1.45 system-ui,sans-serif}
    .ridge-cup-menu summary{padding:9px 12px;cursor:pointer;font-weight:700}
    .ridge-cup-menu summary small{color:#cbbda8;font-size:11px;font-weight:500;margin-left:6px}
    .ridge-cup-menu [role="group"]{display:grid;gap:4px;padding:0 8px 8px;
      max-height:calc(100vh - 100px);overflow:auto}
    .ridge-cup-menu button{border:1px solid #55636b;background:#293b45;color:inherit;border-radius:5px;
      cursor:pointer;padding:5px 8px;text-align:left;display:grid;grid-template-columns:10px 5.6rem 1fr;
      align-items:center;gap:7px;font:inherit}
    .ridge-cup-menu button:hover,.ridge-cup-menu button:focus-visible{background:#3f5057;outline:1px solid #eaba63}
    .ridge-cup-menu button i{width:8px;height:8px;border-radius:50%;background:var(--route-color)}
    .ridge-cup-menu button small{font-size:11px;color:#e2d5bd}
  `;
  document.head.appendChild(style);
  const menu = document.createElement("details");
  menu.className = "ridge-cup-menu";
  const summary = document.createElement("summary");
  summary.append("코스 선택");
  const selected = document.createElement("small");
  selected.textContent = "능선 컵 아레나";
  summary.append(selected);
  const list = document.createElement("div");
  list.role = "group";
  list.setAttribute("aria-label", "능선 컵 코스");
  menu.append(summary,list);
  for (const route of art.routes) {
    const button = document.createElement("button");
    button.type = "button";
    const swatch = document.createElement("i");
    swatch.setAttribute("aria-hidden","true");
    swatch.style.setProperty("--route-color",route.color);
    const title = document.createElement("b");
    title.textContent = route.name;
    const info = document.createElement("small");
    info.textContent = route.grade;
    button.append(swatch,title,info);
    button.addEventListener("click",() => {
      if (selectCourse(route.id) === false) return;
      selected.textContent = route.name;
      menu.open = false;
      document.activeElement?.blur();
    });
    list.append(button);
  }
  for (const name of ["mousedown","mouseup","pointerdown","pointerup","keydown","keyup","click","wheel","contextmenu"]) {
    menu.addEventListener(name,e => e.stopPropagation());
  }
  document.body.appendChild(menu);
  return menu;
}
