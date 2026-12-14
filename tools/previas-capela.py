import bpy,math
from pathlib import Path
from mathutils import Vector
scene=bpy.context.scene
scene.render.engine='BLENDER_WORKBENCH'
scene.render.resolution_x=660
scene.render.resolution_y=410
scene.render.resolution_percentage=100
scene.display.shading.color_type='MATERIAL'
scene.display.shading.show_cavity=True
scene.display.shading.show_shadows=True
bpy.ops.mesh.primitive_plane_add(size=150)
m=bpy.data.materials.new('Mar')
m.diffuse_color=(.035,.34,.46,1)
bpy.context.object.data.materials.append(m)
bpy.ops.object.camera_add()
cam=bpy.context.object
scene.camera=cam
bpy.data.objects['Porta_Bonfim'].rotation_euler.z=-math.pi/2
bpy.data.objects['Porta_Lavabo'].rotation_euler.z=math.pi/2
for name,loc,target,lens in [('lavabo',(5.926,-4.41,2.62),(5.88,-2.72,1.915),16),('escada',(12.9,-7.1,2.93),(6.72,-4.58,1.12),26),('patamar',(5.3,-8,3.2),(5.86,-3.88,2.01),26),('galeria',(-11,5,4),(-.5,3.15,3),31),('altar',(-.42,1.94,2.75),(.44,-.57,2.51),19),('cais',(-21,20,6.5),(-14.7,11.6,2.03),30),('enseada',(16,-12,9),(3,-4,2.3),28),('costa',(18,-40,19),(0,-12,1),24),('entrada',(-.5,4,2.77),(-.5,2,2.5),20)]:
 cam.location=loc
 cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler()
 cam.data.lens=lens
 scene.render.filepath=str(Path(bpy.data.filepath).parent/'2-Fases de implementação'/('capela-'+name+'.png'))
 bpy.ops.render.render(write_still=True)
