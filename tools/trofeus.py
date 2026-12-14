import bpy,bmesh,math
from math import sin,cos,tau
from pathlib import Path
for i,(name,length,height,body,fin) in enumerate([
 ('DouradoMar',.88,.15,'eccc27','13789d'),
 ('Fantasma',1.05,.158,'a0eedd','c18aff')],7):
    root=Path.cwd()/'modelos/Peixes'/name
    for sub in ['1-Fonte','2-Fases de implementação','3-Fases no Blender']:
        (root/sub).mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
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
            if i==7:
                c='126c8e' if z>.47 else '5ad69e' if z>.15 else 'ffc82d'
                if sin(t*96)*cos(19*z)>.75:c='11679c'
                z*=1+.17*t
            else:
                c='35447b' if z>.32 else '94dfdc' if z>-.34 else 'd3f1ff'
                if abs(z-.04)<.14:c='702f91'
                if cos(t*57+z*2)>.75:c='e6c8ff'
                z*=.89+.13*sin(math.pi*t)
            point(.42*r*sin(u),-.31+t*.79,z,c,(.93-.43*z)*(.95+.075*cos(92*t+sin(z*24))))
        if j:ring((j-1)*14,14)
    faces.extend([tuple(range(14)),tuple(range(616,630))])
    def fan(x,y,z,outline):
        k=point(x,y,z,fin,.68)
        for a,(xx,yy,zz) in enumerate(outline):
            p=point(xx,yy,zz,dark if i==3 else fin,.82 if a%2 else 1.16)
            if a:faces.append((k,p-1,p))
    fan(0,-.24,0,[(0,-.31,.20),(0,-.48,.76),(0,-.51,.51),(0,-.50 if i==3 else -.345,0),(0,-.51,-.51),(0,-.48,-.76),(0,-.31,-.20)])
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
    obj=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(obj);obj.location.z=0
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    nodes=mat.node_tree.nodes;bs=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    vc=nodes.new('ShaderNodeVertexColor');vc.layer_name='Color'
    mat.node_tree.links.new(vc.outputs[0],bs.inputs[0]);m.materials.append(mat)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(root/(name+'.blend')))
    bpy.ops.export_scene.gltf(filepath=str(root/(name+'.glb')),export_format='GLB')
    scene=bpy.context.scene
    scene.render.engine='CYCLES';scene.cycles.samples=3
    scene.render.resolution_x=600;scene.render.resolution_y=300;scene.render.resolution_percentage=100
    scene.world=bpy.data.worlds.new('Studio');scene.world.color=(.14,.34,.5)
    import mathutils
    bpy.ops.object.camera_add(location=(4,0,0))
    scene.camera=bpy.context.object
    scene.camera.rotation_euler=mathutils.Vector((-1,0,0)).to_track_quat('-Z','Y').to_euler()
    scene.camera.data.type='ORTHO';scene.camera.data.ortho_scale=length*1.2
    bpy.ops.object.light_add(type='AREA',location=(2,0,2))
    lamp=bpy.context.object;lamp.data.energy=110;lamp.data.shape='DISK';lamp.data.size=3
    lamp.rotation_euler=mathutils.Vector((-1,0,-1)).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=str(next(root.glob('2-*'))/'01-modelagem.png')
    bpy.ops.render.render(write_still=True)

