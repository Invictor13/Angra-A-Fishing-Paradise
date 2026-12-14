"""Build reusable colonies and simplified silhouettes from recife-referencia-final.blend."""
import bpy, math, random
from pathlib import Path
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

root = Path.cwd() / 'modelos/Ambientes/recife-referencia'
scene = bpy.context.scene
bpy.context.preferences.filepaths.save_version = 0
rng = random.Random(48031)

# Keep the vertex groups emitted by refinar-recife.py together. In particular,
# a colony consists of many disconnected branchlets, not one connected mesh.
def samples(prefix, count, root_count):
    mesh = next(obj.data for obj in scene.objects if obj.name.startswith(prefix))
    assert len(mesh.vertices) % count == 0, prefix
    groups = [[] for _ in range(len(mesh.vertices)//count)]
    for poly in mesh.polygons:
        groups[poly.vertices[0]//count].append(tuple(i%count for i in poly.vertices))
    result = []
    for i, faces in enumerate(groups):
        start = i*count
        points = [mesh.vertices[k].co.copy() for k in range(start,start+count)]
        colors = [V(mesh.color_attributes['Cor'].data[k].color[:3]) for k in range(start,start+count)]
        anchor = sum(points[:root_count],V())/root_count
        result.append(([p-anchor for p in points],colors,faces))
    return result

slabs = samples('Colisao_Recife',14*8,14)
plates = samples('Coral | leques',18+4*26*8,9)
branches = samples('Coral | colônias',40*6*4,6)
lobes = samples('Coral | almofadas',10*5,10)
for ob in list(scene.objects):
    bpy.data.objects.remove(ob,do_unlink=True)
bpy.context.view_layer.update()
bpy.ops.outliner.orphans_purge(do_recursive=True)

def material(name):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    vc=nodes.new('ShaderNodeVertexColor')
    vc.layer_name='Cor'
    bs=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    mat.node_tree.links.new(vc.outputs[0],bs.inputs[0])
    return mat

coral_mat=material('Coral_Jardim')
rock_mat=material('Rocha_Falha')
def assemble(name, stones, colonies):
    verts, faces, colors=[],[],[]
    def place(sample,origin,size,angle,tone=(1,1,1)):
        points,pigments,polys=sample
        start=len(verts)
        c,s=math.cos(angle),math.sin(angle)
        for p,pigment in zip(points,pigments):
            x,y,z=(v*k for v,k in zip(p,size))
            verts.append(origin+V((c*x-s*y,s*x+c*y,z)))
            colors.append(V(tuple(a*b for a,b in zip(pigment,tone))))
        faces.extend(tuple(start+j for j in f) for f in polys)

    for i,x,y,rx,ry,h,angle in stones:
        sample=slabs[-61+i]  # the five basalt shelves in the reference
        pts=sample[0]
        sx,sy,sz=[max(abs(p[k]) for p in pts) for k in range(3)]
        place(sample,V((x,y,-.33*h)),(rx/sx,ry/sy,1.33*h/sz),angle)
    base=BVHTree.FromPolygons(verts,faces)
    def surface(x,y):
        point=base.ray_cast(V((x,y,4)),V((0,0,-1)))[0]
        assert point is not None, (name,x,y)
        return point-V((0,0,.035))

    for kind,index,x,y,r in colonies:
        if kind=='buds':
            for j in range(6):
                a=2.4*j
                d=.29*r*math.sqrt(j)
                p=surface(x+d*math.cos(a),y+d*math.sin(a))
                sample=lobes[6*index+j]
                scale=r*.41/max(q.xy.length for q in sample[0])
                place(sample,p,(scale,scale,scale),a)
        else:
            sample=(plates if kind=='fan' else branches)[index]
            scale=r/max(q.xy.length for q in sample[0])
            place(sample,surface(x,y),(scale,scale,scale),rng.random()*math.tau)
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    for poly in mesh.polygons: poly.use_smooth=True
    mesh.materials.append(coral_mat if colonies else rock_mat)
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    # Local hemispherical occlusion travels with each rotated instance.
    tree=BVHTree.FromPolygons(verts,faces)
    paint=mesh.color_attributes.new(name='Cor',type='FLOAT_COLOR',domain='POINT')
    for vertex,col,out in zip(mesh.vertices,colors,paint.data):
        n=vertex.normal
        u=n.orthogonal().normalized()
        v=n.cross(u)
        start=vertex.co+n*.004
        shade=0
        for j in range(12):
            t=(j+.5)/12
            a=j*2.39996
            direction=(u*math.cos(a)+v*math.sin(a))*math.sqrt(t)+n*math.sqrt(1-t)
            hit=tree.ray_cast(start,direction,.57)[3]
            if hit is not None: shade+=1-hit/.57
        out.color=(*(col*(1-.69*shade/12)),1)
    return obj

items=[
    assemble('Coral_Atol',[(1,0,0,1.14,.9,.51,.3),(3,.56,-.28,.67,.63,.36,.7)],[
        ('fan',0,-.31,.04,.65),('buds',1,.57,-.27,.39),('twig',2,.34,.29,.42)]),
    assemble('Coral_Crista',[(4,0,0,1.02,.82,.82,.2),(0,-.53,-.27,.73,.46,.43,-.4)],[
        ('twig',9,.15,.04,.68),('twig',5,-.51,-.22,.42),('buds',3,.47,-.27,.3)]),
    assemble('Coral_Terraço',[(2,0,0,1.36,.81,.64,-.4),(3,-.56,.27,.74,.77,.88,-.1)],[
        ('fan',3,-.56,.25,.62),('fan',5,.46,-.17,.52),('buds',0,-.21,-.31,.32)]),
    assemble('Rocha_Dobra',[(0,-.12,.08,1.14,.86,1.18,.35),(4,.66,.24,.81,.65,.72,1),(2,.1,-.56,1.15,.48,.46,.05)],[]),
    assemble('Rocha_Camada',[(3,0,0,1.42,.87,.46,-.1),(1,-.63,.4,.93,.63,.29,.64)],[])
]
for i,obj in enumerate(items):
    obj.location=((i-2)*3.05,0,0)
    low=obj.copy()
    low.data=obj.data.copy()
    low.name=obj.name+'_LOD'
    scene.collection.objects.link(low)
    low.location.y=3.4
    bpy.context.view_layer.objects.active=low
    mod=low.modifiers.new('Silhueta','DECIMATE')
    mod.ratio=.14 if i<3 else .41
    bpy.ops.object.modifier_apply(modifier=mod.name)
    for o in [obj,low]:
        print(o.name,len(o.data.vertices),'vertices',sum(len(p.vertices)-2 for p in o.data.polygons),'triangles')
bpy.ops.wm.save_as_mainfile(filepath=str(root/'colonias.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'colonias.glb'),export_format='GLB',export_cameras=False)
