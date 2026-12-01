"""Original articulated nap cats. Blender --background --python scripts/build_cats.py."""
import bpy, math, os
from mathutils import Vector
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def mat(name,c):
 m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True
 p=m.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=.9
 return m
def ell(name,p,s,m):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,location=p)
 o=bpy.context.object;o.name=name;o.scale=s;o.data.materials.append(m)
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 for f in o.data.polygons:f.use_smooth=True
 return o
def tube(name,pts,r,m):
 curve=bpy.data.curves.new(name,'CURVE');curve.dimensions='3D';curve.bevel_depth=r;curve.bevel_resolution=3
 sp=curve.splines.new('BEZIER');sp.bezier_points.add(len(pts)-1)
 for b,p in zip(sp.bezier_points,pts):b.co=p;b.handle_left_type=b.handle_right_type='AUTO'
 o=bpy.data.objects.new(name,curve);bpy.context.collection.objects.link(o);o.data.materials.append(m)
 bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.convert(target='MESH');o.select_set(False)
 return o
palette=[(.95,.49,.16),(.91,.86,.74),(.38,.43,.51),(.10,.13,.18),(.96,.91,.82)]
cats=[]
for i in range(5):
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
 fur=mat('matte fur',palette[i]);white=mat('warm ivory',(.99,.95,.84));ink=mat('espresso',(.055,.035,.035));pink=mat('nose and ears',(.89,.43,.43));stripe=mat('fur markings',[(.59,.24,.06),(.30,.20,.13),(.17,.21,.28),(.96,.94,.84),(.23,.17,.13)][i]);iris=mat('iris',[(.26,.48,.20),(.30,.57,.62),(.76,.55,.16),(.60,.76,.34),(.39,.57,.69)][i])
 hx=[.5,.57,.5,1.5,2.5][i];hy=-.52
 # Recognizable anatomy, not a chain of cell-shaped blobs. Limbs complete each silhouette.
 bodies=[(.5,-1.5,.46,.43,.86,.42),(1.05,-1.1,.44,.76,.74,.42),(.5,-1.5,.41,.34,.87,.34),(1.5,-1.8,.42,.31,1.20,.35),(1.55,-1.5,.43,1.0,.40,.36)]
 x,y,z,sx,sy,sz=bodies[i];ell('jelly_body',(x,y,z),(sx,sy,sz),fur)
 ell('haunch',(x,y-sy*.65,.40),(sx*.94,.43,.34),fur)
 if i==0:
  ell('hock',(.59,-2.30,.29),(.30,.36,.27),fur)
  ell('hind_leg',(1.04,-2.56,.22),(.47,.20,.18),fur)
  ell('back_paw',(1.55,-2.55,.23),(.25,.27,.21),white)
  for dy in [-.08,.08]:ell('back_toe',(1.69,-2.55+dy,.39),(.06,.014,.017),stripe)
 elif i==3:
  ell('hock',(1.5,-3.08,.29),(.25,.48,.25),fur)
  ell('hind_leg',(.99,-3.50,.22),(.51,.19,.18),fur)
  ell('back_paw',(.38,-3.50,.23),(.30,.26,.21),white)
  for dy in [-.08,.08]:ell('back_toe',(.20,-3.50+dy,.39),(.06,.014,.017),stripe)
 elif i==4:
  ell('shoulder',(2.30,-1.03,.48),(.36,.43,.35),fur)
  ell('hind_leg',(.47,-1.5,.20),(.43,.25,.18),fur)
 else:
  for s in [-1,1]:ell('hind_leg',(x+s*sx*.58,y-sy*.78,.20),(.19,.31,.18),fur)
 headscale=[(.50,.47,.42),(.53,.48,.43),(.47,.44,.37),(.43,.47,.39),(.51,.46,.42)][i]
 ell('head',(hx,hy,.69),headscale,fur)
 # Broad triangular ears have their own meshes and pink inset, with a top-readable face.
 for s in [-1,1]:
  pts=[(hx+s*.18,hy+.23,.88),(hx+s*.49,hy+.20,.87),(hx+s*.39,hy+.44,1.29)]
  mesh=bpy.data.meshes.new('ear');mesh.from_pydata(pts+[(p[0],p[1]-.13,p[2]) for p in pts],[],[(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)])
  ob=bpy.data.objects.new('ear_'+str(s),mesh);bpy.context.collection.objects.link(ob);ob.data.materials.append(fur)
  ell('ear_inlay_'+str(s),(hx+s*.35,hy+.25,1.08),(.085,.055,.12),pink)
  ell('paw_'+str(s),(hx+s*.31,hy-.39,.30),(.18,.30 if i!=3 else .43,.18),white if i in [1,3,4] else fur)
  for k in [-1,1]:ell('toe_'+str(s),(hx+s*.31+k*.055,hy-.61,.40),(.012,.045,.013),stripe)
  eyeY=hy-.09; eyeZ=1.035
  ell('eye_white_'+str(s),(hx+s*.21,eyeY,eyeZ),(.155,.175,.065),white)
  ell('iris_'+str(s),(hx+s*.21,eyeY-.018,eyeZ+.055),(.097,.115,.028),iris)
  ell('pupil_'+str(s),(hx+s*.21,eyeY-.03,eyeZ+.08),(.046,.083,.016),ink)
  ell('glint_'+str(s),(hx+s*.21-.026,eyeY+.008,eyeZ+.096),(.023,.030,.010),white)
  ell('muzzle',(hx+s*.105,hy-.29,.98),(.14,.14,.065),white)
  ell('cheek',(hx+s*.35,hy-.25,.96),(.07,.058,.025),pink)
  for k in [0,1]:tube('whisker',[(hx+s*.34,hy-.29-k*.06,.94),(hx+s*.57,hy-.24-k*.13,.95)],.009,ink)
 ell('nose',(hx,hy-.29,1.057),(.059,.044,.027),pink)
 tube('mouth',[(hx-.065,hy-.38,1.015),(hx,hy-.41,1.024),(hx+.065,hy-.38,1.015)],.013,ink)
 # Fur patterns distinguish silhouettes even without their labels.
 if i in [0,2]:
  for j in [-1,0,1]:ell('brow_stripe',(hx+j*.14,hy+.17,1.07),(.035,.12,.024),stripe)
  for j in range(3):ell('back_stripe',(x,y+.2-j*.32,z+sz*.94),(sx*.82,.052,.035),stripe)
 if i in [1,4]:
  ell('face_patch',(hx-.29,hy+.1,1.01),(.19,.22,.055),stripe)
  ell('back_patch',(x+.24,y-.2,z+sz*.9),(.32,.39,.05),stripe)
 if i==3:ell('bib',(hx,hy-.08,.89),(.21,.29,.16),white)
 tx=x;ty=y-sy*.7
 tube('tail',[(tx,ty,.44),(tx+.29,ty-.17,.61),(tx+.34,ty+.12,.83),(tx+.13,ty+.31,.83)],.10,fur)
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT,'assets',f'cat-{i}.glb'),export_format='GLB',export_yup=True)
 # Keep a spaced lineup for two design-review renders, independent of game lighting.
 copies=[]
 for o in list(bpy.context.scene.objects):
  if o.type=='MESH':
   cp=o.copy();cp.data=o.data.copy();cp.location.x+=i*3.5-hx;copies.append(cp)
 cats.extend(copies)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for o in cats:bpy.context.collection.objects.link(o)
floor=mat('paper',(.79,.75,.66));bpy.ops.mesh.primitive_plane_add(size=200);bpy.context.object.data.materials.append(floor);bpy.context.object.location.z=-.04
world=bpy.context.scene.world;world.color=(.7,.7,.7)
bpy.ops.object.light_add(type='AREA',location=(5,-3,10));bpy.context.object.data.energy=1800;bpy.context.object.data.shape='DISK';bpy.context.object.data.size=8
bpy.ops.object.camera_add();cam=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=18
sc=bpy.context.scene;sc.camera=cam;sc.render.engine='CYCLES';sc.cycles.samples=24;sc.render.resolution_x=1600;sc.render.resolution_y=600;sc.render.resolution_percentage=100
for name,pos in [('top',(7,-1.31,20)),('front',(7,-14,10))]:
 cam.location=pos;cam.rotation_euler=(Vector((7,-1.3,.3))-cam.location).to_track_quat('-Z','Y').to_euler();sc.render.filepath=os.path.join(ROOT,'screenshots',f'design-{name}.png');bpy.ops.render.render(write_still=True)
