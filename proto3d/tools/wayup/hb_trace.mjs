// 길 하나를 돌리며 0.25초마다 몸의 옆 자리·몸 빼기·접촉을 적는다. 사용: SRC=고정사본 ROUTE=b SW=... HANDWAIT=0 PICK=1 MODE=clip node hb_trace.mjs
import path from 'path'; import { pathToFileURL } from 'url';
const SRC = process.env.SRC, m = await import(pathToFileURL(path.join(SRC, 'test/short_section.mjs')).href);
const r = process.env.ROUTE || 'b'; let t = 0, x0 = null; const f2 = v => (v >= 0 ? '+' : '') + v.toFixed(2);
const R = m.runRoute(m.ROUTES[r], { footAssist: process.env.FOOT === '1', link: true, trace: !!process.env.TRACE, onTick: (sim, x) => { t++; const K = sim.climb; if (!K.on) return; if (x0 === null) x0 = K.ref.x; if (t % 30) return;
  console.log((t / 120).toFixed(2), 'ref', f2(K.ref.x - x0), 'y', K.ref.y.toFixed(2), 'wout', (K.wout || 0).toFixed(2), 'knee', (K.kneeOut || 0).toFixed(2), 'H', K.hands.map(h => h.st[0] + (h.edge ? (h.edge.name || '?').replace('초록 ', '') : '-')).join('/'), 'F', K.feet.map(f => f.st[0] + (f.top ? (f.top.name || '?').replace('초록 ', '') : f.st === 'plant' ? 'w' : '-')).join('/'), x.cy ? 'W' : '', (K.upWhy || '')); } });
console.log(JSON.stringify(R).slice(0, 600));
