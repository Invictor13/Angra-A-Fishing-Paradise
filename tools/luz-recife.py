"""Run in Blender on recife-referencia-final.blend after integrar-recife.py.
RG: seabed sky visibility and top elevation. BA: tileable mineral relief and pores.
World centre (44,-15) corresponds to (6,0) in the reef source.
"""
import bpy, math
from pathlib import Path
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

root = Path.cwd()/'modelos/Ambientes/recife-referencia'
meshes = [o for o in bpy.context.scene.objects if o.type=='MESH']
def tree(objects):
    vertices,polys=[],[]
    for o in objects:
        offset=len(vertices)
        vertices.extend(o.matrix_world@v.co for v in o.data.vertices)
        polys.extend(tuple(offset+i for i in face.vertices) for face in o.data.polygons)
    return BVHTree.FromPolygons(vertices,polys)

floor=tree([o for o in meshes if o.name.startswith('Guia')])
reef=tree([o for o in meshes if not o.name.startswith(('Guia','Alga'))])
down=Vector((0,0,-1))
size=384
data=bytearray()
noise.seed_set(521)
def byte(a):
    return max(0,min(255,round(255*a)))
def tile(u,v,f):
    x=u*u*(3-2*u)
    y=v*v*(3-2*v)
    def sample(a,b):
        return noise.noise(Vector((a*f,b*f,3.91)),noise_basis='PERLIN_NEW')
    return ((1-y)*((1-x)*sample(u,v)+x*sample(u-1,v))+
            y*((1-x)*sample(u,v-1)+x*sample(u-1,v-1)))
rays=[]
for i in range(24):
    z=math.sqrt((i+.5)/24)
    radius=math.sqrt(1-z*z)
    rays.append(Vector((math.cos(i*2.4)*radius,math.sin(i*2.4)*radius,z)))
for row in range(size):
    v=(row+.5)/size
    for col in range(size):
        u=(col+.5)/size
        origin=Vector((6+20*(u-.5),20*(.5-v),0))
        p=floor.ray_cast(origin,down)[0]
        hit=reef.ray_cast(origin,down)[0]
        top=max(p.z,hit.z) if hit else p.z
        p.z+=.026
        visibility=1
        for ray in rays:
            d=reef.ray_cast(p,ray,1.28)[3]
            if d is not None:
                visibility-=(1-d/1.28)**2/len(rays)
        relief=.5+.46*tile(u,v,5)+.26*tile(u,v,15)+.16*tile(u,v,43)+.105*tile(u,v,111)
        pores=noise.voronoi(Vector((u*66,v*66,0)))[0]
        data.extend((byte(visibility),byte((top+16)/12),byte(relief),byte((pores[1]-pores[0])*2)))
assert len(data)==size*size*4
(root/'recife-luz.bin').write_bytes(data)
print('Reef atlas',len(data),[(min(data[i::4]),max(data[i::4])) for i in range(4)])
