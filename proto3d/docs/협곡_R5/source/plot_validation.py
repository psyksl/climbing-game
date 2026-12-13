"""Exact model measurements plotted as diagnostic diagrams, not playtest screenshots."""
from pathlib import Path
import sys,json,numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager,colors,patches
r=Path(sys.argv[1]);fontfile=next((p for p in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','C:/Windows/Fonts/malgun.ttf','/System/Library/Fonts/AppleSDGothicNeo.ttc'] if Path(p).exists()),None);
if fontfile:plt.rcParams['font.family']=font_manager.FontProperties(fname=fontfile).get_name()
plt.rcParams['axes.unicode_minus']=False
v=json.loads((r/'crag/validation.json').read_text());data=json.loads((r/'checks/summit_raster.json').read_text());bounds=[0,20,32,38,40,46,90];cmap=colors.ListedColormap(['#2f713c','#9ac65c','#ffe03d','#ff9f26','#e9402f','#711b20']);norm=colors.BoundaryNorm(bounds,cmap.N)
fig,axes=plt.subplots(1,2,figsize=(12,5.8),constrained_layout=True)
for ax,name in zip(axes,['R4','R5']):
 p=data[name];xs=np.unique([q['x'] for q in p]);ys=np.unique([q['blender_y'] for q in p]);grid=np.array([q.get('slope_deg',90) for q in p]).reshape(len(xs),len(ys))[:,::-1].T
 im=ax.pcolormesh(xs,-ys[::-1],grid,cmap=cmap,norm=norm,shading='nearest');ax.add_patch(patches.Rectangle((1.5,-5.34),3,3,fill=False,lw=2,color='#1976ff',label='기존 정상 상자'))
 ax.add_patch(patches.Rectangle((3,-3.6),1.9,1,fill=False,lw=2.2,color='#0cdee3',label='폭 1m 진입 통로'))
 ax.plot([4.78,3],[-2.54,-3.84],'w--',lw=2);ax.scatter([4.78],[-2.54],c='white',edgecolors='black',s=45);ax.set_aspect('equal');ax.set_xlabel('게임 x (m)');ax.set_ylabel('게임 z (m) = −Blender Y')
 maxs=v['summit']['before' if name=='R4' else 'after']['exact_triangle_max_slope_deg'];ax.set_title(f'{name} · 표시한 진입 통로 최대 {maxs:.2f}°');ax.set_xlim(1,6);ax.set_ylim(-5.7,-1.9)
axes[1].legend(loc='lower right',fontsize=9);fig.colorbar(im,ax=axes,label='실제 충돌 삼각형 기울기 (°)',ticks=bounds,fraction=.028)
fig.suptitle('정상 동쪽 진입부: 같은 1.9m × 1m 영역 비교\n정상 상자 유지 · 걷기 한도 40° 유지 · 캐릭터 이동 재생 시험 아님',fontsize=12)
fig.savefig(r/'crag/00_R5_Summit_Compare.png',dpi=170);plt.close(fig)
cat=json.loads((r/'checks/j2_catalogue.json').read_text());h=v['j2_corner'];fig,axes=plt.subplots(1,2,figsize=(12,5.2),constrained_layout=True)
for ax,name,ids in [(axes[0],'R4',[552,542,398]),(axes[1],'R5',[h['actual_from_552']['index'],h['index'],h['actual_to_398']['index']])]:
 for index in ids:
  q=cat[name][index];a=np.array(q['a']);b=np.array(q['b']);n=np.array(q['n']);p=(a+b)/2;col='#efb20e' if name=='R5' and index==h['index'] else '#536575';ax.plot([a[0],b[0]],[a[2],b[2]],color=col,lw=5)
  ax.arrow(p[0],p[2],n[0]*.16,n[2]*.16,width=.006,head_width=.055,length_includes_head=True,color=col)
  ang=np.degrees(np.arctan2(n[2],n[0]));ax.text(p[0]-.04,p[2]-.095,f'{index}: {ang:.1f}°',fontsize=10,ha='center',color='#634900' if col=='#efb20e' else '#25323d')
 ax.set_aspect('equal');ax.grid(alpha=.15);ax.set_xlim(-2.4,-1.03);ax.set_ylim(-2.7,-1.58);ax.set_xlabel('게임 x (m)');ax.set_ylabel('게임 z (m)');ax.set_title('R4 · 제공된 막힌 모서리' if name=='R4' else 'R5 · 기존 틈 안의 50° 모서리')
axes[0].text(-2.32,-2.63,'542 → 398: 104.3°\n552 → 398: 70.4°',fontsize=10,bbox=dict(facecolor='white',edgecolor='#ddd'))
axes[1].text(-2.32,-2.63,f"실제 이웃 → 새 모서리: {h['actual_from_552']['turn_to_bridge_deg']:.2f}°\n새 모서리 → 다음 턱: {h['actual_to_398']['turn_from_bridge_deg']:.2f}°",fontsize=10,bbox=dict(facecolor='white',edgecolor='#ddd'))
fig.suptitle('J2 방향 전환 · 손 턱 방향 한도 60° 유지\n새 모서리 길이 0.366m · 깊이 0.072m · 손바닥/손가락 중점 공간 통과',fontsize=12)
fig.savefig(r/'crag/01_R5_J2_Corner.png',dpi=170);plt.close(fig)
print('R5 diagnostic figures saved')
