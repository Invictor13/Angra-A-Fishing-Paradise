import bpy,bmesh,random,math,shutil
from math import sin,cos,pi
from mathutils import Vector,Matrix
from pathlib import Path
root=Path(bpy.data.filepath).parent
if root.name=='3-Fases no Blender':root=root.parent
archive=root/'3-Fases no Blender'/'igreja-bonfim-antes-da-entrada.blend'
if not archive.exists():shutil.copy2(bpy.data.filepath,archive)
O=bpy.data.objects
M=bpy.data.materials
scene=bpy.context.scene
random.seed(34)
def mat(n,c):
 m=M.new(n);m.diffuse_color=(*c,1);m.roughness=.78;return m
cal=M['Cal | Branco quente'];trim=M['Cal | Molduras'];wood=M['Portas | Madeira escura'];wall=M['Muro | cal']
green=mat('Esmalte verde',(.024,.17,.078));iron=mat('Metal galvanizado',(.32,.4,.43));gold=mat('Latão',(.73,.43,.105));light=mat('Vidro opalino',(1,.87,.55))
cedar=mat('Portas | cedro',(.27,.102,.037));teal=mat('Cal | azul colonial',(.034,.155,.244))
concrete=mat('Cimento do cais',(.50,.49,.45));salt=mat('Cal | faixa do cais',(.89,.87,.8))
stone=mat('Granito molhado',(.22,.173,.113));bark=M['Tronco | casca 01']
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
# Remove the hipped end and continue the actual tiled section to the nave.
for o in list(scene.objects):
 if o.name.startswith('Varanda longitudinal | capa.'):
  if 15<=int(o.name[-3:])<=38:O.remove(o,do_unlink=True)
 elif o.name.startswith(('Varanda longitudinal | águas','Varanda longitudinal | telhas')):
  b=bmesh.new();b.from_mesh(o.data);b.transform(o.matrix_world)
  cut=bmesh.ops.bisect_plane(b,geom=list(b.verts)+list(b.edges)+list(b.faces),plane_co=(0,3.56,0),plane_no=(0,1,0),clear_inner=True,dist=.00001)
  edges=[e for e in cut['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_valid]
  parts=bmesh.ops.extrude_edge_only(b,edges=edges)['geom']
  bmesh.ops.translate(b,verts=[v for v in parts if isinstance(v,bmesh.types.BMVert)],vec=(0,-1.42,0))
  for f in parts:
   if isinstance(f,bmesh.types.BMFace):
    for e in f.edges:
     for g in e.link_faces:
      if g!=f and g not in parts:f.material_index=g.material_index
  b.transform(o.matrix_world.inverted());b.to_mesh(o.data);b.free()
# Repeat a continuous tiled panel over the extended eaves.
panel=O['Varanda longitudinal | telhas em fiadas']
b=bmesh.new();b.from_mesh(panel.data);b.transform(panel.matrix_world)
for yy,n in [(3.61,1),(5.04,-1)]:
 bmesh.ops.bisect_plane(b,geom=list(b.verts)+list(b.edges)+list(b.faces),plane_co=(0,yy,0),plane_no=(0,n,0),clear_inner=True,dist=.00001)
bmesh.ops.translate(b,verts=list(b.verts),vec=(0,-1.47,.022))
m=bpy.data.meshes.new('Continuação das telhas')
for material in panel.data.materials:m.materials.append(material)
b.to_mesh(m);b.free()
scene.collection.objects.link(O.new('Galeria | fiadas junto à fachada',m))
for i in range(1,8):
 o=O['Varanda longitudinal | capa'].copy();scene.collection.objects.link(o);o.location.y-=i*.207
p=Parts()
for x in [-1.89,.72]:
 p.box(x,2.82,2.36,.23,1.33,1.82,cal)
 p.box(x,2.82,1.55,.29,1.38,.2,trim)
 p.box(x,2.82,3.22,.31,1.38,.12,trim)
for y in [2.35,3.45,4.95,6.52]:
 for x in [-2.12,.94]:p.rod((x,y,3.24),(-.59,y,4.32),.051,cedar,n=6)
p.finish('Galeria | alvenaria e tesouras')
# Pivot at the left jamb, keep the arched timber leaf.
door=O['Porta principal | painel recuado']
p=Parts()
for z in [1.79,2.73]:
 p.box(-1.04,2.082,z,.39,.018,.052,iron)
 for x in [-1.18,-.93]:p.ball((x,2.097,z),(.015,.012,.015),gold,1)
for y in [1.996,2.112]:
 p.rod((-.081,2.05,2.24),(-.081,y,2.24),.021,gold)
 p.ball((-.081,y,2.24),(.039,.024,.039),gold)
hardware=p.finish('Ferragens')
bpy.ops.object.select_all(action='DESELECT')
for o in scene.objects:
 if o in [door,hardware] or o.name.startswith(('Porta | junta','Porta | travessa')):o.select_set(True)
bpy.context.view_layer.objects.active=door;bpy.ops.object.join()
scene.cursor.location=(-1.23,2.05,1.52)
bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
door.name='Porta_Bonfim'
scene.cursor.location=(0,0,0)
# Whitewashed nave with patterned floor, altar and pews.
p=Parts()
p.box(.58,.48,4.035,4.16,3.28,.09,cal)
for y in [-.86,-.18,.5,1.18,1.86]:p.box(.59,y,3.952,4.06,.085,.115,cedar)
for i in range(12):
 for j in range(10):
  x=-1.25+i*.32;y=-.95+j*.30
  p.box(x,y,1.526,.316,.296,.014,teal if (i in (0,11) or j in (0,9)) and (i+j)%2 else trim)
for x in [-1.397,2.58]:
 p.box(x,.45,1.76,.042,3.1,.45,teal);p.box(x,.45,2,.069,3.14,.04,cedar)
p.box(.53,-1.08,2.72,1.7,.085,2.33,teal)
for x in [-.26,1.32]:
 p.rod((x,-.96,1.72),(x,-.96,3.65),.087,trim)
 for z in [1.81,3.61]:p.box(x,-.96,z,.24,.23,.086,gold)
p.box(.53,-.95,3.74,1.98,.22,.12,trim)
p.box(.53,-.97,3.04,.094,.07,1.05,gold);p.box(.53,-.97,3.24,.65,.074,.092,gold)
p.box(.53,-.62,1.61,2.32,.98,.15,trim)
p.box(.53,-.56,1.99,1.38,.53,.65,cedar)
p.box(.53,-.56,2.34,1.60,.66,.09,cal)
p.box(.53,-.286,2.01,.43,.028,.56,teal)
for x in [-.07,1.13]:
 p.rod((x,-.55,2.38),(x,-.55,2.51),.058,gold,.025)
 p.rod((x,-.55,2.51),(x,-.55,2.68),.027,light)
for y in [.38,1.12]:
 p.box(1.68,y,1.9,1.39,.33,.077,cedar)
 p.box(1.68,y+.15,2.14,1.39,.055,.21,wood)
 for x in [1.12,2.24]:p.box(x,y,1.74,.075,.29,.42,wood);p.box(x,y+.15,2,.055,.05,.49,wood)
p.finish('Capela | altar bancos e azulejos')
p=Parts();p.rod((.55,.5,3.92),(.55,.5,3.53),.016,gold);p.finish('Corrente')
p=Parts();p.ball((.55,.5,3.46),(.12,.12,.16),light);p.finish('Luz_Nave',(.55,.5,3.46))
# Pier and lights
deck=O['Píer | tabuleiro'];deck.data.materials.clear();deck.data.materials.append(concrete)
def cy(x):return 11.92-(x+18.29)*.071
p=Parts()
for side in [-1,1]:
 for a,b in ([(-18.24,-17.56),(-14.72,-6.84)] if side==1 else [(-18.24,-6.84)]):
  x=(a+b)/2;p.box(x,cy(x)+side*.918,1.017,b-a,.13,.05,salt,-.071)
for x in [-16.8,-14.55,-12.3,-10.05,-7.8]:
 p.box(x,cy(x),1.001,.013,1.73,.004,stone)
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
for tag,x,y,z,m,dx,dy in [('Cais',-14.5,cy(-14.5)+.57,1,iron,-.38,-.66),('Patio',1.78,12.31,1.38,green,-.43,-.66)]:
 p=Parts()
 p.box(x,y,z+.082,.29,.29,.164,trim)
 p.rod((x,y,z+.1),(x,y,z+3.76),.074,m,.041)
 p.rod((x,y,z+.1),(x,y,z+.45),.094,m)
 p.rod((x,y,z+3.56),(x+dx,y+dy,z+3.91),.033,m)
 p.rod((x,y,z+3.16),(x+dx*.73,y+dy*.73,z+3.81),.016,m)
 p.box(x+dx,y+dy,z+3.91,.19,.4,.082,m,-.51)
 p.finish('Poste_'+tag)
 p=Parts();pos=(x+dx,y+dy,z+3.85);p.box(*pos,.16,.34,.046,light,-.51);p.finish('Luz_'+tag,pos)
# East beach and longer rocky tail
sand=O['Ilha_Costao_Continuo_Areia']
for v in sand.data.vertices:
 x,y,z=v.co
 if x>4 and abs(y+4.2)<6:
  d=math.hypot((x-7.25)/4.1,(y+4.2)/4.32)
  v.co.z=max(z,.185-.18*d*d-.89*max(0,d-.85)**1.65+.016*sin(x*3+y))
 if y<-12 and y>-28.5:
  d=math.hypot((x-2.2)/4.5,(y+21)/8.9)
  v.co.z=max(z,-.23-.47*d*d-.97*max(0,d-.83)**1.45)
sand.data.update()
for o in list(scene.objects):
 if o.type!='MESH':continue
 if o.name.startswith(('Laje','Pedra avulsa','Fragmento','Arbusto')):
  inv=o.matrix_world.inverted()
  for v in o.data.vertices:
   a=o.matrix_world@v.co
   if 4.8<a.x<8.7 and -7.35<a.y<-3.65:
    k=max(0,min(1,(a.x-4.8)/.84,(8.7-a.x)/.77,(-3.65-a.y)/.43,(a.y+7.35)/.8))
    a.z=min(a.z,.12+(1-k)*1.5)
    v.co=inv@a
   if a.y<-12:
    a.y+=.38*(a.y+12)
    if a.z<-.29:a.z-=.43
    v.co=inv@a
  o.data.update()
 if o.name.startswith('Árvore do Bonfim'):
  i=int(o.name.split()[3])
  if i in [1,2,5]:O.remove(o,do_unlink=True)
  elif i==3:o.location.y-=1.14
  elif i==7:o.location.y-=1.6
# Compact white beach privy on a rock plinth east of the church
p=Parts()
x=5.86;y=-3.21;z=1.4
p.box(x,y,.54,1.55,1.66,1.73,wall)
p.box(x,y,2.28,1.45,1.56,1.78,wall)
p.box(x,y,3.22,1.64,1.72,.13,trim)
p.box(x-.737,y,2.16,.045,.74,1.55,cedar)
p.box(x-.769,y,2.81,.036,.58,.19,wood)
for j in range(4):p.box(x-.793,y,2.745+.046*j,.032,.58,.018,cedar)
p.ball((x-.79,y-.23,2.15),(.04,.033,.033),gold)
for i in range(8):
 p.box(5.15+i*.39,-4.53,.675-i*.081, .41,1.02,1.35-i*.162,wall)
p.finish('Banheiro | enseada leste')
# Wide tiered beach almond and fan palm
leaf=[mat('Folhas | %s'%i,rgb) for i,rgb in enumerate([(.08,.226,.032),(.21,.39,.042),(.31,.45,.054),(.052,.151,.032),(.36,.176,.034)])]
p=Parts();random.seed(7)
p.rod((-.28,-4.28,1.04),(-.02,-4.52,6.78),.263,bark,.074)
for k,r in enumerate([3.13,2.62,1.96,1.14]):
 for j in range(7):
  a=j*pi*2/7+k*.86;d=r*random.uniform(.72,1.)
  start=Vector((-.17+k*.04,-4.4,3.14+k*.88))
  mid=start+Vector((d*.52*cos(a),d*.52*sin(a),.62))
  end=start+Vector((d*cos(a),d*sin(a),.94))
  p.rod(start,mid,.099,bark,.062,8);p.rod(mid,end,.063,bark,.023,7)
  for t in [.56,.83,1.]:
   center=start.lerp(end,t);center.z+=.32
   p.ball(center,(.74,.77,.29),leaf[random.choice([0,0,3,1])])
   for l in range(24):
    ang=random.random()*2*pi;rad=random.uniform(.12,.86)
    pt=center+Vector((cos(ang)*rad,sin(ang)*rad,.33-.34*rad*rad+random.uniform(-.105,.125)))
    p.ball(pt,(.24,.19,.097),leaf[random.choice([0,0,1,1,2,3,4] if l%7==0 else [0,1,2,1])],1)
p.finish('Veg_Amendoeira')
p=Parts()
base=Vector((3.28,-6.12,1.04));tip=base+Vector((.56,-.34,4.34))
p.rod(base,tip,.141,bark,.082)
for j in range(13):
 a=j*2.4;u=Vector((cos(a),sin(a),0));v=Vector((-sin(a),cos(a),0))
 prev=tip
 for k in range(1,10):
  t=k/9;pt=tip+u*(t*1.99)+Vector((0,0,t*(2.7+j%3*.43)-3.62*t*t))
  p.rod(prev,pt,.026,leaf[0],n=5)
  for side in [1,-1]:
   end=pt+(side*v+u*.45)*(.4*sin(pi*t)+.07)-Vector((0,0,.17))
   p.rod(pt,end,.063,leaf[(j+k)%3],.004,4)
  prev=pt
p.finish('Veg_Palmeira')
for j,(x,y,h) in enumerate([(1.4,-17.2,2.68),(3.21,-22.7,1.93)]):
 p=Parts()
 p.rod((x,y,.06),(x+.37,y+.22,h),.127,bark,.055)
 for i in range(7):
  a=i*2.4;pt=(x+.37+cos(a),y+.22+sin(a),h+.36+sin(i)*.29)
  p.rod((x+.27,y+.16,h-.58),pt,.055,bark,.016)
  p.ball(pt,(.84,.78,.4),leaf[(i+j)%4])
 p.finish('Veg_Restinga')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'igreja-bonfim-final.blend'))

