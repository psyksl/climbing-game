"""Generate the Pump Station map, collision data and route network with Blender."""
import json
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

out = Path(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else Path(__file__).parent
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
rng = random.Random(12)

def material(name, rgb, metallic=0, rough=.72):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*rgb, 1)
    p.inputs['Metallic'].default_value = metallic
    p.inputs['Roughness'].default_value = rough
    m.diffuse_color = (*rgb,1)
    return m

con = [material(f'Aggregate {i+1}', (v*.99,v*.94,v*.84)) for i,v in enumerate((.30,.34,.38,.43,.36,.40))]
stone = material('Channel concrete',(.205,.225,.218))
lite = material('Limestone coping',(.49,.435,.335))
teal = [material(f'Aged blue-green cladding {i+1}',(v*.47,v,v*.96), .18, .66) for i,v in enumerate((.128,.161,.188,.214,.242))]
dark = material('Charcoal painted steel',(.044,.066,.071),.36)
galv = material('Galvanized grating',(.15,.198,.202),.32)
ochre = material('Industrial ochre',(.65,.25,.043),.19)
yellow = material('Faded safety yellow',(.81,.52,.118),.11)
copper = material('Oxidized copper',(.24,.125,.057),.50)
red = material('Oxblood enamel',(.44,.077,.043),.25)
window = material('Dark desaturated glazing',(.032,.112,.141),.42,.23)
light_window = material('Dusty blue glazing',(.083,.206,.233),.28,.33)
ivory = material('Painted signage',(.79,.77,.63))
water = material('Ponded water',(.026,.122,.123),.37,.19)
ripple = material('Water surface variations',(.042,.157,.151),.28,.30)
gravel = material('Broken paving',(.169,.180,.166))
moss = material('Moss and riparian grass',(.084,.171,.074),0,.93)
black = material('Vent recess',(.026,.040,.045))
lamp = material('Amber lens',(.91,.48,.133),0,.47)

boxes = []
features = []
points = []
interactions = []
visual = {}

def vert(p):
    return tuple(round(float(v),5) for v in p)

def dim(lo, hi):
    assert all(a < b for a,b in zip(lo,hi)), (lo,hi)
    return [(a+b)/2 for a,b in zip(lo,hi)], [b-a for a,b in zip(lo,hi)]

def add(name, obj, m, group):
    obj.name = name
    obj.data.materials.append(m)
    visual.setdefault(group,[]).append(obj)
    return obj

def bevel(obj, width):
    b = obj.modifiers.new('Rounded edges','BEVEL')
    b.width, b.segments = width, 2

def box(name, lo, hi, m, bevel_width=0, group='Structure', solid=None, grip=False):
    center,size = dim(lo,hi)
    bpy.ops.mesh.primitive_cube_add(size=1,location=center)
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel_width:
        bevel(obj,bevel_width)
    if grip:
        features.append(dict(id=name, material=m.name, min=vert(lo), max=vert(hi), bevel=bevel_width))
    elif solid:
        boxes.append(dict(id=name, kind=solid, min=vert(lo), max=vert(hi)))
    return add(name,obj,m,group)

def cylinder(name, a, b, r, m, sides=12, group='Equipment', collider=None):
    delta=Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides,radius=r,depth=delta.length,location=(Vector(a)+Vector(b))/2)
    obj=bpy.context.object
    obj.rotation_mode='QUATERNION'
    obj.rotation_quaternion=delta.to_track_quat('Z','Y')
    for poly in obj.data.polygons:
        poly.use_smooth = abs(poly.normal.z)<.5
    if collider:
        boxes.append(dict(id=collider,kind='block',min=vert(tuple(min(a[i],b[i])-r for i in range(3))),max=vert(tuple(max(a[i],b[i])+r for i in range(3)))))
    return add(name,obj,m,group)

def pipe(name, path, r, m, group='Equipment'):
    return [cylinder(name,a,b,r,m,group=group) for a,b in zip(path,path[1:])]

def painted_text(name, words, p, size, m=ivory, wall=True, group='Signage'):
    curve=bpy.data.curves.new(name,'FONT')
    curve.body,curve.size,curve.extrude=words,size,.0005
    obj=bpy.data.objects.new(name,curve)
    scene.collection.objects.link(obj)
    obj.location=p
    if wall:
        obj.rotation_euler=(math.pi/2,0,0)
    return add(name,obj,m,group)

def hazard(name, x0, x1, y, z):
    box(name,(x0,y-.021,z),(x1,y,z+.118),dark,group='Hazards')
    q = x0+.02
    while q+.14 < x1:
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata([(q,y-.022,z+.005),(q+.063,y-.022,z+.005),(q+.141,y-.022,z+.112),(q+.076,y-.022,z+.112)],[],[(0,1,2,3)])
        obj=bpy.data.objects.new(name,mesh)
        scene.collection.objects.link(obj)
        add(name,obj,yellow,'Hazards')
        q+=.19

def rail(name, a, b, h=.98, solid=False):
    length=(Vector(a)-Vector(b)).length
    steps=max(1,math.ceil(length/1.16))
    for i in range(steps+1):
        p=Vector(a).lerp(Vector(b),i/steps)
        cylinder(name+' post',p,p+Vector((0,0,h)),.027,ochre,8,'Rails')
    for z in (.46,h):
        delta=Vector((0,0,z))
        cylinder(name+' crossbar',Vector(a)+delta,Vector(b)+delta,.027,ochre,10,'Rails')
    if solid:
        lo=tuple(min(a[i],b[i])-.045 for i in range(3))
        hi=tuple(max(a[i],b[i])+.045+(h if i==2 else 0) for i in range(3))
        boxes.append(dict(id=name,kind='block',min=vert(lo),max=vert(hi)))

def grating(name,x0,x1,y0,y1,z):
    # The mesh includes bearing bars and cross-ribs. Feet stand on one slab.
    box(name+' fascia',(x0,y0,z-.18),(x1,y0+.07,z),dark,.016,'Deck')
    box(name+' back',(x0,y1-.059,z-.18),(x1,y1,z),dark,.013,'Deck')
    y=y0+.08
    while y<y1-.07:
        box(name+' bearing bar',(x0,y,z-.062),(x1,y+.036,z),galv,group='Deck')
        y+=.115
    x=x0+.04
    while x<x1-.02:
        box(name+' cross rib',(x,y0,z-.041),(x+.025,y1,z-.015),dark,group='Deck')
        x+=.24
    boxes.append(dict(id=name,kind='block',min=vert((x0,y0,z-.18)),max=vert((x1,y1,z))))

def roof_joint(x0,x1,y0,y1,z):
    for j in range(4):
        x=x0+(x1-x0)/4*j
        box('Standing seam',(x,y0,z),(x+.018,y1,z+.021),galv,group='Roof details')

def contact(name, feature, p, limbs=('hand','foot'), n=(0,-1,0)):
    points.append(dict(id=name,feature=feature,limbs=list(limbs),point=p,normal=n))

# Recessed storm channel and broken site paving.
box('Site terrain',(-29,-17,-.82),(30,22,-.48),gravel,group='Landscape')
box('Pump yard',(-12,-8,-.48),(-3.8,-.84,0),con[2],.02,'Landscape','block')
box('East apron',(3.38,-6.6,-.48),(12,-.84,0),con[0],.03,'Landscape','block')
box('Rear service apron',(-10,-.84,-.48),(10,8,0),con[1],.02,'Landscape','block')
box('Lower spillway',(-3.84,-6.9,-.48),(3.42,-.83,-.36),stone,.02,'Landscape')
box('Green water',(-3.79,-6.85,-.33),(3.37,-.96,-.27),water,group='Landscape')
for i in range(210):
    x,y=rng.uniform(-3.72,3.10),rng.uniform(-6.75,-1.1)
    box('Ripple',(x,y,-.270),(min(3.35,x+rng.uniform(.025,.26)),y+.013,-.268),ripple,group='Landscape')
for edge_x in [-3.86,3.38]:
    box('Spillway coping',(edge_x-.10,-6.85,-.14),(edge_x+.10,-.86,.11),lite,.016,'Landscape','block')
for i in range(37):
    side=rng.choice([-1,1])
    x=rng.uniform(-10.6,-8.6) if side<0 else rng.uniform(8.4,10.8)
    y=rng.uniform(-6.4,3.0)
    box('Old paving patch',(x,y,0),(x+rng.uniform(.12,.6),y+rng.uniform(.06,.42),.016),rng.choice(con),.005,'Landscape')
for i in range(134):
    x=rng.choice([rng.uniform(-11.1,-9.6),rng.uniform(9.2,11.3)])
    y=rng.uniform(-5.5,6.5)
    h=rng.uniform(.09,.25)
    cylinder('Plant stem',(x,y,0),(x+rng.uniform(-.1,.1),y+.05,h),rng.uniform(.006,.012),moss,5,'Landscape')

# Concrete pump hall with a ribbed lower facade, blue-green clerestory and bent metal seams.
box('Pump hall',(-8.06,-.83,0),(8.79,5.6,3.42),con[0],.034,'Structure','wall')
for i in range(13):
    x=-7.95+i*1.29
    m=con[i%len(con)]
    box('Board-formed front panel',(x,-.905,.18),(min(x+1.263,8.73),-.821,3.29),m,.017,'Facade')
    for j in range(5):
        z=.29+.57*j
        for tx in [x+.16,min(x+1.07,8.66)]:
            cylinder('Form tie',(tx,-.907,z),(tx,-.917,z),.018,stone,9,'Facade')
    if i not in (2,7,10):
        for j in range(3):
            tx=x+.15+j*.32
            box('Rain stain',(tx,-.909,.27),(tx+.063,-.905,.84+rng.random()*.70),con[(i+j+1)%6],group='Facade')
box('Base plinth',(-8.13,-1.01,0),(8.84,-.79,.18),stone,.019,'Facade')
box('Pump hall cornice',(-8.17,-1.015,3.28),(8.90,-.75,3.42),lite,.02,'Facade')
for i in range(7):
    x=-7.41+i*2.14
    box('Maintenance window trim',(x,-.961,1.57),(x+1.57,-.861,2.91),dark,.021,'Glazing')
    for j in range(3):
        px=x+.074+j*.48
        box('Pressure glazed pane',(px,-.967,1.69),(px+.44,-.96,2.81),light_window if (j+i)%3==0 else window,.007,'Glazing')
    box('Window transom',(x+.04,-.994,2.34),(x+1.54,-.952,2.39),galv,.006,'Glazing')
    box('Drip sill',(x-.07,-1.052,1.53),(x+1.65,-.856,1.63),lite,.013,'Glazing')
# Lower intake, shutter and utility cabinet.
for x in [-1.43,.35,6.66]:
    box('Vent back',(x,-.985,.37),(x+1.24,-.889,1.21),black,.012,'Vents')
    for i in range(9):
        z=.43+i*.08
        box('Intake louver',(x+.043,-1.04,z),(x+1.198,-.975,z+.023),galv,.004,'Vents')
box('Instrument cabinet',(-5.12,-1.11,.21),(-4.49,-.85,1.40),teal[1],.031,'Equipment','block')
for z in [.60,.76,.92]:
    cylinder('Indicator',(-4.75,-1.10,z),(-4.75,-1.132,z),.026,lamp,10,'Equipment')
pipe('Conduit',[(-5.02,-1.001,1.39),(-5.02,-1.001,1.47),(-5.68,-1.001,1.47),(-5.68,-1.001,2.99)],.036,galv)
box('Station plate',(-7.65,-1.077,2.99),(-5.19,-1.035,3.29),dark,.009,'Signage')
painted_text('Station number','PUMP STATION 04',(-7.49,-1.085,3.080),.195)
for x in [-7.71,4.09,7.89]:
    box('Wall light body',(x,-1.08,2.80),(x+.25,-.92,3.02),dark,.024,'Equipment')
    box('Amber wall light',(x+.042,-1.094,2.842),(x+.208,-1.074,2.977),lamp,.018,'Equipment')

# West deck and ladder. The rails end in a real opening.
grating('west-deck',-8.14,-3.40,-2.60,-.85,3.42)
for x in [-7.82,-5.13,-3.65]:
    box('Gantry fascia leg',(x-.063,-2.55,.05),(x+.063,-2.40,3.42),dark,.014,'Gantry','block')
    cylinder('Walkway diagonal',(x,-2.42,2.41),(x,-.91,3.34),.068,galv,12,'Gantry')
rail('West perimeter rail',(-8.11,-2.54,3.42),(-6.66,-2.54,3.42),solid=True)
rail('West short front rail',(-5.63,-2.54,3.42),(-4.28,-2.54,3.42),solid=True)
rail('West side rail',(-8.11,-2.54,3.42),(-8.11,-.93,3.42),solid=True)
ladder_x, ladder_y = -6.15,-2.71
for x in [ladder_x-.29,ladder_x+.29]:
    cylinder('Ladder stringer',(x,ladder_y,.21),(x,ladder_y,4.18),.033,ochre,12,'Ladder')
    cylinder('Ladder handrail return',(x,ladder_y,4.18),(x,-2.33,4.18),.034,ochre,12,'Ladder')
    for z in [.51,1.56,2.67,3.41]:
        box('Ladder bracket',(x-.048,ladder_y,z-.023),(x+.048,-2.48,z+.034),galv,.005,'Ladder')
rungs=[]
for j in range(11):
    z=.39+j*.28
    rungs.append(z)
    cylinder('Ladder rung',(ladder_x-.29,ladder_y,z),(ladder_x+.29,ladder_y,z),.026,galv,12,'Ladder')
box('ladder-threshold',(-6.47,-2.642,3.37),(-5.83,-2.53,3.42),yellow,.009,'Ladder',grip=True)
contact('ladder-foot-off','ladder-threshold',(-6.15,-2.56,3.42))

# Crossing over the spillway. The steel frame and bars remain visually separate.
bar_y0,bar_y1,bar_z=-2.50,-1.29,5.64
grating('east-deck',.97,5.95,-2.90,-.85,3.42)
for y in [-2.58,-1.20]:
    box('Overhead I beam',(-3.92,y-.05,5.72),(1.20,y+.07,5.91),galv,.011,'Overhead','block')
    for x in [-3.77,1.17]:
        box('Frame upright',(x-.061,y-.052,3.42),(x+.061,y+.073,5.92),dark,.011,'Overhead','block')
        cylinder('Frame brace',(x,y,5.15),(x+(.45 if x<0 else -.45),y,5.80),.041,ochre,10,'Overhead')
bar_xs=[-3.36,-2.12,-.88,.36]
for i,x in enumerate(bar_xs):
    cylinder('Round traversal bar',(x,bar_y0,bar_z),(x,bar_y1,bar_z),.043,ochre,16,'Bars')
    for y in [bar_y0,bar_y1]:
        cylinder('Tube flange',(x,y-.064,bar_z),(x,y+.064,bar_z),.081,galv,12,'Bars')
box('Bar frame identity',(-3.62,-2.638,5.751),(-1.04,-2.625,5.900),dark,.002,'Signage')
painted_text('Bar station name','SCREEN GANTRY / SEC 02',(-3.51,-2.643,5.788),.126)
rail('East front rail',(1.09,-2.84,3.42),(4.31,-2.84,3.42),solid=True)
for x in [1.05,4.87]:
    cylinder('East deck diagonal',(x,-2.71,2.39),(x,-.91,3.31),.057,galv,12,'Gantry')

# East shortcut. A freestanding shaft is set in front of the deck, with room
# behind it for knees and to the sides for elbows and the twist on exit.
pipe_x,pipe_y=4.92,-3.53
cylinder('Pipe shaft',(pipe_x,pipe_y,.27),(pipe_x,pipe_y,4.25),.090,copper,20,'Pipe')
for z in [.27,.49,1.40,2.32,3.30,4.12]:
    cylinder('Pipe collar',(pipe_x,pipe_y,z),(pipe_x,pipe_y,z+.043),.116,dark,16,'Pipe')
pipe('Pipe manifold',[(pipe_x,pipe_y,4.25),(pipe_x,-3.49,4.49),(pipe_x,-3.23,4.57),(pipe_x,-2.94,4.57)],.092,copper,'Pipe')
box('Pipe base footing',(4.54,-3.95,0),(5.29,-3.20,.153),stone,.027,'Pipe','block')
box('pipe-landing-extension',(4.53,-3.06,3.24),(5.83,-2.80,3.42),galv,.016,'Deck','block')
box('Pipe warning plate',(5.27,-1.079,.29),(5.94,-1.046,.61),dark,.008,'Signage')
painted_text('Pipe sequence mark','R02',(5.44,-1.086,.38),.17,yellow)

# Vault, low ascent, narrow ledge and the duct crossing.
box('Bollard base',(2.64,-2.85,3.42),(2.80,-.86,3.54),galv,.011,'Deck')
for j in range(6):
    y=-2.80+j*.36
    box('Safety barrier grille',(2.687,y,3.49),(2.754,y+.033,4.34),ochre,.008,'Deck')
box('cargo-rail',(2.66,-2.87,4.268),(2.788,-.86,4.34),ochre,.016,'Deck',grip=True)
boxes.append(dict(id='Vault barrier',kind='block',min=(2.67,-2.87,3.42),max=(2.77,-.86,4.268)))
contact('vault-grip','cargo-rail',(2.725,-1.75,4.34),('hand',),(-1,0,0))

box('Raised service island',(4.48,-1.83,3.42),(8.70,1.56,4.72),con[4],.033,'Structure','wall')
box('step-lip',(5.03,-1.964,4.571),(6.30,-1.71,4.72),lite,.016,'Structure',grip=True)
box('step-toe',(5.11,-2.024,3.98),(5.90,-1.79,4.055),lite,.014,'Structure',grip=True)
contact('service-step-left','step-lip',(5.37,-1.87,4.72))
contact('service-step-right','step-lip',(5.87,-1.87,4.72))
contact('service-step-foothold','step-toe',(5.51,-1.98,4.055),('foot',),(0,0,1))
# Extend the east standing deck under the service access, keeping the
# underside visually supported by shallow steel joists.
grating('east-return-deck',5.78,7.22,-2.90,-1.75,3.42)
rail('East turn guard',(5.95,-2.86,3.42),(7.17,-2.86,3.42),solid=True)
box('Service housing',(4.48,-1.335,4.72),(6.64,.58,6.09),teal[1],.041,'Structure','wall')
for j in range(11):
    x=4.59+j*.176
    box('Service housing seam',(x,-1.366,4.84),(x+.021,-1.323,5.99),teal[j%5],.003,'Facade')
box('Narrow outer coping',(4.48,-1.979,4.615),(8.71,-1.831,4.72),lite,.023,'Structure','block')
hazard('Walkway edge stripes',4.64,8.52,-1.982,4.578)
box('Outer turbine cabinet',(7.32,-.67,4.72),(8.70,.66,6.08),teal[2],.033,'Structure','wall')
box('Overhead service duct',(6.64,-.053,6.00),(7.34,.47,6.39),galv,.038,'Equipment','block')
for y in [.007,.385]:
    box('Duct external flange',(6.614,y,5.972),(7.377,y+.044,6.433),dark,.012,'Equipment')
for z in [5.02+i*.086 for i in range(9)]:
    box('Turbine vent',(7.48,-.706,z),(8.54,-.66,z+.028),dark,.005,'Vents')
rail('Raised side guard',(8.65,-1.31,4.72),(8.65,.84,4.72),solid=True)
grating('roof-lip-runup',6.02,7.78,1.50,1.88,4.72)

# Pressure tower and final landing. Large ribbed doors and bulkheads keep
# the geometry legible even with the route overlay hidden.
box('Pressure tower', (4.50,1.78,3.42),(8.88,4.53,6.55),teal[0],.035,'Structure','wall')
for i in range(23):
    x=4.57+i*.181
    box('Tower front rib',(x,1.744,4.89),(x+.026,1.784,6.46),teal[i%5],.004,'Facade')
    if i%4 == 0:
        box('Tower drip staining',(x+.034,1.742,5.30),(x+.076,1.745,5.60+i*.021),dark,group='Facade')
box('roof-lip',(5.87,1.616,6.377),(7.79,1.79,6.55),lite,.027,'Roof details',grip=True)
box('Roof mineral cap',(4.43,1.74,6.399),(5.87,4.62,6.555),galv,.022,'Roof details','block')
boxes[-1]['max'] = (*boxes[-1]['max'][:2], 6.55)
box('Roof mineral cap east',(7.79,1.74,6.399),(8.96,4.62,6.555),galv,.022,'Roof details','block')
boxes[-1]['max'] = (*boxes[-1]['max'][:2], 6.55)
contact('final-grip-left','roof-lip',(6.39,1.67,6.55),('hand',))
contact('final-grip-right','roof-lip',(7.03,1.67,6.55),('hand',))
rail('Roof front left rail',(4.53,1.82,6.55),(5.83,1.82,6.55),solid=True)
rail('Roof front right rail',(7.85,1.82,6.55),(8.87,1.82,6.55),solid=True)
rail('Roof east rail',(8.84,1.82,6.55),(8.84,4.44,6.55),solid=True)
rail('Roof rear rail',(4.55,4.43,6.55),(8.84,4.43,6.55),solid=True)
for x in [5.17,8.37]:
    roof_joint(x,x+.42,2.08,4.29,6.55)
box('Tower marker',(4.91,1.709,5.69),(5.83,1.748,6.224),dark,.016,'Signage')
painted_text('Tower designation','04',(5.087,1.704,5.829),.36)
box('Roof beacon pedestal',(7.94,3.76,6.55),(8.35,4.12,6.72),dark,.024,'Roof details','block')
cylinder('Beacon base',(8.14,3.94,6.72),(8.14,3.94,7.00),.082,galv,14,'Roof details')
cylinder('Beacon lens',(8.14,3.94,7.00),(8.14,3.94,7.15),.098,red,20,'Roof details')
cylinder('Beacon top',(8.14,3.94,7.15),(8.14,3.94,7.184),.103,dark,18,'Roof details')

# Roof-to-roof optional transfer. An industrial service box and cooling
# ducts offer a reference backdrop without entering the landing volume.
box('Receiver wing',( -.92,1.73,3.42),(2.66,4.55,6.50),teal[1],.045,'Structure','wall')
for i in range(19):
    x=-.87+i*.183
    box('Receiver wing cladding',(x,1.705,3.57),(x+.025,1.74,6.41),teal[(i+2)%5],.005,'Facade')
box('receiver-grab',(2.56,2.32,6.35),(2.72,3.93,6.50),galv,.016,'Roof details',grip=True)
contact('receiver-grab-edge','receiver-grab',(2.70,3.14,6.50),('hand',),(1,0,0))
rail('Receiver front rail',(-.84,1.81,6.50),(2.60,1.81,6.50),solid=True)
rail('Receiver rear rail',(-.84,4.48,6.50),(2.60,4.48,6.50),solid=True)
rail('Receiver outside rail',(-.84,1.81,6.50),(-.84,4.48,6.50),solid=True)
hazard('Receiver edge caution',.50,2.44,1.699,6.29)

# Large cylindrical process tanks, capped flues, welded bands and pipe runs.
for i,x in enumerate([-6.36,-3.66]):
    y=2.27
    r=1.11 if i==0 else .94
    high=6.13 if i==0 else 5.82
    cylinder('Concrete tank plinth',(x,y,3.42),(x,y,3.62),r+.17,stone,40,'Tanks')
    cylinder('Riveted pressure vessel',(x,y,3.62),(x,y,high),r,teal[2-i],48,'Tanks')
    cylinder('Rolled head flange',(x,y,high),(x,y,high+.14),r+.064,galv,36,'Tanks')
    cylinder('Tank access neck',(x,y,high+.14),(x,y,high+.33),.37,dark,24,'Tanks')
    cylinder('Tank access cover',(x,y,high+.33),(x,y,high+.40),.54,galv,30,'Tanks')
    for z in [3.75,4.69,high-.12]:
        cylinder('Tank weld band',(x,y,z),(x,y,z+.046),r+.025,galv,40,'Tanks')
    for j in range(36):
        a=math.tau*j/36
        xx, yy=x+(r+.023)*math.cos(a), y+(r+.023)*math.sin(a)
        cylinder('Tank rivet',(xx,yy,high+.13),(xx,yy,high+.16),.024,dark,6,'Tanks')
    pipe('Intake tube',[(x,y-r,4.08),(x,.36,4.08),(x,.18,4.01),(x,.15,3.43)],.19,copper,'Tanks')
    boxes.append(dict(id=f'tank-{i+1}',kind='block',min=vert((x-r,y-r,3.42)),max=vert((x+r,y+r,high+.40))))
pipe('Header manifold',[(-7.53,4.0,4.16),(-1.48,4.0,4.16),(-1.31,4.0,3.96),(-1.31,4.0,3.46)],.16,red,'Tanks')
for x in [-7.37,-5.52,-3.24,-1.69]:
    cylinder('Header flange',(x-.04,4.0,4.16),(x+.04,4.0,4.16),.213,galv,20,'Tanks')
box('West rear electrical house',(-7.93,4.69,3.42),(-2.92,5.52,4.90),teal[0],.027,'Structure','wall')
for i in range(20):
    x=-7.88+i*.243
    box('Rear electrical seam',(x,4.668,3.61),(x+.014,4.702,4.86),teal[i%5],group='Facade')
for x in [3.36,3.82,4.26]:
    cylinder('Steam stack',(x,4.42,3.43),(x,4.42,5.23),.073,dark,16,'Equipment')
    cylinder('Vent topper',(x,4.42,5.21),(x,4.42,5.26),.14,galv,18,'Equipment')

# Data anchors are surveyed from the geometry above.
def interaction(id, action, entry, target, geometry, uta, anchor=None, **more):
    value=dict(id=id, action=action, entry=entry, target=target, geometry=geometry, uta=uta, **more)
    if anchor:
        value['anchor']=anchor
    interactions.append(value)

interaction('ladder','ladder',[-6.15,-3.19,0],[-6.15,-2.01,3.42],
            dict(center=[ladder_x,ladder_y],radius=.026,width=.58,rungs_z=rungs,normal=[0,-1,0]),
            ['Traversal_Ladder_Climb_Up_Start','Traversal_Ladder_Climb_Up_Loop','Traversal_Ladder_Climb_End_toPlatform'],
            [-6.15,-2.71,2.74])
interaction('bars','bar_swing',[-3.77,-1.89,3.42],[1.34,-1.89,3.42],
            dict(bars=[dict(a=[x,bar_y0,bar_z],b=[x,bar_y1,bar_z],radius=.043) for x in bar_xs],
                 start_edge_x=-3.40, landing_edge_x=.97, clear_span_x=4.37),
            ['Traversal_BarSwing_ForwardAcross_HangingIdle','Traversal_BarSwing_ForwardAcross_SwingLoop',
             'Traversal_BarSwing_ForwardAcross_SwingJump','Traversal_BarSwing_ForwardAcross_SwingJump_Fall_Landing'],
            [-1.50,-1.890,5.64])
interaction('shaft','pole_climb',[4.93,-4.39,0],[5.19,-2.73,3.42],
            dict(a=[pipe_x,pipe_y,.31],b=[pipe_x,pipe_y,4.16],radius=.09,approach_normal=[0,-1,0],
                 lower_platform='east apron',upper_platform='pipe-landing-extension',exit_requires_mantle=True),
            ['Traversal_Pole_Climb_Enter','Traversal_Pole_Climb_Idle','Traversal_Pole_Climb_Up',
             'Traversal_Pole_Climb_Down','Traversal_Pole_Climb_Exit_StepBack'],
            [pipe_x,pipe_y,2.14])
interaction('vault','vault',[2.16,-1.77,3.42],[3.27,-1.77,3.42],
            dict(rail='cargo-rail',height=.92,normal=[-1,0,0]),
            ['Traversal_Fence_91cm_JumpOver'],[2.72,-1.79,4.34])
interaction('step','step_mantle',[5.52,-2.43,3.42],[5.65,-1.72,4.72],
            dict(lip='step-lip',foot='step-toe',rise=1.30,normal=[0,-1,0]),
            [],[5.51,-1.88,4.72])
interaction('ledge','ledge_walk',[5.64,-1.67,4.72],[6.98,-.34,4.72],
            dict(front_y=[-1.97,-1.335],around_x=[6.64,7.32],footway_z=4.72,
                 waypoints=[[5.64,-1.67,4.72],[6.98,-1.62,4.72],[6.98,-.34,4.72]]),
            ['Traversal_LedgeWalk_Right_Loop'],[5.80,-1.61,4.72])
interaction('duct','duck_under',[6.98,-.34,4.72],[6.98,1.28,4.72],
            dict(clear_height=1.252,clear_width=.68,underside=5.972,solid='Overhead service duct'),
            ['Traversal_DuckUnderPassForwardLoop'],[6.98,.22,5.96])
interaction('mantle','top_out',[6.98,1.28,4.72],[6.68,2.40,6.55],
            dict(lip='roof-lip',normal=[0,-1,0],top_z=6.55,landing='main-roof'),
            ['Traversal_Climb_End_toCliffTop'],[6.70,1.66,6.55])
interaction('roof-jump','gap_jump',[4.85,3.08,6.55],[2.24,3.12,6.50],
            dict(clear_span=1.71,takeoff_edge_x=4.43,landing_edge_x=2.72,landing='receiver-roof'),
            ['Traversal_Platform_JumpAcross_Jump','Traversal_Platform_JumpAcross_InTheAir_Loop',
             'Traversal_Platform_JumpAcross_Landing'],[3.55,3.10,6.90])

map_data=dict(id='pump-station-04',revision='0.1',unit='meter',
              coordinate_system='Blender Z-up, yard at negative Y. GLB/game = (x,z,-y).',
              spawn=[-6.74,-5.45,0],landing=dict(min=[5.95,2.23,6.55],max=[7.73,3.61,6.57]),
              features=features,route=points)
collision_data=dict(id='pump-station-04-collision',coordinate_system='Blender Z-up',
                    boxes=boxes)
route_data=dict(map=map_data['id'],unit='meter',coordinate_system=map_data['coordinate_system'],
                routes=[dict(id='west-gantry',title='서쪽 정비 통로',actions=['ladder','bars','vault','step','ledge','duct','mantle']),
                        dict(id='pipe-access',title='동쪽 배관 지름길',actions=['shaft','step','ledge','duct','mantle']),
                        dict(id='roof-extension',title='수신동 지붕',actions=['roof-jump'])],
                interactions=interactions)
for name,data in [('alley-map.json',map_data),('alley-collision.json',collision_data),('traversal.json',route_data)]:
    (out/name).write_text(json.dumps(data,ensure_ascii=False,indent=2))

# Merge objects per material and semantic group. Collision remains separate
# so the visual model can render in batches without making huge colliders.
bpy.ops.object.select_all(action='DESELECT')
for name, objects in visual.items():
    buckets={}
    for obj in objects:
        buckets.setdefault(obj.data.materials[0].name,[]).append(obj)
    collection=bpy.data.collections.new(name)
    scene.collection.children.link(collection)
    for m,bucket in buckets.items():
        for ob in bucket:
            ob.select_set(True)
        bpy.context.view_layer.objects.active=bucket[0]
        bpy.ops.object.convert(target='MESH')
        active=bpy.context.view_layer.objects.active
        if len(bucket)>1:
            bpy.ops.object.join()
        active.name=f'{name} · {m}'
        for c in list(active.users_collection):
            c.objects.unlink(active)
        collection.objects.link(active)
        active.select_set(False)

bpy.ops.export_scene.gltf(filepath=str(out/'Pump_Station_04.glb'), export_format='GLB',
                          export_yup=True, export_lights=False, export_cameras=False)

if '--render' in sys.argv:
    scene.render.engine='CYCLES'
    scene.cycles.samples=72
    scene.cycles.use_denoising=False
    scene.render.resolution_x=1500
    scene.render.resolution_y=1020
    scene.render.resolution_percentage=100
    scene.world = bpy.data.worlds.new('Cloudy industrial sky')
    scene.world.color=(.32,.37,.45)
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    def track(obj, focus):
        obj.rotation_euler=(Vector(focus)-obj.location).to_track_quat('-Z','Y').to_euler()
    def lamp_at(name,typ,loc,energy,color,target,scale=8):
        d=bpy.data.lights.new(name,typ)
        d.energy,d.color=energy,color
        if typ=='AREA':
            d.shape,d.size='DISK',scale
        else:
            d.angle=.15
        o=bpy.data.objects.new(name,d)
        scene.collection.objects.link(o)
        o.location=loc
        track(o,target)
    lamp_at('Late afternoon sun','SUN',(-9,-18,23),2.35,(1,.83,.63),(1,1,0))
    lamp_at('Soft sky fill','AREA',(0,4,16),1500,(.57,.72,1),(0,0,2),19)
    lamp_at('Yard bounce','AREA',(8,-8,9),650,(.62,.82,.96),(1,0,3),12)
    bpy.ops.object.camera_add(location=(12.7,-22.0,15.8))
    scene.camera=bpy.context.object
    track(scene.camera,(0,-.20,2.63))
    scene.camera.data.type='ORTHO'
    scene.camera.data.ortho_scale=24.4
    scene.render.image_settings.file_format='PNG'
    scene.render.filepath=str(out/'Pump_Station_04.png')
    bpy.ops.render.render(write_still=True)
