"""Blender, coordinates in metres, forward along -Y (+Z in glTF)."""
import bpy,bmesh,math,random
from math import pi,tau,cos,sin
from mathutils import Vector as V
from pathlib import Path
root=Path.cwd()/'modelos/Peixes'
bpy.context.preferences.filepaths.save_version=0
def rgb(h):
    return tuple((int(h[i:i+2],16)/255)**2.2 for i in (0,2,4))
def point(p,c):
    points.append(p); colors.append(rgb(c));return len(points)-1
def loft(rows):
    faces.append(rows[0][::-1])
    for a,b in zip(rows,rows[1:]):
        for j in range(len(a)):faces.append([a[j-1],a[j],b[j],b[j-1]])
    faces.append(rows[-1])
def egg(p,r,color,angle=0,n=12,k=8):
    rows=[]
    for i in range(k+1):
        b=(i/k-.5)*3.08
        row=[]
        for j in range(n):
            a=j*tau/n
            x,y,z=r[0]*cos(a)*cos(b),r[1]*sin(a)*cos(b),r[2]*sin(b)
            c=color(a,b,x,y,z) if callable(color) else color
            row.append(point((p[0]+x*cos(angle)-y*sin(angle),p[1]+x*sin(angle)+y*cos(angle),p[2]+z),c))
        rows.append(row)
    loft(rows)
def tube(path,c,n=6):
    rows=[]
    for i,(x,y,z,r) in enumerate(path):
        d=(V(path[min(i+1,len(path)-1)][:3])-V(path[max(0,i-1)][:3])).normalized()
        u=d.cross(V((0,1,0)) if abs(d.y)<.92 else V((1,0,0))).normalized()
        v=d.cross(u)
        rows.append([point(V((x,y,z))+r*(u*cos(j*tau/n)+v*sin(j*tau/n)),c if j else 'ffdca2') for j in range(n)])
    loft(rows)
def eye(x,y,z,r):
    for s in [-1,1]:
        for f,off,c in [(1,0,'ffc058'),(.77,.42,'091427'),(.22,.96,'ffffff')]:
            egg((s*(x+r*off),y-r*.12*off,z+(.31*r if f<.3 else 0)),(r*.53*f,r*f,r*f),c,n=8,k=5)
def fin(path,c):
    for s in [-1,1]:
        faces.append([point((s*x,y,z),c) for x,y,z in path])
def fish(name):
    butterfly=name=='peixe-borboleta'
    long=name=='barracuda'
    w,l,h=(.036,.128,.103) if butterfly else (.066,.56,.078) if long else (.114,.359,.151)
    def skin(a,b,x,y,z):
        if butterfly:
            if abs(y/l+.55)<.145 or .49<y/l<.75:return '172237'
            return 'ffbd16' if abs(z/h)>.62 or y>.03 else ('f1faf7' if int((y+z*.42)*120)%4 else 'efad25')
        if z<-.42*h:return 'd8dfcd'
        if long:return '213b50' if (z>0 and cos(61*y+z*21)>.45) or abs(z)<.01 else ('487577' if z>.04 else '93b4bf')
        return '573434' if sin(45*y+3*sin(b*4))>.28 else ('926040' if z>.015 else 'c69064')
    egg((0,0,0),(w,l,h),skin,n=48,k=16)
    c='ffb917' if butterfly else '315566' if long else '974e27'
    for s in [-1,1]:
        fin([(0,l*.72,0),(0,l*1.29,h*s*(1.32 if long else .69)),(0,l*1.34,h*s*(1.19 if long else .62)),(0,l*(1.06 if long else 1.32),0)],c)
        egg((s*w,-.045*l,-h*.2),(w*.14,l*.29,h*.2),c,-s*.57)
    fin([(0,-.54*l,.76*h),(0,.43*l,1.34*h),(0,.84*l,.43*h),(0,.27*l,.61*h)],c)
    if long:
        egg((0,-.91*l,-h*.13),(.047,.142,.037),'93aab4')
        fin([(0,-.38,.046),(0,-.18,.16),(0,-.13,.055)],c)
    if butterfly:
        egg((0,-.116,-.012),(.016,.039,.016),'ffc425')
        for s in [-1,1]:egg((s*.026,.067,.046),(.007,.019,.02),'15213a')
    eye(w*.69,-l*.66,h*.18,h*(.19 if long else .135))
    tube([(w*.45,-l*.90,-h*.17,.003),(0,-l*(1.17 if long else 1),-h*.2,.004),(-w*.45,-l*.90,-h*.17,.003)],'291e23')
def turtle():
    egg((0,0,0),(.385,.49,.186),lambda a,b,x,y,z:'eacb85' if z<.012 else '49542b',n=24)
    for i in range(-2,3):
        for j in range(-3,4):
            x=i*.127;y=(j+.5*(i%2))*.127
            q=(x/.375)**2+(y/.49)**2
            if q>.85:continue
            z=.185*(1-q)**.5
            rim=[]
            for k in range(6):
                a=k*tau/6
                u=x+.083*cos(a);v=y+.072*sin(a)
                rim.append(point((u,v,.19*max(.04,1-(u/.39)**2-(v/.50)**2)**.5),'c8a554'))
            center=point((x,y,z+.022),rng.choice(['48532b','76642c','61722f']))
            for k in range(6):faces.append([center,rim[k-1],rim[k]])
    egg((0,-.502,0),(.113,.187,.106),lambda a,b,x,y,z:'e1cf91' if z<-.015 else '83943f')
    eye(.088,-.586,.029,.026)
    for s in [-1,1]:
        for x,y,l,a in [(.494,-.179,.358,.59),(.274,.365,.196,.91)]:
            egg((x*s,y,-.051),(l,.109,.042),lambda a,b,x,y,z:'657237' if sin(63*x)*cos(38*y)>.0 else '9ca558',s*a,n=16)
def ray():
    rows=[]
    for i in range(25):
        x=i/12-1;d=(1-abs(x)**1.37)*.99+.01
        rows.append([point((x*.74,.15*abs(x)+.415*d*cos(a),.11*d*sin(a)+.07*x*x),'e5d2ac' if sin(a)<0 else '476778') for a in [j*tau/16 for j in range(16)]])
    loft(rows)
    for i in range(45):
        x=rng.uniform(-.53,.53);y=rng.uniform(-.87,.87);d=1-abs(x/.74)**1.37
        egg((x,.15*abs(x/.74)+.415*d*y,.11*d*(1-y*y)**.5+.07*(x/.74)**2),(.012,.012,.009),'60cdf1',n=6,k=3)
    tube([(0,.24,0,.045),(0,.57,0,.024),(.04,1.14,.04,.009),(.13,1.44,.08,.002)],'405462')
    eye(.074,-.223,.092,.031)
def soft(jelly):
    if jelly:
        egg((0,0,.046),(.198,.198,.132),lambda a,b,x,y,z:'ecc9ff' if z<-.046 or cos(10*a)>.69 else '73cce9',n=42)
    else:
        egg((0,.067,.146),(.129,.168,.144),lambda a,b,x,y,z:'ce7152' if sin(12*a+b*4)>.2 else 'a7412f',n=18)
        egg((0,-.05,.092),(.126,.12,.1),'c75535')
        eye(.101,-.112,.133,.036)
    for j in range(12 if jelly else 8):
        a=j*tau/(12 if jelly else 8)
        path=[]
        for i in range(15):
            t=i/14
            r=.108 if jelly else .05+t*(.28+.13*sin(3*a+1))
            u=a+.31*sin(t*5+a)
            z=-.04-t*(.47+.15*cos(a*3)) if jelly else .048-.1*t+.103*t**6
            path.append((r*cos(u)+(.052*sin(7*t+a) if jelly else 0),r*sin(u),z,(.012 if jelly else .05)*(1-.94*t)))
        tube(path,'d4b4f1' if jelly else 'c25839')
for name in ['tartaruga-verde','arraia','garoupa','barracuda','peixe-borboleta','agua-viva','polvo']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    folder=root/name
    for sub in ['1-Fonte','2-Fases de implementação','3-Fases no Blender']:(folder/sub).mkdir(exist_ok=True,parents=True)
    points=[];colors=[];faces=[];rng=random.Random(12)
    if name=='tartaruga-verde':turtle()
    elif name=='arraia':ray()
    elif name in ['polvo','agua-viva']:soft(name=='agua-viva')
    else:fish(name)
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(points,[],faces);mesh.update()
    bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free()
    attr=mesh.color_attributes.new(name='Cor',type='FLOAT_COLOR',domain='POINT')
    for v,c in zip(attr.data,colors):v.color=(*c,1)
    for f in mesh.polygons:f.use_smooth=True
    obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj)
    mat=bpy.data.materials.new('Animal_'+name);mat.use_nodes=True;mat.use_backface_culling=False
    vc=mat.node_tree.nodes.new('ShaderNodeVertexColor');vc.layer_name='Cor'
    bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    mat.node_tree.links.new(vc.outputs[0],bs.inputs[0]);mesh.materials.append(mat)
    bpy.ops.wm.save_as_mainfile(filepath=str(folder/(name+'.blend')))
    bpy.ops.export_scene.gltf(filepath=str(folder/(name+'.glb')),export_format='GLB')
    scene=bpy.context.scene;scene.world=bpy.data.worlds.new('Azul');scene.world.color=(.09,.27,.41)
    scene.render.engine='CYCLES';scene.cycles.samples=3;scene.render.resolution_percentage=100;scene.render.resolution_x=540;scene.render.resolution_y=360
    bpy.ops.object.light_add(type='SUN');bpy.context.object.data.energy=4;bpy.context.object.rotation_euler=(.55,-.41,0)
    center=sum((V(p) for p in obj.bound_box),V())/8
    bpy.ops.object.camera_add(location=center+V((2,-.97,2.9 if name in ['arraia','tartaruga-verde'] else .84)))
    cam=bpy.context.object;scene.camera=cam;cam.rotation_euler=(center-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO';cam.data.ortho_scale=max(obj.dimensions.x*1.27,obj.dimensions.y*1.26,obj.dimensions.z*1.85)
    scene.render.filepath=str(folder/'2-Fases de implementação'/'01-modelagem.png')
    bpy.ops.render.render(write_still=True)
    print('DONE',name)
