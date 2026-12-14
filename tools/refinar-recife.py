"""Blender 5.3, run on 3-Fases no Blender/recife-fase-luz.blend from repository root."""
import bpy, bmesh, random, math
from mathutils import Vector as V, noise
from mathutils.bvhtree import BVHTree
from math import sin,cos,tau,pi
from pathlib import Path

root=Path.cwd()/'modelos/Ambientes/recife-referencia'
progress=next(root.glob('2-*'))
scene=bpy.context.scene
bpy.context.preferences.filepaths.save_version=0
rng=random.Random(3026)
rand=rng.uniform
noise.seed_set(250)
def by_name(prefix):
    return next(o for o in scene.objects if o.name.startswith(prefix))
def surface(o):
    return BVHTree.FromPolygons([o.matrix_world@v.co for v in o.data.vertices],[tuple(p.vertices) for p in o.data.polygons])
guide=by_name('Guia')
floor=surface(guide)
def level(x,y):
    return floor.ray_cast(V((x,y,0)),V((0,0,-1)))[0].z
def groups(o):
    bm=bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    remaining=set(range(len(bm.verts)))
    while remaining:
        first=min(remaining)
        remaining.remove(first)
        todo=[first]
        coords=[]
        while todo:
            v=bm.verts[todo.pop()]
            coords.append(o.matrix_world@v.co)
            for edge in v.link_edges:
                other=edge.other_vert(v).index
                if other in remaining:
                    remaining.remove(other)
                    todo.append(other)
        lo=V(tuple(min(v[k] for v in coords) for k in range(3)))
        hi=V(tuple(max(v[k] for v in coords) for k in range(3)))
        yield (lo+hi)*.5,(hi-lo)*.5
    bm.free()
def mix(a,b,t):
    return tuple(x+(y-x)*t for x,y in zip(a,b))
def tint(c,v):
    return tuple(min(1,max(.003,x*v)) for x in c)
class Batch:
    def __init__(self):
        self.v=[]; self.f=[]; self.c=[]
    def ring(self,points,prev=None):
        r=[]
        for co,color in points:
            r.append(len(self.v))
            self.v.append(tuple(co));self.c.append((*color,1))
        if prev:
            for j in range(len(r)):
                self.f.append((prev[j-1],prev[j],r[j],r[j-1]))
        else:
            self.f.append(tuple(reversed(r)))
        return r
    def commit(self,name,mat,rough):
        m=bpy.data.meshes.new(name)
        m.from_pydata(self.v,[],self.f);m.update()
        attr=m.color_attributes.new(name='Cor',type='FLOAT_COLOR',domain='POINT')
        for dst,c in zip(attr.data,self.c):dst.color=c
        for p in m.polygons:p.use_smooth=True
        obj=bpy.data.objects.new(name,m);scene.collection.objects.link(obj)
        material=bpy.data.materials.new(mat);material.use_nodes=True
        nodes=material.node_tree.nodes
        vc=nodes.new('ShaderNodeVertexColor');vc.layer_name='Cor'
        bs=next(node for node in nodes if node.type=='BSDF_PRINCIPLED');next(i for i in bs.inputs if i.identifier=='Roughness').default_value=rough
        material.node_tree.links.new(vc.outputs[0],bs.inputs[0])
        m.materials.append(material)
        print(name,len(self.v),'verts',sum(len(p)-2 for p in self.f),'triangles')
        return obj

def studio(tag):
    # Same lens, camera and light for both comparisons. Only the study meshes are shown.
    old=scene.world;scene.world=bpy.data.worlds.new('Estúdio')
    scene.world.color=(.165,.32,.42)
    scene.render.engine='CYCLES';scene.cycles.samples=3;scene.cycles.use_denoising=True
    scene.render.resolution_x=1088;scene.render.resolution_y=612;scene.render.resolution_percentage=100
    bpy.ops.object.light_add(type='SUN', location=(4,0,4))
    lamp=bpy.context.object;lamp.data.energy=4.1;lamp.data.angle=.16
    lamp.rotation_euler=(.48,-.42,.3)
    bpy.ops.object.camera_add(location=(-.5,-2.5,-7.5))
    cam=bpy.context.object;scene.camera=cam
    cam.rotation_euler=(V((6,.5,-10.15))-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=16.2
    scene.render.filepath=str(progress/('forma-'+tag+'.png'))
    bpy.ops.render.render(write_still=True)
    for o in (lamp,cam):bpy.data.objects.remove(o,do_unlink=True)
    scene.world=old

if not (progress/'forma-01-antes.png').exists():studio('01-antes')
rocks=Batch(); plates=Batch(); lobes=Batch(); stems=Batch()
def rock(x,y,rx,ry,top,extra=False):
    z=level(x,y)
    h=max(.16,top-z)
    angle=rand(0,tau); lean=rand(-.24,.24); phase=rand(0,tau)
    base=rng.choice([(.29,.183,.095),(.36,.26,.16),(.205,.16,.117),(.31,.255,.204)])
    prev=None
    sections=[(-.38,.7),(-.08,1),(.29,1.02),(.47,.86),(.54,.94),(.84,.81),(.95,.65),(1,.29)]
    for t,r in sections:
        row=[]
        for j in range(14):
            a=tau*j/14
            strata=1+.11*sin(a*3+phase)+.067*sin(5*a-.61*t)+.044*cos(a*7+2*t)
            p=V((x+rx*(r*strata*cos(a)+lean*t),y+ry*r*strata*sin(a),z+t*h))
            p.z+=min(rx,ry)*(.14*r*sin(a+angle)+.06*cos(3*a+t+phase))
            grit=noise.noise(p*3.1)
            p.z+=grit*.092
            if not extra:
                p.x+=.071*rx*noise.noise(p*4.8)
                p.y+=.088*ry*noise.noise(p*4.4)
            p.z+=min(.14,h*.21)*sin(3*p.x+1.4*p.y)*r
            if t<0:p.z=min(p.z,level(p.x,p.y)-.09)
            col=mix(base,(.116,.178,.056),.58*max(0,noise.noise(p*1.67)+.37))
            row.append((p,tint(col,(.40+.78*max(t,0))*(1+.52*grit))))
        prev=rocks.ring(row,prev)
    rocks.f.append(tuple(prev))
for c,r in groups(by_name('Colisao_Recife')):
    rock(c.x,c.y,r.x,r.y,c.z+r.z)
# Low basalt shelves on both flanks. Keep the swim line clear.
for x,y,r,h in [(2,.32,.88,.69),(3.4,-3.2,.82,.82),(5,2.3,1.1,.96),(7,-2.1,1.26,1.24),(8.8,3.1,1.02,.9)]:
    rock(x,y,r,r*.81,level(x,y)+h)
for i in range(56):
    x=rand(-3,14);y=rand(-7,7);r=rand(.07,.24)
    rock(x,y,r,r*rand(.64,1.1),level(x,y)+r*rand(.45,1.1))
stone=rocks.commit('Colisao_Recife | lajes erodidas','Rocha estratificada',.65)
bpy.context.view_layer.update()
cliff=surface(stone)
def anchor(x,y):
    hit=cliff.ray_cast(V((x,y,0)),V((0,0,-1)))[0]
    return V((x,y,max(level(x,y),hit.z if hit else -50)-.035))

def plate(p,r,base,phase):
    prev=None
    # Asymmetric, folded plates with a rolled pale growth margin.
    for radial,high,brightness in [(.14,-.19,.33),(.53,-.025,.43),(.985,.18,.73),(1,.219,1.2),(.915,.211,1.06),(.66,.104,.93),(.3,.034,.75),(.09,.01,.6)]:
        row=[]
        for k in range(26):
            a=tau*k/26
            frill=.105*sin(5*a+phase)+.046*cos(9*a+phase*.7)+.18*sin(2*a+phase)
            d=r*radial*(1+frill*.67+.11*cos(a+phase))
            z=r*(high+radial*(frill+.145*cos(a+phase)))
            color=mix(base,(1,.79,.45),.52 if brightness>1.1 else 0)
            row.append((p+V((d*cos(a),d*sin(a),z)),tint(color,brightness*(.93+.135*sin(9*a)+.068*cos(5*a+phase+radial)))))
        prev=plates.ring(row,prev)
    plates.f.append(tuple(prev))
def bouquet(x,y,r):
    r*=.80
    p=anchor(x,y)
    c=rng.choice([(.68,.30,.048),(.38,.48,.072),(.67,.13,.081),(.69,.41,.12)])
    phase=rand(0,tau)
    # A central stalk joins the four plate tiers.
    prev=None
    for h in (0,.64):
        prev=plates.ring([(p+V((.23*cos(tau*j/9),.23*sin(tau*j/9),h))*r,tint(c,.52)) for j in range(9)],prev)
    plates.f.append(tuple(prev))
    for k in range(4):
        a=phase+k*2.4
        plate(p+V((.24*cos(a),.24*sin(a),.19*k))*r,r*(1-.105*k),c,a)
for c,r in list(groups(by_name('Coral em placas')))[::3]:
    bouquet(c.x,c.y,max(.37,r.x*1.18))
for x,y in [(2,.38),(4.85,2.28),(6.82,-2.18),(8.6,3.1),(3.3,-3.1)]:
    bouquet(x,y,rand(.62,.87))
plates.commit('Coral | leques sobrepostos','Coral_Montipora',.56)

def polyp(p,r,height,c):
    phase=rand(0,tau);prev=None
    for radial,t in [(.58,-.32),(1,.26),(.96,.61),(.71,.9),(.36,1)]:
        row=[]
        for j in range(10):
            a=tau*j/10
            ripple=.082*sin(a*4+phase)+.07*sin(a*3+5*t)
            d=r*radial*(1+ripple)
            q=p+V((cos(a)*d,sin(a)*d,height*(t+.49*ripple)))
            row.append((q,tint(c,(.46+.67*t)*(1+ripple))))
        prev=lobes.ring(row,prev)
    lobes.f.append(tuple(prev))
for c,r in list(groups(by_name('Coral maciço')))[::3]:
    palette=rng.choice([(.45,.28,.106),(.12,.42,.34),(.37,.18,.32),(.34,.43,.112)])
    for j in range(6):
        a=2.4*j;d=.15*math.sqrt(j)
        p=anchor(c.x+cos(a)*d,c.y+sin(a)*d)
        polyp(p,rand(.13,.245),rand(.18,.39)+.14*(1-j/6),palette)
lobes.commit('Coral | almofadas e lóbulos','Coral_Lobado',.61)

def twig(p,d,r,c,terminal):
    q=d.normalized();a=q.orthogonal().normalized();b=q.cross(a)
    prev=None
    bend=(a*rand(-.19,.19)+b*rand(-.15,.15))*d.length
    for t,width in [(0,1.13),(.54,.92),(.91,.63),(1,.32)]:
        pos=p+d*t+bend*sin(pi*t)
        color=mix(c,(1,.865,.55),.78*t**4 if terminal else .13*t)
        row=[]
        for j in range(6):
            v=tau*j/6
            row.append((pos+(cos(v)*a+sin(v)*b)*r*width,tint(color,.66+.45*t)))
        prev=stems.ring(row,prev)
    stems.f.append(tuple(prev))
    return bend
def acropora(x,y,size):
    p=anchor(x,y)
    c=rng.choice([(.69,.125,.04),(.199,.108,.52),(.075,.47,.42),(.89,.43,.094)])
    for j in range(8):
        a=j*2.4
        d=V((.40*cos(a),.40*sin(a),rand(.24,.49)))*size
        curve=twig(p,d,.061*size,c,False)
        for k in range(3):
            phi=a+rand(-1.4,1.4)
            t=.42+.24*k
            root=p+d*t+curve*sin(pi*t)
            arm=V((.138*cos(phi),.138*sin(phi),rand(.16,.38)))*size
            bend=twig(root,arm,.034*size,c,True)
            if k==1:twig(root+arm*.41+bend*sin(pi*.41),V((-.11*sin(phi),.11*cos(phi),.175))*size,.022*size,c,True)
for j in range(32):
    x=rand(-3,12);y=rand(-6.3,6.3)
    acropora(x,y,rand(.48,1.02))
for x,y,s in [(1.76,-.39,.94),(3.85,-2.83,1.18),(4.3,1.73,1.4),(6.67,.94,1.58),(5.5,-1.87,1.42),(8.6,-.35,1.16)]:
    acropora(x,y,s)
stems.commit('Coral | colônias arborescentes','Coral_Acropora',.53)
for name in ['Colisao_Recife | paredão e lajes','Coral ramificado','Coral em placas','Coral maciço']:
    bpy.data.objects.remove(bpy.data.objects[name],do_unlink=True)
bpy.ops.object.select_all(action='DESELECT')
for o in scene.objects:
    if o.type=='MESH' and o!=guide:o.select_set(True)
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(root/'recife-referencia-final.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'recife-referencia.glb'),export_format='GLB',use_selection=True,export_cameras=False)
studio('02-depois')
