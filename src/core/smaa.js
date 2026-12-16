import { Color, FramebufferTexture, LinearFilter, UnsignedByteType } from 'three';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

// Read the final display colours, preserving the scene's tone mapping,
// transparent fins and existing waterline compositing.
export function createSmaa(renderer){
  const pass=new SMAAPass(),clear=new Color();
  pass.renderToScreen=true;
  // Edges and blend weights are bounded to [0,1].
  pass._edgesRT.texture.type=pass._weightsRT.texture.type=UnsignedByteType;
  const input={texture:null};
  return ()=>{
    const {width,height}=renderer.domElement;
    if(!width || !height)return;
    if(input.texture?.image.width!==width || input.texture.image.height!==height){
      input.texture?.dispose();
      input.texture=new FramebufferTexture(width,height);
      input.texture.minFilter=input.texture.magFilter=LinearFilter;
      pass.setSize(width,height);
    }
    renderer.copyFramebufferToTexture(input.texture);
    const alpha=renderer.getClearAlpha(),reset=renderer.info.autoReset;
    renderer.getClearColor(clear);
    try{
      renderer.info.autoReset=false;
      renderer.setClearColor(0,0);
      pass.render(renderer,null,input);
    }finally{
      renderer.info.autoReset=reset;
      renderer.setClearColor(clear,alpha);
    }
  };
}
