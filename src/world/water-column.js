// The sky, sea and meniscus share the same screen-space crossing.
export const waterline = `
  float filmDistance(vec2 screen,float level,float t){
    return screen.y-mix(-.09,1.09,level)-.025*sin(screen.x*9.+t*4.)-.009*sin(screen.x*29.-t*6.);
  }
  float wetPixel(vec3 clip,float level,float t){
    if(level<=0. || level>=1.)return level;
    vec2 screen=.5+.5*clip.xy/max(.0001,clip.z);
    return 1.-smoothstep(-.052,.052,filmDistance(screen,level,t));
  }
`;

// Bake only the phase differences. The moving centres and the footprint
// filter stay analytic, including at grazing angles and close to the camera.
// Opposite neighbours share the same midpoint and opposite displacement.
const causticCells=Array.from({length:4},(_,k)=>{
  const x=k%3-1,y=Math.floor(k/3)-1;
  const a=13.17*x+5.72*y,b=4.38*x+9.91*y;
  const pair=(f)=>'vec2('+[a,b].map(v=>(.36*f(v)).toFixed(10)).join(',')+')';
  return `{
    vec2 mid=base+s*${pair(Math.cos)};
    vec2 offset=vec2(${x}.0,${y}.0)+c*${pair(Math.sin)};
    vec2 a=mid+offset,b=mid-offset;
    float ra=dot(a,a),rb=dot(b,b);
    float nearest=min(ra,rb);
    second=min(second,min(max(first,nearest),max(ra,rb)));
    first=min(first,nearest);
  }`;
}).join('\n');

// Shared optical model. All paths use linear light before tone mapping.
// At the streaming boundary, solid surfaces fade into exactly the dome colour.
export const waterColumn = `
  uniform float opticalDensity;
  vec3 shaftAxis(vec3 sunDir) {
    vec2 flatSun = sunDir.xz * .735;
    return vec3(flatSun.x,sqrt(max(.01,1.-dot(flatSun,flatSun))),flatSun.y);
  }
  float gorgeWater(){
    return 1.-smoothstep(13.,29.,length(cameraPosition.xz-vec2(-144.,16.)));
  }
  vec3 openWater(vec3 dir, float depth, vec3 axis, float day, float storm) {
    float up = smoothstep(-.52,1.,dir.y);
    float transmission = exp(-depth*.071*opticalDensity);
    float zenith = pow(max(0.,dot(dir,axis)),9.);
    vec3 horizontal = mix(vec3(.003,.044,.156),vec3(.002,.225,.144),exp(-depth*.129));
    vec3 blue = mix(horizontal*.32, horizontal*1.48,up);
    blue += vec3(.012,.28,.265)*up*up + vec3(.08,.39,.34)*zenith*day;
    blue=mix(blue,vec3(.127,.24,.118)*(.65+up),smoothstep(1.,3.,opticalDensity)*.8);
    blue.b*=1.+.37*(1.-smoothstep(.8,1.,opticalDensity));
    #ifndef BONFIM_REEF
    blue=mix(blue,vec3(.003,.035,.17)+vec3(.006,.39,.68)*pow(up,2.1),gorgeWater());
    float slope=smoothstep(16.,31.,depth)*(1.-smoothstep(16.,36.,length(cameraPosition.xz-vec2(144.,16.))));
    blue=mix(blue,vec3(.015,.194,.68)*(.11+2.25*pow(up,1.72)),slope);
    #endif
    float reefWater=1.-smoothstep(8.,18.,length(cameraPosition.xz-vec2(44.,-15.)));
    return vec3(.001,.006,.021) + reefWater*day*(1.-storm)*vec3(.002,.101,.061) + blue*transmission*(.22+.78*day)*(1.-.4*storm);
  }
  // Project a moving caustic field along the underwater solar direction.
  float lightNet(vec2 q,float t,float footprint) {
    vec2 flow=vec2(dot(q,vec2(.86,.51)),dot(q,vec2(-.51,.86)));
    vec2 swell=sin(flow*vec2(1.42,.93)+t*vec2(-.61,.42)+.68*sin(flow.yx*1.1));
    vec2 w=flow*vec2(1.09,.89)+.31*swell.yx
      +.114*sin(flow.yx*3.4+swell*1.9+t*.57)+.028*cos(flow*8.2-t*.84);
    vec2 cell=floor(w), f=fract(w);
    // The nine neighbours differ only by a constant phase offset.
    vec2 phase=vec2(dot(cell,vec2(13.17,5.72)),dot(cell,vec2(4.38,9.91)))+t*vec2(.83,-.67);
    vec2 s=sin(phase),c=cos(phase);
    vec2 base=.5-f,center=base+.36*s;
    float first=dot(center,center),second=5.;
    ${causticCells}
    float edge=sqrt(second)-sqrt(first);
    // Bright junctions taper into broken, softly focused arcs.
    float energy=smoothstep(-1.2,1.22,swell.x+.68*swell.y+.74*sin(4.2*flow.y+2.3*swell.x-t*.8));
    float line=mix(23.,46.,energy);
    // Broaden subpixel highlights without adding energy at the horizon.
    float filterScale=inversesqrt(1.+pow(.49*footprint*line,2.));
    float core=(.24+2.66*energy*energy)*filterScale*exp(-edge*line*filterScale);
    return core+(.09+.38*energy)*exp(-edge*8.);
  }
  float sunBands(vec3 dir, vec3 axis, vec3 origin, float t) {
    // Rays radiate from the refracted solar disc. Vary angular width rather
    // than phase along the ray, so the shafts never curl into horizontal bands.
    if(dot(dir,axis)<=-.06)return 0.;
    vec2 crossRay = dir.xz - axis.xz*(dir.y/axis.y);
    vec2 az = crossRay/max(.015,length(crossRay));
    float drift=dot(origin.xz,vec2(.032,.021))+t*.13;
    float a=dot(az,vec2(17.,8.))+drift;
    float b=dot(az,vec2(-11.,32.))-drift*.72;
    float shafts=.5+.21*sin(a)+.16*sin(b)+.13*cos(2.3*a+.73*b);
    return shafts*shafts*(.85+.32*sin(a*3.2+b+sin(t*.46)))*smoothstep(-.06,.68,dot(dir,axis));
  }
  // Integrate a warped light field between the eye and the first visible surface.
  vec3 shallowRays(vec3 dir,vec3 axis,float depth,float travel,float t,float energy,float bands) {
    if(energy<=0.)return vec3(0.);
    float forwardLight=pow(max(0.,dot(dir,axis)),3.);
    #ifdef CAMERA_WATER
    float amount=energy*fogDepth.y*forwardLight*smoothstep(-.14,.26,dir.y);
    #else
    float amount=energy*(1.-smoothstep(4.,15.,depth*opticalDensity))*forwardLight*smoothstep(-.14,.26,dir.y);
    #endif
    #ifdef BONFIM_REEF
    const float meadow=0.,gorge=0.;
    #else
    float meadow=1.-smoothstep(10.,23.,length(cameraPosition.xz-vec2(-36.,54.)));
    #ifdef CAMERA_WATER
    amount+=fogDepth.z*energy*smoothstep(-.38,.55,dir.y)*(.21+.44*forwardLight);
    #else
    amount+=meadow*energy*exp(-depth*.21)*smoothstep(-.38,.55,dir.y)*(.21+.44*forwardLight);
    #endif
    float gorge=gorgeWater()*energy*exp(-depth*.069);
    amount+=gorge*smoothstep(-.46,.55,dir.y)*(.24+.76*smoothstep(-.3,.65,-dir.x));
    amount*=1.-gorgeWater()*(.29+.64*smoothstep(-.48,.35,dir.x));
    #endif
    if(amount<.001)return vec3(0.);
    vec2 origin=cameraPosition.xz+axis.xz*(depth/axis.y);
    vec2 drift=dir.xz-axis.xz*(dir.y/axis.y);
    float lengthRay=min(14.,travel);
    vec2 phase0=vec2(dot(origin,vec2(1.6,2.8))+t*.62,origin.x*2.5-t*.3);
    vec2 phaseSpan=lengthRay*vec2(dot(drift,vec2(1.6,2.8)),drift.x*2.5);
    float sum=0.;
    for(int i=0;i<6;i++){
      float s=(float(i)+.5)/6.;
      vec2 samplePhase=phase0+s*phaseSpan;
      float focus=sin(samplePhase.x+.83*sin(samplePhase.y));
      sum+=smoothstep(.32,1.,focus)*(1.-.65*s);
    }
    float beams=bands<0.?sunBands(dir,axis,cameraPosition,t):bands;
    float ribbons=pow(max(0.,sin(3.7*dir.x+1.6*dir.y+7.*beams+.08*t)),4.);
    if(gorge>.001){
      float slit=(dir.x+.41*dir.y)/max(.49,.93+dir.y*.37);
      float wave=slit*23.+1.43*sin(slit*7.+t*.19)+.17*sin(t*.57);
      float streak=pow(.5+.5*cos(wave),5.)+.32*pow(.5+.5*cos(2.37*wave+.72),8.);
      float opening=1.-smoothstep(.09,.72,abs(slit+.18));
      beams+=gorge*opening*(.2+1.67*streak);
    }
    beams+=meadow*(.38+.94*ribbons)*beams;
    return vec3(.71,1.,.65)*amount*(1.-exp(-lengthRay*.38))*(.08+.063*sum+beams*.58);
  }
`;

export const submergedLight = `
  float subDepth = max(0.,seaLevel-waterWorld.y);
  if (waterImmersion>.001 && subDepth>.0) {
    vec3 pathToScene=waterWorld-cameraPosition;
    float travel=max(.001,length(pathToScene));
    vec3 dir=pathToScene/travel;
    float eyeDepth=fogDepth.x;
    vec3 axis=diveAxis.xyz;
    float sunDot=max(0.,dot(dir,axis));
    vec3 haze=cameraWater(dir,sunDot);
    float gardenLight=fogRegion.z;
    float dayBeam=diveAxis.w;
    #ifdef BONFIM_REEF
    const float twilight=0.;
    #else
    float twilight=smoothstep(16.,32.,subDepth)*(1.-smoothstep(16.,36.,length(waterWorld.xz-vec2(144.,16.))));
    twilight=max(twilight,smoothstep(145.,200.,length(waterWorld.xz))*smoothstep(22.,36.,subDepth));
    #endif
    dayBeam*=1.-.94*twilight;
    float localDay=exp(-subDepth*.092)*(.13+.87*waterDay)*(1.-.34*waterCover);
    float face=max(0.,dot(normal,mat3(viewMatrix)*axis));
    float skyFill=.45+.55*max(.0,dot(normal,viewMatrix[1].xyz));
    vec2 projection=waterWorld.xz+subDepth*axis.xz/axis.y;
    float footprint=length(fwidth(projection));
    // Derivatives above must run even where the material vanishes in haze.
    float layer=smoothstep(3.,31.,.5*(eyeDepth+subDepth));
    float visibility=min(31.,mix(24.,31.,layer)/opticalDensity);
    float distanceFade=smoothstep(visibility*mix(.3333,.613,layer),visibility,travel*(1.+1.25*waterRain));
    float rayBands=dayBeam>0.?sunBands(dir,axis,cameraPosition,waterTime):0.;
    vec3 subColor=haze;
    if(distanceFade<1.){
    float caustic=0.;
    if(dayBeam>.001 && travel<31.)caustic=lightNet(projection,waterTime,footprint)*dayBeam*exp(-subDepth*.105*opticalDensity);
    vec3 albedo=diffuseColor.rgb;
    // Local bounce and a broad neutrally coloured dive light, especially at night.
    float facing=-dot(dir,vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z));
    float cone=smoothstep(.57,.985,facing);
    float beam=smoothstep(.893,.985,facing);
    beam=mix(beam,.62*cone*cone+.22*beam,twilight);
    float lamp=(.033+.043*cone+3.4*diveLamp*beam)*exp(-travel*.143)*(.68+.66*(1.-localDay));
    vec3 bounced=albedo*(vec3(.62,.94,1.04)*localDay*skyFill+vec3(1.,.97,.9)*lamp);
    vec3 lit=outgoingLight*(.032+.64*localDay) + bounced;
    lit*=mix(vec3(.57,.81,1.16),vec3(1.),max(localDay,cone*exp(-travel*.22)));
    lit += (albedo+.055)*vec3(3.12,2.56,1.32)*caustic*(.24+.76*face);
    #ifdef DIVE_FOLIAGE
      lit += albedo*(.036+.29*localDay)*(.63+.37*abs(dot(normal,normalize(vViewPosition))));
    #endif
    #ifdef LEAF_TRANSMISSION
      float thin=smoothstep(.05,.92,growthUV.y)*(.52+.48*abs(growthUV.x));
      float through=max(0.,-dot(normal,mat3(viewMatrix)*axis));
      float rim=pow(max(0.,dot(dir,axis)),2.);
      lit+=sqrt(max(albedo,vec3(0.)))*vec3(.76,.91,.19)*thin*dayBeam*(.09+.71*through+.42*rim);
    #endif
    #ifdef DIVE_LUMEN
      float pulse=.78+.22*sin(waterTime*1.64+dot(waterWorld,vec3(.52,.28,.89)));
      lit+=albedo*pulse*(.9+2.5*(1.-localDay))*smoothstep(.22,.59,albedo.b+albedo.g);
    #endif
    #ifdef DIVE_SPONGE
      lit += albedo * smoothstep(.43,.85,albedo.g)*vec3(.08,.81,1.1)*(.84+.16*sin(waterTime*1.2+waterWorld.x));
    #endif
    #ifdef DIVE_FISH
      #ifdef SCHOOL
        if(fishUV.x>1.5){
          float backlight=max(0.,dot(dir,axis));
          lit+=vec3(.13,.19,.17)*localDay*(.26+backlight)*(1.-diffuseColor.a);
        }
        float sheen=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
        lit+=albedo*(.03+.24*localDay)+vec3(.09,.14,.16)*sheen*dayBeam;
      #else
        lit += albedo*(.045+.59*localDay);
      #endif
    #endif
    /* REEF_LIGHT */
    lit+=albedo*vec3(.045,.11,.23)*twilight*waterDay;
    #ifdef BONFIM_REEF
    const float channel=0.,recess=0.;
    #else
    float channel=fogDepth.w;
    float recess=smoothstep(4.,6.5,waterWorld.x+144.)*(1.-smoothstep(1.,3.,abs(waterWorld.z-19.3)))
      *(1.-smoothstep(1.1,2.55,abs(subDepth-9.2)));
    lit*=1.-channel*(.96*recess+.72*smoothstep(12.,24.,subDepth)*(1.-recess))*(1.-diveLamp*beam);
    lit+=channel*albedo*dayBeam*vec3(.51,.54,.56)*smoothstep(1.8,3.6,waterWorld.x+144.)*(1.-recess)*exp(-subDepth*.094);
    #endif
    float alignment=sunDot;
    float glow=alignment*alignment*alignment;
    float shafts=1.55*rayBands*dayBeam*fogRegion.w;
    vec3 scattered=haze+vec3(.15,.22,.24)*beam*diveLamp*exp(-travel*.14)+vec3(.071,.23,.24)*shafts*(.24+glow);
    // Integrate colour loss along the sightline. Downward views cross
    // darker layers while the surface remains a luminous reference above.

    float below=smoothstep(.02,.92,-dir.y);
    vec3 extinction=mix(vec3(.138,.061,.068),vec3(.167,.078,.045),layer);
    vec3 attenuation=extinction*max(.0,travel*opticalDensity-1.7)*(1.+waterRain*.28);
    float fade=1.-smoothstep(18.,31.,travel);
    scattered*=1.-below*fade*(.23+.31*layer);
    scattered+=vec3(.045,.21,.26)*shafts*fade*smoothstep(.0,.86,dir.y);
    lit*=mix(vec3(1.),vec3(.72,.91,1.04),layer*(1.-cone*exp(-travel*.22)));
    #ifdef BONFIM_REEF
    const float deckLight=0.,caveBeam=0.;
    #else
    float deckLight=0.;
    // The broken side decks cast shade except at the hatch and missing bays.
    if(abs(wreckSite.w)>.001){
      vec3 q=waterWorld-wreckSite.xyz;
      vec2 hull=abs(wreckSite.w>0.?q.xz:q.zx);
      float cover=(1.-smoothstep(1.42,2.24,hull.x))*(1.-smoothstep(4.8,6.2,hull.y))
        *(1.-smoothstep(2.36,2.66,q.y))*abs(wreckSite.w);
      float opening=1.-smoothstep(.54,.94,hull.x);
      opening=max(opening,1.-smoothstep(.29,.58,abs(hull.y-3.5)));
      lit*=1.-cover*(.72-.47*opening)*(1.-beam*diveLamp);
      scattered*=1.-.56*cover;
      vec3 eyeLocal=cameraPosition-wreckSite.xyz;
      if(abs(eyeLocal.y-1.45)<3. && dot(eyeLocal.xz,eyeLocal.xz)<58.){
        float span=min(travel,5.);
        for(int i=0;i<4;i++){
          vec3 r=eyeLocal+dir*(span*(float(i)+.5)*.25);
          vec2 deck=abs(wreckSite.w>0.?r.xz:r.zx);
          float gap=abs(deck.y+.18*(2.54-r.y)-3.5);
          float slot=1.-smoothstep(.15,.58,gap);
          slot+=.72*(1.-smoothstep(.07,.36,abs(deck.x+.23*(2.54-r.y)-.49)));
          deckLight+=slot*(1.-smoothstep(1.45,2.1,deck.x))*(1.-smoothstep(4.6,5.15,deck.y))
            *smoothstep(.04,.9,r.y)*(1.-smoothstep(2.53,2.84,r.y));
        }
        deckLight*=span*.25*dayBeam*abs(wreckSite.w)*exp(-.22*span);
      }
    }
    float caveBeam=0.;
    // Local roof occlusion. Keep the torch and luminous polyps visible.
    if(abs(caveRoof.w)>.001){
      vec3 rel=waterWorld-caveRoof.xyz;
      vec2 footprint=abs(caveRoof.w>0.?rel.xz:rel.zx);
      vec2 mask=1.-smoothstep(vec2(2.9,4.65),vec2(4.65,7.45),footprint);
      float shelter=mask.x*mask.y*abs(caveRoof.w)*(1.-smoothstep(4.8,6.35,rel.y));
      // Project the roof opening and integrate a soft shaft only along the
      // visible part of the ray, stopping at the first opaque surface.
      vec3 eye=cameraPosition-caveRoof.xyz;
      vec2 lean=vec2(.13,-.08)+.025*sin(waterTime*.65+vec2(0.,2.));
      vec2 source=eye.xz+lean*(5.45-eye.y);
      vec2 ray=dir.xz-lean*dir.y;
      float len2=max(.001,dot(ray,ray));
      float center=-dot(source,ray)/len2;
      float offset=length(source+ray*center);
      float halfSpan=sqrt(max(0.,1.12-offset*offset)/len2);
      float enter=max(0.,center-halfSpan);
      float leave=min(travel,center+halfSpan);
      float path=clamp(leave-enter,0.,3.);
      float nearest=.5*(enter+leave);
      float height=eye.y+nearest*dir.y;
      float fadeBeam=smoothstep(-.16,.62,height)*(1.-smoothstep(5.36,6.62,height));
      float flecks=.88+.12*sin(offset*12.+waterTime*.63+height*.77);
      caveBeam=dayBeam*abs(caveRoof.w)*fadeBeam*(1.-smoothstep(.12,1.08,offset))
        *path*exp(-max(0.,nearest)*.14)*flecks*smoothstep(.0,2.3,max(0.,leave));
      float sunPatch=1.-smoothstep(.53,1.37,length(source+ray*travel));
      #ifndef DIVE_LUMEN
        lit=mix(lit,lit*(.27+.75*sunPatch*dayBeam)+albedo*beam*diveLamp*1.79*exp(-travel*.16),shelter);
        lit+=albedo*vec3(.56,1.35,1.12)*sunPatch*dayBeam*shelter;
      #endif
      scattered*=1.-.77*shelter;
    }
    #endif
    attenuation+=gardenLight*vec3(.059,.044,.05)*max(0.,travel-3.);
    // Shallow suspended matter near the grass bed. Keep the foreground clear.
    #ifndef BONFIM_REEF
    float shelfMist=(1.-smoothstep(10.,23.,length(cameraPosition.xz-vec2(-36.,54.))))
      *smoothstep(1.8,9.,travel)*(1.-smoothstep(5.,12.,eyeDepth));
    float forwardScatter=glow*alignment;
    attenuation+=vec3(.08,.038,.029)*shelfMist*min(travel,18.);
    scattered+=vec3(.064,.154,.125)*shelfMist*dayBeam*(.38+.94*forwardScatter);
    #endif
    attenuation+=twilight*vec3(.19,.102,.063)*max(0.,travel-2.3);
    scattered+=twilight*vec3(.001,.018,.059)*smoothstep(2.,13.,travel)*(1.-smoothstep(13.,24.,travel))*waterDay;
    attenuation+=channel*vec3(.106,.055,.039)*max(0.,travel-3.);
    vec3 trans=exp(-attenuation);
    scattered*=1.-channel*.71*below;
    scattered+=channel*vec3(.0,.068,.094)*dayBeam*smoothstep(2.,13.,travel)*(1.-below);
    scattered*=1.-channel*.78*recess*(1.-smoothstep(4.,11.,travel));
    subColor=lit*trans+scattered*(1.-trans)+vec3(.015,.045,.042)*deckLight+vec3(.024,.092,.087)*caveBeam;
    #ifndef BONFIM_REEF
    if(glowSite.w>0.){
      vec3 rel=waterWorld-glowSite.xyz;
      float band=abs(rel.z-.84*sin(rel.x*.48));
      float pulse=.65+.35*sin(waterTime*1.64+dot(waterWorld,vec3(.52,.28,.89)));
      float pool=(1.-smoothstep(.25,2.,abs(band-2.49)))*(1.-smoothstep(1.,3.,abs(rel.y)));
      float response=glowWake.w*(1.-smoothstep(.35,3.8,travel));
      vec3 tint=mix(vec3(.08,.82,1.),vec3(.53,.21,1.),.5+.5*sin(rel.x*1.2+rel.z));
      subColor+=glowSite.w*tint*(albedo+.055)*trans*(pool*pulse*.69+response*.31);
      #ifdef DIVE_LUMEN
        subColor+=glowSite.w*trans*albedo*(1.35*pulse+response*2.1);
      #endif
    }
    if(abs(kelpSite.w)>.001 && dayBeam>.01){
      // Integrate the visible chord through the two gaps in the canopy.
      vec3 eye=cameraPosition-kelpSite.xyz;
      vec2 slope=axis.xz/axis.y;
      vec2 ray=dir.xz-dir.y*slope;
      float speed=max(.001,dot(ray,ray));
      float light=0.;
      for(int i=0;i<2;i++){
        float side=i==0?-1.:1.;
        vec2 gap=side*vec2(2.45,3.);
        vec2 delta=eye.xz+(9.-eye.y)*slope-(kelpSite.w>0.?gap:gap.yx);
        float along=-dot(ray,delta)/speed;
        vec2 miss=delta+ray*along;
        float radius=1.28+.15*sin(waterTime*.81+side);
        float span=sqrt(max(0.,radius*radius-dot(miss,miss))/speed);
        float lo=max(0.,along-span),hi=min(travel,along+span);
        float h=eye.y+dir.y*.5*(lo+hi);
        float bands=.73+.27*sin(12.*miss.x+8.*miss.y+waterTime*.92);
        light+=bands*clamp((hi-lo)*.33,0.,1.)*(1.-smoothstep(8.,11.,h))
          *smoothstep(-1.,4.,h)*exp(-lo*.093);
      }
      subColor+=vec3(.094,.20,.13)*light*dayBeam*abs(kelpSite.w);
    }
    #endif
    }
    vec3 volume=shallowRays(dir,axis,eyeDepth,travel,waterTime,dayBeam,rayBands);
    // Streamed tiles appear partway through the crossing. Never expose their
    // unattenuated far edge while the camera is straddling the surface.
    float opticalBlend=mix(waterImmersion,1.,distanceFade*smoothstep(.05,.34,waterImmersion));
    outgoingLight=mix(outgoingLight,mix(subColor,haze,distanceFade)+volume,opticalBlend);
  }
`;
