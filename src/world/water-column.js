// Shared optical model. All paths use linear light before tone mapping.
// At the streaming boundary, solid surfaces fade into exactly the dome colour.
export const waterColumn = `
  vec3 shaftAxis(vec3 sunDir) {
    vec2 flatSun = sunDir.xz * .735;
    return vec3(flatSun.x,sqrt(max(.01,1.-dot(flatSun,flatSun))),flatSun.y);
  }
  vec3 openWater(vec3 dir, float depth, vec3 axis, float day, float storm) {
    float up = smoothstep(-.52,1.,dir.y);
    float transmission = exp(-depth*.071);
    float zenith = pow(max(0.,dot(dir,axis)),9.);
    vec3 horizontal = mix(vec3(.003,.044,.156),vec3(.008,.235,.37),exp(-depth*.129));
    vec3 blue = mix(horizontal*.32, horizontal*1.48,up);
    blue += vec3(.023,.29,.39)*up*up + vec3(.08,.39,.44)*zenith*day;
    return vec3(.001,.006,.021) + blue*transmission*(.22+.78*day)*(1.-.4*storm);
  }
  // Project a moving caustic field along the underwater solar direction.
  float lightNet(vec2 q,float t) {
    vec2 w = q*2.2;
    w += .77*sin(w.yx*1.18 + t*vec2(.69,-.88)) + .39*cos(w.xy*1.77-t*.58);
    vec3 cell=sin(vec3(w.x,w.y,dot(w,vec2(-.74,.91)))+vec3(.63,-.8,.32)*t);
    float ridge=min(abs(cell.x+cell.y*.74),abs(cell.z-cell.x*.69));
    return exp(-ridge*14.);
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
    float caustic=lightNet(projection,waterTime)*dayBeam*exp(-subDepth*.105);
    vec3 albedo=diffuseColor.rgb;
    // Local bounce and a broad neutrally coloured dive light, especially at night.
    float cone=smoothstep(.57,.985,-normalize((viewMatrix*vec4(dir,0.)).xyz).z);
    float beam=smoothstep(.893,.985,-dir.x*viewMatrix[0].z-dir.y*viewMatrix[1].z-dir.z*viewMatrix[2].z);
    float lamp=(.033+.043*cone+3.4*diveLamp*beam)*exp(-travel*.143)*(.68+.66*(1.-localDay));
    vec3 bounced=albedo*(vec3(.62,.94,1.04)*localDay*skyFill+vec3(1.,.97,.9)*lamp);
    vec3 lit=outgoingLight*(.032+.64*localDay) + bounced;
    lit*=mix(vec3(.57,.81,1.16),vec3(1.),max(localDay,cone*exp(-travel*.22)));
    lit += (albedo+.055)*vec3(1.28,1.43,1.12)*caustic*(.24+.76*face);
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
    vec3 extinction=mix(vec3(.105,.053,.039),vec3(.167,.078,.045),layer);
    vec3 trans=exp(-extinction*max(.0,travel-1.7)*(1.+waterRain*.28));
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
    outgoingLight=mix(outgoingLight,mix(subColor,haze,smoothstep(19.,31.,travel)),waterImmersion);
  }
`;
