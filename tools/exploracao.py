"""Blender 5.3. One editable mesh per modular habitat, in metres."""
from pathlib import Path
import bpy,bmesh,random,math
from math import sin,cos,tau,pi
from mathutils import Vector as V
rng=random.Random(931)
rand=rng.uniform
def vertex(p,c,f=1):
    verts.append(p);colors.append(tuple(min(1,x*f) for x in c)+(1,));return len(verts)-1
def loft(rings):
    faces.extend([rings[0][::-1],rings[-1]])
    for a,b in zip(rings,rings[1:]):
        for j in range(len(a)):faces.append((a[j-1],a[j],b[j],b[j-1]))
def beam(a,b,r,c,n=6,end=None):
    a,b=V(a),V(b);axis=(b-a).normalized();u=axis.orthogonal().normalized();v=axis.cross(u)
    loft([[vertex(p+(u*cos(tau*j/n)+v*sin(tau*j/n))*width,c,.69+.32*(j%2)) for j in range(n)] for p,width in [(a,r),(b,end or r)]])
def rock(x,y,z,w,d,h):
    color=rng.choice([(.20,.185,.134),(.147,.18,.155),(.23,.154,.095),(.12,.132,.151)])
    phase=rand(0,tau);rows=[]
    for t,r in [(0,.84),(.19,1),(.54,.91),(.61,.81),(.68,.93),(.92,.78),(1,.47)]:
        row=[]
        for j in range(11):
            a=j*tau/11
            k=r*(1+.12*sin(a*3+phase)+rand(-.055,.055))
            p=(x+w*k*cos(a),y+d*k*sin(a),z+h*(t+.036*sin(a+phase)+rand(-.014,.014)))
            row.append(vertex(p,color,(.4+.81*t)*rand(.74,1.22)*(.68 if t==.61 else 1)))
        rows.append(row)
    loft(rows)
def stone(cave):
    for j in range(-3,4):
        y=j*2.06
        for s in [-1,1]:
            h=rand(5.4,6.6) if cave else rand(6.7,10.8)
            rock(s*(4.36+.5*sin(y*.53)),y,-2,2.24,2.46,h+2)
            rock(s*5.98,y+.41,-1.5,1.95,2.19,h*.64+1)
            if j%2:rock(s*2.66,y,-.47,1,1.4,rand(1,2))
        if cave and abs(j)<3:
            rock(.28*sin(y),y,3.85+rand(-.32,.18),5.26,2.42,rand(2.6,3.9))
    for i in range(40):
        rock(rng.choice([-1,1])*rand(1.82,3.45),rand(-8,8),-.21,rand(.2,.68),rand(.24,.81),rand(.35,.95))
def wreck():
    oak=(.34,.14,.048);rust=(.24,.079,.037);iron=(.055,.092,.095)
    def rib(s,y,t):
        return (s*(.74+1.35*t)*(1-(abs(y)/7.48)**3),y,-.43+2.87*t+.46*(abs(y)/7)**3)
    for s in [-1,1]:
        for j in range(-7,8):
            if s==1 and -3<=j<=-1:continue
            beam(rib(s,j,0),rib(s,j,rand(.76,1.21)),.117,rust,4)
        for j in range(-7,7):
            for i in range(10):
                if s==1 and -4<=j<=-1 and i>1 or (i>5 and rng.random()<.18):continue
                t=i*.1
                beam(rib(s,j,t),rib(s,j+1,t),.175,oak if (j+i)%3 else rust,4)
        for j in range(-7,7):
            if j< -4 or j>2:beam(rib(s,j,.98),rib(s,j+1,.98),.094,iron)
    for j in range(-6,7):
        beam(rib(-1,j,.18),rib(1,j,.18),.13,oak,4)
    beam((0,2,0),(-1.04,2.1,7.35),.166,oak,9,.095)
    beam((-3,2,4.7),(2.2,2,5.43),.097,oak)
    for y in [-6,6]:
        beam((-.99,2.1,7.31),(0,y,2.32),.031,iron)
    beam((.24,-4,.3),(3.2,-6,.1),.15,oak)
    for j in range(12):
        a=j*tau/12;b=(j+1)*tau/12
        beam((.64*cos(a),-4,1.12+.64*sin(a)),(.64*cos(b),-4,1.12+.64*sin(b)),.056,oak)
        if j%2==0:beam((0,-4,1.12),(.81*cos(a),-4,1.12+.81*sin(a)),.034,oak)
    for i in range(23):
        rock(rng.choice([-1,1])*rand(2.6,4.6),rand(-6,6),-.33,.49,.54,rand(.44,.84))
def kelp():
    for j in range(3):
        h=rand(5.5,9.8)
        def stem(t):return V((.47*sin(t*5+j)+j*.47-.5,.38*cos(t*6+j),t*h))
        for i in range(16):
            t=i/16;a=i*2.4+j
            p=stem(t)
            beam(p,stem(t+.0625),.034,(.19,.24,.042),4)
            rows=[]
            for k in range(8):
                u=k/7
                center=p+V((cos(a)*u,sin(a)*u,u*1.27+.14*sin(7*u)))*(.63+.6*t)
                w=.012+.145*sin(u*pi)**.6
                row=[vertex(center+V((-sin(a)*s*w,cos(a)*s*w,.053*sin(17*u+s))),(.16+.21*t,.35+.17*t,.045),(.52+.42*u)*(1 if s else 1.33)) for s in [-1,0,1]]
                if k:
                    for l in [0,1]:faces.append([prev[l],prev[l+1],row[l+1],row[l]])
                prev=row
def glow():
    for j in range(15):
        a=j*2.4;r=.19*math.sqrt(j);h=rand(.24,.86)
        p=V((r*cos(a),r*sin(a),-.07));q=p+V((.18*cos(a),.18*sin(a),h))
        beam(p,q,.048,(.045,.11,.22),5,.022)
        c=rng.choice([(.043,.86,.96),(.32,.36,1),(.08,.96,.61)])
        loft([[vertex(q+V((cos(tau*k/9)*w,sin(tau*k/9)*w,z)),c,f) for k in range(9)] for w,z,f in [(.04,-.04,.27),(.124,.0,.9),(.09,.065,.64),(.03,.091,1)]])
for name,mat,make in [('caverna','Rocha_Gruta',lambda:stone(True)),('canion','Rocha_Desfiladeiro',lambda:stone(False)),('naufragio','Madeira_Sal',wreck),('kelp-gigante','Alga_Gigante',kelp),('jardim-luminoso','Luz_Abissal',glow)]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    folder=Path.cwd()/'modelos/Ambientes'/name
    for sub in ['1-Fonte','2-Fases de implementação','3-Fases no Blender']:(folder/sub).mkdir(parents=True,exist_ok=True)
    verts=[];faces=[];colors=[];make()
    m=bpy.data.meshes.new(name);m.from_pydata(verts,[],faces);m.update()
    bm=bmesh.new();bm.from_mesh(m);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(m);bm.free()
    attr=m.color_attributes.new(name='Cor',type='FLOAT_COLOR',domain='POINT')
    for v,c in zip(attr.data,colors):v.color=c
    for f in m.polygons:f.use_smooth=name!='naufragio'
    obj=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(obj)
    material=bpy.data.materials.new(mat);material.use_nodes=True
    vc=material.node_tree.nodes.new('ShaderNodeVertexColor');vc.layer_name='Cor'
    bs=next(n for n in material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    material.node_tree.links.new(vc.outputs[0],bs.inputs[0]);m.materials.append(material)
    bpy.ops.wm.save_as_mainfile(filepath=str(folder/(name+'.blend')))
    bpy.ops.export_scene.gltf(filepath=str(folder/(name+'.glb')),export_format='GLB')
    scene=bpy.context.scene;scene.world=bpy.data.worlds.new('Mar');scene.world.color=(.05,.25,.45)
    scene.render.engine='CYCLES';scene.cycles.samples=3;scene.render.resolution_percentage=100;scene.render.resolution_x=640;scene.render.resolution_y=420
    bpy.ops.object.light_add(type='SUN');bpy.context.object.data.energy=4;bpy.context.object.rotation_euler=(.55,-.41,0)
    center=sum((V(p) for p in obj.bound_box),V())/8
    bpy.ops.object.camera_add(location=center+(V((1,-5,1)) if name in ['caverna','canion'] else V((4,-2,2))))
    cam=bpy.context.object;scene.camera=cam;cam.rotation_euler=(center-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO';cam.data.ortho_scale=max(obj.dimensions.x*1.24,obj.dimensions.y*1.22,obj.dimensions.z*1.92)
    scene.render.filepath=str(folder/'2-Fases de implementação'/'01-modelagem.png')
    bpy.ops.render.render(write_still=True)
    print('DONE',name)
