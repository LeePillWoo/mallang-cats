"""Blender --background --python scripts/build_cats.py. Original nap cats, meters/cell."""
import bpy, math, os
from mathutils import Vector
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHAPES=[[(0,0),(0,1),(0,2),(1,2)],[(0,0),(1,0),(0,1),(1,1)],[(0,0),(0,1),(0,2)],[(1,0),(1,1),(1,2),(1,3),(0,3)],[(2,0),(0,1),(1,1),(2,1)]]
COLORS=[(0.94,.54,.27,1),(.94,.85,.66,1),(.64,.52,.83,1),(.49,.68,.41,1),(.89,.47,.57,1)]
def mat(name,color):
 m=bpy.data.materials.new(name);m.diffuse_color=color;m.use_nodes=True;m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=color;return m
def sphere(name,loc,scale,material):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,location=loc)
 o=bpy.context.object;o.name=name;o.scale=scale;o.data.materials.append(material)
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 for p in o.data.polygons:p.use_smooth=True
 return o
for idx,cells in enumerate(SHAPES):
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
 skin=mat('fur',COLORS[idx]);ink=mat('cocoa',(.16,.105,.085,1));pink=mat('rose',(.98,.48,.49,1));cream=mat('cream',(1,.91,.71,1))
 parts=[]
 for x,y in cells:
  parts.append(sphere('body',(x+.5,-y-.5,.46),(.55,.55,.43),skin))
  for dx,dy in [(1,0),(0,1)]:
   if (x+dx,y+dy) in cells:parts.append(sphere('bridge',(x+.5+dx*.5,-y-.5-dy*.5,.46),(.53,.53,.43),skin))
 hx,hy=cells[0];hx+=.5;hy=-hy-.5
 parts.append(sphere('head',(hx,hy+.04,.65),(.52,.46,.48),skin))
 for s in [-1,1]:
  bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=.25,radius2=.045,depth=.66,location=(hx+s*.31,hy+.12,1.16))
  o=bpy.context.object;o.scale.y=.65;parts.append(o)
 bpy.ops.object.select_all(action='DESELECT')
 for o in parts:o.select_set(True)
 bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join();body=bpy.context.object;body.name='jelly_body'
 body.data.materials.clear();body.data.materials.append(skin)
 mod=body.modifiers.new('Unified soft surface','REMESH');mod.mode='VOXEL';mod.voxel_size=.085;bpy.ops.object.modifier_apply(modifier=mod.name)
 mod=body.modifiers.new('Round','SMOOTH');mod.factor=1.3;mod.iterations=5;bpy.ops.object.modifier_apply(modifier=mod.name)
 for p in body.data.polygons:p.use_smooth=True
 for s in [-1,1]:
  sphere('eye',(hx+s*.17,hy-.335,.94),(.048,.035,.065),ink)
  sphere('cheek',(hx+s*.30,hy-.35,.81),(.095,.026,.048),pink)
  sphere('ear_inlay',(hx+s*.31,hy+.015,1.25),(.07,.045,.12),pink)
  sphere('paw',(hx+s*.29,hy-.36,.25),(.16,.19,.13),cream)
 sphere('muzzle',(hx,hy-.40,.79),(.18,.05,.10),cream)
 sphere('nose',(hx,hy-.455,.85),(.055,.028,.035),ink)
 # Small cocoa mouth and sleepy forehead markings.
 for s in [-1,1]:sphere('mouth',(hx+s*.042,hy-.45,.775),(.045,.018,.018),ink)
 for j in [-1,0,1]:sphere('forehead',(hx+j*.15,hy-.22,1.055),(.033,.09,.024),cream if idx!=1 else ink)
 tx,ty=cells[-1];tx+=.5;ty=-ty-.5
 for j in range(10):
  a=j/9*math.pi*1.4
  sphere('curled_tail',(tx+.29*math.cos(a),ty+.28*math.sin(a),.83),(.115,.115,.09),skin)
 # Bake all transforms so the runtime can deform all parts in the same space.
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT,'assets',f'cat-{idx}.glb'),export_format='GLB',export_yup=True)
 print('EXPORTED',idx,sum(len(o.data.vertices) for o in bpy.context.scene.objects if o.type=='MESH'))

