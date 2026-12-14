"""Precise section/seam diagram from final JSON; no assumed pitons or gameplay path."""
import sys,json,math
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager,patches
r=Path(sys.argv[1]);d=json.loads((r/'piton/piton.json').read_text(encoding='utf-8'));v=json.loads((r/'piton/validation.json').read_text(encoding='utf-8'));m=json.loads((r/'mesh.json').read_text(encoding='utf-8'));font=next((p for p in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','C:/Windows/Fonts/malgun.ttf','/System/Library/Fonts/AppleSDGothicNeo.ttc'] if Path(p).exists()),None)
if font:plt.rcParams['font.family']=font_manager.FontProperties(fname=font).get_name()
plt.rcParams['axes.unicode_minus']=False
P=np.array(m['vertices']);fig,ax=plt.subplots(figsize=(9,12),constrained_layout=True);ax.set_facecolor('#f7f6f1')
for i,(lo,hi,color,label) in enumerate([(0,4,'#e5e3d9','① 시작 크랙 띠'),(4,7.8,'#eed7a0','② 민벽 1 · 실금 두 개'),(7.8,10,'#e5e3d9','③ 쉼터 + 크랙 띠'),(10,14.6,'#ead09a','④ 민벽 2 · 옆으로 1.05m'),(14.6,17.8,'#e5e3d9','⑤ 자유 등반 런아웃')]):
 ax.axhspan(lo,hi,color=color,alpha=.72);ax.text(-5.65,(lo+hi)/2,label,fontsize=11,va='center');ax.axhline(lo,color='#bbb5a9',lw=.7)
for f in m['features']:
 a,b=f['a'],f['b'];ax.plot([a[0],b[0]],[a[1],b[1]],c='#3e3b35',lw=4,solid_capstyle='butt');ax.text(b[0]+.16,b[1],f['id'],fontsize=9,color='#655e51',va='center')
for seam in d['piton_seams']:
 p=np.array(seam['points']);ax.plot(p[:,0],p[:,2],color='#1d796e',lw=2,label='실금 · 그림만 / 충돌 홈 없음' if seam['id']=='B1a' else None);ax.text(p[-1,0]+.08,p[-1,2]-.08,seam['id'],fontsize=10,color='#126359')
ax.plot([-.8,.8],[8.45,8.45],color='#905b27',lw=6);ax.annotate('쉬는 턱 8.45m\n깊이 0.30m',xy=(0,8.45),xytext=(2.3,8.5),arrowprops=dict(arrowstyle='-',color='#905b27'),fontsize=10,color='#764b25')
ax.plot([.15,1.95],[17.8,17.8],c='#1e4354',lw=5);ax.annotate('⑥ 정상 모서리 1.81m\n뒤로 1.8m 평평한 면',xy=(1.05,17.8),xytext=(2.75,18.2),arrowprops=dict(arrowstyle='-',color='#1e4354'),fontsize=10)
ax.scatter([d['belay_position'][0]],[0],marker='s',s=45,c='#df8528',label='확보점 · 벽 앞 1.20m');ax.set_xlim(-6.2,6.3);ax.set_ylim(-.35,19);ax.set_aspect('equal');ax.set_xlabel('Blender X (m)');ax.set_ylabel('Blender Z · 높이 (m)');ax.set_xticks(range(-6,7,2));ax.set_yticks(range(0,20,2));ax.legend(loc='upper left',fontsize=9)
ax.set_title('화강암 하켄 암벽 R1 · 구간 / 실금\n민벽 자연 손 턱 0개 · 박힌 하켄은 게임이 생성\n좌표 기반 도면이며 게임 플레이 화면이 아님',fontsize=13)
fig.savefig(r/'piton/03_Piton_Sections_Seams.png',dpi=160);plt.close(fig);print('SECTION_DIAGRAM_READY')
