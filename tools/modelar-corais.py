import bpy,math,random
from pathlib import Path
from math import sin,cos,tau
root=Path.cwd()/'modelos/Ambientes/recife-referencia'
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(123)
def tube(x,y,z,r,h,n,profile,ruffle=0):
    start=len(v)
    for j,(radius,height) in enumerate(profile):
        for k in range(n):
            a=tau*k/n
            w=sin(5*a+x*4)+.5*cos(3*a+y)
            d=r*radius*(1+ruffle*w)
            v.append((x+d*cos(a),y+d*sin(a),z+h*height+ruffle*w*d*.65))
            i=start+j*n+k
            b=start+j*n+(k+1)%n
            if j:f.append((i-n,b-n,b,i))
    f.append(tuple(reversed(range(start,start+n))))
    f.append(tuple(range(len(v)-n,len(v))))
for index,(name,color) in enumerate([('Coral_Roseta',(.94,.53,.065)),('Coral_Tubos',(.78,.14,.21)),('Coral_Colonia',(.40,.23,.65))]):
    v=[];f=[]
    for i in range([6,13,22][index]):
        a=i*2.4
        d=.1*math.sqrt(i)
        x,y=cos(a)*d,sin(a)*d
        h=.64-d*.84+random.uniform(-.06,.06)
        if index==0:tube(x,y,-.04,.31,h,15,[(.22,0),(.46,.68),(1,1),(.85,.99),(.3,.76)],.17)
        if index==1:tube(x,y,-.04,.092,h,8,[(.68,0),(1,1),(.67,1),(.5,.57)],.045)
        if index==2:tube(x,y,-.055,.14,h,7,[(.52,0),(1,.69),(.82,.9),(.43,1)],.075)
    m=bpy.data.meshes.new(name);m.from_pydata(v,[],f);m.update()
    for p in m.polygons:p.use_smooth=True
    obj=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(obj)
    obj.location.x=(index-1)*1.6
    mat=bpy.data.materials.new(name);mat.diffuse_color=(*color,1);mat.roughness=.76;m.materials.append(mat)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'corais-oceano.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'corais-oceano.glb'),export_format='GLB')
