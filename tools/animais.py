"""Blender, coordinates in metres, forward along -Y (+Z in glTF)."""
import bpy,bmesh,math,random,sys
from math import pi,tau,cos,sin
from mathutils import Vector as V
from pathlib import Path
root=Path.cwd()/'modelos/Peixes'
bpy.context.preferences.filepaths.save_version=0
def rgb(h):
    return tuple((int(h[i:i+2],16)/255)**2.2 for i in (0,2,4))
def point(p,c):
    points.append(p); colors.append(rgb(c));return len(points)-1
def chain(start,end,keys,t):
    a=min(len(keys)-1,max(0,t))
    i=int(a)
    f=a-i
    for k in range(start,end):
        weights[k]=[(keys[i],1-f),(keys[min(i+1,len(keys)-1)],f)]

def loft(rows):
    if detailed:
        patches.append((rows,True))
        length=0
        for i,row in enumerate(rows):
            if i:length+=(V(points[row[0]])-V(points[rows[i-1][0]])).length
            for j,k in enumerate(row):coords[k]=(j/len(row),length*4)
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
        rows.append([point(V((x,y,z))+r*(u*cos(j*tau/n)+v*sin(j*tau/n)),c if j or name in ('polvo','agua-viva','tartaruga-verde') else 'ffdca2') for j in range(n)])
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
def orbit(s,center,angle,w,h,octo=False):
    normal=V((s*sin(angle),-cos(angle),0))
    side=V((s*cos(angle),sin(angle),0))
    up=V((0,0,1))
    skin='a74929' if octo else '86925d'
    rows=[]
    # Inset socket, raised eyelids, limbus, iris and curved cornea.
    for rx,ry,d,c in [(1.55,1.67,-.63,skin),(1.26,1.38,.12,skin),
                      (1.12,1.16,.29,skin),(1,1,.22,'452819'),(.94,.94,.18,'231a14'),
                      (.87,.87,.24,'iris'),(.72,.23 if octo else .69,.36,'iris'),
                      (.69,.18 if octo else .65,.37,'091119'),(.08,.04,.57,'101920')]:
        row=[]
        for j in range(36):
            a=tau*j/36
            x,y=cos(a),sin(a)
            col=c
            if c=='iris':
                col=(['aa6429','9a5526','ba7635','95562a','ac6e36'] if octo else ['654527','573919','795630','694424','543820'])[(j*j+3*j+int(7*sin(a*5)))%5]
            bulge=.24*max(y,0) if rx>1 else 0
            eyes[len(points)]=(rx*x,ry*y) if rx<=1 else (1.5*x,1.5*y)
            row.append(point(V(center)+side*(w*rx*x)+up*(h*ry*y)+normal*(h*(d+bulge)),col))
        rows.append(row)
    loft(rows)

def turtle():
    # Flattened plastron and tapered carapace with a continuous marginal rim.
    rows=[]
    for i in range(29):
        b=(i/28-.5)*3.12
        row=[]
        for j in range(56):
            a=j*tau/56
            y=.49*sin(a)*cos(b)
            x=.369*cos(a)*cos(b)*(1-.45*y)
            z=(.19 if b>0 else .125)*sin(b)-.019
            if b>0:z+=.013*cos(b)*(1-abs(x)/.42)
            row.append(point((x,y,z),'e8d39f' if b<0 else '654d30'))
        rows.append(row)
    loft(rows)
    tube([(.369*cos(a)*(1-.45*.49*sin(a)),.49*sin(a),-.017,.009)
          for a in (tau*i/80 for i in range(81))],'a48650',8)
    joints['neck']=('root',(0,-.39,-.03))
    joints['skull']=('neck',(0,-.51,.016))
    # Continuous neck, cheeks, brow and blunt hooked beak.
    sections=[(.321,-.042,.103,.087),(.403,-.033,.098,.076),(.465,-.011,.077,.069),
              (.504,.011,.079,.072),(.548,.022,.101,.089),(.59,.031,.108,.097),
              (.625,.022,.098,.086),(.655,.013,.088,.072),(.683,.009,.073,.064),
              (.706,-.001,.044,.042),(.715,-.013,.009,.011)]
    rows=[]
    # Interpolate the profile, then sculpt the lips and supraorbital ridges.
    profile=[(*section,lip) for section,lip in
             zip(sections,[-.066,-.051,-.035,-.021,-.013,-.006,-.004,-.006,-.011,-.016,-.022])]
    for step in range(21):
        i=step//2
        y,z,w,h,lip=profile[i]
        if step%2:
            p0,p1,p2,p3=[profile[min(10,max(0,i+k))] for k in (-1,0,1,2)]
            y,z,w,h,lip=[(9*(b+c)-a-d)/16 for a,b,c,d in zip(p0,p1,p2,p3)]
        first=len(points)
        row=[]
        beak=min(1,max(0,(y-.54)/.06))
        for j in range(40):
            side=1 if j<20 else -1
            k=j%20
            a=(k-2)*pi/18
            top=side>0
            if k<3:
                height=lip+side*(k-1)*.0024
            else:
                height=lip+(z+side*h-lip)*sin(a)
            across=math.sqrt(max(0,1-((height-z)/h)**2))
            brow=.006*math.exp(-((y-.626)/.029)**2-((height-.072)/.014)**2)
            groove=beak*(.003 if k==1 else 0)
            if y>.67 and height>lip:
                height+=.004*math.exp(-((height-.026)/.021)**2)*(1-across**2)
            x=side*(1 if k<=11 else -1)*(w*across+brow-groove)
            col='86925d' if (top and k>1) or (not top and k<1) else 'e8d39f'
            if k==1 and y>.56:col='462e1a'
            hook=.006*beak*math.exp(-((height-lip-.006)/.009)**2)*(1-min(1,abs(x)/.06))
            row.append(point((x,-y-hook,height),col))
        chain(first,len(points),['root','neck','skull'],(y-.39)*13)
        rows.append(row)
    loft(rows)
    for s in [-1,1]:
        first=len(points)
        orbit(s,(s*.093,-.629,.047),1.13,.022,.018)
        egg((s*.023,-.695,.045),(.005,.005,.0035),'242216')
        chain(first,len(points),['skull'],0)
        # Rounded leading edge, tapering blade and swept tips.
        for front in (True,False):
            keys=['root']
            for j,x0 in enumerate([.27,.475,.67] if front else [.36]):
                key=('wing' if front else 'hind')+('L' if s<0 else 'R')+str(j)
                joints[key]=(keys[-1],(s*x0,-.29 if front else .19,-.062))
                keys.append(key)
            rows=[]
            for i in range(25):
                first=len(points)
                t=i/24
                x,y,z=(.191+.635*t,-.257-.207*t+.438*t*t,-.047-.068*t**1.6) if front else (.15+.188*t,.256+.267*t,-.052-.05*t)
                w=(.078+.063*sin(pi*t) if front else .078+.013*sin(pi*t))*(1-.994*t**4)
                row=[]
                for j in range(16):
                    a=j*tau/16
                    u=w*cos(a)
                    row.append(point((s*(x if front else x-u),y+u*(1 if front else .46),
                                      z+(.04-.037*t)*sin(a)+u*(.1+.32*t)),'738552'))
                chain(first,len(points),keys,t*3.65 if front else t*2.5)
                rows.append(row)
            loft(rows)

def ray():
    rows=[]
    for i in range(73):
        x=.9999*sin((i/36-1)*pi/2)
        u=abs(x)
        lead=.16-.62*(1-u**1.17)**.74
        trail=.16+.25*(1-u)**.54+.078*sin(pi*u)**2
        row=[]
        for j in range(48):
            a=j*tau/48
            t=.5+.499*cos(a)
            y=lead+(trail-lead)*t
            h=.016*(1-u)+.097*math.exp(-10*x*x)*(1-.51*t)
            z=(h+.001)*sin(a)+.038*x*x-.033*t*u+.022*math.exp(-33*x*x-14*(t-.31)**2)
            row.append(point((.74*x,y,z),'dfcca2' if sin(a)<0 else '55636a'))
        rows.append(row)
    loft(rows)
    for s in [-1,1]:
        egg((s*.082,-.195,.093),(.041,.084,.035),'595038',n=20)
        egg((s*.083,-.227,.117),(.023,.025,.015),'ab9155',n=16)
        egg((s*.085,-.237,.125),(.016,.013,.011),'14171a',n=16)
        egg((s*.089,-.131,.114),(.017,.028,.004),'241f19')
        egg((s*.075,.361,-.009),(.062,.114,.021),'625c49',s*.36)
    tube([(.074*t*t,.227+1.22*t,.055*t*t,.041*(1-t)**2+.002)
          for t in (i/26 for i in range(27))],'413d32',12)
def jellyfish():
    # The four folded oral arms hang inside a fringe of finer tentacles.
    for j in range(4):
        a=tau*j/4
        egg((.067*cos(a),.067*sin(a),.073),(.044,.02,.012),'ce91b4',a,n=20)
        for lobe in (-1,1):
            rows=[]
            for i in range(45):
                t=i/44
                theta=a+1.9*t+.26*sin(t*9+j)
                r=.037+.05*t+.024*sin(7*t+j)
                row=[]
                for k in range(6):
                    u=k/5
                    w=(.018+.029*sin(t*pi))*(1-.78*t**4)*lobe*u
                    curl=u*u*.014*sin(39*t+3*u+j)
                    row.append(point(((r+curl)*cos(theta)-w*sin(theta),
                                      (r+curl)*sin(theta)+w*cos(theta),
                                      .062-t*(.47+.065*cos(4*a+j))+curl*.61),
                                     'ffd7cb' if k==5 else 'cc9ccf'))
                rows.append(row)
            for prev,nxt in zip(rows,rows[1:]):
                for k in range(5):faces.append([prev[k],prev[k+1],nxt[k+1],nxt[k]])
    for j in range(32):
        a=tau*j/32
        length=.18+.46*rng.random()
        path=[]
        for i in range(23):
            t=i/22
            r=.22-.085*t+.026*sin(t*7+2*a)*t
            u=a+.21*t*sin(8*t+a)
            path.append((r*cos(u),r*sin(u),.002-t*length,.0028*(1-.87*t)))
        tube(path,'debcdf',4)
    # Open bell with gently scalloped edge. Draw it after the internal tissue.
    rows=[]
    for i in range(27):
        t=i/26
        r=.228*cos(t*1.557)*(1+.045*sin(2*pi*t))
        row=[]
        for j in range(112):
            a=tau*j/112
            frill=(1-t)**6
            radius=r*(1+.026*cos(16*a)*frill+.013*cos(8*a))
            row.append(point((radius*cos(a),radius*sin(a),.184*sin(t*pi/2)+frill*.011*cos(16*a)),
                             'b6daee' if i else 'e7eaff'))
        rows.append(row)
    for prev,nxt in zip(rows,rows[1:]):
        for j in range(len(prev)):faces.append([prev[j-1],prev[j],nxt[j],nxt[j-1]])
    faces.append(rows[-1])

def octopus():
    joints['mantle']=('root',(0,.025,.131))
    # Tapering mantle, lateral eye turrets and dark horizontal pupils.
    rows=[]
    for i in range(27):
        b=(i/26-.5)*3.1
        r=.134*cos(b)*(1+.26*sin(b))
        row=[]
        for j in range(36):
            a=tau*j/36
            relief=.0026*(sin(a*11+b*7)+.44*sin(a*16-b*9))*cos(b)**2
            weights[len(points)]=[('mantle',.5+.5*sin(b)),('root',.5-.5*sin(b))]
            row.append(point(((r+relief)*cos(a),.075+.113*sin(b)+(r+relief)*1.21*sin(a),
                              .186+.173*sin(b)+.005*cos(6*a)*cos(b)),'9d4930'))
        rows.append(row)
    loft(rows)
    # Broad brachial crown flowing into the narrower head.
    crown=[]
    for i in range(23):
        b=(i/22-.5)*3.1
        z=.126+.128*sin(b)
        skirt=math.exp(-((z-.084)/.044)**2)
        row=[]
        for j in range(44):
            a=tau*j/44
            r=cos(b)*(.135+skirt*(.043+.012*cos(8*(a-.22))))
            row.append(point((r*cos(a),-.058+1.025*r*sin(a),z),'a74929'))
        crown.append(row)
    loft(crown)
    for s in (-1,1):
        egg((s*.101,-.112,.201),(.055,.067,.063),'aa5030',n=20,k=12)
        orbit(s,(s*.133,-.161,.209),.74,.030,.018,True)
        for j in range(5):
            a=.47+j*.52
            x=.102+.043*cos(a)
            z=.201+.053*sin(a)
            tube([(s*x,-.126,z,.014),(s*(x+.004),-.128,z+.013,.009),
                  (s*(x+.007),-.123,z+.017+.009*sin(j*2),.001)],'aa5030',9)
    paths=[]
    for j in range(8):
        a=j*tau/8+.22
        length=.36+.15*rng.random()
        curl=1 if j in (0,2,3,4,5,6) else -1
        keys=['root']+['arm'+str(j)+'_'+str(k) for k in range(4)]
        path=[]
        x,y=.062*cos(a),-.037+.062*sin(a)
        for i in range(37):
            t=i/36
            theta=a+.24*sin(6*t+j)+curl*(2.15+2*rng.random()*.12)*t**5
            x+=length*cos(theta)/37;y+=length*sin(theta)/37
            r=.053*(1-t)**1.13+.003
            z=.006+r+.025*(1-t)**6+(.052+.036*sin(j))*t**5+.009*sin(9*t+j)*t
            path.append((x,y,z,r))
            if i in (6,14,22,30):
                k=(i-6)//8
                joints[keys[k+1]]=(keys[k],(x,y,z))
            first=len(points)
            if 6<=i<=32 and i%2==0:
                for s in (-1,1):
                    u=x-s*.75*r*sin(theta);v=y+s*.75*r*cos(theta)
                    rings=[]
                    for radius,depth,col in [(.32,.45,'a55843'),(.36,.77,'da9875'),
                                              (.24,.84,'ffce9d'),(.15,.69,'59291e')]:
                        rings.append([point((u+radius*r*cos(a),v+radius*r*sin(a),z-depth*r),col)
                                      for a in (k*tau/7 for k in range(7))])
                    loft(rings)
            chain(first,len(points),keys,(i-2)/8)
        first=len(points)
        paths.append(path)
        tube(path,'ad4c2b',12)
        for i in range(37):chain(first+i*12,first+i*12+12,keys,(i-2)/8)
    # Flexible interbrachial web spanning the bases of neighbouring arms.
    for arm,(left,right) in enumerate(zip(paths,paths[1:]+paths[:1])):
        rows=[]
        for i in range(14):
            row=[]
            for k in range(9):
                t=k/8
                p=V(left[i][:3]).lerp(V(right[i][:3]),t)
                p.z+=left[i][3]*(.91-.32*sin(pi*t))
                p.x*=1-.17*sin(pi*t);p.y*=1-.17*sin(pi*t)
                f=min(1,max(0,(i-2)/8))
                weights[len(points)]=[('root',1-f),('arm%d_0'%arm,(1-t)*f),('arm%d_0'%((arm+1)%8),t*f)]
                coords[len(points)]=(t*.35,i*.04)
                row.append(point(p,'ac4927'))
            rows.append(row)
        patches.append((rows,False))
        for prev,nxt in zip(rows,rows[1:]):
            for k in range(8):faces.append([prev[k],prev[k+1],nxt[k+1],nxt[k]])

for name in ['tartaruga-verde','arraia','garoupa','barracuda','peixe-borboleta','agua-viva','polvo']:
    if any(flag in sys.argv for flag in ("--fauna52","--fauna53","--fauna54")) and name not in ("polvo","tartaruga-verde"):continue
    if "--fauna51" in sys.argv and name not in ("polvo","agua-viva","tartaruga-verde"):continue
    if "--meadow" in sys.argv and name not in ("arraia","tartaruga-verde"):continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    folder=root/name
    for sub in ['1-Fonte','2-Fases de implementação','3-Fases no Blender']:(folder/sub).mkdir(exist_ok=True,parents=True)
    detailed=name in ('polvo','tartaruga-verde')
    joints={'root':(None,(0,0,0))}
    coords={};weights={};patches=[];eyes={}
    points=[];colors=[];faces=[];rng=random.Random(12)
    if name=='tartaruga-verde':turtle()
    elif name=='arraia':ray()
    elif name=='polvo':octopus()
    elif name=='agua-viva':jellyfish()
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
    if detailed:
        sys.path.insert(0,str(Path(__file__).parent))
        from fauna_rig import bind,surface,atlas
        bind(obj,joints,weights,coords)
        atlas(mesh,folder,patches,eyes)
        surface(folder,name=='tartaruga-verde')
    bpy.ops.export_scene.gltf(filepath=str(folder/(name+'.glb')),export_format='GLB')
    if detailed:
        sculpt=obj.modifiers.new('HD surface','SUBSURF')
        sculpt.levels=2
        sculpt.render_levels=2
    bpy.ops.wm.save_as_mainfile(filepath=str(folder/(name+'.blend')))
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
