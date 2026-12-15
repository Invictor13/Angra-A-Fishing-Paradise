import {BufferGeometry,Float32BufferAttribute,InstancedMesh,Object3D,SphereGeometry,ShaderMaterial,AdditiveBlending} from 'three';
import {randomAt,bedHeight,chunkSize} from './seabed-field.js';

// Shared by every colony. Dark fluted cups carry a ring of luminous feeding arms.
export function polypColony(){
  const vertices=[],colors=[],faces=[];
  const {sin,cos,PI}=Math;
  function vertex(x,y,z,color,strength){
    vertices.push(x,y,z);
    colors.push(color[0]*strength,color[1]*strength,color[2]*strength);
  }
  function bridge(a,b){
    faces.push(a,a+1,b,b,a+1,b+1);
  }
  for(let i=0;i<12;i++){
    const rand=k=>randomAt(i,81,k);
    const angle=i*2.4,r=.19*Math.sqrt(i);
    const form=i%3;
    const h=(.27+.51*rand(2))*[.63,1.06,.92][form],lean=.09+.16*rand(3);
    const color=[[.12,.8,.93],[.34,.41,1],[.09,.97,.61]][i%3];
    const width=(.67+.52*rand(4))*[1.23,.86,1][form];
    const center=t=>[cos(angle)*(r+lean*t*t)+.08*t*sin(angle+4*t),
      h*t-.085*(1-t)-(t===0?.59:0),sin(angle)*(r+lean*t*t)];
    const start=vertices.length/3;
    const profile=[[0,.124,.012],[.18,.084,.018],[.44,.049,.034],[.7,.058,.048],
      [.84,.091,.082],[.93,.105,.16],[1,.093,.36],[.94,.043,.19],[.88,0,.07]];
    for(const [j,[t,w,light]] of profile.entries()){
      const [x,y,z]=center(t);
      for(let k=0;k<10;k++){
        const a=k*PI/5+.33*t;
        const radius=w*width*(1+.11*sin(5*a)+.09*sin(3*a+angle));
        vertex(x+cos(a)*radius,y+.013*t*sin(3*a+angle),z+sin(a)*radius,color,light*(k%2?.67:1));
        if(j){
          const a0=start+10*j+k,b=start+10*j+(k+1)%10;
          faces.push(a0-10,a0,b,b,b-10,a0-10);
        }
      }
    }
    const [x,y,z]=center(.96);
    for(let k=0;k<10;k++){
      const a=k*PI/5+.33,length=(.16+.17*rand(10+k))*[.84,1.31,1][form];
      for(let j=0;j<=8;j++){
        const t=j/8,b=a+.54*t*sin(a*3+angle)+.19*sin(t*5)*t;
        const curl=t*(1.2+.67*sin(a*3+angle));
        const radius=width*(.076+length*([.93,.31,.63][form]*sin(curl)+.12*sin(t*5)));
        const w=width*(.021*(1-t*t)+(form===2?.022:.007)*Math.exp(-((j-7)**2)));
        const rise=length*(sin(t*[2.64,1.32,1.94][form])*(.59+.24*cos(2*a))+.23*t);
        const p=vertices.length/3;
        for(const side of [-1,1]){
          vertex(x+radius*cos(b)-side*w*sin(b),y+rise+side*w*sin(t*6+a),
            z+radius*sin(b)+side*w*cos(b),color,[.15,.11,.085,.13,.17,.22,.35,.69,.37][j]);
        }
        if(j)bridge(p-2,p);
      }
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}

// One shared translucent shell, with eight travelling rows of comb plates.
export function combTemplate(uniforms){
  const geometry=new SphereGeometry(1,24,16);
  const material=new ShaderMaterial({
    uniforms:{time:uniforms.time,immersed:uniforms.immersed},
    blending:AdditiveBlending,transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 local;
      varying float phase,dist;
      void main(){
        local=position;
        phase=instanceMatrix[3].x*2.7;
        vec3 p=position;
        p.xz*=.95+.12*p.y+.076*cos(8.*atan(p.z,p.x+.00001));
        vec4 eye=modelViewMatrix*instanceMatrix*vec4(p,1.);
        dist=length(eye.xyz);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform float time,immersed;
      varying vec3 local;
      varying float phase,dist;
      void main(){
        float angle=atan(local.z,local.x+.00001);
        float rib=abs(sin(angle*4.+.28*local.y));
        float row=1.-smoothstep(.06,.24+min(.55,fwidth(rib)),rib);
        float wave=time*2.3+phase+local.y*6.;
        float bars=.6+.4*cos(54.*local.y+wave*2.);
        vec3 tint=mix(vec3(.07,.96,.85),vec3(.83,.23,1.),.5+.5*sin(wave));
        float light=.056+row*bars*(.55+.44*sin(wave))+.32*pow(abs(local.y),8.);
        gl_FragColor=vec4(tint,1.44*light*immersed*smoothstep(.25,.8,dist)*(1.-smoothstep(5.,17.,dist)));
      }`
  });
  return {geometry,material};
}

export function driftingLife(group,site,jelly,comb){
  const pose=new Object3D();
  const swimmers=[];
  group.userData.updateDrift=time=>{
    for(const batch of swimmers)if(batch.visible)batch.userData.drift(time);
  };
  for(const [model,name,count] of [[jelly,'Medusas luminosas',7],[comb,'Ctenóforos',24]]){
    const batch=new InstancedMesh(model.geometry,model.material,count);
    batch.name=name;
    batch.userData.scenery=true;
    batch.renderOrder=model===jelly?4:5;
    const bodies=Array.from({length:count},(_,i)=>{
      const rand=k=>randomAt(i,count,6091+k);
      const u=(i+.5)*17/count-8.5;
      const v=.84*Math.sin(u*.48)+(i%2?1:-1)*(model===jelly?1.18+rand(2)*.91:.7+rand(2)*3.8);
      const h=bedHeight(site.x+u,site.z+v)+(model===jelly?2.12+rand(3)*.95:1.22+rand(3)*2.72);
      const size=model===jelly?.83+rand(4)*.81:.054+rand(4)*.086;
      return {u,v,h,size,phase:rand(1)*6.28};
    });
    batch.userData.drift=time=>{
      for(let i=0;i<count;i++){
        const {u,v,h,size,phase}=bodies[i];
        const a=time*.32+phase,beat=time*2.7+.08*((chunkSize/2+u)*.45+(chunkSize/2+v)*.2);
        pose.position.set(chunkSize/2+u+.54*Math.sin(a),
          h+.26*Math.sin(a*1.37)+(model===jelly?.046*Math.cos(beat):0),
          chunkSize/2+v+.32*Math.cos(a*.85));
        pose.rotation.set(.19*Math.sin(a),phase+.22*Math.cos(a),.25*Math.cos(a));
        pose.scale.set(size,size*(model===jelly?1:1.73),size);
        pose.updateMatrix();
        batch.setMatrixAt(i,pose.matrix);
      }
      batch.instanceMatrix.needsUpdate=true;
    };
    batch.userData.drift(0);
    batch.computeBoundingSphere();
    batch.boundingSphere.radius+=2;
    swimmers.push(batch);
    group.add(batch);
  }
}
