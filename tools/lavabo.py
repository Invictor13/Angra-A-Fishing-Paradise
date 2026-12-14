import bpy,bmesh,math,shutil
from math import sin,cos,pi
from mathutils import Vector,Matrix
from pathlib import Path
root=Path(bpy.data.filepath).parent
if root.name=='3-Fases no Blender':root=root.parent
archive=root/'3-Fases no Blender'/'igreja-bonfim-antes-do-lavabo.blend'
if not archive.exists():shutil.copy2(bpy.data.filepath,archive)
scene=bpy.context.scene
M=bpy.data.materials
O=bpy.data.objects
wall=M['Muro | cal']; trim=M['Cal | Molduras'];wood=M['Portas | Madeira escura'];cedar=M['Portas | cedro'];gold=M['Latão']
iron=M['Metal galvanizado'];salt=M['Cal | faixa do cais'];concrete=M['Cimento do cais'];stone=M['Granito molhado']
for o in list(scene.objects):
 if o.name.startswith(('Banheiro |','Cais | escada')):O.remove(o,do_unlink=True)
class Parts:
 def __init__(self):
  self.b=bmesh.new();self.m=[]
 def part(self,geo,material,matrix):
  if material not in self.m:self.m.append(material)
  for v in geo['verts']:
   v.co=matrix@v.co
   for f in v.link_faces:f.material_index=self.m.index(material)
 def box(self,x,y,z,a,b,h,m,rot=0):
  self.part(bmesh.ops.create_cube(self.b,size=1),m,Matrix.Translation((x,y,z))@Matrix.Rotation(rot,4,'Z')@Matrix.Diagonal((a,b,h,1)))
 def rod(self,a,b,r,m,r2=None,n=12):
  v=Vector(b)-Vector(a)
  self.part(bmesh.ops.create_cone(self.b,cap_ends=True,cap_tris=False,segments=n,radius1=r,radius2=r if r2==None else r2,depth=v.length),m,Matrix.Translation(Vector(a)+v*.5)@v.to_track_quat('Z','Y').to_matrix().to_4x4())
 def ball(self,p,size,m,sub=2):
  self.part(bmesh.ops.create_icosphere(self.b,subdivisions=sub,radius=1),m,Matrix.Translation(p)@Matrix.Diagonal((*size,1)))
 def finish(self,name,origin=(0,0,0)):
  mesh=bpy.data.meshes.new(name)
  for m in self.m:mesh.materials.append(m)
  bmesh.ops.translate(self.b,verts=list(self.b.verts),vec=-Vector(origin))
  self.b.to_mesh(mesh);self.b.free();mesh.update()
  o=O.new(name,mesh);scene.collection.objects.link(o);o.location=origin;return o
def cy(x):return 11.92-(x+18.29)*.071
p=Parts()
for side in [-1,1]:
 for a,b in ([(-18.24,-17.56),(-14.72,-6.84)] if side==1 else [(-18.24,-6.84)]):
  x=(a+b)/2;p.box(x,cy(x)+side*.918,1.017,b-a,.13,.05,salt,-.071)
for x in [-16.8,-14.55,-12.3,-10.05,-7.8]:

 for side in [-1,1]:
  p.rod((x,cy(x)+side*.81,1),(x,cy(x)+side*.81,1.047),.045,iron)
p.box(-18.23,11.92,1.017,.11,1.96,.05,salt)
for i in range(9):
 x=-14.83-.308*i;z=.99-i*.158
 p.box(x,cy(x)+1.317,z-.117,.316,.76,.234,concrete,-.071)
 p.box(x-.134,cy(x)+1.33,z+.004,.046,.754,.012,salt,-.071)
 p.rod((x,cy(x)+.92,z-.14),(x,cy(x)+1.53,z-.14),.057,iron)
p.rod((-14.74,cy(-14.74)+1.55,.78),(-17.5,cy(-17.5)+1.55,-.61),.087,iron)
p.finish('Cais | escada lateral e guias')
# Continuous footing, flush landing, buried risers and stone cheeks.
p=Parts()
p.box(5.39,-3.83,.41,2.73,3.05,1.98,wall)
p.box(6.74,-3.19,.42,.29,1.83,1.96,wall)
# Clip the low grass and small overhangs behind the retaining wall.
for o in list(scene.objects):
 if not o.name.startswith(('Gramado | touceiras','Pátio | plataforma','Fundos | transição')):continue
 inv=o.matrix_world.inverted()
 for v in o.data.vertices:
  a=o.matrix_world@v.co
  if 3.94<a.x<6.94 and -5.42<a.y<-2.29 and o.name.startswith('Gramado'):
   a.z=min(a.z,1.29)
   v.co=inv@a
  if 6.55<a.x and -4.11<a.y<-2.32 and not o.name.startswith('Gramado'):
   a.x=6.55
   v.co=inv@a
 o.data.update()
p.box(5.39,-4.66,1.414,2.75,1.4,.04,trim)
for i in range(8):
 x=6.885+i*.328;top=1.277-i*.155
 p.box(x,-4.74,(top-.63)/2,.332,1.18,top+.63,wall)
 for sign in [-1,1]:
  p.box(x,-4.74+sign*.64,(top-.67)/2,.334,.13,top+.75,trim)
p.finish('Banheiro | escadaria e patamar')
# Sink underlying boulders beneath the footprint, fill both banks.
for o in list(scene.objects):
 if not o.name.startswith(('Laje','Pedra avulsa','Pátio | plataforma','Fundos | transição')):continue
 inv=o.matrix_world.inverted()
 for v in o.data.vertices:
  a=o.matrix_world@v.co
  if a.x>5.45 and -6.7<a.y<-3.25:
   a.z=min(a.z,1.1-.49*max(0,a.x-6.23))
   v.co=inv@a
 o.data.update()
p=Parts()
for sign in [-1,1]:
 for i in range(10):
  x=4.4+i*.495
  h=1.34-.46*max(0,x-6.09)
  p.ball((x,-4.74+sign*(1.34+.1*sin(i)),h-.99),(.94,.92,1.01),stone)
p.finish('Laje | embasamento da enseada')
p=Parts()
for x in [5.035,6.645]:p.box(x,-3.14,2.32,.106,1.72,1.84,wall)
p.box(5.84,-2.34,2.32,1.58,.12,1.84,wall)
for x,w in [(5.19,.36),(6.565,.15)]:p.box(x,-3.94,2.32,w,.12,1.84,wall)
p.box(5.93,-3.94,3.17,1.15,.12,.14,wall)
p.box(5.84,-3.14,3.285,1.91,1.96,.12,trim)
for x in [5.36,6.49]:p.box(x,-3.96,2.26,.067,.16,1.68,cedar)
p.box(5.925,-3.96,3.1,1.2,.16,.068,cedar)
p.box(5.84,-3.12,1.417,1.49,1.61,.036,stone)
p.finish('Banheiro | paredes e piso')
p=Parts()
p.box(5.925,-3.855,2.25,1.056,.046,1.61,cedar)
for i in range(1,7):p.box(5.397+i*.151,-3.882,2.25,.008,.01,1.59,wood)
for j in range(5):p.box(5.92,-3.90,2.73+j*.049,.72,.051,.032,wood)
for y in [-3.927,-3.786]:p.ball((5.51,y,2.17),(.044,.056,.044),gold)
p.rod((5.51,-3.927,2.17),(5.51,-3.786,2.17),.021,gold)
d=p.finish('Porta_Lavabo',(6.453,-3.855,1.445))
d.data.transform(Matrix.Rotation(pi,4,'Z'));d.rotation_euler.z=pi
# Lathed ceramic bowl and hollow carved stone washbasin.
p=Parts()
def bowl(x,y,rx,ry,rings,material):
 prev=[]
 for r,z in rings:
  vs=[p.b.verts.new((x+r*rx*cos(i*pi/16),y+r*ry*sin(i*pi/16),z)) for i in range(32)]
  if prev:
   for i in range(32):
    f=p.b.faces.new((prev[i-1],prev[i],vs[i],vs[i-1]));f.material_index=p.m.index(material);f.smooth=True
  prev=vs
 f=p.b.faces.new(prev);f.material_index=p.m.index(material)
p.box(6.12,-2.49,1.978,.39,.16,.394,trim)
p.box(6.12,-2.51,2.187,.42,.204,.04,trim)
p.rod((6.12,-2.51,2.204),(6.12,-2.51,2.22),.035,iron)
bowl(6.12,-2.79,.203,.267,[(.68,1.43),(.57,1.57),(.92,1.705),(1,1.78),(.98,1.82),(.77,1.82),(.68,1.71),(.22,1.61)],trim)
p.box(5.295,-2.98,2.077,.404,.79,.094,cedar)
for y in [-3.26,-2.7]:p.box(5.26,y,1.74,.112,.104,.618,wood)
p.box(5.105,-2.98,2.2,.018,.032,.042,stone)
bowl(5.31,-3,.184,.236,[(.64,2.116),(1,2.255),(.84,2.258),(.63,2.178),(.135,2.15)],stone)
p.rod((5.31,-3,2.145),(5.31,-3,2.16),.022,iron)
for a,b in [((5.116,-3,2.12),(5.116,-3,2.4)),((5.116,-3,2.4),(5.29,-3,2.4)),((5.29,-3,2.4),(5.29,-3,2.356))]:p.rod(a,b,.016,gold)
p.rod((5.116,-3.066,2.32),(5.116,-2.934,2.32),.014,gold)
p.finish('Banheiro | vaso e cuba de pedra')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'igreja-bonfim-final.blend'))
