"""Exact coordinate diagram of route-scoped blank bands and all authored cracks."""
import sys,json
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager,patches
R=Path(sys.argv[1]);D=json.loads((R/'piton/piton.json').read_text(encoding='utf-8'));M=json.loads((R/'mesh.json').read_text(encoding='utf-8'));V=json.loads((R/'piton/validation.json').read_text(encoding='utf-8'))
font=next((p for p in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','C:/Windows/Fonts/malgun.ttf','/System/Library/Fonts/AppleSDGothicNeo.ttc'] if Path(p).exists()),None)
if font:plt.rcParams['font.family']=font_manager.FontProperties(fname=font).get_name()
plt.rcParams['axes.unicode_minus']=False
fig,ax=plt.subplots(figsize=(12,13),constrained_layout=True);ax.set_facecolor('#f8f7f2')
outline=[M['left_outline'][0]]+M['right_outline']+list(reversed(M['outline']))[1:]+list(reversed(M['left_outline']))[1:];rock=patches.Polygon(outline,facecolor='#dbd8ce',edgecolor='#8b877c',lw=1);ax.add_patch(rock)
colors={'A':'#bb662b','B':'#167d80'}
for s in D['piton_sections']:
 rect=patches.Rectangle((s['x_from'],s['z_from']),s['x_to']-s['x_from'],s['z_to']-s['z_from'],facecolor=colors[s['route']],alpha=.15,edgecolor='none');rect.set_clip_path(rock);ax.add_patch(rect)
 ax.text(4.35 if s['route']=='A' else -5.7,(s['z_from']+s['z_to'])/2,s['id']+' 민벽\n손 턱 0',c=colors[s['route']],fontsize=11)
for f in M['features']:
 a,b=f['a'],f['b'];color=colors[f['route']];ax.plot([a[0],b[0]],[a[1],b[1]],color='#333c38',lw=4,solid_capstyle='butt')
 if f['kind']=='flake':ax.plot([a[0],b[0]],[a[1]-.05,b[1]-.05],color=color,lw=1.2)
for s in D['piton_seams']:
 p=np.array(s['points']);color=colors[s['route']];ax.plot(p[:,0],p[:,2],color=color,lw=2.1);ax.text(p[-1,0]+.1,p[-1,2]-.18,s['id'],fontsize=10,color=color)
ax.plot([0,0],[0,17.4],color='#aaa491',lw=1,ls='--');ax.text(.12,12.3,'두 바위가 만나는 모서리',rotation=90,color='#746c5d',fontsize=10)
ax.plot([-3.7,3.7],[8.3,8.3],color='#bf9429',lw=6);ax.annotate('공유 턱 8.3m\nA ↔ B 갈아타기\n정면 깊이 30cm · 수직면에 수직인 깊이 27.4cm',xy=(0,8.3),xytext=(6.4,8.5),fontsize=11,arrowprops=dict(arrowstyle='-',color='#b58b2c'),color='#87651b')
ax.plot([-3.7,3.7],[17.4,17.4],color='#394657',lw=5);ax.annotate('공유 정상 17.4m\n각 면 연속 손 턱 4.06m\n뒤로 최소 2m 평탄면 검사',xy=(2,17.4),xytext=(6.4,17.4),fontsize=11,arrowprops=dict(arrowstyle='-',color='#394657'),va='top')
ax.scatter([0],[0],s=45,c='#d1a037',marker='s');ax.text(0,-.45,'확보점: 벽 앞 1.2m',ha='center',fontsize=10)
ax.text(2.5,19.2,'A · 하켄이 많은 길',color=colors['A'],fontsize=14,ha='center',weight='bold');ax.text(-2.5,19.2,'B · 자유 등반이 많은 길',color=colors['B'],fontsize=14,ha='center',weight='bold')
lines=['실제 충돌 GLB 정적 검사','벽 위 손 자리 거부: 0 / 43','크랙: 29개 · 벌어짐 최소 6cm','각 민벽 자연 손 턱: 0','자유 구간 최대 높이 빈틈']
lines += [f"{b['id']}: {b['max_uncovered_height_gap_m']:.3f}m" for b in V['free_bands']]
lines += ['','실금은 보이는 선만 있음','충돌 홈·박힌 하켄·로프 없음','','이 그림은 설계 좌표 도면','봇·추락·사람 플레이 확인 전']
ax.text(6.4,6.7,'\n'.join(lines),fontsize=10,va='top',linespacing=1.7,color='#3f4748')
ax.set_xlim(-6.4,10.2);ax.set_ylim(-.8,20);ax.set_aspect('equal');ax.set_xticks(range(-6,7,2));ax.set_yticks(range(0,20,2));ax.set_xlabel('Blender X (m)');ax.set_ylabel('Blender Z · 높이 (m)');ax.set_title('화강암 하켄 암벽 R2 · 구간과 실금\n민벽 손 턱 수는 A·B의 X 범위를 나누어 측정',fontsize=14)
fig.savefig(R/'piton/03_Piton_Sections_Seams.png',dpi=145);plt.close(fig);print('R2_SECTION_DIAGRAM_READY')
