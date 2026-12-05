"""Generate the alley map art and render it using Blender 4.3."""
import argparse
import json
import math
from pathlib import Path
import random
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

root = Path(__file__).resolve().parent
args = argparse.ArgumentParser()
args.add_argument('--draft', action='store_true')
options = args.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
random.seed(1734)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

def material(name, color, roughness=.7, metallic=0, emission=0, grain=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    p = mat.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = roughness
    p.inputs['Metallic'].default_value = metallic
    if emission:
        p.inputs['Emission Color'].default_value = (*color, 1)
        p.inputs['Emission Strength'].default_value = emission
    if grain:
        # The render uses procedural grain. GLB keeps the authored material colors.
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        coords = nodes.new('ShaderNodeTexCoord')
        noise = nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = grain
        noise.inputs['Detail'].default_value = 3
        links.new(coords.outputs['Object'], noise.inputs['Vector'])
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .20
        bump.inputs['Distance'].default_value = .013
        links.new(noise.outputs['Fac'], bump.inputs['Height'])
        links.new(bump.outputs['Normal'], p.inputs['Normal'])
    return mat

mortar = material('Dark recessed mortar', (.185,.153,.127), grain=37)
bricks = [material(f'Kiln brick {i+1:02}', (v, .51*v, .34*v), grain=39) for i,v in enumerate((.26,.304,.34,.365,.405,.445,.49,.52))]
stuccos = [material(f'Patched stucco {i+1}', (.52*k,.45*k,.32*k), grain=26) for i,k in enumerate((.81,.94,1.01,1.08))]
stones = [material(f'Sandstone {i+1}', (.40*k,.31*k,.204*k), grain=45) for i,k in enumerate((.79,.91,1,1.09,1.22))]
plinth = material('Rough concrete', (.205,.222,.213), grain=40)
iron = material('Graphite iron', (.059,.077,.083), .34, .67)
copper = material('Aged zinc', (.221,.30,.284), .42, .47)
teal = material('Oxidized window frame', (.062,.157,.15), .47, .27)
glass = material('Lit wired glass', (.91,.48,.177), .38, emission=.65)
glass_dark = material('Upper window glass', (.078,.130,.147), .32, .37)
rust = material('Oxide edge', (.31,.11,.061), .68)
awning = material('Patinated awning', (.129,.244,.227), .52, .38, grain=38)
white = material('Enamel lettering', (.91,.79,.56), .47)
pole = material('Blackened wood', (.129,.088,.057), grain=38)
asphalt = material('Damp asphalt', (.073,.090,.096), .65, grain=38)
pavers = [material(f'Basalt paving {i+1}', (.102*k,.112*k,.117*k), .58, grain=47) for i,k in enumerate((.73,.87,1,1.1,1.24))]
water = material('Wet pavement patches', (.046,.061,.067), .12, .25)
leaf = [material(f'Foliage {i+1}',c) for i,c in enumerate(((.074,.146,.059),(.119,.232,.080),(.178,.281,.101)))]
pot = material('Terracotta', (.40,.174,.10), grain=37)
building_context = material('Neighbor lime render', (.25,.292,.29), grain=22)
batches = {}
mesh_group = 'Architecture'

def mesh(name, vertices, faces, mat, batch=False):
    if batch:
        key = (mesh_group, mat.name)
        verts, polys = batches.setdefault(key, ([], []))
        offset = len(verts)
        verts.extend(vertices)
        polys.extend([tuple(offset+index for index in face) for face in faces])
        return
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj['group'] = mesh_group
    return obj

def prism(name, front, back, mat, batch=False, bevel=0):
    n = len(front)
    faces = [tuple(range(n-1,-1,-1)), tuple(range(n,n*2))]
    faces.extend((i, (i+1)%n, (i+1)%n+n, i+n) for i in range(n))
    obj = mesh(name, front+back, faces, mat, batch)
    if bevel and obj:
        b = obj.modifiers.new('Rounded exposed edges', 'BEVEL')
        b.width = bevel
        b.segments = 2
        b = obj.modifiers.new('Corner normals','WEIGHTED_NORMAL')
    return obj

def signed_area(points):
    return sum(x*b-y*a for (x,y),(a,b) in zip(points,points[1:]+points[:1]))

def profile(name, points, y0, y1, mat, batch=False, bevel=0):
    if signed_area(points)>0:
        points=points[::-1]
    return prism(name, [(x,y0,z) for x,z in points], [(x,y1,z) for x,z in points], mat, batch, bevel)

def plan(name, points, bottom, top, mat, batch=False, bevel=0):
    if signed_area(points)<0:
        points=points[::-1]
    return prism(name, [(x,y,bottom) for x,y in points], [(x,y,top) for x,y in points], mat, batch, bevel)

def box(name, lo, hi, mat, batch=False, bevel=0):
    x,y,z = lo
    a,b,c = hi
    return profile(name, [(x,z),(a,z),(a,c),(x,c)], y,b,mat,batch,bevel)

def tube(name, points, diameter, mat, sides=10):
    for index, (a,b) in enumerate(zip(points, points[1:])):
        direction = Vector(b)-Vector(a)
        bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=diameter/2, depth=direction.length, location=(Vector(a)+Vector(b))/2)
        obj = bpy.context.object
        obj.name = name if len(points)==2 else f'{name} {index+1:02}'
        obj.rotation_euler = direction.to_track_quat('Z','Y').to_euler()
        obj.data.materials.append(mat)
        obj['group'] = mesh_group

def sign(name, label, position, size, mat, align='CENTER'):
    data = bpy.data.curves.new(name, 'FONT')
    data.body = label
    data.align_x = align
    data.size = size
    data.extrude = .0014
    data.space_character = 1.18
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location, obj.rotation_euler = position, (math.pi/2,0,0)
    obj.data.materials.append(mat)
    obj['group'] = mesh_group
    return obj

# The front elevation is woven around a real arch opening and a recessed doorway.
left, corner, right = -3.71, 2.71, 3.64
cx, spring, radius, sill = -1.65, 2.145, .665, 1.47
door_left, door_right, door_top = .66, 2.06, 2.46

def arch_width(z):
    return radius if z <= spring else math.sqrt(max(0,radius**2-(z-spring)**2))

def facade_slots(z0,z1,clear=0):
    slots=[]
    if z0 >= sill-.0001 and z1 <= spring+radius+.00001:
        slots.append((cx-arch_width(z0)-clear,cx+arch_width(z0)+clear,cx-arch_width(z1)-clear,cx+arch_width(z1)+clear))
    if z1 <= door_top+.0001:
        slots.append((door_left,door_right,door_left,door_right))
    return slots

bands = sorted(set([0,sill,spring,spring+radius,door_top,3.36]+[i*.084 for i in range(1,40)]))
for z0,z1 in zip(bands,bands[1:]):
    gaps = [(left,left,left,left), *facade_slots(z0,z1), (corner,corner,corner,corner)]
    for a,b in zip(gaps,gaps[1:]):
        profile('Facade with recessed openings',[(a[1],z0),(b[0],z0),(b[2],z1),(a[3],z1)],0,1.25,mortar,True)
plan('Chamfered masonry corner',[(corner,0),(right,.83),(right,3.45),(corner,3.45)],.04,3.36,mortar)
box('Covered interior mass',(left,1.24,0),(corner,3.45,3.36),mortar)
box('Dark window cavity',(cx-.72,.196,1.43),(cx+.72,.221,2.82),pole)

def brick_course(z0,z1,row):
    x = left + (-.245 if row%2 else -.015)
    gap = [(left,left,left,left), *facade_slots(z0-.00001,z1+.00001,.04), (corner,corner,corner,corner)]
    while x < corner:
        width = random.uniform(.22,.355)
        a,b = x+.006,x+width-.006
        for g,h in zip(gap,gap[1:]):
            c,d=max(a,g[1]),min(b,h[0])
            e,f=max(a,g[3]),min(b,h[2])
            if min(d-c,f-e)>.025:
                depth = random.uniform(.027,.037)
                profile('Offset brick',[(c,z0),(d,z0),(f,z1),(e,z1)],-depth,.003,random.choice(bricks),True)
        x += width

for row in range(37):
    z0 = .252 + row*.084
    if z0<3.33:
        zs = sorted(set([z0+.005,z0+.079]+[z for z in (sill,spring,spring+radius,door_top) if z0+.005<z<z0+.079]))
        for a,b in zip(zs,zs[1:]):
            brick_course(a,b,row)
for row in range(37):
    z = .25 + row*.084
    for j in range(5):
        a,b = max(0,(j-(row%2)*.48)/4+.006), min(1,(j+1-(row%2)*.48)/4-.006)
        if b-a>.02:
            p=lambda k,d:(corner+(right-corner)*k+d*.66,.83*k-d*.75)
            plan('Chamfer bricks', [p(a,0),p(b,0),p(b,.039),p(a,.039)],z,z+.073,random.choice(bricks),True)
box('Weathered base course',(left-.018,-.063,.015),(corner,-.008,.255),plinth,bevel=.017)

# Arched reveal, radial stones, split upper fanlight and inset sill.
for i in range(15):
    a,b = i*math.pi/15+.009,(i+1)*math.pi/15-.009
    mid=(a+b)*.5
    def polar(r,t): return (cx+r*math.cos(t),spring+r*math.sin(t))
    inner=.655
    outer=.808+(.029 if i==7 else 0)
    points=[polar(inner,a),polar(outer,a),polar(outer,mid),polar(outer,b),polar(inner,b),polar(inner,mid)]
    profile(f'Arch voussoir {i+1:02}',points,-.117 if i!=7 else -.155,.025,stones[(i*3)%len(stones)],bevel=.006)
for side in [-1,1]:
    for i in range(5):
        x0,x1=sorted([cx+side*.651,cx+side*.807])
        z=1.49+i*.131
        box(f'Masonry jamb {side} {i}',(x0,-.104,z),(x1,.028,z+.124),stones[i],bevel=.007)
outer_window=[(cx-.627,1.493),(cx+.627,1.493)]+[(cx+.627*math.cos(i*math.pi/24),spring+.627*math.sin(i*math.pi/24)) for i in range(25)]
profile('Inlaid amber glazing',outer_window,.152,.171,glass)
arch_path=[(cx-.632,.133,1.49),(cx-.632,.133,spring)]+[(cx-.632*math.cos(i*math.pi/24),.133,spring+.632*math.sin(i*math.pi/24)) for i in range(1,25)]+[(cx+.632,.133,1.49)]
tube('Arched painted sash',arch_path,.046,teal,8)
for x in [cx-.314,cx,cx+.314]:
    box('Glazing mullion',(x-.015,.114,1.47),(x+.015,.149,spring+math.sqrt(.62**2-(x-cx)**2)),teal,bevel=.003)
for z in [1.51,1.823,2.137]:
    box('Horizontal window rail',(cx-.634,.106,z),(cx+.634,.151,z+.031),teal,bevel=.004)

# Architecturally plausible faces shared by the visual model and the contact layout.
spec = json.loads((root/'alley-map.json').read_text())
surface_mats = {'sandstone':stones[3], 'concrete':plinth, 'steel':iron, 'brick':bricks[6]}
for item in spec['features']:
    box(item['id'],item['min'],item['max'],surface_mats[item['material']],bevel=item['bevel'])

box('Shop threshold',(.57,-.179,.006),(2.18,.13,.094),plinth,bevel=.016)
box('Inset shop frame',(.648,.20,.092),(2.07,.299,2.482),teal,bevel=.013)
box('Shop low glazing',(.716,.179,.56),(1.997,.202,2.402),glass,bevel=.005)
box('Shop transom',(.709,.152,2.08),(2.003,.195,2.136),teal,bevel=.004)
box('Service doors center seam',(1.337,.146,.135),(1.394,.191,2.137),teal,bevel=.004)
for x in [.714,1.402]:
    box('Door kick panel',(x,.149,.14),(x+.594,.192,.573),teal,bevel=.017)
for x in [1.28,1.454]:
    tube('Door pull',[(x,.086,.909),(x,.086,1.184)],.022,iron)
box('Sign enamel plate',(.59,-.133,2.489),(2.139,-.074,2.674),teal,bevel=.013)
sign('Shop name','SEOWON   REPAIR',(1.365,-.14,2.544),.099,white)

# Sloped corrugated zinc awning over the left service section.
awning_poly=[(-3.52,-.074,2.95),(-2.38,-.074,2.95),(-2.49,-.932,2.729),(-3.42,-.932,2.729)][::-1]
prism('Tapered sloped awning shell',[(x,y,z-.033) for x,y,z in awning_poly],awning_poly,awning,bevel=.012)
for i in range(11):
    a = (i+.5)/11
    x=-3.52+(3.52-2.38)*a
    tip=-3.42+(3.42-2.49)*a
    tube('Pressed seam',[(x,-.071,2.951),(tip,-.925,2.73)],.022,copper,7)
tube('Awning rolled lip',[(-3.435,-.921,2.708),(-2.485,-.921,2.708)],.061,copper)
for x in [-3.367,-2.624]:
    tube('Awning diagonal brace',[(x,-.113,2.324),(x,-.83,2.712),(x,-.112,2.915)],.037,iron)

# Slab and roof turn the corner. A gap between railings opens onto the landing.
deck=[(-3.76,-.04),(2.637,-.04),(3.722,.76),(3.72,3.6),(-3.76,3.6)]
plan('Chamfered terrace slab',deck,3.288,3.446,plinth,bevel=.025)
cap=[(-3.84,-.115),(2.662,-.115),(3.799,.735),(3.798,3.63),(-3.84,3.63)]
plan('Terrace stone coping',cap,3.443,3.50,stones[2],bevel=.010)
for i in range(15):
    for j in range(4):
        x=-3.687+i*.419+((j%2)*.11)
        y=.061+j*.414
        if x+.392>3.50 or (x>2.59 and y<.57):
            continue
        box('Terrace staggered tile',(x,y,3.50),(x+.403,y+.394,3.516),stones[(i+j)%len(stones)],True)

def railing(points):
    for a,b in zip(points,points[1:]):
        length=math.hypot(b[0]-a[0],b[1]-a[1])
        count=max(1,round(length/.173))
        for i in range(count+1):
            t=i/count
            x,y=(a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]))
            d=.041 if i in [0,count] else .016
            box('Steel baluster',(x-d/2,y-d/2,3.498),(x+d/2,y+d/2,4.164),iron,True)
        for h,d in [(4.162,.048),(3.64,.031)]:
            tube('Terrace railing',[(a[0],a[1],h),(b[0],b[1],h)],d,iron,8)
railing([(-3.67,1.79),(-3.67,.123),(-.074,.123)])
railing([(1.325,.123),(2.59,.123),(3.53,.843),(3.53,2.14)])

upper=[(-3.61,1.65),(1.76,1.65),(2.622,2.24),(2.622,3.77),(-3.61,3.77)]
plan('Setback second floor',upper,3.51,5.55,stuccos[2],bevel=.045)
plan('Parapet curb',[(-3.72,1.55),(1.82,1.55),(2.734,2.17),(2.734,3.84),(-3.72,3.84)],5.52,5.642,plinth,bevel=.022)
plan('Zinc edge profile',[(-3.755,1.509),(1.85,1.509),(2.772,2.142),(2.772,3.855),(-3.755,3.855)],5.631,5.685,copper,bevel=.013)
for x,w in [(-2.96,.79),(-1.73,.81),(-.49,.77)]:
    box('Upper window surround',(x-.045,1.599,4.162),(x+w+.048,1.654,5.164),stones[1],bevel=.023)
    box('Upper dark pane',(x+.011,1.579,4.229),(x+w-.013,1.607,5.094),glass_dark,bevel=.012)
    for a in [x,x+w*.5,x+w-.02]:
        box('Upper frame',(a-.017,1.548,4.225),(a+.02,1.581,5.100),teal,bevel=.003)
    for z in [4.225,4.665,5.08]:
        box('Upper sash rail',(x-.025,1.546,z),(x+w+.025,1.582,z+.037),teal,bevel=.003)
    box('Upper stone stool',(x-.089,1.512,4.135),(x+w+.088,1.647,4.194),stones[2],bevel=.008)
box('Terrace door',(.721,1.594,3.52),(1.626,1.655,5.149),teal,bevel=.021)
box('Terrace door glass',(.827,1.561,3.925),(1.519,1.600,5.010),glass_dark,bevel=.012)
box('Terrace door pull',(1.45,1.513,4.24),(1.478,1.564,4.41),copper,bevel=.006)

# Service hardware, aging patches and bustle at street level.
tube('Copper rainwater pipe',[(-3.29,-.041,3.392),(-3.292,-.173,3.23),(-3.292,-.175,.365),(-3.25,-.228,.163),(-3.25,-.322,.11)],.089,copper,12)
for z in [.43,1.42,2.32]:
    tube('Downpipe collar',[(-3.292,-.175,z),(-3.292,-.175,z+.038)],.115,iron,12)
tube('Terrace drain line',[(3.464,.748,3.402),(3.507,.648,3.28),(3.507,.648,.27),(3.529,.564,.092)],.074,copper)
for z in [.583,1.38,2.20]:
    box('Corner rainpipe clips',(3.456,.659,z),(3.57,.723,z+.025),iron,bevel=.006)
for x,z in [(-2.732,.79),(-.52,.61),(2.33,.68)]:
    box('Ground-level vent stone',(x-.262,-.07,z-.095),(x+.262,-.038,z+.095),stones[1],bevel=.01)
    box('Ground-level dark vent',(x-.205,-.078,z-.063),(x+.205,-.069,z+.065),iron,bevel=.005)
    for j in range(4):
        box('Vent louvers',(x-.181,-.09,z-.056+j*.034),(x+.181,-.076,z-.043+j*.034),copper,True)
box('Utility enclosure',(2.235,-.131,1.02),(2.534,-.041,1.429),copper,bevel=.017)
tube('Protected conduit',[(2.385,-.073,.301),(2.385,-.073,.972),(2.431,-.073,1.055)],.026,iron)
box('House number plate',(-.498,-.07,1.94),(-.192,-.038,2.115),teal,bevel=.009)
sign('Street number','17',(-.345,-.075,1.988),.108,white)
box('Outdoor safety lamp housing',(2.321,-.113,2.48),(2.543,-.053,2.689),iron,bevel=.027)
box('Safety lamp opal glass',(2.344,-.139,2.51),(2.520,-.103,2.66),glass,bevel=.022)
for x,z,w,h in [(-3.44,.34,.38,.12),(-.89,.255,.52,.16),(2.39,.267,.32,.24),(-3.6,3.67,.27,.27)]:
    y=1.648 if z>3.5 else -.041
    pts=[(x,z),(x+w*.76,z+.014),(x+w,z+.42*h),(x+w*.69,z+h),(x+w*.16,z+h*.84)]
    profile('Weathered patch',pts,y-.002,y+.002,stuccos[0],True)
for i in range(15):
    x=random.uniform(-3.57,2.52)
    z=random.choice([.238,3.26])
    w=random.uniform(.024,.105)
    h=random.uniform(.042,.223)
    profile('Damp residue',[(x,z),(x+w,z),(x+w*.84,z-h),(x+w*.24,z-h*.75)],-.040,-.039,random.choice(stones[:2]),True)

mesh_group='Street'
plan('Alley foundation',[(-7,-5.65),(6.75,-5.65),(6.75,4.55),(-7,4.55)],-.139,-.025,asphalt,bevel=.035)
for i in range(22):
    for j in range(10):
        x=-6.8+i*.617+(j%2)*.218
        y=-4.69+j*.473
        if x>6.3 or (y>-.33 and -3.71<x<2.67):
            continue
        z=-.016+random.uniform(-.004,.002)
        plan('Staggered basalt slabs',[(x+.03,y),(x+.56,y+.005),(x+.597,y+.079),(x+.568,y+.42),(x+.074,y+.453),(x+.009,y+.315)],-.035,z,random.choice(pavers),True)
for x,y,rx,ry in [(-3.45,-1.48,.85,.26),(.62,-2.22,1.05,.36),(2.87,-1.46,.86,.22),(4.1,-3.0,.80,.35)]:
    pts=[]
    for i in range(25):
        a=2*math.pi*i/25
        d=random.uniform(.71,1.03)
        pts.append((x+rx*d*math.cos(a),y+ry*d*math.sin(a)))
    plan('Rain dampened paving',pts,-.024,-.008,water,True)
for i in range(18):
    x=-3.74+i*.385
    box('Drain channel rim',(x,-.928,-.017),(x+.378,-.747,.006),iron,True)
    for j in range(4):
        a=x+.035+j*.095
        box('Drain grate recess',(a,-.901,.007),(a+.034,-.771,.008),asphalt,True)
for i in range(13):
    x=-4.9+i*.8
    box('Alley curb stones',(x,-3.6,-.025),(x+.72,-3.447,.041),plinth,True)

def planter(name, x, y, z, size):
    rings=[]
    for level,r in [(0,.132),(.283,.196),(.303,.208),(.339,.203),(.339,.177),(.298,.162)]:
        rings.append([(x+r*size*math.cos(i*math.tau/14),y+r*size*math.sin(i*math.tau/14),z+level*size) for i in range(14)])
    faces=[(j*14+i,j*14+(i+1)%14,(j+1)*14+(i+1)%14,(j+1)*14+i) for j in range(5) for i in range(14)]
    mesh(name,[v for ring in rings for v in ring],faces,pot)
    plan('Potting soil',[(p[0],p[1]) for p in rings[-1]],z+.22*size,z+.299*size,pole)
    for _ in range(56):
        a=random.random()*math.tau
        reach=random.uniform(.055,.252)*size
        h=random.uniform(.40,.86)*size
        center=(x+reach*math.cos(a),y+reach*math.sin(a),z+h)
        v=(math.cos(a),math.sin(a))
        u=(-v[1],v[0])
        verts=[(x+(center[0]-x)*.48,y+(center[1]-y)*.48,z+h-.134*size)]
        verts.extend([(center[0]+ss*.047*size*u[0],center[1]+ss*.047*size*u[1],center[2]-.027*size) for ss in [1,-1]])
        verts += [(center[0]+v[0]*.092*size,center[1]+v[1]*.092*size,center[2]+.034*size),center]
        mesh('Plant leaves',verts,[(0,1,4),(1,3,4),(3,2,4),(2,0,4)],random.choice(leaf),True)

planter('Terra-cotta street planter',-4.09,-.64,.006,1.62)
planter('Low planter',-4.51,-.46,.006,.97)
planter('Terrace rosemary',2.386,1.09,3.518,1.22)
planter('Terrace pot',2.72,1.29,3.518,.82)
planter('Side planter',3.94,.63,.002,1.21)
mesh_group='Surroundings'
plan('Alley return building',[(-6.87,.87),(-4.96,.87),(-4.72,1.09),(-4.72,4.37),(-6.87,4.37)],-.03,4.24,building_context,bevel=.041)
plan('Neighbor sheet metal cap',[(-6.97,.783),(-4.92,.783),(-4.622,1.07),(-4.622,4.41),(-6.97,4.41)],4.213,4.306,copper,bevel=.012)
for x in [-6.46,-5.64]:
    box('Neighbor vent',(x,.821,2.54),(x+.47,.887,3.19),iron,bevel=.018)
    for j in range(7):
        box('Closed metal vent',(x+.023,.794,2.58+j*.077),(x+.445,.828,2.62+j*.077),copper,True)
for x in [-6.76,-5.95,-5.14]:
    box('Neighbor wall buttress',(x,.815,.015),(x+.084,.95,4.198),plinth,bevel=.013)
for x in [-6.5,-6.09,-5.68,-5.27]:
    tube('Security fence upright',[(x,.833,4.288),(x,.833,4.981)],.022,iron,6)
tube('Security rail',[(-6.77,.833,4.834),(-5.21,.833,4.834)],.019,iron,8)
for (group, mat), (verts, faces) in batches.items():
    mesh(f'{group} — {mat}',verts,faces,bpy.data.materials[mat])['group'] = group

# Embed original lettering in the mesh export. Desktop engines need no installed font.
for obj in list(bpy.context.scene.objects):
    if obj.type=='FONT':
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active=obj
        bpy.ops.object.convert(target='MESH')

# Preserve individual gameplay features and merge small static props by material
# and area, so they do not each cost a separate draw call.
preserved = {item['id'] for item in spec['features']}
depsgraph = bpy.context.evaluated_depsgraph_get()
merged = {}
for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH' or obj.name in preserved:
        continue
    evaluated = obj.evaluated_get(depsgraph)
    data = evaluated.to_mesh()
    group = obj.get('group','Architecture')
    for polygon in data.polygons:
        mat = data.materials[polygon.material_index].name
        verts, faces, offsets = merged.setdefault((group, mat), ([], [], {}))
        for index in polygon.vertices:
            key = (obj.name, index)
            if key not in offsets:
                offsets[key] = len(verts)
                verts.append(tuple(obj.matrix_world @ data.vertices[index].co))
        faces.append(tuple(offsets[(obj.name, index)] for index in polygon.vertices))
    evaluated.to_mesh_clear()
for obj in list(bpy.context.scene.objects):
    if obj.type == 'MESH' and obj.name not in preserved:
        bpy.data.objects.remove(obj, do_unlink=True)
for (group, mat), (verts, faces, _) in merged.items():
    mesh(f'{group} — {mat}',verts,faces,bpy.data.materials[mat])

if not options.draft:
    bpy.ops.export_scene.gltf(filepath=str(root/'Alley_Terrace.glb'), export_format='GLB',
        export_lights=False, export_cameras=False, export_yup=True, export_apply=True)

scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=14 if options.draft else 64
scene.cycles.use_denoising=False
scene.render.threads_mode='FIXED'
scene.render.threads=8
scene.world.color=(.27,.30,.35)
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.28,.40,.56,1)
scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.49
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=.63
backdrop=material('Dusk ground',(.037,.055,.067))
box('Render stage',(-200,-200,-.27),(200,200,-.14),backdrop)

def area(name,location,target,power,size,color):
    data=bpy.data.lights.new(name,'AREA')
    data.energy,data.shape,data.size,data.color=power,'DISK',size,color
    obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    obj.location=location
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()

area('Warm late sun',(-6.4,-7.9,9.9),(0,.25,2),1800,6,(1,.76,.57))
area('Cool sky wash',(4.5,-2.55,9.2),(.4,1.3,2.15),1350,8,(.54,.72,1))
area('Roof rim',(1.48,5.56,8.5),(-.7,1,3.2),1650,5,(.66,.81,1))
area('Warm storefront spill',(1.35,-.34,2.16),(1.4,-1.67,.17),36,.74,(1,.56,.26))
area('Window spill',(-1.63,-.154,1.93),(-1.63,-1.66,.26),19,.76,(1,.55,.24))
cam=bpy.data.cameras.new('Three-quarter alley camera')
camera=bpy.data.objects.new('Three-quarter alley camera',cam)
bpy.context.collection.objects.link(camera)
camera.location=(8.15,-15.9,7.2)
target=Vector((-.78,.18,2.54))
camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler()
cam.type='ORTHO'
cam.ortho_scale=14.35
scene.camera=camera
scene.render.resolution_x=930 if options.draft else 1680
scene.render.resolution_y=640 if options.draft else 1134
scene.render.resolution_percentage=100
scene.render.filepath=str(root/('draft.png' if options.draft else 'Alley_Terrace.png'))
bpy.context.view_layer.update()
if not options.draft:
    points = {}
    for stop in spec['route']:
        uv = world_to_camera_view(scene,camera,Vector(stop['point']))
        points[stop['id']] = [float(uv.x),float(1-uv.y)]
    (root/'view-points.json').write_text(json.dumps(points,indent=2))
bpy.ops.render.render(write_still=True)
