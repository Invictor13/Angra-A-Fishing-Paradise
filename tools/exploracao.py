"""Blender 5.3. One editable mesh per modular habitat, in metres."""
from pathlib import Path
import bpy,bmesh,random,math,sys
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
def grotto():
    # One closed arch with a real roof aperture. Blender -Y is game +Z.
    rng.seed(621)
    spans,steps=36,32
    shells=[]
    for outer in (False,True):
        strips=[]
        for i in range(spans+1):
            z=(i-spans/2)*.4
            chamber=math.exp(-.085*z*z)
            mouth=(abs(z)/7.2)**5
            strip=[]
            for k in range(steps+1):
                a=pi*k/steps
                side=cos(a)
                crown=sin(a)
                pocket=math.exp(-((z-1.35*side)/1.58)**2)
                fracture=.13*sin(7*a+z*.8)+.09*cos(z*2.52-4*a)+rand(-.09,.09)
                width=2.03+1.05*chamber+1.35*pocket+.86*mouth
                rise=3.96+1.53*chamber+.57*mouth
                if outer:
                    width=5.35+.5*chamber+.24*cos(z)
                    rise+=1.98+.31*sin(z*.85)
                x=(width+fracture)*side+.17*sin(.86*z)*crown
                h=-.73+(rise+.73+fracture)*crown**.74
                v=z+(.44*mouth+.12)*sin(a*6+z*.41)+.07*cos(a*17)
                tone=.81+.18*sin(h*6.8+z*.65)+rand(-.105,.12)
                color=(.21,.196,.154) if outer else (.158,.18,.159)
                strip.append(vertex((x,-v,h),color,tone))
            strips.append(strip)
        shells.append(strips)
    # Join both skins wherever the panel grid ends, including the skylight rim.
    def panel(i,k):
        if not (0<=i<spans and 0<=k<steps):return False
        return not (15<=i<21 and 14<=k<18)
    for i in range(spans):
        for k in range(steps):
            if not panel(i,k):continue
            rings=[[r[i][k],r[i+1][k],r[i+1][k+1],r[i][k+1]] for r in shells]
            faces.extend(rings)
            for j,(di,dk) in enumerate([(0,-1),(1,0),(0,1),(-1,0)]):
                if not panel(i+di,k+dk):
                    n=(j+1)%4
                    faces.append((rings[0][j],rings[0][n],rings[1][n],rings[1][j]))
    for s in [-1,1]:
        for j in range(-4,5):
            v=j*1.78
            rock(s*5.68,-v,-1.35,rand(1.33,2.14),1.72,rand(3.2,5.7))
            if abs(j)>=2:
                rock(s*2.96,-v,-.46,rand(.84,1.26),1.43,rand(1.31,2.57))
                rock(s*2.72,-v,2.68,1.22,1.44,rand(1.3,2.14))
        # Shelves above and below the recesses leave room for resident fish.
        rock(s*3.38,-s*1.36,-.6,1.34,1.92,1.52)
        rock(s*3.55,-s*1.36,2.68,1.26,1.85,1.41)
        for i in range(30):
            v=rand(-7.6,7.6)
            x=rand(1.65,2.68)+.39*math.exp(-.14*v*v)
            rock(s*x,-v,-.24,rand(.2,.58),rand(.26,.75),rand(.32,.94))
        for j in range(9):
            rock(s*rand(1.4,2.33),rand(-1.4,1.4),4.95,.59,.8,rand(1.54,2.6))

def wreck():
    rng.seed(620)
    # Author in game coordinates (across, along, up). Positive along is aft.
    oak=(.32,.165,.072);rust=(.38,.103,.032);iron=(.057,.088,.085)
    brass=(.49,.299,.088);lime=(.43,.39,.257)
    def p(x,v,h):return (x,-v,h)
    def rod(a,b,r,c,n=7,end=None):beam(p(*a),p(*b),r,c,n,end)
    def board(x,z,h,w,l,t,c):
        loft([[vertex(p(x+a*w/2,z+b*l/2,h+d*t/2),c,.88+.11*d) for a,b in
               [(-1,-1),(1,-1),(1,1),(-1,1)]] for d in [-1,1]])
    def width(z,h):return (1.28+.34*h)*(1-.86*(abs(z)/7.25)**3)
    def side(s,z,h):return (s*width(z,h),z,h)
    def pipe(x,z,h,r,c):
        rows=[]
        for dz,radius,color in [(0,r,c),(.95*r,.79*r,c),(r,.52*r,lime),(.37*r,.42*r,iron)]:
            rows.append([vertex(p(x+radius*cos(i*tau/6),z+radius*sin(i*tau/6),h+dz),color) for i in range(6)])
        loft(rows)
    for s in [-1,1]:
        for j in range(-7,7):
            breach=1<=s*(j+.5)<=4
            for k in range(11):
                if breach and 2<=k<=8:continue
                if k>=8 and rng.random()<.17:continue
                h=-.26+k*.266
                tone=rand(.64,1.17)
                color=rust if k in (1,9) else tuple(v*tone for v in oak)
                loft([[vertex(p(s*(width(v,h+d)+a),v,h+d),color,.85+d)
                    for a,d in [(-.06,-.122),(.06,-.122),(.06,.122),(-.06,.122)]]
                    for v in [j+.007,j+.993]])
            if not breach:
                rod(side(s,j+.04,-.25),side(s,j+.04,2.78),.098,iron,6)
                for h in [.58,1.69,2.32]:
                    x=s*(width(j+.04,h)+.093)
                    rod((x,j+.04,h),(x+s*.05,j+.04,h),.045,rust)
            if abs(j)<6 and j not in (-4,3):
                rod(side(s,j,2.57),side(s,j+1,2.57),.082,rust)
                for i in range(rng.randint(2,6)):
                    z=j+rand(.14,.84)
                    pipe(s*width(z,2.55),z,2.585,rand(.04,.118),rng.choice([lime,rust,brass]))
        # Remnants of the side decks leave a continuous central escape slot.
        for j in range(-5,5):
            if j in (-4,3):continue
            for k in range(4):
                x=.94+k*.31
                if x>width(abs(j+.5)+.5,2.5) or rng.random()<.18:continue
                board(s*x,j+.5,2.54,.289,.97,.115,oak)
            rod((s*.81,j,2.43),side(s,j,2.43),.075,rust)
        # Open bulkheads with twin brass-rimmed portholes.
        for j in [-4.9,0,4.9]:
            rod((s*.78,j,.04),(s*.78,j,2.6),.082,iron)
            for k in range(9):
                h=.32+k*.249
                span=width(j,h)-.8
                if j==0 and k in (4,5,6):continue
                board(s*(.8+span/2),j,h,span,.105,.231,oak)
        for k in range(20):
            a=k*tau/20;b=(k+1)*tau/20
            rod((s*1.27+.32*cos(a),0,1.56+.32*sin(a)),
                (s*1.27+.32*cos(b),0,1.56+.32*sin(b)),.054,brass)
        board(s*.89,0,1.56,.21,.095,.76,iron)
        board(s*1.7,0,1.56,.32,.095,.76,iron)
    for j in range(-6,7):
        rod(side(-1,j,.075),side(1,j,.075),.13,oak,4)
    for k in range(-3,4):
        board(k*.304,0,.228,.293,10.4,.078,oak)
    # A leaning mast, snapped yard, stays and helm on the forward bulkhead.
    rod((-1.08,-4.65,.08),(-2.12,-4.83,7.35),.174,oak,10,.087)
    rod((-3.84,-4.77,4.68),(.62,-4.77,5.37),.101,oak)
    for z in [-6,5]:rod((-2.09,-4.83,7.31),(-1.38,z,2.61),.026,iron)
    rod((0,-4.43,.27),(0,-4.43,1.31),.14,iron)
    rod((0,-4.6,1.34),(0,-4.18,1.34),.134,brass,12)
    for j in range(24):
        a=j*tau/24;b=(j+1)*tau/24
        rod((.62*cos(a),-4.27,1.34+.62*sin(a)),(.62*cos(b),-4.27,1.34+.62*sin(b)),.05,oak)
        if j%3==0:
            rod((0,-4.27,1.34),(.8*cos(a),-4.27,1.34+.8*sin(a)),.034,brass)
    for j in range(48):
        z=rand(-4.4,4.4)
        pipe(rng.choice([-1,1])*rand(.86,1.07),z,.252,rand(.044,.122),rng.choice([rust,brass,lime]))
    for i in range(23):
        z=rand(-6,6)
        if 1<abs(z)<4:continue
        rock(rng.choice([-1,1])*rand(2.6,4.6),z,-.33,.49,.54,rand(.44,.84))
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
for name,mat,make in [('caverna','Rocha_Gruta',grotto),('canion','Rocha_Desfiladeiro',lambda:stone(False)),('naufragio','Madeira_Sal',wreck),('kelp-gigante','Alga_Gigante',kelp),('jardim-luminoso','Luz_Abissal',glow)]:
    if "--cave" in sys.argv and name!="caverna":continue
    if "--wreck" in sys.argv and name!="naufragio":continue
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
