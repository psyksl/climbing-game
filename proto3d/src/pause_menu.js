// 일시정지 창(p3d-0.17.35 — GPT 0.17.34 검토의 시안 Ridge_Cup_HUD_Mock.html: Esc = 일시정지 · 계속하기 / 코스 선택 / 조작법 / 기록 저장 · 모양·문구는 GPT 시안).
//   창이 떠 있는 동안 게임 계산은 멈추고 입력은 이 창이 가진다(main.js가 input.setUi('pause')). 단추는 Tab·↑/↓로 옮기고 Enter·Space로 누른다.
//   act = { resume, course, help, save } — course가 없으면(능선 컵이 아닌 벽) 그 단추를 숨긴다. onOpen(open) = 창이 입력을 가져감 / 돌려줌
export function mountPause(act, onOpen = () => {}) {
  const style = document.createElement('style');
  style.textContent = `
    #p3-pause{color:#f3f0e3;background:#1b2421;border:1px solid #65746b;border-radius:11px;width:min(24rem,calc(100% - 2rem));padding:16px;font:14px/1.45 system-ui,sans-serif}
    #p3-pause::backdrop{background:#101410aa}
    #p3-pause h2{font-size:1.1rem;margin:2px 0 13px}
    #p3-pause .stack{display:grid;gap:7px}
    #p3-pause button{font:inherit;color:inherit;background:#27342d;border:1px solid #708076;border-radius:6px;padding:8px 11px;cursor:pointer;text-align:left}
    #p3-pause button:hover{background:#34433a}
    #p3-pause button:focus-visible{outline:2px solid #f4d081;outline-offset:2px}
    #p3-pause p{font-size:.86rem;margin:9px 0 0;color:#c7d0c5}
    #p3-pause [hidden]{display:none!important}
  `;
  document.head.appendChild(style);
  const dlg = document.createElement('dialog');
  dlg.id = 'p3-pause'; dlg.setAttribute('aria-labelledby', 'p3-pause-title');
  dlg.innerHTML = '<h2 id="p3-pause-title">일시정지</h2><div class="stack"><button data-a="resume">계속하기</button><button data-a="course">코스 선택</button><button data-a="help">조작법</button><button data-a="save">기록 저장</button></div><p hidden></p>';
  const note = dlg.querySelector('p'), buttons = [...dlg.querySelectorAll('button')];
  if (!act.course) dlg.querySelector('[data-a=course]').hidden = true;
  const isOpen = () => dlg.open;
  const open = (msg = '') => { note.hidden = !msg; note.textContent = msg; if (dlg.open) return; dlg.showModal(); buttons[0].focus(); onOpen(true); };
  const close = () => { if (!dlg.open) return; dlg.close(); };
  // 닫힘은 어느 길로 닫혀도(단추 · Esc · 브라우저의 취소) 한곳에서 알린다
  dlg.addEventListener('close', () => { if (dlg.contains(document.activeElement)) document.activeElement.blur(); onOpen(false); });
  dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
  for (const b of buttons) b.addEventListener('click', () => { const a = b.dataset.a; if (a === 'resume') close(); else if (a === 'save') { const r = act.save && act.save(); open(r || '지금까지의 입력 기록을 파일로 내려받았어요.'); } else { close(); if (act[a]) act[a](); } });
  dlg.addEventListener('keydown', e => {
    const k = buttons.filter(b => !b.hidden), i = k.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); k[(i + (e.key === 'ArrowDown' ? 1 : -1) + k.length) % k.length].focus(); }
  });
  document.body.appendChild(dlg);
  return { open, close, isOpen, el: dlg };
}
