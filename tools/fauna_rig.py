"""Rig coordinates are Blender metres. Bones share the same rest axes."""
import bpy
import numpy as np
from mathutils import Vector

def surface(folder, turtle):
    # Periodic height and roughness tile. The two channels share one GPU texture.
    y,x=np.mgrid[0:512,0:512]/512
    rng=np.random.default_rng(53)
    def field(n):
        a=rng.random((n,n))
        i,j=(x*n).astype(int),(y*n).astype(int)
        u,v=x*n-i,y*n-j
        u,v=u*u*(3-2*u),v*v*(3-2*v)
        return ((1-v)*((1-u)*a[j,i]+u*a[j,(i+1)%n])+
                v*((1-u)*a[(j+1)%n,i]+u*a[(j+1)%n,(i+1)%n]))
    grain=field(157)
    pores=field(43)
    if turtle:
        line=np.cos(2*np.pi*(y*32+field(6)*.8))
        h=.28*grain+.46*pores+.13*(line+1)
        rough=.64+.26*pores+.09*grain
    else:
        h=.21*grain+.33*pores+.46*field(19)**3
        rough=.48+.25*pores+.22*h
    data=np.stack([h,rough],axis=2)
    (folder/'surface.bin').write_bytes((255*data).astype('uint8').tobytes())

def bind(obj, joints, weights, coords):
    mesh=obj.data
    uv=mesh.uv_layers.new(name='Anatomy')
    for f in mesh.polygons:
        # Split the longitudinal wrap at the seam, keeping both UV derivatives local.
        row=[coords.get(i,(mesh.vertices[i].co.x*5,mesh.vertices[i].co.y*5)) for i in f.vertices]
        wrap=len(row)==4 and max(u for u,v in row)-min(u for u,v in row)>.75
        for k,(u,v) in zip(f.loop_indices,row):
            uv.data[k].uv=(u+int(wrap and u<.5),v)
    arm=bpy.data.armatures.new('Skeleton')
    rig=bpy.data.objects.new('Rig',arm)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for key,(parent,pos) in joints.items():
        bone=arm.edit_bones.new(key)
        bone.head=pos
        bone.tail=Vector(pos)+Vector((0,.045,0))
        if parent:bone.parent=arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    groups={k:obj.vertex_groups.new(name=k) for k in joints}
    for i in range(len(mesh.vertices)):
        for key,w in weights.get(i,[('root',1)]):
            if w>0:groups[key].add([i],w,'REPLACE')
    obj.parent=rig
    obj.modifiers.new('Skeleton','ARMATURE').object=rig

def atlas(mesh,folder,patches,eyes):
    """Bake photographic pigmentation on loft islands with padded seams."""
    turtle=folder.name=='tartaruga-verde'
    source=folder.parents[1]/'Ambientes/recife-referencia/pbr'
    photo=bpy.data.images.load(str(source/('Green-sea-turtle.jpg' if turtle else 'octopus-noaa.jpg')))
    w,h=photo.size
    pixels=np.empty(w*h*4,dtype=np.float32)
    photo.pixels.foreach_get(pixels)
    pixels=pixels.reshape(h,w,4)
    size=1536
    out=np.ones((size,size,4),dtype=np.float32)
    vertices=np.array([v.co[:] for v in mesh.vertices])
    def sample(u,v):
        return pixels[(np.clip(v,0,1)*(h-1)).astype(int),(np.clip(u,0,1)*(w-1)).astype(int)]
    def pigment(p,part):
        x,z,y=p.transpose(2,0,1)
        if turtle:
            # Sample the photographed face, blade and shell separately. Use
            # green-channel luminance to remove the blue underwater cast.
            if part==1 or (-z).mean()>.51:
                raw=sample(.691-.108*(z+.58)+.04*abs(x),.703+.49*y-.125*(z+.6))
                value=np.clip(raw[:,:,1]*1.25,.13,.88)
            elif 2<=part<=5:
                raw=sample(.36-.078*abs(x)+.047*z,.36-.17*abs(x)+.14*z+.21*y)
                value=np.clip(raw[:,:,1]*1.6,.16,.86)
            else:
                raw=sample(.484-.228*z+.12*x,.526-.155*z-.29*x+.34*y)
                value=np.clip((raw[:,:,1]-.26)*1.6,.12,.88)
            return np.stack([value*1.02,value*.92,value*.68,np.ones_like(value)],axis=2)
        def fold(t):
            return 2*np.abs((t*3.1)%1*2-1)-1
        def skin(a,b):
            return sample(.529+.075*fold(a),.597+.103*fold(b))
        return .5*skin(x,y-z*.48)+.5*skin(z+x*.43,y+x*.34)
    boxes=[]
    for base,nx,ny,width,height in [(0,2,1,768,576),(576,4,2,384,288),
                                    (1152,8,2,192,96),(1344,32,8,48,24)]:
        boxes.extend((i*width,base+j*height,width,height) for j in range(ny) for i in range(nx))
    assert len(patches)<=len(boxes)
    locations={}
    ordered=sorted(patches,key=lambda item:-len(item[0])*len(item[0][0]))
    for part,((rows,closed),(x,y,width,height)) in enumerate(zip(ordered,boxes)):
        a=vertices[np.array(rows)]
        if closed:a=np.concatenate([a,a[:,:1]],axis=1)
        m,n=a.shape[:2]
        border=4 if height>32 else 2
        dx,dy=width-2*border,height-2*border
        v,u=np.mgrid[0:height,0:width]
        u=np.clip((u+.5-border)/dx,0,1)*(n-1)
        v=np.clip((v+.5-border)/dy,0,1)*(m-1)
        i,j=np.minimum(u.astype(int),n-2),np.minimum(v.astype(int),m-2)
        fu,fv=(u-i)[...,None],(v-j)[...,None]
        p=(a[j,i]*(1-fu)+a[j,i+1]*fu)*(1-fv)+(a[j+1,i]*(1-fu)+a[j+1,i+1]*fu)*fv
        out[y:y+height,x:x+width]=pigment(p,part)
        for r,row in enumerate(rows):
            for k,index in enumerate(row):
                locations[index]=(x+border,y+border+dy*r/(m-1),dx,k/(n-1),closed)
    uv=mesh.uv_layers.new(name='Pigment')
    for face in mesh.polygons:
        values=[locations[k] for k in face.vertices]
        seam=len(values)==4 and values[0][-1] and max(v[3] for v in values)>.75
        for loop,(x,y,dx,t,_) in zip(face.loop_indices,values):
            uv.data[loop].uv=((x+dx*(1 if seam and t==0 else t))/size,y/size)
    eye=mesh.uv_layers.new(name='Cornea')
    for loop in mesh.loops:
        u,v=eyes.get(loop.vertex_index,(2,2))
        eye.data[loop.index].uv=(.5+.24*u,.5+.24*v)
    image=bpy.data.images.new('Pigment',width=size,height=size,alpha=False,float_buffer=False)
    image.pixels.foreach_set(out.ravel())
    image.filepath_raw=str(folder/'pigment.jpg')
    image.file_format='JPEG'
    image.save()
    bpy.data.images.remove(image)
    bpy.data.images.remove(photo)
