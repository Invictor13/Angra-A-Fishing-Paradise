import {Scene,PerspectiveCamera,HemisphereLight,DirectionalLight,Mesh,WebGLRenderer,Vector3} from 'three';

// A single on-demand viewer. Share geometry, never mutate the gameplay fish.
export class Specimen {
  constructor(canvas,models){
    this.canvas=canvas;
    this.models=models;
    this.scene=new Scene();
    this.camera=new PerspectiveCamera(34,2,.01,30);
    const key=new DirectionalLight(0xfff7dc,2.4);
    key.position.set(2,4,4);
    this.scene.add(key,new HemisphereLight(0xe3ffff,0x9bc0da,1.75));
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);this.x=e.clientX;this.y=e.clientY;};
    canvas.onpointermove=e=>{
      if(!canvas.hasPointerCapture(e.pointerId))return;
      this.rotate((e.clientX-this.x)*.013,(e.clientY-this.y)*.013);
      this.x=e.clientX;this.y=e.clientY;
    };
    canvas.onkeydown=e=>{
      const i=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(e.key);
      if(i>=0){e.preventDefault();this.rotate([-.2,.2,0,0][i],[0,0,-.2,.2][i]);}
    };
  }
  rotate(dx,dy){
    this.az+=dx;
    this.el=Math.max(-1.4,Math.min(1.4,this.el+dy));
    const r=1.95*Math.cos(this.el);
    this.camera.position.set(r*Math.cos(this.az),1.95*Math.sin(this.el),r*Math.sin(this.az));
    this.camera.lookAt(0,0,0);
    this.renderer.render(this.scene,this.camera);
  }
  show(id){
    if(!this.renderer){
      this.renderer=new WebGLRenderer({canvas:this.canvas,alpha:true,antialias:true});
      this.renderer.setSize(800,400,false);
    }
    if(this.mesh){
      this.scene.remove(this.mesh);
      this.mesh.material.dispose();
    }
    const source=this.models.get(id);
    const g=source.geometry;
    g.computeBoundingBox();
    const scale=1.55/g.boundingBox.getSize(new Vector3()).length();
    this.mesh=new Mesh(g,source.material.clone());
    this.mesh.scale.setScalar(scale);
    g.boundingBox.getCenter(this.mesh.position).multiplyScalar(-scale);
    this.scene.add(this.mesh);
    this.az=.18;this.el=.12;
    this.rotate(0,0);
  }
}
