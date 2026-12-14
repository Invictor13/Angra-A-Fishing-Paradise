import { waterColumn, waterline } from './water-column.js';
import { DataTexture, RedFormat, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter, BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';

// Seamless turbulence shared by the cloud volume, reflections and sea shadows.
function cloudTexture(){
  const size=256, data=new Uint8Array(size*size);
  const field=new Float32Array(data.length);
  for(let n=8,amp=.55;n<=256;n*=2,amp*=.52){
    const lattice=Float32Array.from({length:n*n},()=>Math.random()-.5);
    for(let y=0;y<size;y++){
      const v=y*n/size,j=Math.floor(v),v0=j*n,v1=((j+1)%n)*n;
      const fy=(v-j)**2*(3-2*(v-j));
      for(let x=0;x<size;x++){
        const u=x*n/size,i=Math.floor(u),k=(i+1)%n;
        const fx=(u-i)**2*(3-2*(u-i));
        const a=lattice[v0+i]*(1-fx)+lattice[v0+k]*fx;
        const b=lattice[v1+i]*(1-fx)+lattice[v1+k]*fx;
        field[y*size+x]+=amp*(a+(b-a)*fy);
      }
    }
  }
  for(let i=0;i<data.length;i++)data[i]=Math.min(255,Math.max(0,128+field[i]*345));
  const texture=new DataTexture(data,size,size,RedFormat);
  texture.wrapS=texture.wrapT=RepeatWrapping;
  texture.magFilter=LinearFilter;
  texture.minFilter=LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

export const atmosphereGLSL = `
  uniform float time;
  uniform sampler2D turbulence;
  uniform vec3 sun;
  uniform float daylight;
  uniform float twilight;
  uniform float flash, bearing, gust;
  uniform float rain, cover, mist, cloudDrift;

  float hash21(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float cloudNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0)), f.x), f.y);
  }

  vec2 cloudCoordinates(vec3 ray) {
    vec2 offset = vec2(5.8, 1.6) + cloudDrift * vec2(.019,-.008);
    return ray.xz * (mix(2.15,1.18,cover) / (max(0.0, ray.y) + 0.145)) + offset;
  }

  float cloudMass(vec2 p){
    return .78*texture2D(turbulence,p*.125).r+
      .22*texture2D(turbulence,p.yx*vec2(.29,-.29)+cloudDrift*.0017).r;
  }
  float strikeGlow(vec3 ray){
    return flash*pow(max(0.,dot(ray,normalize(vec3(cos(bearing),.18,sin(bearing))))),14.);
  }
  vec3 skyGradient(vec3 ray) {
    float height = max(0.0, ray.y);
    float towardsSun = 0.5 + 0.5 * dot(ray, sun);
    vec3 horizon = mix(vec3(0.042, 0.071, 0.15), vec3(0.42, 0.68, 0.84), daylight);
    vec3 zenith = mix(vec3(0.009, 0.019, 0.062), vec3(0.032, 0.178, 0.53), daylight);
    horizon = mix(horizon, vec3(0.90, 0.38, 0.19), twilight * (0.28 + 0.48 * towardsSun));
    horizon = mix(horizon, mix(vec3(0.031, 0.051, 0.086), vec3(0.35, 0.48, 0.56), daylight), rain * 0.82);
    zenith = mix(zenith, mix(vec3(0.012, 0.025, 0.053), vec3(0.105, 0.188, 0.27), daylight), rain * 0.90);
    vec3 sky = mix(horizon, zenith, pow(height, 0.58));
    float glow = pow(max(0.0, dot(ray, sun)), 18.0) * (1.0 - rain * 0.90);
    sky += vec3(0.51, 0.29, 0.13) * glow * max(daylight, twilight * 0.72);
    sky=mix(sky,vec3(.055,.087,.137)*(.14+.86*daylight),rain*rain*.7);
    return vec3(.56,.76,1.)*(flash*.17+strikeGlow(ray)*2.)+mix(sky,mix(vec3(.03,.06,.105),vec3(.56,.65,.70),daylight),mist*(1.-.72*rain)*exp(-height*3.1));
  }
`;

const cloudGLSL = `
  vec3 paintSky(vec3 ray) {
    vec3 color = skyGradient(ray);
    float height = max(0.0, ray.y);
    float sunDisk = smoothstep(0.99945, 0.99977, dot(ray, sun)) * (1.0 - rain);
    color += vec3(3.2, 2.46, 1.59) * sunDisk;

    vec3 moon = -sun;
    float moonDot = max(0.0, dot(ray, moon));
    color += vec3(0.16, 0.30, 0.54) * pow(moonDot, 95.0) * (1.0 - daylight) * (1.0 - rain);
    color += vec3(0.83, 0.90, 1.05) * smoothstep(0.99955, 0.99977, moonDot) * (1.0 - daylight);
    vec2 stars = vec2(atan(ray.z, ray.x) * 121.0, ray.y * 153.0);
    float star = step(0.967, hash21(floor(stars))) * (1.0 - smoothstep(0.015, 0.137, length(fract(stars) - 0.5)));
    color += vec3(0.58, 0.73, 0.91) * star * (1.0 - smoothstep(0.06, 0.35, daylight)) * (1.0 - rain) * smoothstep(0.01, 0.40, height);

    if (height > 0.012) {
      vec2 p = cloudCoordinates(ray);
      float loadFactor=smoothstep(.54,1.,cover)*(.48+.52*rain);
      float storm=smoothstep(.72,1.,rain);
      vec2 high=ray.xz/(height+.13)*vec2(.19,.84)+cloudDrift*vec2(-.002,.003);
      float veil=texture2D(turbulence,high+.07*sin(high.yx*7.)).r;
      color=mix(color,vec3(.82,.90,1.)*(.06+daylight),smoothstep(.48,.8,veil)*.42*(1.-cover));
      // Tilt the columns downwind. Sample up-sun to separate bright lobes from the base.
      vec2 span=ray.xz*(.28+.23*loadFactor)/(height+.2)+vec2(.09+.19*rain,-.06);
      float opacity=0., scatter=0.;
      float cutoff=.8-.52*cover;
      float mass=cloudMass(p);
      float agitation=texture2D(turbulence,p*.67+cloudDrift*.004).r;
      for(int i=0;i<6;i++){
        float h=(float(i)+.5)/6.;
        vec2 q=p+span*(h-.5);
        float field=cloudMass(q);
        float edge=texture2D(turbulence,q*.86+vec2(h*.08,cloudDrift*.003)).r;
        float density=field-cutoff-.73*(h-.38)*(h-.38)+.15*(edge-.5);
        float weight=(1.-opacity)*smoothstep(-.07,.18,density)*.76;
        float shadow=texture2D(turbulence,(q+sun.xz*.26)*.125).r;
        scatter+=weight*clamp(.26+.9*h+2.4*(field-shadow)-.54*density,.0,1.);
        opacity+=weight;
      }
      float lightLevel=scatter/max(.001,opacity);
      vec3 base=mix(vec3(.36,.48,.64),vec3(.022,.034,.061),loadFactor);
      vec3 tops=mix(vec3(1.66,1.69,1.72),vec3(.19,.25,.33),loadFactor);
      tops=mix(tops,vec3(1.6,.57,.25),twilight*(1.-rain));
      vec3 cloud=mix(base,tops,lightLevel)*(.065+.935*max(daylight,twilight*.58));
      cloud+=vec3(1.,.82,.6)*pow(max(0.,dot(ray,sun)),7.)*(1.-opacity)*daylight*(1.-rain)*2.;
      // Low ragged shelf with a separate velocity and curtains below the rain core.
      vec2 low=p*1.43+vec2(cloudDrift*.028,-cloudDrift*.009);
      float ragged=cloudMass(low)*.72+.28*agitation;
      float shelf=smoothstep(.28,.7,ragged+.23*mass-.09)*loadFactor;
      cloud=mix(cloud,vec3(.013,.023,.041)*(.24+.76*daylight),shelf*.93);
      float horizonFade=smoothstep(.012,mix(.15,.047,loadFactor),height);
      float alpha=mix(opacity,1.,loadFactor*.91)*horizonFade*(1.-mist*.77*(1.-rain));
      float curtain=storm*(1.-smoothstep(.02,.23,height))*smoothstep(.33,.68,cloudMass(ray.xz*6.+cloudDrift*.014));
      color=mix(color,cloud,alpha);
      color=mix(color,vec3(.11,.15,.2)*(.19+.81*daylight),curtain*.67);
      color+=vec3(.53,.67,1.)*strikeGlow(ray)*(.2+1.9*ragged)*alpha;
    }
    if(flash>.007 && height>.0 && height<.55){
      float glow=strikeGlow(ray);
      float x=dot(ray.xz,vec2(-sin(bearing),cos(bearing)));
      float k=height*32.+bearing*57.;
      // Piecewise-linear discharges with two shorter forks.
      float crack=0.;
      for(int j=0;j<3;j++){
        float t=k*pow(3.,float(j));
        vec2 id=vec2(floor(t),bearing);
        crack+=(mix(hash21(id),hash21(id+vec2(1.,0.)),fract(t))-.5)*(.065/pow(2.45,float(j)));
      }
      float path=x+crack+height*.115;
      float fork=abs(path+(.29-height)*.56+crack*.51);
      float twig=abs(path-(.19-height)*.81+crack*.77);
      float branches=exp(-fork*460.)*smoothstep(.07,.27,height)*step(height,.29)
                    +exp(-twig*540.)*smoothstep(.02,.18,height)*step(height,.19);
      float bolt=exp(-abs(path)*420.)+.11*exp(-abs(path)*47.)+.48*branches;
      color+=vec3(.68,.82,1.)*glow*bolt*16.*(1.-smoothstep(.29,.49,height));
    }
    return color;
  }
`;

export function createSky(far, uniforms) {
  uniforms.turbulence={value:cloudTexture()};
  const dome = new Mesh(new SphereGeometry(far * 0.88, 36, 20), new ShaderMaterial({
    uniforms,
    side: BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 direction;
      varying vec3 waterClip;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        waterClip=gl_Position.xyw;
      }
    `,
    fragmentShader: `
      varying vec3 direction;
      varying vec3 waterClip;
      ${waterline}
      uniform float diveDepth;
      ${waterColumn}
      uniform float immersed;
      ${atmosphereGLSL}
      ${cloudGLSL}
      void main() {
        vec3 dir=normalize(direction);
        vec3 waterFog=openWater(dir,diveDepth,shaftAxis(sun),daylight,rain);
        if(immersed>.001) waterFog+=shallowRays(dir,shaftAxis(sun),diveDepth,14.,time,
          daylight*smoothstep(.01,.32,sun.y)*(1.-rain*.48-cover*.43));
        vec3 sky = immersed > 0.997 ? waterFog : paintSky(dir);
        gl_FragColor = vec4(mix(sky, waterFog, wetPixel(waterClip,immersed,time)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}
