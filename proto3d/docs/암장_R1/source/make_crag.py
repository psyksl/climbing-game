"""Small granite crag R1. Original procedural geometry/textures, seed 2314.
Python 3 + numpy + Pillow; run then export_crag.py with Blender 4.3+.
Coordinates in this file and crag.json: Blender Z-up, front is -Y.
"""
import json, math, sys, hashlib
from pathlib import Path
from collections import Counter, defaultdict
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
ROOT=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
OUT=ROOT/'crag'; OUT.mkdir(parents=True,exist_ok=True)
TEX=ROOT/'textures'; TEX.mkdir(exist_ok=True)
rng=np.random.default_rng(2314)

# Distinct long, mostly smooth wall panels. Moderate slab <=4m, overhang 2m.
def profile(x,z,lane=None):
    # Broad granite panels separated by real vertical joints; no curvature aliasing on thin triangles.
    lane=lane or ('easy' if x < -3 else 'hard' if x > 3 else 'medium')
    if lane=='easy':v=.075*z
    elif lane=='medium':v=.28*min(z,4)+.055*max(0,min(z-4,4))+.25*max(0,min(z-8,3))+.045*max(0,z-11)
    else:v=.035*min(z,6)-.10*max(0,min(z-6,2))+.028*max(0,z-8)
    return v+.025*x
TOP_X=[-10,-9,-7.5,-4.5,-2,-1.5,1.5,3,4.5,7.5,9,10]
TOP_Z=[12.92,13.12,13,13,13.25,13.55,13.55,13.75,14,14,13.89,13.82]
def top(x):return float(np.interp(x,TOP_X,TOP_Z))

routes=[]; modules=[]
# Each route has a different, deliberately nonperiodic sequence and different feature shapes.
DESIGNS=[
 ('easy','쉬움 · 넓은 플레이크',-6.,(-10.,-3.),13.,[1.48,1.96,2.50,2.90,3.46,3.87,4.44,4.96,5.32,5.89,6.25,6.78,7.35,7.73,8.28,8.75,9.32,9.69,10.24,10.77,11.13,11.70,12.25,12.72]),
 ('medium','보통 · 슬랩과 절리',0.,(-3.,3.),13.55,[1.62,2.29,2.79,3.50,4.18,4.64,5.38,6.02,6.75,7.23,7.98,8.67,9.22,9.94,10.65,11.15,11.89,12.55,13.12]),
 ('hard','어려움 · 곧은 면과 짧은 처마',6.,(3.,10.),14.,[1.72,2.44,3.16,3.88,4.60,5.32,6.04,6.76,7.48,8.20,9.20,9.91,10.62,11.34,12.06,12.78,13.49])]
for ri,(rid,label,cx,bounds,height,levels) in enumerate(DESIGNS):
    route=dict(id=rid,label=label,difficulty=ri+1,corridor_center_x=cx,corridor_width_m=2.,start=[cx,-2.8,0.],top_height_m=height,hand_lips=[],rest_ledges=[],stops=[])
    route['stops'].append(dict(id='start',label='평평한 암장 앞 공터',p=route['start'],action='start',normal=[0,0,1],contact_kind='foot'))
    for j,z in enumerate(levels):
        # Changing lateral positions and widths; no aligned equal-size cutouts.
        dx=.80*math.sin(j*.73+ri*.8)+.18*math.sin(j*1.63+ri)
        w=([2.28,.84,1.47,2.65,1.06,1.85,.98][j%7] if ri==0 else [1.82,.76,2.35,1.02,1.38][j%5] if ri==1 else [1.64,.70,2.18,.92,1.23][j%5])
        depth=([.19,.09,.16,.24,.12,.18,.10][j%7] if ri==0 else [.15,.085,.19,.10,.13][j%5] if ri==1 else [.14,.08,.17,.095,.12][j%5])
        h=[.42,.24,.35,.44,.28,.37,.26][(j+ri)%7]
        typ=['flake','horizontal_crack','offset_joint','inclined_band'][(j+ri)%4]
        tilt=[.045,-.07,.015,.085,-.055,.03,-.08][(j+ri)%7]
        tilt=max(-.10/w,min(.10/w,tilt))
        if j:h=min(h,z-levels[j-1]-.16)
        if rid=='easy' and j==10:w,depth,h,typ,tilt=2.25,.32,min(.40,z-levels[j-1]-.16),'rest_ledge',0.
        m=dict(id=f'{rid}_{j+1:02}',route=rid,index=j,x=cx+dx,z=z,width=w,depth=depth,height=h,type=typ,tilt=tilt,bypass=False)
        modules.append(m)
    routes.append(route)
# One demanding 1.0m hand rise has an optional intermediate ledge, offset .82m.
# The main path stays at x~=6; the detour stays inside the same 2m corridor.
modules.append(dict(id='hard_bypass',route='hard',index=100,x=7.2,z=8.70,width=1.0,depth=.12,height=.30,type='offset_joint',tilt=.0,bypass=True))

V=[]; F=[]; FM=[]; vertex_map={}
def vertex(p):
    k=tuple(round(float(x),7) for x in p)
    if k not in vertex_map:vertex_map[k]=len(V);V.append(k)
    return vertex_map[k]
def face(points,mat=0):
    ids=[vertex(p) if not isinstance(p,int) else p for p in points]
    ids=[x for i,x in enumerate(ids) if not i or x!=ids[i-1]]
    if len(ids)>1 and ids[0]==ids[-1]:ids.pop()
    if len(set(ids))<3:return
    # Triangulated later after shared panel boundaries are split.
    F.append(ids);FM.append(mat)

# A patch row is irregular in x/z, but continues smoothly to the panel boundary.
# Its only sharp upper ledge has a single long middle edge; sloping side shoulders blend into the wall.
STRIPS=[]
for rid,label,cx,(xl,xr),height,levels in DESIGNS:
    first_face=len(F)
    prof=lambda x,z:profile(x,z,rid)
    ms=sorted([m for m in modules if m['route']==rid],key=lambda m:m['z'])
    rows=[]
    def base_row(z):
        xs=[xl,xl+(xr-xl)*.2,xl+(xr-xl)*.4,xl+(xr-xl)*.6,xl+(xr-xl)*.8,xr]
        return [(x,prof(x,z),z) for x in xs]
    rows.append(base_row(-.15))
    # Include slope breakpoints in panel boundary so shared edge subdivision is exact.
    events=[]
    for m in ms:
        x,w,z,D,h=m['x'],m['width'],m['z'],m['depth'],m['height']
        xs=[xl,x-w/2-.24,x-w/2,x+w/2,x+w/2+.27,xr]
        assert all(a<b for a,b in zip(xs,xs[1:])),m
        def patch_row(phase):
            out=[]
            for k,xx in enumerate(xs):
                taper=[0,0,1,1,0,0][k]
                zz=z + (xx-x)*m['tilt']*taper
                if phase=='bottom':zz-=h
                elif phase=='toe':zz-=h*.75
                elif phase=='shoulder':zz-=h*.48
                if phase in ['bottom','back']:amp=0
                elif phase=='toe':amp=D*.50*taper*({'flake':(1.,.78),'horizontal_crack':(.72,1.),'offset_joint':(.95,1.),'inclined_band':(.75,1.10),'rest_ledge':(1.,1.)}[m['type']][0 if k==2 else 1])
                elif phase=='shoulder':amp=D*.88*taper*({'flake':(1.,.78),'horizontal_crack':(.72,1.),'offset_joint':(.95,1.),'inclined_band':(.75,1.10),'rest_ledge':(1.,1.)}[m['type']][0 if k==2 else 1])
                else:amp=D*taper*({'flake':(1.,.78),'horizontal_crack':(.72,1.),'offset_joint':(.95,1.),'inclined_band':(.75,1.10),'rest_ledge':(1.,1.)}[m['type']][0 if k==2 else 1])
                # Unequal lip depth/angle and offset tapered foot of each flake.
                xx2=xx
                if phase=='toe' and k in [2,3]:
                    if m['type']=='flake':xx2+=w*(.20 if k==2 else -.15)
                    elif m['type']=='offset_joint':xx2+=w*.08
                    elif m['type']=='inclined_band':xx2+=w*(-.06 if k==2 else -.12)
                    else:xx2+=.035*math.sin(m['index']*2.1)
                out.append((xx2,prof(xx2,zz)-amp,zz))
            return out
        events.extend([(z-h,patch_row('bottom')),(z-h*.75,patch_row('toe')),(z-h*.48,patch_row('shoulder')),(z,patch_row('front')),(z+1e-7,patch_row('back'))])
        # The main lip is the segment between columns 2 and 3 on the front row.
        a,b=patch_row('front')[2:4]
        m['a'],m['b']=list(a),list(b)
    # At boundary, all main panels share linear z spans. Cross-section changes are explicit base rows.
    for z in [0,4,6,8,11]:
        if not any(m['z']-m['height']-.03 < z < m['z']+.03 for m in ms):events.append((z,base_row(z)))
    for _,row in sorted(events,key=lambda e:e[0]):rows.append(row)
    # Top silhouette has broad horizontal mantling edges over the route centres.
    xs=[xl,cx-1.5,cx-.65,cx+.65,cx+1.5,xr]
    rows.append([(x,prof(x,top(x)),top(x)) for x in xs])
    for r0,r1 in zip(rows,rows[1:]):
        # Regularly indexed quads maintain a single continuous shell, including the ledge top strips.
        for a,b,c,d in zip(r0[:-1],r0[1:],r1[1:],r1[:-1]):face([a,b,c,d])

    STRIPS.append({'id':rid,'first':first_face,'last':len(F),'left':[vertex(r[0]) for r in rows],'right':[vertex(r[-1]) for r in rows]})

# Join the three major wall panels through vertical joint surfaces.
# The exposed side walls are actual geology, not hundreds of spurious horizontal notches.
for left,right,xb in [(STRIPS[0],STRIPS[1],-3.),(STRIPS[1],STRIPS[2],3.)]:
    lines=[]
    zz=sorted(set(V[i][2] for S,key in [(left,'right'),(right,'left')] for i in S[key]))
    for S,key in [(left,'right'),(right,'left')]:
        old=sorted(set(S[key]),key=lambda i:V[i][2]);zs=[V[i][2] for i in old];ys=[V[i][1] for i in old]
        ids=[vertex((xb,float(np.interp(z,zs,ys)),z)) for z in zz];lines.append(ids)
        for fi in range(S['first'],S['last']):
            poly=F[fi];new=[]
            for a,b in zip(poly,poly[1:]+poly[:1]):
                new.append(a);pa,pb=V[a],V[b]
                if abs(pa[0]-xb)>1e-7 or abs(pb[0]-xb)>1e-7 or abs(pa[2]-pb[2])<1e-8:continue
                lo,hi=sorted([pa[2],pb[2]])
                mids=[i for i in ids if lo+1e-7<V[i][2]<hi-1e-7]
                new.extend(sorted(mids,key=lambda i:V[i][2],reverse=pb[2]<pa[2]))
            F[fi]=new
    for i in range(len(zz)-1):face([lines[0][i],lines[1][i],lines[1][i+1],lines[0][i+1]])

# Triangulate in projected x,z space. Ear clipping supports collinear added boundary vertices.
def tri_poly(poly,front_surface=False):
    if len(poly)==3:return [poly]
    if len(poly)==4:
        pts=np.array([V[i] for i in poly]);collinear=any(np.linalg.norm(np.cross(pts[(i+1)%4]-pts[i],pts[(i+2)%4]-pts[(i+1)%4]))<1e-9 for i in range(4))
        if not collinear:return [[poly[0],poly[1],poly[2]],[poly[0],poly[2],poly[3]]]
    c=vertex(np.mean([V[i] for i in poly],axis=0))
    return [[a,b,c] for a,b in zip(poly,poly[1:]+poly[:1])]
front=[]
for poly in F:
    for ids in tri_poly(poly,front_surface=True):
        a,b,c=np.array([V[i] for i in ids]);n=np.cross(b-a,c-a)
        if np.linalg.norm(n)>1e-9:front.append(ids)
F=front[:];FM=[0]*len(F)
# Front grid winding: x increasing, then z increasing -> points toward -Y.
# Project it to the back plane, welding the collapsed top strips.
back={i:vertex((p[0],6.8,p[2])) for i,p in enumerate(V[:])}
for tri in front:
    ids=[back[i] for i in tri[::-1]]
    if len(set(ids))<3:continue
    a,b,c=np.array([V[i] for i in ids])
    if np.linalg.norm(np.cross(b-a,c-a))>1e-9:F.append(ids);FM.append(0)
E=Counter(tuple(sorted((a,b))) for t in front for a,b in zip(t,t[1:]+t[:1]))
for tri in front:
    for a,b in zip(tri,tri[1:]+tri[:1]):
        if E[tuple(sorted((a,b)))]==1:
            face([b,a,back[a],back[b]])
# Split the collinear top/bottom cap seams at each vertical joint.
for xb in [-3.,3.]:
    for zb in [-.15,top(xb)]:
        ids=[i for i,p in enumerate(V) if abs(p[0]-xb)<1e-7 and abs(p[2]-zb)<1e-7]
        for fi,poly in enumerate(F):
            new=[]
            for a,b in zip(poly,poly[1:]+poly[:1]):
                new.append(a);pa,pb=V[a],V[b]
                if abs(pa[0]-xb)>1e-7 or abs(pb[0]-xb)>1e-7 or abs(pa[2]-zb)>1e-7 or abs(pb[2]-zb)>1e-7:continue
                lo,hi=sorted([pa[1],pb[1]])
                mid=[i for i in ids if lo+1e-7<V[i][1]<hi-1e-7]
                new.extend(sorted(set(mid),key=lambda i:V[i][1],reverse=pb[1]<pa[1]))
            F[fi]=new
# Re-triangulate added closing faces.
new=[]
for p in F:new.extend(tri_poly(p))
F=new;FM=[0]*len(F)
# Remove any zero-area triangles resulting from welded points.
F=[t for t in F if len(set(t))==3 and np.linalg.norm(np.cross(np.array(V[t[1]])-V[t[0]],np.array(V[t[2]])-V[t[0]]))>1e-9]
# Broad, irregular shoulders and a receding back silhouette outside the climbing corridors.
# All intended hand contacts and the three summit lips remain unchanged.
for i,p in enumerate(V):
    x,y,z=p;w=max(0,min(1,(abs(x)-8.5)/1.5));sg=1 if x>=0 else -1
    xn=x-sg*w*(.42*(max(z,0)/14)+.24*math.sin(max(z,0)*.47))
    zn=z*(1-w*(.17 if x>=0 else .14))
    by=max(0,min(1,(y-3.)/3.8));by=by*by*(3-2*by)
    yn=y-by*.10*zn
    V[i]=(round(xn,7),round(yn,7),round(zn,7))
# Full ground slab, no rocks/vegetation in the collider.
rock_nv,rock_nf=len(V),len(F)
p=[(-13,-9,-.36),(13,-9,-.36),(13,9,-.36),(-13,9,-.36),(-13,-9,0),(13,-9,0),(13,9,0),(-13,9,0)]
a=[vertex(q) for q in p]
for ids in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
    poly=[a[i] for i in ids];F.extend(tri_poly(poly))
FM=[0]*rock_nf+[1]*(len(F)-rock_nf)
# Independent topology sanity before export.
edges=Counter(tuple(sorted((a,b))) for tri in F for a,b in zip(tri,tri[1:]+tri[:1]))
if set(edges.values())!={2}:print('OPEN_DEBUG',[(V[a],V[b]) for (a,b),n in edges.items() if n!=2])
assert set(edges.values())=={2},Counter(edges.values())
assert len(F)<=15000,len(F)

# Route information is design intent; the portable validator replaces only the measured catalogue.
for r in routes:
    ms=sorted([m for m in modules if m['route']==r['id'] and not m['bypass']],key=lambda m:m['z'])
    for m in ms:
        p=[(a+b)/2 for a,b in zip(m['a'],m['b'])]
        n=np.array([-(m['b'][1]-m['a'][1]),m['b'][0]-m['a'][0],0.]);n=-n/np.linalg.norm(n)
        entry=dict(id=m['id'],label={'flake':'플레이크 윗모서리','horizontal_crack':'가로 틈의 위 턱','offset_joint':'어긋난 절리 턱','inclined_band':'기울어진 바위 띠','rest_ledge':'중간 쉬는 턱'}[m['type']],p=p,action='dyno' if r['id']=='hard' and abs(m['z']-9.2)<.01 else 'crimp',normal=n.tolist(),contact_kind='hand',feature_type=m['type'],lip_ref=m['id'])
        r['stops'].append(entry)
        if m['type']=='rest_ledge':r['rest_ledges'].append(dict(p=p,depth_m=m['depth'],width_m=m['width'],next_hand_height_gap_m=.52))
    cx=r['corridor_center_x'];z=r['top_height_m']
    a=[cx-1.5,profile(cx-1.5,z),z];b=[cx+1.5,profile(cx+1.5,z),z]
    r['top_edge']={'a':a,'b':b,'width_m':3.,'height_range_m':[z,z],'flat_back_depth_m':min(5.1-a[1],5.1-b[1])}
    r['stops'].append(dict(id='coping',label='두 손을 모으는 정상 모서리',p=[cx,profile(cx,z),z],action='crimp',normal=[0,-1,0],contact_kind='hand'))
    r['stops'].append(dict(id='summit',label='평평한 정상 위에 올라서기',p=[cx,profile(cx,z)+1.7,z],action='mantle',normal=[0,0,1],contact_kind='foot'))
    if r['id']=='hard':
        m=next(m for m in modules if m['bypass']);p=np.mean([m['a'],m['b']],axis=0).tolist()
        r['alternative_stops']=[dict(id=m['id'],label='1m 뛰어 잡기를 피하는 오른쪽 절리 턱',p=p,action='crimp',normal=[0,-1,0],contact_kind='hand')]
        r['bypass']={'from':'hard_10','via':'hard_bypass','to':'hard_11','lateral_offset_m':1.2,'main_vertical_gap_m':1.,'detour_vertical_gaps_m':[.5,.5]}
    r['edges']=[dict(start=a['id'],end=b['id'],mode=b['action']) for a,b in zip(r['stops'],r['stops'][1:])]
info={'id':'granite-crag-r1','revision':1,'title':'솔바람 암장','subtitle':'플레이크 · 슬랩 · 짧은 처마 — 길 셋','height':14.,'width':20.,'unit':'meter','coordinate_system':'Blender Z-up; front -Y; game=(x,z,-y)','start_position':[-6.,-3.8,0.],'goal_position':[-6.,profile(-6,13)+1.7,13.], 'center':[0,1.5,6.5],'camera':[24,-33,21], 'scale':26.,'routes':routes,'zones':[], 'status':{'geometry_checked':False,'game_checker_run':False,'human_playtest':False,'browser_frame_time_measured':False}, 'design':{'ground_width_m':26,'ground_depth_m':18,'ground_slope_deg':0,'visual_microdetail':'texture and tangent normal map only','licensed_assets':False,'route_center_separation_m':6}}
(OUT/'crag.json').write_text(json.dumps(info,ensure_ascii=False,indent=2))
(ROOT/'mesh.json').write_text(json.dumps({'vertices':V,'triangles':F,'rock_triangles':rock_nf,'materials':FM,'modules':modules,'seed':2314},separators=(',',':')))

# All maps are original procedural bitmap textures; small-scale relief never changes geometry.
def multinoise(size,seed,levels):
    rr=np.random.default_rng(seed);s=np.zeros((size,size),dtype=np.float32)
    for res,weight in levels:
        a=(rr.random((res,res))*255).astype('uint8');im=Image.fromarray(a).resize((size,size),Image.Resampling.BICUBIC)
        s+=(np.asarray(im).astype('float32')/255-.5)*weight
    return s
S=2048
broad=multinoise(S,42,[(8,.8),(22,.4),(64,.23),(200,.10)])
fine=multinoise(S,31,[(256,.35),(1024,.4),(2048,.25)])
yy,xx=np.mgrid[0:S,0:S];wx=xx/(S-1)*20-10;wz=(1-yy/(S-1))*14
stain=np.zeros((S,S),dtype=np.float32)
for cx in [-9.2,-2.5,3.25,8.2]:stain+=np.exp(-((wx-cx-.09*np.sin(wz*1.4))/.19)**2)*(.3+.7*wz/14)
base=np.array([.55,.53,.48],dtype=np.float32)
col=base[None,None,:]+broad[:,:,None]*np.array([.15,.145,.13])+fine[:,:,None]*.11
col-=stain[:,:,None]*np.array([.050,.046,.037])
# Granite feldspar crystals (colour-only). Fixed resolution, never extra triangles.
r2=np.random.default_rng(17)
speck=r2.random((S,S));col[speck>.985]+=.12;col[speck<.018]-=.14
# Broad oblique fracture traces, irregular and softly weathered.
crack=Image.new('L',(S,S),0);d=ImageDraw.Draw(crack)
for j,(z0,slope) in enumerate([(1.1,.16),(3.4,-.18),(6.3,.21),(9.5,-.15),(12.3,.1)]):
    points=[]
    for i,x in enumerate(np.linspace(-10,10,70)):
        z=z0+slope*x+.10*math.sin(x*1.8+j)+.045*math.sin(x*5+j)
        points.append((int((x+10)/20*(S-1)),int((1-z/14)*(S-1))))
    d.line(points,fill=90,width=3)
    d.line([(a+3,b+2) for a,b in points],fill=38,width=2)
for j,x0 in enumerate([-8.8,-3.7,3.6,8.5]):
    pts=[]
    for z in np.linspace(.2,14,85):
        x=x0+.20*z+.12*math.sin(z*1.7+j)
        pts.append((int((x+10)/20*(2047)),int((1-z/14)*2047)))
    d.line(pts,fill=70,width=2)
for m in modules:
    x,z,w,h=m['x'],m['z'],m['width'],m['height']
    pts=[(x-w*.55-.25,z-.13),(x-w*.5,z),(x+w*.5,z),(x+w*.5+.34,z+.15)]
    d.line([(int((a+10)/20*2047),int((1-b/14)*2047)) for a,b in pts],fill=78,width=2)
    if m['type'] in ['flake','offset_joint']:
        pts=[(x-w*.5,z),(x-w*.2,z-h*.8),(x+w*.20,z-h*.95)]
        d.line([(int((a+10)/20*2047),int((1-b/14)*2047)) for a,b in pts],fill=58,width=2)
cr=np.asarray(crack.filter(ImageFilter.GaussianBlur(.65))).astype(float)/255
col-=cr[:,:,None]*.24
# Moss is sparse near damp bottom/corners, never a physical bump.
moss=np.clip((.5-wz/4)+broad*.55,0,.22)*(np.abs(wx)>7.5)
col+=moss[:,:,None]*np.array([-.1,.045,-.08])
# Subtle chalk smears around actual contact edges, rather than painted route dots.
chalk=Image.new('L',(S,S),0);dc=ImageDraw.Draw(chalk)
for m in modules:
    a,b=m['a'],m['b'];c=np.mean([a,b],axis=0)
    # Two asymmetric traces; long fracture only partially marked.
    for k in [0,1]:
        x=c[0]+(-.18 if k==0 else .21);z=c[2]+.035
        px=(x+10)/20*S;py=(1-z/14)*S;rx=S/20*(.10+.03*(m['index']%3));ry=S/14*.045
        dc.ellipse([px-rx,py-ry,px+rx,py+ry],fill=55+10*k)
ch=np.asarray(chalk.filter(ImageFilter.GaussianBlur(3))).astype(float)/255
col=col*(1-ch[:,:,None]*.5)+np.array([.86,.85,.80])*ch[:,:,None]*.5
Image.fromarray((np.clip(col,0,1)*255).astype('uint8'),'RGB').save(TEX/'granite_basecolor.png',optimize=True)
# Tangent normals from millimetre texture relief, physically ~1.5 mm. No geometry displacement.
heightmap=multinoise(S,73,[(64,.3),(256,.25),(1024,.35),(2048,.1)])*.0015
# UV x span=20m, v span=14m; normal green points up in the bitmap's UV convention.
gy,gx=np.gradient(heightmap);nx=-gx/(20/S);ny=gy/(14/S);nz=np.ones_like(nx);norm=np.sqrt(nx*nx+ny*ny+nz*nz)
normal=np.stack([nx/norm,ny/norm,nz/norm],axis=-1)*.5+.5
Image.fromarray((normal*255).astype('uint8'),'RGB').save(TEX/'granite_normal.png',optimize=True)
rough=np.clip(.80+broad*.12-fine*.08-ch*.03,.62,.94)
Image.fromarray((rough*255).astype('uint8'),'L').save(TEX/'granite_roughness.png',optimize=True)
# Ground one 1024 set. All 3 images are embedded in the GLB.
S=1024;gn=multinoise(S,4,[(12,.5),(64,.3),(512,.2),(1024,.1)])
gc=np.array([.32,.28,.22])[None,None,:]+gn[:,:,None]*.23
Image.fromarray((np.clip(gc,0,1)*255).astype('uint8'),'RGB').save(TEX/'ground_basecolor.png',optimize=True)
Image.new('RGB',(S,S),(128,128,255)).save(TEX/'ground_normal.png',optimize=True)
Image.fromarray((np.clip(.91+gn*.08,0,1)*255).astype('uint8'),'L').save(TEX/'ground_roughness.png',optimize=True)
print(json.dumps({'vertices':len(V),'collision_triangles':len(F),'rock_triangles':rock_nf,'modules':len(modules)}))
