import {MathUtils,Vector3,Vector4} from 'three';

// Expand openWater into constant, up, up² and solar terms once per view.
// Only the angular terms and local depth vary across the visible surfaces.
export class DiveOptics {
  constructor(){
    this.uniforms={
      fogBase:{value:new Vector3()},fogUp:{value:new Vector3()},
      fogCurve:{value:new Vector3()},fogSun:{value:new Vector3()},
      fogRegion:{value:new Vector4()},fogDepth:{value:new Vector4()},
      diveAxis:{value:new Vector4()}
    };
  }

  update({x,z},depth,u){
    const {fogBase,fogUp,fogCurve,fogSun,fogRegion,fogDepth,diveAxis}=this.uniforms;
    const day=u.daylight?.value??1,rain=u.rain?.value??0,density=u.opticalDensity?.value??1;
    const sun=u.sun?.value,ax=(sun?.x??0)*.735,az=(sun?.z??0)*.735;
    const smooth=(a,b,v)=>MathUtils.smoothstep(v,a,b);
    const zone=(cx,cz,a,b)=>1-smooth(a,b,Math.hypot(x-cx,z-cz));
    diveAxis.value.set(ax,Math.sqrt(Math.max(.01,1-ax*ax-az*az)),az,
      day*(1-rain*.48-(u.cover?.value??0)*.43)*smooth(.01,.32,sun?.y??1));
    const garden=zone(44,-15,8,18),gorge=zone(-144,16,13,29);
    const slope=smooth(16,31,depth)*zone(144,16,16,36);
    const trans=Math.exp(-depth*.071*density)*(.22+.78*day)*(1-.4*rain);
    const sediment=smooth(1,3,density)*.8;
    const h=Math.exp(-depth*.129);
    const scale=trans*(1-slope)*(1-gorge);
    fogRegion.value.set(gorge*(1-slope)*trans,slope*trans,garden,Math.exp(-depth*.095));
    fogDepth.value.set(depth,1-smooth(4,15,depth*density),zone(-36,54,10,23)*Math.exp(-depth*.21),gorge);
    const horizontal=[.003-.001*h,.044+.181*h,.156-.012*h];
    const tint=[.127,.24,.118],curve=[.012,.28,.265],glint=[.08,.39,.34];
    for(let i=0;i<3;i++){
      const k=scale*(i===2?1+.37*(1-smooth(.8,1,density)):1);
      const m=k*(1-sediment),s=k*sediment*tint[i];
      fogBase.value.setComponent(i,horizontal[i]*.32*m+.65*s);
      fogUp.value.setComponent(i,horizontal[i]*1.16*m+s);
      fogCurve.value.setComponent(i,curve[i]*m);
      fogSun.value.setComponent(i,glint[i]*day*m);
    }
    fogBase.value.addScaledVector(base,1).addScaledVector(turquoise,garden*day*(1-rain));
  }
}
const base=new Vector3(.001,.006,.021),turquoise=new Vector3(.002,.101,.061);

export const cameraWater=`
  uniform vec3 fogBase,fogUp,fogCurve,fogSun;
  uniform vec4 fogDepth,fogRegion,diveAxis;
  vec3 cameraWater(vec3 dir,float alignment){
    float up=smoothstep(-.52,1.,dir.y);
    float cube=alignment*alignment*alignment;
    vec3 result=fogBase+up*(fogUp+up*fogCurve)+fogSun*(cube*cube*cube);
    if(fogRegion.x>0.)result+=fogRegion.x*(vec3(.003,.035,.17)+vec3(.006,.39,.68)*pow(up,2.1));
    if(fogRegion.y>0.)result+=fogRegion.y*vec3(.015,.194,.68)*(.11+2.25*pow(up,1.72));
    return result;
  }
`;
