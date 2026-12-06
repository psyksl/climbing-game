// test/joint_mon.mjs의 JOINTDUMP(뼈 자리)를 막대 그림으로: 장면마다 뒤(벽 쪽에서 본 반대) · 옆 두 칸. 넘친 팔다리는 빨강. 출력 = PNG(브라우저로 SVG를 찍음)
// 사용: node tools/joint_stick.mjs dump.json out.png
import fs from 'fs'; import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const [inp, out] = process.argv.slice(2), D = JSON.parse(fs.readFileSync(inp, 'utf8')), W = 230, H = 300, S = 120;
const segs = [['hips', 'spine'], ['spine', 'chest'], ['chest', 'neck'], ['neck', 'head'], ['chest', 'upperArm.L'], ['upperArm.L', 'foreArm.L', 'A0'], ['foreArm.L', 'hand.L', 'A0'], ['chest', 'upperArm.R'], ['upperArm.R', 'foreArm.R', 'A1'], ['foreArm.R', 'hand.R', 'A1'], ['hips', 'upLeg.L'], ['upLeg.L', 'leg.L', 'L0'], ['leg.L', 'foot.L', 'L0'], ['foot.L', 'toe.L', 'L0'], ['hips', 'upLeg.R'], ['upLeg.R', 'leg.R', 'L1'], ['leg.R', 'foot.R', 'L1'], ['foot.R', 'toe.R', 'L1']];
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2 * Math.min(D.length, 4)}" height="${(H + 40) * Math.ceil(D.length / 4)}" style="background:#fff;font:11px sans-serif">`;
D.forEach((d, k) => { const ox = (k % 4) * W * 2, oy = Math.floor(k / 4) * (H + 40), c = d.pts.hips, cy = Math.sin(d.yaw), cz = Math.cos(d.yaw);
  const bad = { A0: /왼팔/.test(d.note), A1: /오른팔/.test(d.note), L0: /왼다리/.test(d.note), L1: /오른다리/.test(d.note) };
  for (const [view, vx] of [['뒤', 0], ['옆', W]]) { const P = n => { const p = d.pts[n], dx = p[0] - c[0], dz = p[2] - c[2], right = dx * cz - dz * cy, fwd = dx * cy + dz * cz, u = view === '뒤' ? -right : fwd; return [ox + vx + W / 2 + u * S, oy + 30 + H * 0.45 - (p[1] - c[1]) * S]; };
    svg += `<rect x="${ox + vx}" y="${oy + 20}" width="${W - 4}" height="${H}" fill="none" stroke="#ddd"/><text x="${ox + vx + 4}" y="${oy + 34}">${view}${view === '옆' ? ' (오른쪽 = 몸 앞)' : ' (왼쪽 = 몸 왼쪽)'}</text>`;
    for (const [a, b, g] of segs) { const [x1, y1] = P(a), [x2, y2] = P(b); svg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${g && bad[g] ? '#d22' : g && g[0] === 'A' ? (g === 'A0' ? '#c77' : '#58c') : '#333'}" stroke-width="${g && bad[g] ? 4 : 2.5}" stroke-linecap="round"/>`; }
    for (const n of ['foreArm.L', 'foreArm.R', 'leg.L', 'leg.R']) { const [x, y] = P(n); svg += `<circle cx="${x}" cy="${y}" r="3.5" fill="#000"/>`; } }
  svg += `<text x="${ox + 4}" y="${oy + 14}" font-weight="bold">${d.t}s ${d.mode}</text><text x="${ox + 4}" y="${oy + H + 36}" fill="#b00">${(d.note || '넘침 없음').slice(0, 70)}</text>`; });
svg += '</svg>';
const { chromium } = require('playwright'); const br = await chromium.launch(), pg = await br.newPage(); await pg.setContent(svg); await (await pg.$('svg')).screenshot({ path: out }); await br.close(); console.log(out, D.length, '장면');
