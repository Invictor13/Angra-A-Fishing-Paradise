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
import kelp from '../../modelos/Ambientes/kelp-gigante/saccharina-noaa.jpg';
import octopus from '../../modelos/Peixes/polvo/pigment.jpg';
import sand from '../../modelos/Ambientes/recife-referencia/pbr/sand_01_diff_1k.jpg';
import turtle from '../../modelos/Peixes/tartaruga-verde/pigment.jpg';
import ray from '../../modelos/Ambientes/recife-referencia/pbr/Dasyatis_americana.jpg';
import { TextureLoader, RepeatWrapping, MirroredRepeatWrapping, SRGBColorSpace } from 'three';
import albedo from '../../modelos/Ambientes/recife-referencia/pbr/mossy_rock_diff_1k.jpg';
import normal from '../../modelos/Ambientes/recife-referencia/pbr/mossy_rock_nor_gl_1k.jpg';
import arm from '../../modelos/Ambientes/recife-referencia/pbr/mossy_rock_arm_1k.jpg';
import chromis from '../../modelos/Ambientes/recife-referencia/pbr/blue-chromis.jpg';
import skin from '../../modelos/Ambientes/recife-referencia/pbr/Gfp-sergeant-major.jpg';
import yellowtail from '../../modelos/Ambientes/recife-referencia/pbr/gfp-yellowtail-snapper.jpg';
import needle from '../../modelos/Ambientes/recife-referencia/pbr/needle-noaa.jpg';
import jack from '../../modelos/Ambientes/recife-referencia/pbr/gfp-crevalle-jack.jpg';
import grunt from '../../modelos/Ambientes/recife-referencia/pbr/gfp-french-grunt.jpg';
import snapper from '../../modelos/Ambientes/recife-referencia/pbr/gfp-cubera-snapper.jpg';
import grouper from '../../modelos/Ambientes/recife-referencia/pbr/gfp-grasby-grouper.jpg';
import coral from '../../modelos/Ambientes/recife-referencia/pbr/brain-coral.jpg';

// Only colour images are sRGB. Normal and packed occlusion/roughness are linear.
export async function loadReefMaps(underwater,renderer){
  const loader=new TextureLoader();
  const maps={};
  const portraits={dolphin,shark,whaleShark,star,urchin,siri,crab,goia,puffer,anemone};
  await Promise.all(Object.entries({...portraits,kelp,octopus,sand,turtle,ray,albedo,normal,arm,skin,chromis,yellowtail,jack,grunt,snapper,grouper,needle,coral}).map(async ([key,url])=>{
    const texture=await loader.loadAsync(url);
    if(key==='octopus'||key==='turtle')texture.flipY=false;
    if(key!=='arm' && key!=='normal')texture.colorSpace=SRGBColorSpace;
    if(['sand','albedo','normal','arm','coral'].includes(key))texture.wrapS=texture.wrapT=key==='coral'?MirroredRepeatWrapping:RepeatWrapping;
    texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    maps[key]=texture;
  }));
  underwater.reefMaps=maps;
}
