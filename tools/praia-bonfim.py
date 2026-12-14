"""Build the continuous sand apron in Blender on the exact game grid."""
import bpy, math, json
from mathutils import Vector
from pathlib import Path
import numpy as np
root=Path(bpy.data.filepath).parent
archive=root/'3-Fases no Blender'/'igreja-bonfim-antes-da-praia.blend'
if not archive.exists():
    import shutil
    shutil.copy2(bpy.data.filepath,archive)
base=np.array(json.loads(Path(__file__).with_name('base-bonfim.json').read_text()))
for obj in list(bpy.context.scene.objects):
    if obj.name.startswith(('Prainha | faixa irregular','Ilha_Costao_Continuo_Areia')):
        bpy.data.objects.remove(obj,do_unlink=True)
angle=math.pi+math.atan(.071)
c,s=math.cos(angle),math.sin(angle)
Z,X=np.mgrid[-40:33,-20:21]
x=-17.82+c*(X/1.25-16.1)+s*(8.55-Z/1.25)
y=11.88-s*(X/1.25-16.1)+c*(8.55-Z/1.25)
def smooth(t):
    a=np.clip(t,0,1)
    return a*a*(3-2*a)
# Crescent below the stairs, wrapping around the headland in smaller coves.
def cove(cx,cy,rx,ry,top):
    d=np.hypot((x-cx)/rx,(y-cy)/ry)
    d+=.038*np.sin(y*1.3+x*.65)+.022*np.cos(x*2.21-y*.65)
    return top-.103*d*d-.67*np.maximum(0,d-.68)**1.6-1.18*np.maximum(0,d-1.03)**1.3
h=np.maximum.reduce([cove(-7.45,-3.35,6.5,11.3,.24),cove(-7.35,-9.6,4.5,6.5,.19),
    cove(-5.7,5.2,4.75,4.9,.21),cove(-1.2,15.35,7.6,6.5,.175),
    cove(4.75,9.2,4.44,9.,.155),cove(6.,-.8,4.87,8.3,.14)])
h+=.017*np.sin(y*1.8+x*.52)+.014*np.cos(x*2.4-y*.8)
# Keep the bottom landing clear and the seaward pier in deep water.
h-=smooth((y-6.6)/3.1)*smooth((-x-6.3)/3.8)*.84
h=np.minimum(h,.158+np.maximum(0,np.hypot(x+7.4,y+2.6)-1.35)*.15)
rocks=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.name.startswith(('Laje','Pedra avulsa')) and not o.hide_render]
for obj in rocks:
    pts=np.array([tuple(obj.matrix_world@v.co) for v in obj.data.vertices])
    cx,cy,_=(pts.max(0)+pts.min(0))/2
    rx,ry,_=(pts.max(0)-pts.min(0))/2
    d=np.hypot((x-cx)/(rx+.62),(y-cy)/(ry+.62))
    h=np.maximum(h,min(-.075,pts[:,2].max()-.1)-.12*d*d-.84*np.maximum(0,d-.86)**1.45)
fade=smooth(np.minimum.reduce([X+20,20-X,Z+40,32-Z])/4)
h=base/1.25+fade*np.maximum(0,h-base/1.25)
def bed(bx,by):
    u=1.25*(16.1+c*(bx+17.82)-s*(by-11.88))+20
    v=1.25*(8.55-s*(bx+17.82)-c*(by-11.88))+40
    i,j=math.floor(u),math.floor(v)
    if not(0<=i<40 and 0<=j<72):return -3.
    u-=i;v-=j
    return h[j,i]*(1-max(u,v))+h[j+1,i+1]*min(u,v)+h[j,i+1]*max(u-v,0)+h[j+1,i]*max(v-u,0)
for obj in rocks:
    inv=obj.matrix_world.inverted()
    pts=[obj.matrix_world@v.co for v in obj.data.vertices]
    bottom=min(v.z for v in pts)
    for vertex,p in zip(obj.data.vertices,pts):
        if p.z<=bottom+.095:
            p.z=min(p.z,bed(p.x,p.y)-.25)
            vertex.co=inv@p
    obj.data.update()
vertices=list(zip(x.ravel(),y.ravel(),h.ravel()))
faces=[]
for j in range(72):
    for i in range(40):
        a=j*41+i
        faces.extend([(a,a+42,a+1),(a,a+41,a+42)])
mesh=bpy.data.meshes.new('Enseada e plataforma submersa')
mesh.from_pydata(vertices,[],faces)
mesh.update()
for f in mesh.polygons:f.use_smooth=True
mat=bpy.data.materials.new('Sedimento costeiro')
mat.diffuse_color=(.74,.57,.34,1)
mat.roughness=.94
mesh.materials.append(mat)
obj=bpy.data.objects.new('Ilha_Costao_Continuo_Areia',mesh)
bpy.context.scene.collection.objects.link(obj)
print('AREA SECA',np.count_nonzero(h>0),'ALTURA ESCADA',bed(-7.7,-2.8),'PIER',bed(-17.82,11.88))
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'igreja-bonfim-final.blend'))
