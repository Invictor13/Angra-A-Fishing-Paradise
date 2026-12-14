import bpy,bmesh,math
from math import sin,cos,tau
from pathlib import Path
root=Path.cwd()/'modelos/Peixes/fauna-marinha'
bpy.ops.wm.read_factory_settings(use_empty=True)
# Longitudinal axis -Y (glTF +Z). One vertex-painted primitive per species.
for i,(name,length,height,body,fin) in enumerate([
 ('Prata',.42,.075,'9cb6c0','394c68'),('Dourada',.32,.077,'f8ae24','fa6121'),
 ('Azul',.37,.098,'2262dc','ffd82f'),('Cobre',.27,.066,'ff6012','ff7217'),
 ('Listrada',.34,.103,'ffce27','285eb9'),('Costal',.56,.117,'a46349','633051'),
 ('Agulha',.51,.046,'41bba9','f4d452')]):
    verts=[];faces=[];colors=[]
    def point(x,y,z,col,light=1):
        verts.append((x*height,-y*length,z*height))
        colors.append(tuple(min(1,(int(col[j:j+2],16)/255)**2.2*light) for j in (0,2,4))+(1,))
        return len(verts)-1
    def ring(k,n):
        for a in range(n):
            b=(a+1)%n
            faces.append((k+a,k+b,k+n+b,k+n+a))
    dark='10182b'
    for j in range(45):
        t=j/44
        r=(sin(math.pi*t)**.65*(.59+.64*t)+.18*(1-t)+.045)
        for a in range(14):
            u=a*tau/14
            z=r*cos(u)
            c=body
            if i==3:
                d=min(abs(t-b+.04*z) for b in (.12,.47,.715))
                c='fffef2' if d<.055 else dark if d<.091 else body
            if i in (0,4,5) and .13<t<.78 and cos(t*32+z*z*1.6)>.48:c=['657584','2444ad','573931'][(0,4,5).index(i)]
            if i==2 and abs(z-.22)<.22 and t<.71:c=dark
            if i==6 and sin(z*13+t*3)>.43:c='f8df59'
            if t<.06:c=fin
            if i==0 and t>.67:c='c5b79e'
            if i==5 and sin(t*78)*cos(z*20)>.45:c='ecb55d'
            if i==6 and sin(z*11+t*2)>.16:c='ffe585'
            if i==1 and z<-.25:c='ffdca0'
            if i in (0,5,6):r0=1-.36*t**4
            else:r0=1
            z*=r0
            point(.42*r*sin(u),-.31+t*.79,z,c,(.93-.43*z)*(.95+.075*cos(92*t+sin(z*24))))
        if j:ring((j-1)*14,14)
    faces.extend([tuple(range(14)),tuple(range(616,630))])
    def fan(x,y,z,outline):
        k=point(x,y,z,fin,.68)
        for a,(xx,yy,zz) in enumerate(outline):
            p=point(xx,yy,zz,dark if i==3 else fin,.82 if a%2 else 1.16)
            if a:faces.append((k,p-1,p))
    fan(0,-.24,0,[(0,-.31,.20),(0,-.48,.76),(0,-.51,.51),(0,-.50 if i==3 else -.42,0),(0,-.51,-.51),(0,-.48,-.76),(0,-.31,-.20)])
    for side in (-1,1):
        fan(0,.05,.48*side,[(0,-.26,.31*side),(0,-.19,.85*side),(0,-.09,1.04*side),(0,.03,1.12*side),(0,.14,(1.32 if side==1 else 1.02)*side),(0,.25,.62*side)])
        fan(.39*side,.205,-.06,[(.31*side,.19,.12),(.6*side,-.02,.04),(.68*side,-.075,-.14),(.59*side,-.02,-.36),(.37*side,.17,-.21)])
        # Mouth cleft and gill cover hug the cheeks on both sides.
        for path in [[(.48,-.045,.049),(.459,-.09,.17),(.424,-.14,.25),(.397,-.11,.3)],
                     [(.263,.35,.35),(.246,.07,.398),(.253,-.22,.38),(.288,-.49,.29)]]:
            for j,(yy,zz,xx) in enumerate(path):
                k=point(side*xx,yy,zz,dark)
                point(side*xx,yy+.006,zz+.026,dark)
                if j:faces.append((k-2,k-1,k+1,k))
        for rad,x,col in [(.162,.329,'241a10'),(.118,.345,'f9ba4c'),(.085,.36,'020718'),(.026,.37,'ffffff')]:
            k=point(side*x,.331,.21,col)
            for a in range(12):
                u=a*tau/12
                point(side*x,.331+(rad*cos(u)+(.03 if rad<.04 else 0))*height/length,.21+rad*sin(u)+(.04 if rad<.04 else 0),col)
                faces.append((k,k+1+a,k+1+(a+1)%12))
    name='Fauna_'+name
    m=bpy.data.meshes.new(name);m.from_pydata(verts,[],faces);m.update()
    attr=m.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
    for a,c in zip(attr.data,colors):a.color=c
    bm=bmesh.new();bm.from_mesh(m);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(m);bm.free()
    for poly in m.polygons:poly.use_smooth=True
    obj=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(obj);obj.location.z=i*.38
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    nodes=mat.node_tree.nodes;bs=nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.37
    vc=nodes.new('ShaderNodeVertexColor');vc.layer_name='Color'
    mat.node_tree.links.new(vc.outputs[0],bs.inputs['Base Color']);m.materials.append(mat)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'fauna-marinha.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'fauna-marinha.glb'),export_format='GLB')
# Reference plate rendered from the exported source scene.
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=4
scene.cycles.use_denoising=True
scene.render.resolution_x=760;scene.render.resolution_y=590;scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Studio');scene.world.color=(.28,.38,.5)
scene.view_settings.view_transform='Standard'
import mathutils
for j,o in enumerate(list(scene.objects)):
    o.location=(0,(j%3-1)*.64,(1-j//3)*.44)
    if j==6:o.location.y=0
    o.scale*=.49/[.42,.32,.37,.27,.34,.56,.51][j]
bpy.ops.object.camera_add(location=(4,0,0))
scene.camera=bpy.context.object
scene.camera.rotation_euler=mathutils.Vector((-1,0,0)).to_track_quat('-Z','Y').to_euler()
scene.camera.data.type='ORTHO';scene.camera.data.ortho_scale=1.98
bpy.ops.object.light_add(type='AREA',location=(2,0,2))
lamp=bpy.context.object;lamp.data.energy=110;lamp.data.shape='DISK';lamp.data.size=3
lamp.rotation_euler=mathutils.Vector((-1,0,-1)).to_track_quat('-Z','Y').to_euler()
scene.render.filepath=str(next(root.glob('2-*'))/'fauna.png')
bpy.ops.render.render(write_still=True)
