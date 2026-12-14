from pathlib import Path
import bpy,random
from math import pi,sin,cos
root=Path.cwd()/'modelos/Ambientes/floresta-submarina'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
rng=random.Random(772)
for n,name in enumerate(['Coral_Couve','Coral_Mesa','Coral_Polipos']):
    verts=[];colors=[];faces=[]
    def shape(x,y,z,r,h,m,profile,low,high):
        phase=rng.random()*6
        for j,(radius,height) in enumerate(profile):
            for a in range(m):
                theta=2*pi*a/m
                fold=sin(4*theta+phase)+.6*cos(7*theta+phase)
                d=r*radius*(1+fold*.109)
                verts.append((x+d*cos(theta),y+d*sin(theta),z+h*height+d*fold*.125))
                color=[(l*(1-height)+v*height)*(.87+.15*fold) for l,v in zip(low,high)]
                colors.append((*color,1))
                if j:
                    k=len(verts)-1;l=k+1 if a<m-1 else k+1-m
                    faces.append((k-m,l-m,l,k))
        faces.append(tuple(range(len(verts)-m,len(verts))))
    for j in range(6):
        a=j*2.4
        shape(.27*cos(a),.27*sin(a),-.25,.54,.64,8,[(.8,0),(1,.62),(.6,1)],(.034,.032,.051),(.24,.22,.11))
    for j in range([24,10,38][n]):
        a=j*2.4
        r=(j/[24,10,38][n])**.5*.72
        h=(.99-r*.72)*rng.uniform(.77,1.28)
        x,y=r*cos(a),r*sin(a)
        if n==0:shape(x,y,.095,.24,h,8,[(.45,0),(.89,.6),(1,.87),(.48,1)],(.13,.019,.047),(.96,.315,.17))
        if n==1:shape(x,y,.06,.38,h,13,[(.2,0),(.3,.79),(1,.98),(.91,1),(.6,.92)],(.08,.054,.02),(.85,.61,.075))
        if n==2:shape(x,y,.04,.119,h,6,[(.52,0),(.91,.72),(1,.91),(.52,1)],(.05,.016,.105),(.64,.32,.82))
    m=bpy.data.meshes.new(name);m.from_pydata(verts,[],faces);m.update()
    attr=m.color_attributes.new(name='Cor',type='FLOAT_COLOR',domain='POINT')
    for v,c in zip(attr.data,colors):v.color=c
    for p in m.polygons:p.use_smooth=True
    obj=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(obj);obj.location.x=n*2.6
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    vc=mat.node_tree.nodes.new('ShaderNodeVertexColor');vc.layer_name='Cor'
    mat.node_tree.links.new(vc.outputs[0],mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color']);m.materials.append(mat)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'cabecos.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'cabecos.glb'),export_format='GLB')
