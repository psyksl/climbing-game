"""Blender 4.3+ exporter. No external assets. Run: blender -b -t 4 --python-exit-code 1 --python export_crag.py -- <root>"""
import bpy,json,sys,math,random
from pathlib import Path
from mathutils import Vector
ROOT=Path(sys.argv[sys.argv.index('--')+1]).resolve();OUT=ROOT/'crag';TEX=ROOT/'textures'
J=json.loads((ROOT/'mesh.json').read_text());P=J['vertices'];T=J['triangles'];NR=J['rock_triangles']
bpy.ops.wm.read_factory_settings(use_empty=True)

def mat(name,stem):
    m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree.nodes;ln=m.node_tree.links;p=n.get('Principled BSDF');p.inputs['Roughness'].default_value=.82
    for suffix,socket,col in [('basecolor','Base Color','sRGB'),('roughness','Roughness','Non-Color'),('normal',None,'Non-Color')]:
        im=bpy.data.images.load(str(TEX/(stem+'_'+suffix+'.png')));im.colorspace_settings.name=col;im.pack();node=n.new('ShaderNodeTexImage');node.image=im
        if socket:ln.new(node.outputs['Color'],p.inputs[socket])
        else:
            normal=n.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.72;ln.new(node.outputs['Color'],normal.inputs['Color']);ln.new(normal.outputs['Normal'],p.inputs['Normal'])
    return m
rockmat=mat('Granite_original_2k','granite');groundmat=mat('Dirt_original_1k','ground')
def mesh(name,verts,faces,material,uv=False):
    me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update();ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob);ob.data.materials.append(material)
    if uv:
        layer=me.uv_layers.new(name='UVMap')
        for poly in me.polygons:
            useTop=abs(poly.normal.z)>.65
            for li in poly.loop_indices:
                x,y,z=me.vertices[me.loops[li].vertex_index].co
                if name=='Ground':coord=((x+13)/26,(y+9)/18)
                elif useTop:coord=((x+10)/20,(y+1)/8)
                elif abs(poly.normal.x)>.65:coord=((y+1)/8,z/14)
                else:coord=((x+10)/20,z/14)
                layer.data[li].uv=coord
    return ob
# Retain source coordinates in world space; exporter writes standard glTF Y-up.
colmat=bpy.data.materials.new('Collision');colmat.diffuse_color=(.25,.4,.75,1)
rock=mesh('GraniteCrag_Collision',P,T[:NR],colmat)
# Separate ground node, same points retained, unused mesh vertices are harmless but export compacts them.
ground=mesh('Ground_Collision',P,T[NR:],colmat)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(OUT/'crag_Collision.glb'),export_format='GLB',use_selection=True,export_texcoords=False,export_normals=False,export_materials='NONE',export_yup=True,export_apply=True,export_extras=False)
bpy.data.objects.remove(rock,do_unlink=True);bpy.data.objects.remove(ground,do_unlink=True)
rock=mesh('GraniteCrag',P,T[:NR],rockmat,True);ground=mesh('Ground',P,T[NR:],groundmat,True)
# Sparse visual-only plants and low loose stones, outside the three approach corridors.
def plain(name,c):
    m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True;m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(*c,1);m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.95;return m
leaf=plain('Dry grass',(.18,.22,.105));dry=plain('Grass seed heads',(.33,.30,.15));st=plain('Loose granite',(.35,.34,.30))
rr=random.Random(2314)
for i in range(52):
    x=rr.uniform(-12.5,12.5);y=rr.uniform(-8.5,7)
    if abs(x)<10.3 and y>-5.7:continue
    verts=[];faces=[]
    for j in range(8):
        a=rr.random()*math.tau;L=rr.uniform(.12,.36);w=.018;dx,dy=math.cos(a),math.sin(a);k=len(verts)
        verts.extend([(x-dy*w,y+dx*w,.01),(x+dy*w,y-dx*w,.01),(x+dx*L*.5,y+dy*L*.5,L)]);faces.append((k,k+1,k+2))
    mesh(f'Grass_visual_only_{i}',verts,faces,leaf if i%3 else dry)
for i in range(9):
    x=rr.choice([-1,1])*rr.uniform(10.6,12.4);y=rr.uniform(-6.4,6)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1,location=(x,y,.025));ob=bpy.context.object;ob.name='Loose_stone_visual_only';ob.scale=(rr.uniform(.14,.35),rr.uniform(.12,.3),rr.uniform(.05,.14));ob.data.materials.append(st)
# Freeze transforms and triangulate visible props so budgets refer to actual exported triangles.
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bpy.ops.export_scene.gltf(filepath=str(OUT/'crag.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_extras=False,export_image_format='AUTO')
print('EXPORTED_CRAG',len(T),str(OUT))
