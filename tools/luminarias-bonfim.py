import bpy, bmesh
from pathlib import Path
from mathutils import Matrix, Vector
source=Path(bpy.data.filepath)
phase=source.parent/'3-Fases no Blender'/'igreja-bonfim-antes-das-luminarias.blend'
if not phase.exists():
    import shutil
    shutil.copy2(source,phase)
for name in ('Varanda_A','Varanda_B'):
    for prefix in ('Luz_','Suporte_'):
        obj=bpy.data.objects.get(prefix+name)
        if obj:
            bpy.data.objects.remove(obj,do_unlink=True)
metal=bpy.data.materials['Latão']
glass=bpy.data.materials['Vidro opalino']
def pendant(name,y):
    x=-.59
    for prefix,material,sections in [
        ('Suporte_',metal,[(4.29,.12,.12,.047),(4.07,.018,.018,.40),(3.845,.19,.094,.115)]),
        ('Luz_',glass,[(3.776,.177,.158,.048)])]:
        mesh=bpy.data.meshes.new(prefix+name)
        bm=bmesh.new()
        origin=Vector((x,y,sections[-1][0]))
        for z,bottom,top,height in sections:
            part=bmesh.ops.create_cone(bm,cap_ends=True,cap_tris=False,segments=24,radius1=bottom,radius2=top,depth=height)
            bmesh.ops.translate(bm,verts=part['verts'],vec=Vector((x,y,z))-origin)
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(material)
        obj=bpy.data.objects.new(prefix+name,mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.location=origin
pendant('Varanda_A',4.95)
pendant('Varanda_B',6.52)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(source))
