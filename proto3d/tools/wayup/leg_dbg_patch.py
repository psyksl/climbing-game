# fr_diag.mjs가 쓰는 진단 갈고리를 고정 사본에 넣는다(저장소의 src는 고치지 않는다). 사용: python3 leg_dbg_patch.py <고정 사본 폴더>
#   anat.js에 legParts(다리 판정의 항목별 값), climb.js의 legOver에 globalThis.LEGDBG 호출을 더한다. 판정 결과는 바꾸지 않는다.
import re, sys
p = sys.argv[1].rstrip('/') + '/src/'
s = open(p + 'anat.js').read()
s += '''
export function legParts(qH, hj, knee, ank, sx) {
  const L = qrot(qH, [1, 0, 0]), U = qrot(qH, [0, 1, 0]), F = qrot(qH, [0, 0, 1]), u = nrm([ank[0] - hj[0], ank[1] - hj[1], ank[2] - hj[2]]), el = Math.acos(Math.min(1, Math.max(-1, -dot(u, U))));
  const azL = Math.atan2(dot(u, L) * sx, dot(u, F)), line = el < 8 * D ? el - 25 * D : el - tabMax(LINE, azL) - HS.line * hsK(azL);
  const sh = nrm([ank[0] - knee[0], ank[1] - knee[1], ank[2] - knee[2]]), shin = Math.asin(Math.min(1, Math.max(-1, sh[1]))) - 25 * D;
  const t = nrm([knee[0] - hj[0], knee[1] - hj[1], knee[2] - hj[2]]), elT = Math.acos(Math.min(1, Math.max(-1, -dot(t, U)))), azT = Math.atan2(dot(t, L) * sx, dot(t, F));
  return { hip: hipExcess(qH, hj, knee, sx) / D, line: line / D, shin: shin / D, tw: twistOver(femurTwist(qH, hj, knee, ank, sx)) / D, elL: el / D, azL: azL / D, elT: elT / D, azT: azT / D };
}
'''
open(p + 'anat.js', 'w').write(s)
c = open(p + 'climb.js').read()
a = "const legOver = (S, hj, knee, ank, sx) => Math.max(legExcess(qArr(pelvisQ(S)), vArr(hj), vArr(knee), vArr(ank), sx), legExcess(qArr(Q().setFromAxisAngle(UP, S.body.yaw)), vArr(hj), vArr(knee), vArr(ank), sx) - CL.PELVIS_ALLOW);"
assert c.count(a) == 1, 'legOver 줄이 바뀌었다'
b = "const legOver = (S, hj, knee, ank, sx) => { const r = Math.max(legExcess(qArr(pelvisQ(S)), vArr(hj), vArr(knee), vArr(ank), sx), legExcess(qArr(Q().setFromAxisAngle(UP, S.body.yaw)), vArr(hj), vArr(knee), vArr(ank), sx) - CL.PELVIS_ALLOW); if (globalThis.LEGDBG) globalThis.LEGDBG({ r, sx, hj: hj.clone(), knee: knee.clone(), ank: ank.clone(), P: ANATDBG.legParts(qArr(pelvisQ(S)), vArr(hj), vArr(knee), vArr(ank), sx), Y: ANATDBG.legParts(qArr(Q().setFromAxisAngle(UP, S.body.yaw)), vArr(hj), vArr(knee), vArr(ank), sx) }); return r; };"
c = c.replace(a, b)
m = re.search(r"import \{[^}]*\} from './anat.js';", c); assert m, 'anat import 없음'
c = c.replace(m.group(0), m.group(0) + "\nimport * as ANATDBG from './anat.js';")
open(p + 'climb.js', 'w').write(c)
print('진단 갈고리를 넣음:', p)
