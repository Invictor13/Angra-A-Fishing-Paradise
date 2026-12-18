import dolphin from '../../modelos/Encontros/dolphin.jpg';
import shark from '../../modelos/Encontros/shark.jpg';
import whaleShark from '../../modelos/Encontros/whaleShark.jpg';
import star from '../../modelos/Encontros/star.jpg';
import urchin from '../../modelos/Encontros/urchin.jpg';
import siri from '../../modelos/Encontros/siri.jpg';
import crab from '../../modelos/Encontros/crab.jpg';
import goia from '../../modelos/Encontros/goia.jpg';
import puffer from '../../modelos/Encontros/puffer.jpg';
import anemone from '../../modelos/Encontros/anemone.jpg';
import kelp from '../../modelos/Ambientes/kelp-gigante/saccharina-noaa.webp';
import octopus from '../../modelos/Peixes/polvo/pigment.webp';
import sand from '../../modelos/Ambientes/recife-referencia/pbr/sand_01_diff_1k.webp';
import sandNormal from '../../modelos/Ambientes/recife-referencia/pbr/sand_01_nor_gl_1k.webp';
import turtle from '../../modelos/Peixes/tartaruga-verde/pigment.webp';
import ray from '../../modelos/Ambientes/recife-referencia/pbr/Dasyatis_americana.webp';
import { TextureLoader, RepeatWrapping, MirroredRepeatWrapping, SRGBColorSpace } from 'three';
import albedo from '../../modelos/Ambientes/recife-referencia/pbr/mossy_rock_diff_1k.webp';
import normal from '../../modelos/Ambientes/recife-referencia/pbr/mossy_rock_nor_gl_1k.webp';
import arm from '../../modelos/Ambientes/recife-referencia/pbr/mossy_rock_arm_1k.webp';
import chromis from '../../modelos/Ambientes/recife-referencia/pbr/blue-chromis.webp';
import skin from '../../modelos/Ambientes/recife-referencia/pbr/Gfp-sergeant-major.webp';
import yellowtail from '../../modelos/Ambientes/recife-referencia/pbr/gfp-yellowtail-snapper.webp';
import needle from '../../modelos/Ambientes/recife-referencia/pbr/needle-noaa.webp';
import jack from '../../modelos/Ambientes/recife-referencia/pbr/gfp-crevalle-jack.webp';
import grunt from '../../modelos/Ambientes/recife-referencia/pbr/gfp-french-grunt.webp';
import snapper from '../../modelos/Ambientes/recife-referencia/pbr/gfp-cubera-snapper.webp';
import grouper from '../../modelos/Ambientes/recife-referencia/pbr/gfp-grasby-grouper.webp';
import coral from '../../modelos/Ambientes/recife-referencia/pbr/brain-coral.webp';

// Only colour images are sRGB. Normal and packed occlusion/roughness are linear.
export async function loadReefMaps(underwater,renderer){
  const loader=new TextureLoader();
  const maps={};
  const portraits={dolphin,shark,whaleShark,star,urchin,siri,crab,goia,puffer,anemone};
  const queue=Object.entries({...portraits,kelp,octopus,sand,sandNormal,turtle,ray,albedo,normal,arm,skin,chromis,yellowtail,jack,grunt,snapper,grouper,needle,coral});
  const limit=renderer.userData?.textureLimit??renderer.capabilities.maxTextureSize;
  async function loadMap([key,url]){
    const texture=await loader.loadAsync(url);
    const {width,height}=texture.image;
    const scale=limit/Math.max(width,height);
    if(scale<1){
      const resizeWidth=Math.round(width*scale),resizeHeight=Math.round(height*scale);
      // ImageBitmap uploads ignore UNPACK_FLIP_Y. Match the original GLTF UVs.
      const imageOrientation=key==='octopus'||key==='turtle'?'from-image':'flipY';
      let bitmap;
      if(typeof createImageBitmap==='function'){
        try{
          bitmap=await createImageBitmap(texture.image,{resizeWidth,resizeHeight,
            imageOrientation,resizeQuality:'high',premultiplyAlpha:'none'});
        }catch{/* Older browsers may not support resizing during decode. */}
      }
      if(bitmap)texture.image=bitmap;
      else{
        const canvas=document.createElement('canvas');
        canvas.width=resizeWidth;
        canvas.height=resizeHeight;
        const ctx=canvas.getContext('2d');
        ctx.imageSmoothingQuality='high';
        ctx.drawImage(texture.image,0,0,resizeWidth,resizeHeight);
        texture.image=canvas;
      }
    }
    if(key==='octopus'||key==='turtle')texture.flipY=false;
    if(key!=='arm' && key!=='normal' && key!=='sandNormal')texture.colorSpace=SRGBColorSpace;
    if(['sand','sandNormal','albedo','normal','arm','coral'].includes(key))texture.wrapS=texture.wrapT=key==='coral'?MirroredRepeatWrapping:RepeatWrapping;
    texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    maps[key]=texture;
  }
  async function next(){
    while(queue.length)await loadMap(queue.shift());
  }
  await Promise.all([next(),next(),next()]);
  underwater.reefMaps=maps;
}
