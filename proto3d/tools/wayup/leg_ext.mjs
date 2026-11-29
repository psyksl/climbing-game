// 디딘 다리가 얼마나 펴지나(스크립트 입력 — 사람 손 아님): 봇 입력(REC)을 다시 틀어, 두 손이 붙고 발이 홀드를 디딘 채 가만히 있는 상태마다 발 보조를 끄고 W를 3초 누른다 → 디딘 다리의 무릎 각(전·후), 멈춘 까닭, 손발 유지. SRC=<사본> REC=… [SW=…] [OUT=…]
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const E = process.env, ROOT = E.SRC, imp = f => import(pathToFileURL(path.join(ROOT, 'src', f)).href);
for (const k of (E.SW || '').split(',').filter(Boolean)) globalThis[k.split('=')[0]] = k.includes('=') ? +k.split('=')[1] : 1;
const { buildCharacter } = await imp('rig.js'), { makeGym } = await imp('world.js'), { makeSim } = await imp('sim.js'), THREE = await import(pathToFileURL(path.join(ROOT, 'node_modules/three/build/three.module.js')).href);
const CLIPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets_local/clips.json'), 'utf8')), world = makeGym(), R = JSON.parse(fs.readFileSync(E.REC, 'utf8')), I = R.inputs, OPT = E.OPT ? JSON.parse(E.OPT) : {};
const mk = () => { const sim = makeSim(buildCharacter(), world, CLIPS); sim.reset({ pos: R.startPos, yaw: R.startYaw }); Object.assign(sim.opt, { wallRest: false, footAssist: true, grabAssist: true, poseAssist: true, posture: 'fb', easy: !!R.easy, press: true, autoBody: true, keepHold: false, linkPose: true, planReach: true, autoGuard: true, bodyUse: false }); return sim; };
const steady = K => K.on && K.hands.every(h => h.st === 'hold') && K.feet.some(f => f.st === 'plant' && f.box && f.box.kind !== 'floor') && !K.feet.some(f => f.st === 'move' || (f.st === 'plant' && f.box && f.box.kind === 'floor'));
const Ts = []; { const sim = mk(), K = sim.climb; let last = -1e9; for (let t = 0; t < I.length; t++) { sim.step(I[t]); if (steady(K) && t - last >= +(E.GAP || 150)) { Ts.push(t + 1); last = t; } } }
const knee = (sim, f) => { const B = sim.rig.bones, s = f.i ? 'R' : 'L', w = n => B[n].getWorldPosition(new THREE.Vector3()), h = w(`upLeg.${s}`), k = w(`leg.${s}`), a = w(`foot.${s}`); return { ang: h.clone().sub(k).angleTo(a.clone().sub(k)) * 180 / Math.PI, ext: h.distanceTo(a) / 0.829 }; };
const key = K => [...K.hands.map(h => (h.st === 'hold' && h.edge ? h.edge.box.name : '-')), ...K.feet.map(f => (f.st === 'plant' && f.box ? f.box.name : '-'))].join('/');
const rows = [];
for (const T of Ts) { const sim = mk(), K = sim.climb; for (let t = 0; t < T; t++) sim.step(I[t]); sim.opt.footAssist = false; Object.assign(sim.opt, OPT); for (let k = 0; k < 60; k++) sim.step({ mx: 0, mz: 0, cxSign: 1, cmd: [] });
  const k0 = key(K), y0 = sim.body.pos.y, legs = K.feet.filter(f => f.st === 'plant' && f.box && f.box.kind !== 'floor'), a0 = legs.map(f => knee(sim, f)); let why = '', info = '';
  for (let k = 0; k < 360; k++) { sim.step({ mx: 0, mz: 0, cxSign: 1, cy: 1, cmd: [] }); why = K.upWhy || why; if (K.upInfo) info = K.upInfo.kind || String(K.upInfo); }
  for (let k = 0; k < 24; k++) sim.step({ mx: 0, mz: 0, cxSign: 1, cmd: [] });
  const same = K.on && key(K) === k0, a1 = legs.map(f => (f.st === 'plant' ? knee(sim, f) : null));
  rows.push({ T, why, info, same, on: K.on, rise: sim.body.pos.y - y0, a0, a1, lost: K.on ? k0.split('/').map((v, j) => (v !== '-' && key(K).split('/')[j] !== v ? ['왼손', '오른손', '왼발', '오른발'][j] : null)).filter(Boolean) : ['떨어짐'] }); }
if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify(rows));
const pc = (a, q) => { a = a.slice().sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))] : NaN; }, f3 = a => [0.25, 0.5, 0.75].map(q => pc(a, q).toFixed(0)).join(' / ');
const all0 = rows.flatMap(r => r.a0.map(x => x.ang)), keep = rows.filter(r => r.same), all1 = keep.flatMap(r => r.a1.filter(Boolean).map(x => x.ang)), cnt = {}; for (const r of rows) { const k = r.why || '-'; cnt[k] = (cnt[k] || 0) + 1; }
console.log(`${R.course}${E.SW ? ' [' + E.SW + ']' : ''}${E.OPT ? ' ' + E.OPT : ''}: 상태 ${rows.length} · 손발 그대로 ${keep.length} · 떨어짐 ${rows.filter(r => !r.on).length} · 오른 높이 ${f3(rows.map(r => r.rise * 100))}cm`);
console.log(`  디딘 다리의 무릎 각 25/50/75: W 전 ${f3(all0)} → W 3초 뒤(손발 그대로인 것) ${f3(all1)} · 150° 넘게 편 다리 ${all1.filter(x => x > 150).length}/${all1.length}`);
console.log('  멈춘 까닭:', Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · '), '· 까닭별 무릎 각 가운데:', Object.keys(cnt).map(k => `${k} ${pc(rows.filter(r => (r.why || '-') === k && r.same).flatMap(r => r.a1.filter(Boolean).map(x => x.ang)), 0.5).toFixed(0)}`).join(' · '));
console.log('  잃은 것:', JSON.stringify(rows.filter(r => !r.same).reduce((m, r) => { for (const x of r.lost) m[x] = (m[x] || 0) + 1; return m; }, {})));
