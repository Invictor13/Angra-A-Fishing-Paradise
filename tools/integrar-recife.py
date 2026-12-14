"""Run node tools/recife-grid.mjs, then run in Blender on recife-antes-da-integracao.blend."""
from pathlib import Path
import bpy, math, json
from mathutils import Vector
from mathutils.bvhtree import BVHTree
root=Path.cwd()/'modelos/Ambientes/recife-referencia'
bpy.context.preferences.filepaths.save_version=0
grid=json.loads(Path('recife-grid.json').read_text())
def bed(x,y):
    u,v=x+21,20-y
    i,j=math.floor(u),math.floor(v)
    s,t=u-i,v-j
    return (grid[j][i]*(1-max(s,t))+grid[j+1][i+1]*min(s,t)
            +abs(s-t)*(grid[j][i+1] if s>=t else grid[j+1][i]))
scene=bpy.context.scene
sand=next(o for o in scene.objects if o.name.startswith('Solo_Recife'))
old=BVHTree.FromPolygons([sand.matrix_world@v.co for v in sand.data.vertices],[tuple(f.vertices) for f in sand.data.polygons])
# Ignore the artificial skirt at the outermost two metres. Keep the original
# relief of the ledges, roots and branches relative to the old interior.
def displacement(x,y):
    loc=old.ray_cast(Vector((x,max(-6.55,min(6.55,y)),3)),Vector((0,0,-1)))[0]
    return bed(x,y)-loc.z
bpy.data.objects.remove(sand,do_unlink=True)
bpy.ops.object.select_all(action='DESELECT')
for o in list(scene.objects):
    if o.type!='MESH':continue
    inv=o.matrix_world.inverted()
    offsets=[]
    for v in o.data.vertices:
        p=o.matrix_world@v.co
        p.z+=displacement(p.x,p.y)-.035
        if o.name.startswith('Colisao_Recife'):
            # Compress the former cliff into irregular low ledges, preserving roots.
            height=p.z-bed(p.x,p.y)
            if height>.35:
                gain=.29+.12*math.sin(p.y*1.22+p.x*.3)+.055*math.cos(p.y*2.1)
                p.z=bed(p.x,p.y)+.35+(height-.35)*gain
        offsets.append(p.z-bed(p.x,p.y))
        v.co=inv@p
    o.data.update()
    o.select_set(True)
    print(o.name,'height above bed:',round(min(offsets),3),round(max(offsets),3))
bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(filepath=str(root/'recife-referencia.glb'),export_format='GLB',use_selection=True,export_cameras=False)
# Separate modelling guide, never shipped as a second floor.
points=[(i-21,20-j,h) for j,row in enumerate(grid) for i,h in enumerate(row)]
faces=[]
for j in range(40):
    for i in range(52):
        a=j*53+i;faces.extend([(a,a+54,a+1),(a,a+53,a+54)])
mesh=bpy.data.meshes.new('Leito de apoio')
mesh.from_pydata(points,[],faces);mesh.update()
for f in mesh.polygons:f.use_smooth=True
guide=bpy.data.objects.new('Guia do fundo procedural | somente Blender',mesh)
scene.collection.objects.link(guide)
mat=bpy.data.materials.new('Sedimento');mat.diffuse_color=(.24,.21,.143,1)
mesh.materials.append(mat)
guide.hide_select=True
bpy.ops.wm.save_as_mainfile(filepath=str(root/'recife-referencia-final.blend'))
# Side view from the island, in neutral studio illumination.
scene.render.engine='CYCLES';scene.cycles.samples=2;scene.cycles.use_denoising=True
scene.render.resolution_x=960;scene.render.resolution_y=540;scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Agua');scene.world.color=(.12,.25,.35)
bpy.ops.object.light_add(type='SUN',location=(0,0,10))
sun=bpy.context.object;sun.data.energy=3.5;sun.rotation_euler=(.6,-.53,.1)
bpy.ops.object.camera_add(location=(-12,-14,-1.7))
cam=bpy.context.object;scene.camera=cam
cam.rotation_euler=(Vector((5,0,-9.5))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=39
scene.render.filepath=str(next(root.glob('2-*'))/'recife-integrado-lateral.png')
bpy.ops.render.render(write_still=True)

