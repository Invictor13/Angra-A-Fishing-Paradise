// Patterns are evaluated in the undeformed local coordinates of each animal.
export const tissueLibrary=`
  float pigmentHash(vec2 q){
    vec3 p=fract(q.xyx*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float tissueNoise(vec2 q){
    vec2 a=floor(q),u=fract(q);
    u=u*u*(3.-2.*u);
    return mix(mix(pigmentHash(a),pigmentHash(a+vec2(1,0)),u.x),
               mix(pigmentHash(a+vec2(0,1)),pigmentHash(a+1.),u.x),u.y);
  }
  float volumeNoise(vec3 v){
    vec3 grid=floor(v);
    float t=fract(v.z);
    vec2 q=v.xy+grid.z*vec2(37.,79.);
    return mix(tissueNoise(q),tissueNoise(q+vec2(37.,79.)),t*t*(3.-2.*t));
  }
  // Difference to the two closest scales gives the pale boundary between them.
  vec2 cellPlate(vec2 q){
    vec2 f=fract(q),g=floor(q);
    float d=8.,nextD=8.,id=0.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 v=vec2(float(i),float(j));
      float k=pigmentHash(g+v);
      vec2 r=v+.5+.47*(vec2(k,pigmentHash(g+v+17.))-.5)-f;
      float dist=dot(r,r);
      if(dist<d){nextD=d;d=dist;id=k;}else nextD=min(nextD,dist);
    }
    return vec2(nextD-d,id);
  }
`;

// A separate 3D cell field keeps scutes continuous over the rounded snout.
export const headLibrary=`
  vec2 headScutes(vec3 q){
    vec3 f=fract(q),g=floor(q);
    float first=8.,second=8.,id=0.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){
      vec3 v=vec3(float(i),float(j),float(k));
      vec2 key=g.xy+v.xy+(g.z+v.z)*vec2(37.,79.);
      float tone=pigmentHash(key);
      vec3 r=v+.5+.61*(vec3(tone,pigmentHash(key+13.),pigmentHash(key+29.))-.5)-f;
      float d=dot(r,r);
      if(d<first){second=first;first=d;id=tone;}else second=min(second,d);
    }
    return vec2(second-first,id);
  }
`;

export const turtleSkin=`
  vec3 p=animalPoint;
  vec3 basePigment=diffuseColor.rgb;
  vec3 pigment=texture2D(animalPhoto,facialUV.xy).rgb;
  float shell=pigment.g;
  float fine=volumeNoise(p*154.);
  if(basePigment.g>basePigment.r && basePigment.g>.12){
    vec2 uv=vec2(abs(p.x)+p.y*.37,p.z+.46*p.y)*23.;
    vec2 scaleCell=p.z>.41 ? headScutes(p*vec3(29.,32.,26.)+.063*fine) :
      cellPlate(uv+.061*vec2(fine,tissueNoise(uv*4.)));
    float boundary=1.-smoothstep(.001,.059+min(.046,fwidth(scaleCell.x)*.23),scaleCell.x);
    vec3 hide=mix(vec3(.027,.024,.009),vec3(.161,.131,.043),scaleCell.y);
    hide*=.86+.21*smoothstep(.0,.25,scaleCell.x);
    float jaw=smoothstep(.49,.59,p.z)*(1.-smoothstep(-.01,.026,p.y));
    diffuseColor.rgb=mix(mix(hide,vec3(.33,.255,.129),boundary*.56),
      vec3(.49,.367,.18),jaw*.83)*(.62+.44*fine+.12*volumeNoise(321.*p));
    float socket=length((vec3(abs(p.x),p.yz)-vec3(.093,.047,.629))*vec3(35.,43.,35.));
    diffuseColor.rgb*=mix(.46,1.,smoothstep(.68,1.42,socket))*(.71+1.14*shell);
    float bill=smoothstep(.662,.709,p.z)*(1.-smoothstep(.017,.061,p.y));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.206,.104)*(.80+.22*fine+.14*shell),bill);
  }else if(basePigment.r>.4 && basePigment.g>.39 && basePigment.b<.5){
    diffuseColor.rgb=vec3(.56,.427,.217)*(.78+.15*fine+.14*shell);
  }else if(basePigment.r>.09 && basePigment.r<.21 && basePigment.g>.048 && p.z<.5){
    float u=abs(p.x)/(.369*(1.+.45*p.z)),v=p.z/.49;
    float ellipse=length(vec2(u,v));
    v+=.009*(fine-.5);
    float mid=.29-.087*v*v+.052*cos(15.*v);
    float joint=abs(u-mid);
    float crossLine=abs(fract(2.46*v+.5+(u<mid?.33*u:.36-.27*u))-.5)*.74;
    float rim=abs(ellipse-.91);
    float seam=min(rim,ellipse>.91?.12*abs(sin(atan(v,u)*25.)):min(joint,crossLine));
    float striae=sin(185.*seam+6.*fine+3.*shell);
    vec3 plate=mix(vec3(.035,.022,.008),vec3(.235,.174,.056),smoothstep(.08,.63,shell));
    plate=mix(plate,pigment*vec3(.62,.49,.29),.24);
    plate*=.73+.32*fine+.098*striae+.22*sin(v*14.+u*6.);
    diffuseColor.rgb=mix(vec3(.028,.017,.008),plate,smoothstep(.002,.019+min(.035,fwidth(seam)),seam));
    diffuseColor.rgb+=vec3(.056,.032,.012)*(1.-smoothstep(.002,.009,abs(seam-.016)));
  }
`;

export const octopusSkin=`
  vec3 p=animalPoint;

  vec3 photo=texture2D(animalPhoto,facialUV.xy).rgb;
  float micro=dot(photo,vec3(.56,.32,.12));
  float patchiness=volumeNoise(p*19.+micro*.29);
  if(diffuseColor.r>.26 && diffuseColor.r<.53 && diffuseColor.g<.106){
    vec3 skin=mix(vec3(.054,.013,.006),vec3(.46,.178,.063),smoothstep(.17,.78,patchiness));
    skin=skin*(.42+micro*1.38)+photo*.28;
    skin*=1.-.36*smoothstep(.64,.86,volumeNoise(p*178.+micro));
    float socket=length((vec3(abs(p.x),p.yz)-vec3(.133,.209,.161))*vec3(25.,38.,25.));
    skin*=mix(.38,1.,smoothstep(.66,1.42,socket));
    diffuseColor.rgb=skin*(.54+.46*smoothstep(.0,.114,p.y));
  }
`;

export const jellySkin=`
  vec3 p=animalPoint;
  float angle=atan(p.z,p.x);
  float radial=length(p.xz);
  float veins=1.-smoothstep(.024,.095,abs(sin(8.*angle+.26*sin(37.*radial))));
  float rim=pow(1.-clamp(abs(dot(normalize(vNormal),normalize(vViewPosition))),0.,1.),2.);
  float grain=tissueNoise((p.xz+p.y)*195.);
  bool bell=diffuseColor.g>diffuseColor.r && diffuseColor.b>diffuseColor.g;
  if(bell){
    float fringe=1.-smoothstep(.006,.027,abs(p.y));
    float canal=veins*smoothstep(.025,.078,radial);
    diffuseColor.rgb=vec3(.046,.218,.284)+vec3(.28,.19,.36)*(fringe+canal+.55*rim);
    diffuseColor.a=clamp(.085+.37*rim+.23*canal+.27*fringe+.052*grain,.08,.75);
  }else{
    diffuseColor.rgb*=vec3(.49,.56,.64)*(.52+.47*grain);
    diffuseColor.a=radial>.145?.39:.52;
  }
  if(glowSite.w>0.){
    float signal=.5+.5*sin(waterTime*2.7+p.y*16.+waterWorld.x*.63);
    float fringe=1.-smoothstep(.005,.03,abs(p.y));
    float light=bell?.16+.47*veins+.52*fringe+.28*rim:.19+.4*signal;
    vec3 colour=mix(vec3(.012,.68,1.),vec3(.48,.046,1.),.5+.5*sin(waterWorld.x*1.65));
    diffuseColor.rgb=mix(diffuseColor.rgb,colour*(.085+light*(.36+.38*signal)),glowSite.w);
    diffuseColor.a=min(.86,diffuseColor.a+glowSite.w*(.09+.21*light));
  }
`;

export const raySkin=`
  vec3 p=animalPoint;
  vec2 dorsalUV=vec2(.565,.517)+vec2(.143*p.z+.028*p.x,.055*p.z-.088*p.x);
  vec3 sampleRay=texture2D(animalPhoto,clamp(dorsalUV,vec2(.47,.444),vec2(.64,.591))).rgb;
  float grain=dot(sampleRay,vec3(.2,.6,.2));
  vec3 hide=mix(vec3(.043,.036,.023),vec3(.35,.28,.17),smoothstep(.001,.071,grain));
  hide=mix(vec3(.067,.058,.039),hide,smoothstep(-.59,-.31,p.z));
  float back=smoothstep(-.067,-.015,p.y)*smoothstep(.012,.063,diffuseColor.g);
  diffuseColor.rgb=mix(diffuseColor.rgb,hide,back*.94);
`;
