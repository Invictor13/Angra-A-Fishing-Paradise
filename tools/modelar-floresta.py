"""Run from the project root in Blender. One double-sided, vertex-painted mesh per colony."""
from pathlib import Path
from math import pi,sin,cos
from random import Random
from mathutils import Vector
import bpy
root=Path.cwd()/'modelos/Ambientes/floresta-submarina'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
rng=Random(357)
def pt(p,col):
    verts.append(p); colors.append((*col,1)); return len(verts)-1
def blend(a,b,t):
    return [x+(y-x)*t for x,y in zip(a,b)]
def blade(origin,theta,h,w,bend,segments,low,high,twist=1.1,fold=.2):
    phase=rng.random()*6
    for j in range(segments+1):
        t=j/segments
        width=w*(.035+sin(pi*t**1.28)**.62)*(.92+.13*sin(phase+13*t))
        q=theta+twist*t+.29*sin(t*6+phase)
        lateral=Vector((-sin(q),cos(q),0))*width
        offset=bend*(.25*t+.75*t*t)+h*.038*sin(t*8+phase)*t
        spine=origin+Vector((cos(theta)*offset,sin(theta)*offset,h*t))
        col=blend(low,high,t**.73)
        for k in (-1,0,1):
            rib=Vector((cos(q),sin(q),.16*sin(t*18+phase)))*width*fold*(1-abs(k))
            n=pt(spine+k*lateral+rib,[x*(1.22 if k==0 else .85) for x in col])
            if j and k!=-1: faces.append((n-4,n-3,n,n-1))
def branch(a,b,r,c1,c2):
    d=(b-a).normalized()
    x=d.orthogonal().normalized()
    y=d.cross(x)
    for p,w,c in ((a,r,c1),(b,r*.68,c2)):
        for k in range(4): n=pt(p+(x*cos(k*pi/2)+y*sin(k*pi/2))*w,c)
    for k in range(4):
        s=n-7+k;l=n-7+(k+1)%4
        faces.append((s,l,l+4,s+4))
def fan(p,angle,h,level):
    end=p+Vector((sin(angle)*h,rng.uniform(-.14,.14)*h,cos(angle)*h))
    low=blend((.06,.012,.08),(.95,.12,.28),1-level/5)
    high=(.98,.57,.28) if level==0 else [v*1.28 for v in low]
    branch(p,end,.008+.006*level,low,high)
    if level:
        for sign in (-1,1):fan(end,angle*.7+sign*rng.uniform(.25,.63),h*rng.uniform(.64,.86),level-1)
for i,name in enumerate(['Alga_Laminaria','Alga_Sargaco','Alga_Pradaria','Alga_Carmesim','Gorgonia_Solar','Esponja_Lanterna']):
    verts=[];faces=[];colors=[]
    if i in (0,2,3):
        h,w,n,s,b,low,high={
            0:(3.6,.18,8,10,.88,(.008,.086,.05),(.62,.85,.09)),
            2:(.68,.034,26,4,.52,(.008,.09,.065),(.19,.92,.42)),
            3:(1.2,.13,10,7,.63,(.14,.008,.065),(.96,.12,.24))
        }[i]
        for k in range(n):
            a=k*2.4
            r=rng.random()*(.55 if i==2 else .24)
            blade(Vector((r*cos(a),r*sin(a),0)),a,h*rng.uniform(.43,1.08),w,rng.uniform(.26,1.25)*b,s,low,high,rng.uniform(-2,2),.42)
    elif i==1:
        for k in range(3):
            a=k*2.4; p=Vector((0,0,0))
            for step in range(9):
                q=p+Vector((.06*cos(a),.06*sin(a),.24-.035*k))
                branch(p,q,.022,(.068,.12,.01),(.14,.24,.018))
                blade(q,a+step*2.5,.40,.085,.39,4,(.025,.16,.03),(.87,.69,.045),1)
                p=q
    elif i==4:
        fan(Vector((0,0,0)),0,.45,5)
    else:
        for k in range(9):
            a=2.4*k;r=.13*k**.5
            h=rng.uniform(.28,1.07);w=rng.uniform(.064,.118)
            for j,(d,t,c) in enumerate([(1,0,(.02,.025,.11)),(.85,.7,(.08,.16,.48)),(1.18,1,(.12,1,.92)),(.79,.98,(.25,.82,.91)),(.66,.64,(.01,.02,.13))]):
                for l in range(8):
                    u=l*pi/4
                    idx=pt(((r+t*.14)*cos(a)+d*w*cos(u),(r+t*.14)*sin(a)+d*w*sin(u),h*t),c)
                    if j:
                        m=idx+1 if l<7 else idx-7
                        faces.append((idx-8,m-8,m,idx))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    attr=mesh.color_attributes.new(name='Cor',type='FLOAT_COLOR',domain='POINT')
    for v,c in zip(attr.data,colors):v.color=c
    for p in mesh.polygons:p.use_smooth=True
    obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj);obj.location.x=(i-2.5)*2
    mat=bpy.data.materials.new(name);mat.use_nodes=True;mat.use_backface_culling=False
    nodes=mat.node_tree.nodes;bs=nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.58
    vc=nodes.new('ShaderNodeVertexColor');vc.layer_name='Cor'
    mat.node_tree.links.new(vc.outputs[0],bs.inputs['Base Color']);mesh.materials.append(mat)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'floresta-submarina.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'floresta-submarina.glb'),export_format='GLB')
scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=6;scene.cycles.use_denoising=True
scene.render.resolution_x=1200;scene.render.resolution_y=470;scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Azul');scene.world.color=(.026,.086,.13)
bpy.ops.object.camera_add(location=(0,-14,4))
scene.camera=bpy.context.object
scene.camera.rotation_euler=Vector((0,14,-2.48)).to_track_quat('-Z','Y').to_euler()
scene.camera.data.type='ORTHO';scene.camera.data.ortho_scale=12.5
for p in [(1,-5,5),(-3,2,6)]:
    bpy.ops.object.light_add(type='AREA',location=p)
    lamp=bpy.context.object;lamp.data.energy=1100;lamp.data.size=8
    lamp.rotation_euler=(-Vector(p)).to_track_quat('-Z','Y').to_euler()
scene.render.filepath=str(next(root.glob('2-*'))/'colecao.png')
bpy.ops.render.render(write_still=True)
