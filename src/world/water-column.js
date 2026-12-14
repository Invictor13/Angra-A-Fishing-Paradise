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

// Shared optical model. All paths use linear light before tone mapping.
// At the streaming boundary, solid surfaces fade into exactly the dome colour.
export const waterColumn = `
  uniform float opticalDensity;
  vec3 shaftAxis(vec3 sunDir) {
    vec2 flatSun = sunDir.xz * .735;
    return vec3(flatSun.x,sqrt(max(.01,1.-dot(flatSun,flatSun))),flatSun.y);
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
    return vec3(.001,.006,.021) + blue*transmission*(.22+.78*day)*(1.-.4*storm);
  }
  // Project a moving caustic field along the underwater solar direction.
  float lightNet(vec2 q,float t,float footprint) {
    vec2 flow=vec2(dot(q,vec2(.86,.51)),dot(q,vec2(-.51,.86)));
    vec2 swell=sin(flow*vec2(1.42,.93)+t*vec2(-.61,.42)+.68*sin(flow.yx*1.1));
    vec2 w=flow*vec2(1.09,.89)+.31*swell.yx
      +.114*sin(flow.yx*3.4+swell*1.9+t*.57)+.028*cos(flow*8.2-t*.84);
    vec2 cell=floor(w), f=fract(w);
    float first=5.,second=5.;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 n=vec2(float(i),float(j)), uv=cell+n;
      vec2 phase=vec2(dot(uv,vec2(13.17,5.72)),dot(uv,vec2(4.38,9.91)));
      vec2 d=n+.5+.36*sin(phase+t*vec2(.83,-.67))-f;
      float r=dot(d,d);
      second=min(second,max(first,r));
      first=min(first,r);
    }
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
    vec2 crossRay = dir.xz - axis.xz*(dir.y/axis.y);
    vec2 az = crossRay/max(.015,length(crossRay));
    float drift=dot(origin.xz,vec2(.032,.021))+t*.13;
    float a=dot(az,vec2(17.,8.))+drift;
    float b=dot(az,vec2(-11.,32.))-drift*.72;
    float shafts=.5+.21*sin(a)+.16*sin(b)+.13*cos(2.3*a+.73*b);
    return shafts*shafts*(.85+.32*sin(a*3.2+b+sin(t*.46)))*smoothstep(-.06,.68,dot(dir,axis));
  }
  // Integrate a warped light field between the eye and the first visible surface.
  vec3 shallowRays(vec3 dir,vec3 axis,float depth,float travel,float t,float energy) {
    float forwardLight=pow(max(0.,dot(dir,axis)),3.);
    float amount=energy*(1.-smoothstep(4.,15.,depth*opticalDensity))*forwardLight*smoothstep(-.14,.26,dir.y);
    if(amount<.001)return vec3(0.);
    vec2 origin=cameraPosition.xz+axis.xz*(depth/axis.y);
    vec2 drift=dir.xz-axis.xz*(dir.y/axis.y);
    float lengthRay=min(14.,travel);
    float sum=0.;
    for(int i=0;i<6;i++){
      float s=(float(i)+.5)/6.;
      vec2 p=origin+drift*s*lengthRay;
      float focus=sin(dot(p,vec2(1.6,2.8))+t*.62+.83*sin(p.x*2.5-t*.3));
      sum+=smoothstep(.32,1.,focus)*(1.-.65*s);
    }
    float beams=sunBands(dir,axis,cameraPosition,t);
    return vec3(.71,1.,.65)*amount*(1.-exp(-lengthRay*.38))*(.08+.063*sum+beams*.58);
  }
`;

export const submergedLight = `
  float subDepth = max(0.,seaLevel-waterWorld.y);
  if (waterImmersion>.001 && subDepth>.0) {
    vec3 pathToScene=waterWorld-cameraPosition;
    float travel=max(.001,length(pathToScene));
    vec3 dir=pathToScene/travel;
    float eyeDepth=max(.0,seaLevel-cameraPosition.y);
    vec3 axis=shaftAxis(waterSun);
    vec3 haze=openWater(dir,eyeDepth,axis,waterDay,waterRain);
    float dayBeam=waterDay*(1.-waterRain*.48-waterCover*.43)*smoothstep(.01,.32,waterSun.y);
    float localDay=exp(-subDepth*.092)*(.13+.87*waterDay)*(1.-.34*waterCover);
    float face=max(0.,dot(normal,mat3(viewMatrix)*axis));
    float skyFill=.45+.55*max(.0,dot(normal,viewMatrix[1].xyz));
    vec2 projection=waterWorld.xz+subDepth*axis.xz/axis.y;
    float footprint=length(fwidth(projection));
    float caustic=0.;
    if(dayBeam>.001 && travel<31.)caustic=lightNet(projection,waterTime,footprint)*dayBeam*exp(-subDepth*.105*opticalDensity);
    vec3 albedo=diffuseColor.rgb;
    // Local bounce and a broad neutrally coloured dive light, especially at night.
    float cone=smoothstep(.57,.985,-normalize((viewMatrix*vec4(dir,0.)).xyz).z);
    float beam=smoothstep(.893,.985,-dir.x*viewMatrix[0].z-dir.y*viewMatrix[1].z-dir.z*viewMatrix[2].z);
    float lamp=(.033+.043*cone+3.4*diveLamp*beam)*exp(-travel*.143)*(.68+.66*(1.-localDay));
    vec3 bounced=albedo*(vec3(.62,.94,1.04)*localDay*skyFill+vec3(1.,.97,.9)*lamp);
    vec3 lit=outgoingLight*(.032+.64*localDay) + bounced;
    lit*=mix(vec3(.57,.81,1.16),vec3(1.),max(localDay,cone*exp(-travel*.22)));
    lit += (albedo+.055)*vec3(3.12,2.56,1.32)*caustic*(.24+.76*face);
    #ifdef DIVE_FOLIAGE
      lit += albedo*(.036+.29*localDay)*(.63+.37*abs(dot(normal,normalize(vViewPosition))));
    #endif
    #ifdef DIVE_LUMEN
      float pulse=.78+.22*sin(waterTime*1.64+dot(waterWorld,vec3(.52,.28,.89)));
      lit+=albedo*pulse*(.9+2.5*(1.-localDay))*smoothstep(.22,.59,albedo.b+albedo.g);
    #endif
    #ifdef DIVE_SPONGE
      lit += albedo * smoothstep(.43,.85,albedo.g)*vec3(.08,.81,1.1)*(.84+.16*sin(waterTime*1.2+waterWorld.x));
    #endif
    #ifdef DIVE_FISH
      lit += albedo*(.045+.59*localDay);
    #endif
    /* REEF_LIGHT */
    float glow=pow(max(.0,dot(dir,axis)),3.);
    float shafts=1.55*sunBands(dir,axis,cameraPosition,waterTime)*dayBeam*exp(-eyeDepth*.095);
    vec3 scattered=haze+vec3(.15,.22,.24)*beam*diveLamp*exp(-travel*.14)+vec3(.071,.23,.24)*shafts*(.24+glow);
    // Integrate colour loss along the sightline. Downward views cross
    // darker layers while the surface remains a luminous reference above.
    float layer=smoothstep(3.,31.,.5*(eyeDepth+subDepth));
    float below=smoothstep(.02,.92,-dir.y);
    vec3 extinction=mix(vec3(.138,.061,.068),vec3(.167,.078,.045),layer);
    vec3 trans=exp(-extinction*max(.0,travel*opticalDensity-1.7)*(1.+waterRain*.28));
    float fade=1.-smoothstep(18.,31.,travel);
    scattered*=1.-below*fade*(.23+.31*layer);
    scattered+=vec3(.045,.21,.26)*shafts*fade*smoothstep(.0,.86,dir.y);
    lit*=mix(vec3(1.),vec3(.72,.91,1.04),layer*(1.-cone*exp(-travel*.22)));
    // Local roof occlusion. Keep the torch and luminous polyps visible.
    if(abs(caveRoof.w)>.001){
      vec3 rel=waterWorld-caveRoof.xyz;
      vec2 footprint=abs(caveRoof.w>0.?rel.xz:rel.zx);
      vec2 mask=1.-smoothstep(vec2(1.85,3.8),vec2(4.1,7.3),footprint);
      float shelter=mask.x*mask.y*abs(caveRoof.w)*(1.-smoothstep(3.7,5.1,rel.y));
      #ifndef DIVE_LUMEN
        lit=mix(lit,lit*.16+albedo*beam*diveLamp*2.4*exp(-travel*.16),shelter);
      #endif
      scattered*=1.-.72*shelter;
    }
    vec3 subColor=lit*trans+scattered*(1.-trans);
    // Fade before the 32 m streaming boundary, including in clear water.
    float visibility=min(31.,mix(24.,31.,layer)/opticalDensity);
    float distanceFade=smoothstep(visibility*mix(.3333,.613,layer),visibility,travel*(1.+1.25*waterRain));
    vec3 volume=shallowRays(dir,axis,eyeDepth,travel,waterTime,dayBeam);
    // Streamed tiles appear partway through the crossing. Never expose their
    // unattenuated far edge while the camera is straddling the surface.
    float opticalBlend=mix(waterImmersion,1.,distanceFade*smoothstep(.05,.34,waterImmersion));
    outgoingLight=mix(outgoingLight,mix(subColor,haze,distanceFade)+volume,opticalBlend);
  }
`;
