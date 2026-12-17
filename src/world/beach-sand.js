// Shared by the Bonfim and Ilha Velha shore materials.
export const beachSand = `
    float swashAlong=sin(waterWorld.x*.18-waterWorld.z*.14+waterTime*.16)*.58+sin(waterWorld.x*.37+waterWorld.z*.29-waterTime*.09)*.28;
    float swashPhase=fract(waterTime*mix(.18,.34,waterSea)+swashAlong*.105);
    float swashLive=swashPhase<.32?pow(max(.0001,smoothstep(0.,.32,swashPhase)),.70):1.-pow(max(.0001,smoothstep(.32,.90,swashPhase)),1.35);
    float setLift=.72+.34*sin(waterTime*.24+sin(waterTime*.11)*1.3);
    float liveReach=swashLive*setLift*(.014+.042*waterSea+.026*waterSea*waterSea+.012*waterGust*waterSea);
    float crestReach=(.024+.055*waterSea)*setLift;
    float highWater=max(liveReach,crestReach*.82)+.018+.012*(mottling-.5);
    float elev=waterWorld.y-seaLevel;

    // Close to water: wave wash smooths sand completely flat & sleek (wetSand + smooth tidal zone)
    // Far from water: dry sand blooms into soft sculpted dunes, scoops & hollows (Photos 2 & 3)
    float wetSand=1.-smoothstep(highWater-.030,highWater+.032,elev);
    float dampHalo=1.-smoothstep(highWater,highWater+.08+.04*waterSea,elev);
    float tidalSmooth=smoothstep(highWater+.08,highWater+.36+.08*waterSea,elev)*beachBand;

    vec2 sandPhotoUV=waterWorld.xz*.88;
    vec4 sandRelief=texture2D(sandAtlas,waterWorld.xz*.34);
    vec4 sandDetail=texture2D(sandAtlas,mat2(.80,.60,-.60,.80)*waterWorld.xz*.85+vec2(.37,.61));
    float fineSandGrain=texture2D(sandAtlas,waterWorld.xz*2.15).a;
    vec3 sandRGB=texture2D(siltPhoto,sandPhotoUV).rgb;
    float sPhotoA=sandRGB.g;
    float sPhotoB=texture2D(siltPhoto,mat2(.24,.31,-.31,.24)*sandPhotoUV).g;
    float beachClose=beachBand*(1.-smoothstep(2.,18.,distance(cameraPosition,waterWorld)));
    float photoGrain=clamp(.96+.36*(fineSandGrain-.5)+.26*(sPhotoA-.35),.78,1.24);

    // Broad asymmetric wind ripples over the photographed grain.
    float ripplePhase=waterWorld.z*19.+waterWorld.x*3.2
      +1.65*sin(waterWorld.x*1.9+waterWorld.z*.72)+2.8*mottling;
    float rippleFade=tidalSmooth*(1.-smoothstep(.65,2.7,fwidth(ripplePhase)));
    float dryRipple=sin(ripplePhase)-.24*cos(2.*ripplePhase+.48);
    float sandHeight=sandRelief.b*.64+sandDetail.b*.36;
    float hollowShade=mix(1.,.54+.58*(sandHeight*(.35+.65*sandHeight)),tidalSmooth);
    hollowShade+=rippleFade*(.09*dryRipple+.055*smoothstep(.7,1.04,dryRipple));

    // Rich golden beach sand (Photo 2 & 4) -> smooth warm wet amber near waves (Photo 4)
    vec3 drySandCol=vec3(.84,.69,.46);
    vec3 dampSandCol=vec3(.73,.57,.37);
    vec3 wetSandCol=vec3(.46,.29,.145);
    vec3 baseBeach=mix(mix(drySandCol,dampSandCol,dampHalo*.60),wetSandCol,wetSand);
    float sparkle=smoothstep(.88,.99,fineSandGrain)*tidalSmooth*waterDay*beachClose*.18;
    vec3 finalBeach=baseBeach*photoGrain*hollowShade*(.95+.08*(fineSandGrain-.5))+vec3(.14,.11,.07)*sparkle;
`;
