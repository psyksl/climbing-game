"""R2: closed explicit pocket mesh; no Boolean cuts or hand-lip filtering.
Python 3.10+, NumPy. Coordinates: Blender Z-up, front -Y.
"""
import sys, json, math
from pathlib import Path
from dataclasses import dataclass
from collections import Counter
import numpy as np
from earcut_vendor import earcut

R=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
for n in ['piton','checks']:(R/n).mkdir(parents=True,exist_ok=True)
outline=[(-5.7,16.6),(-5.2,17.7),(-4.6,18.2),(-4,18.1),(-3.7,17.4),(0,17.4),(3.7,17.4),(4,17.8),(4.7,18.7),(5.35,18.25),(5.8,17.6),(6,16.9)]
left=[(-5.65,-.2),(-5.9,1.4),(-5.7,4),(-6.25,6.8),(-6.1,8.3),(-5.9,9.5),(-6.3,12.5),(-5.9,15.6),outline[0]]
right=[(5.7,-.2),(6.1,2.2),(5.9,4.8),(6.4,7.2),(6.2,8.3),(6.05,10.4),(6.35,13),(6.1,15.4),outline[-1]]
def front(x,z,upper=False):return .04*z+.45*abs(x)+(.30 if upper and abs(x)<=3.7000001 else 0)
def normal(x):
 q=np.array([.45 if x>=0 else -.45,-1,.04]);return (q/np.linalg.norm(q)).tolist()
def feature(fid,route,band,cx,cz,L,angle,kind='crack',opening=(.08,.10),depth=(.11,.14)):
 a=math.radians(angle);u=np.array([math.cos(a),math.sin(a)]);c=np.array([cx,cz]);p=c-u*L/2;q=c+u*L/2
 return dict(id=fid,route=route,band=band,center=[cx,cz],a=p.tolist(),b=q.tolist(),xz_length_m=L,tilt_deg=angle,kind=kind,opening=list(opening),depth_ends=list(depth),end_taper_m=.085)
F=[]
def add(route,band,rows):
 for i,row in enumerate(rows):F.append(feature(f'{band}_{i+1}',route,band,*row))
add('A','A_start',[(1.6,1.55,.8,25),(2.1,2.25,.45,-20,'flake'),(1.7,2.95,1.25,0),(1.3,3.55,.9,-10,'crack',(.06,.08))])
add('A','A_middle',[(1.7,8,.8,15),(1.9,8.95,.35,25,'flake'),(1.5,9.5,1.1,-10,'crack',(.07,.08))])
add('A','A_runout',[(2.6,14.85,.45,-20),(3.1,15.65,.8,25),(2.65,16.4,.35,-25,'flake'),(2.15,17.15,1.25,5)])
add('B','B_lower',[(-1.65,1.7,.45,-25),(-2.1,2.45,.35,15,'flake'),(-1.6,3.25,1.2,-5),(-1.15,4.05,.5,30),(-1.65,4.8,.35,-20,'flake'),(-2.2,5.6,1.3,5),(-1.7,6.4,.5,-30),(-1.2,7.05,.35,20,'flake'),(-1.7,7.85,.6,0)])
add('B','B_middle',[(-1.8,9.05,.5,25),(-1.3,9.85,.35,-20,'flake'),(-1.75,10.65,.8,0),(-2.15,11.05,.3,-25)])
add('B','B_runout',[(-1.6,14.25,.6,25),(-2.1,15.05,.35,-20,'flake'),(-1.6,15.85,1.2,0),(-1.15,16.55,.45,-30),(-1.65,17.2,.35,20)])

@dataclass
class Point:
 x:float
 y:float
 offset:float=0
 back:float=0
 def __post_init__(self):self.x=float(self.x);self.y=float(self.y)

V=[];T=[];M=[];VM={}
def vertex(p):
 k=tuple(round(float(q),6) for q in p)
 if k not in VM:VM[k]=len(V);V.append(k)
 return VM[k]
def tri(points,mat=0,want=None):
 p=np.array(points);n=np.cross(p[1]-p[0],p[2]-p[0])
 if np.linalg.norm(n)<1e-10:return
 if want is not None and np.dot(n,want)<0:points=[points[0],points[2],points[1]]
 ids=[vertex(p) for p in points]
 if len(set(ids))==3:T.append(ids);M.append(mat)
def quad(p,want,mat=0):tri([p[0],p[1],p[2]],mat,want);tri([p[0],p[2],p[3]],mat,want)
def mouth(f):
 a=np.array(f['a']);b=np.array(f['b']);u=(b-a)/np.linalg.norm(b-a);oa,ob=f['opening'];da,db=f['depth_ends'];t=f['end_taper_m'];off=-.05 if f['kind']=='flake' else 0
 points=[Point(*(a-u*t+np.array([0,oa*.5]))),Point(*a,off,da),Point(*b,off,db),Point(*(b+u*t+np.array([0,ob*.5]))),Point(*(b+[0,ob]),0,db),Point(*(a+[0,oa]),0,da)]
 # A single planar back wall prevents artificial upward-facing internal ridges.
 for p in points:p.back=float(da+(p.x-a[0])/(b[0]-a[0])*(db-da))
 return points
def patch(f):
 a=np.array(f['a']);b=np.array(f['b']);u=(b-a)/np.linalg.norm(b-a);v=np.array([-u[1],u[0]])
 return [Point(*(a-u*.13-v*.30)),Point(*(b+u*.13-v*.30)),Point(*(b+u*.13+v*.22)),Point(*(a-u*.13+v*.22))]
def xyz(p,up=False,back=False):return [p.x,front(p.x,p.y,up)+(p.back if back else p.offset),p.y]
def build_panel(poly,features,up):
 holes=[];wanted=[0,-1,0]
 for f in features:
  h=mouth(f);outer=patch(f) if f['kind']=='flake' else h;holes.append(outer)
  if f['kind']=='flake':
   for t in earcut(outer,[h]):tri([xyz(p,up) for p in t],0,wanted)
  for a,b in zip(h,h[1:]+h[:1]):
   quad([xyz(a,up),xyz(b,up),xyz(b,up,True),xyz(a,up,True)],[-(b.y-a.y),0,b.x-a.x],1)
  for t in earcut(h,[]):tri([xyz(p,up,True) for p in t],1,wanted)
 for t in earcut([Point(*p) for p in poly],holes):tri([xyz(p,up) for p in t],0,wanted)

for route in ['A','B']:
 lowerpoly=[(0,-.2)]+[p for p in right if p[1]<=8.3]+[(0,8.3)] if route=='A' else [p for p in left if p[1]<=8.3]+[(0,8.3),(0,-.2)]
 build_panel(lowerpoly,[f for f in F if f['route']==route and f['center'][1]<8.3],False)
 lo,hi=(0,3.7) if route=='A' else (-3.7,0)
 build_panel([(lo,8.3),(hi,8.3),(hi,17.4),(lo,17.4)],[f for f in F if f['route']==route and f['center'][1]>8.3],True)
build_panel([(-3.7,8.3),(-3.7,17.4)]+list(reversed([p for p in outline if p[0]<-3.7]))+list(reversed([p for p in left if 8.3<=p[1]<16.6])),[],False)
build_panel([(3.7,8.3)]+[p for p in right if p[1]>=8.3]+list(reversed([p for p in outline if 3.7<=p[0]<6])),[],False)
# Shallow shared ledge, split at the arete. Continuous surface, 27.4cm normal depth.
for a,b in [(-3.7,0),(0,3.7)]:quad([[a,front(a,8.3),8.3],[b,front(b,8.3),8.3],[b,front(b,8.3,True),8.3],[a,front(a,8.3,True),8.3]],[0,0,1])
for x in [-3.7,3.7]:quad([[x,front(x,8.3),8.3],[x,front(x,8.3,True),8.3],[x,front(x,17.4,True),17.4],[x,front(x,17.4),17.4]],[1 if x<0 else -1,0,0])
# Roof segments, back, side caps and bottom complete one closed solid.
for (x,z),(xx,zz) in zip(outline,outline[1:]):
 central=x>=-3.7 and xx<=3.7
 quad([[x,front(x,z,central),z],[xx,front(xx,zz,central),zz],[xx,6,zz],[x,6,z]],[0,0,1])
backpoly=[Point(*left[0]),Point(*right[0])]+[Point(*p) for p in right[1:]]+[Point(*p) for p in list(reversed(outline))[1:]]+[Point(*p) for p in list(reversed(left))[1:-1]]
for t in earcut(backpoly,[]):tri([[p.x,6,p.y] for p in t],0,[0,1,0])
for side,want in [(left,[-1,0,0]),(right,[1,0,0])]:
 for (x,z),(xx,zz) in zip(side,side[1:]):quad([[x,front(x,z),z],[x,6,z],[xx,6,zz],[xx,front(xx,zz),zz]],want)
for a,b in [(left[0][0],0),(0,right[0][0])]:quad([[a,front(a,-.2),-.2],[b,front(b,-.2),-.2],[b,6,-.2],[a,6,-.2]],[0,0,-1])
# Broad outer flanks fold into uneven rock masses. Active climbing faces remain exact planes.
# Split before bending: no artificial triangles bridge a geological crease.
for cut in [-5.2,-4.3,-3.7,3.7,4.3,5.2]:
 sourceV=list(V);sourceT=T;sourceM=M;T=[];M=[]
 for ids,mat in zip(sourceT,sourceM):
  points=[np.array(sourceV[i]) for i in ids]
  if min(p[0] for p in points)>=cut-1e-9 or max(p[0] for p in points)<=cut+1e-9:tri(points,mat);continue
  for keep in [-1,1]:
   clipped=[]
   for p,q in zip(points,points[1:]+points[:1]):
    a=(p[0]-cut)*keep>=-1e-9;b=(q[0]-cut)*keep>=-1e-9
    if a:clipped.append(p)
    if a!=b:clipped.append(p+(q-p)*(cut-p[0])/(q[0]-p[0]))
   for i in range(1,len(clipped)-1):tri([clipped[0],clipped[i],clipped[i+1]],mat)
for i,(x,y,z) in enumerate(V):
 shift=float(np.interp(x,[-7,-5.2,-4.3,-3.7,3.7,4.3,5.2,7],[.12,-.20,.48,0,0,.55,-.12,.22]))
 weight=(6-y)/(6-front(x,z))
 V[i]=(x,y+shift*weight,z)
VM={tuple(round(q,6) for q in p):i for i,p in enumerate(V)}
# Resolve every collinear boundary point before export (earcut removes some collinear nodes).
old=np.array(V);NT=[];NM=[]
for t,m in zip(T,M):
 perimeter=[];split=False
 for i in range(3):
  a,b=t[i],t[(i+1)%3];u=old[b]-old[a];den=np.dot(u,u);v=old-old[a];s=v@u/den;distance=np.linalg.norm(v-s[:,None]*u,axis=1);ids=np.where((s>1e-7)&(s<1-1e-7)&(distance<3e-6))[0];ids=sorted(ids,key=lambda q:s[q]);perimeter.append(a);perimeter.extend(ids);split|=len(ids)>0
 if not split:NT.append(t);NM.append(m);continue
 center=vertex(old[t].mean(axis=0))
 for a,b in zip(perimeter,perimeter[1:]+perimeter[:1]):NT.append([a,b,center]);NM.append(m)
T=[[int(v) for v in t] for t in NT];M=NM
edges=Counter(tuple(sorted((t[k],t[(k+1)%3]))) for t in T for k in range(3))
bad=[e for e,c in edges.items() if c!=2]
if bad:raise RuntimeError(f'Open/nonmanifold edges: {len(bad)} {[(V[a],V[b],edges[(a,b)]) for a,b in bad[:8]]}')
volume=sum(np.dot(V[a],np.cross(V[b],V[c]))/6 for a,b,c in T)
assert volume>0
bands=[dict(id='A_start',route='A',center_x=1.6,z_from=0,z_to=4,initial=True),dict(id='A_middle',route='A',center_x=1.6,z_from=7.8,z_to=10),dict(id='A_runout',route='A',center_x=2.65,z_from=14.6,z_to=17.4),dict(id='B_lower',route='B',center_x=-1.65,z_from=0,z_to=8.3,initial=True),dict(id='B_middle',route='B',center_x=-1.65,z_from=8.3,z_to=11.5),dict(id='B_runout',route='B',center_x=-1.65,z_from=14,z_to=17.4)]
sections=[dict(id='A1',route='A',x_from=0,x_to=6.5,z_from=4,z_to=7.8,seams=['A1a','A1b']),dict(id='A2',route='A',x_from=0,x_to=6.5,z_from=10,z_to=14.6,seams=['A2a','A2b']),dict(id='B2',route='B',x_from=-6.5,x_to=0,z_from=11.5,z_to=14,seams=['B2a'])]
seams=[]
for s in sections:
 for j,sid in enumerate(s['seams']):
  low=s['z_from']-.3;high=s['z_to']-.2;points=[];normals=[];count=math.ceil((high-low)/.28)
  for i in range(count+1):
   t=i/count;z=low+(high-low)*t
   if s['id']=='A2':x=1.075+j*1.05+t+ .008*math.sin(t*math.pi*4)+.002*math.sin(t*math.pi*7)
   elif s['id']=='A1':x=1.075+j*1.05+.02*math.sin(t*math.pi*3)
   else:x=-1.65+.02*math.sin(t*math.pi*3)
   points.append([x,front(x,z,z>8.3),z]);normals.append(normal(x))
  seams.append(dict(id=sid,section=s['id'],route=s['route'],points=points,normals=normals,visual_width_m=.009,collision_geometry=False))
J=dict(id='granite-piton-r2',revision=2,title='화강암 두 갈래 하켄 암벽',subtitle='A 하켄 길 · B 자유 길 · 8.3m 공유 턱',height=18.7,width=12.7,unit='meter',coordinate_system='Blender Z-up; front -Y; game=(x,z,-y)',start_position=[1.6,-1.68,0],goal_position=[0,2.796,17.4],belay_position=[0,-1.2,0],piton_sections=sections,piton_seams=seams,routes=[],design=dict(free_bands=bands,rest=dict(id='rest_common',z=8.3,depth_m=.30,normal_depth_m=.30/math.sqrt(1+.45**2),x_from=-3.7,x_to=3.7),summit=dict(height_m=17.4,flat_x_from=-3.7,flat_x_to=3.7,flat_back_y=6),arete_turn_deg=2*math.degrees(math.atan(.45)),route_combinations=['A1→A2','A1→B2','B1→A2','B1→B2'],scope='Blank counts apply to route half-face X bounds; other route may have holds at the same height.'),status=dict(geometry_checked=False,game_piton_bot_run=False,rope_fall_test=False,human_playtest=False,game_fps_measured=False))
MESH=dict(vertices=V,triangles=T,face_materials=M,features=F,outline=outline,left_outline=left,right_outline=right,source_topology=dict(edges=len(edges),open_nonmanifold=len(bad),signed_volume_m3=volume))
(R/'mesh.json').write_text(json.dumps(MESH,separators=(',',':')),encoding='utf-8')
(R/'piton/piton.json').write_text(json.dumps(J,indent=2,ensure_ascii=False),encoding='utf-8')
print(json.dumps(dict(vertices=len(V),triangles=len(T),features=len(F),source_closed=True,volume=volume)))
