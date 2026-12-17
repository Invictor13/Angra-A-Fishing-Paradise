import { Color, MathUtils, Vector3 } from 'three';

const daySeconds = 8 * 60;
// Coverage, rain, sea state and haze. Interpolate independent channels.
export const climates={
  Limpo:[.04,0,.12,0], Brisa:[.32,0,.4,.06], Ventania:[.43,0,.93,.08],
  Nublado:[.83,0,.51,.24], Neblina:[.61,0,.08,.97],
  Garoa:[.78,.29,.3,.42], Chuva:[.89,.69,.62,.33], Temporal:[1,1,1,.56],
};
const keys=Object.keys(climates);
const front=i=>keys[Math.floor((Math.sin(i*73.11+6.3)*47421.61%1+1)%1*keys.length)];
const startHour = 9.7;
const moonTint = new Color('#9bb5ff');
const warmSun = new Color('#ffaf68');
const whiteSun = new Color('#fff2da');
const stormSun = new Color('#aec7dc');
const deepSky = new Color('#344b86');
const clearSky = new Color('#c6e9ff');
const rainSky = new Color('#7f94a5');
const nightGround = new Color('#313d55');
const dayGround = new Color('#b7ad85');
const duskHaze = new Color('#dfa18c');
const overcastHorizon = new Color();
const mistHorizon = new Color();

export class Weather {
  constructor(renderer, lighting) {
    this.renderer = renderer;
    this.lighting = lighting;
    this.elapsed = 0;
    this.stormTime=0;
    this.look=new Vector3();
    this.offset=0;
    this.fixed=null;
    this.climate='Auto';
    this.sea=-1;
    this.testing=false;
    this.seed=Math.floor(Math.random()*10000);
    this.drift=Math.random()*260;
    this.shadowAfter = 0;
    this.direction = new Vector3();
    this.horizon = new Color();
    this.sampleTime=0;
    this.frames=0;
    this.uniforms = {
      flash:{value:0}, bearing:{value:0}, gust:{value:0},
      sun: { value: this.direction },
      skySteps:{value:12},
      daylight: { value: 1 },
      twilight: { value: 0 },
      rain: { value: 0 },
      cover:{value:0}, seaState:{value:.4}, mist:{value:0}, cloudDrift:{value:0},
    };
    this.update();
  }

  // Preview advances the atmosphere only. Lock each bolt in world space at ignition.
  advanceSky(dt,camera,preview=false){
    // Two-second windows and separate thresholds avoid oscillation near 60 Hz.
    if(dt>0){
      this.sampleTime+=dt;
      this.frames++;
      if(this.sampleTime>=2){
        const fps=this.frames/this.sampleTime;
        const steps=this.uniforms.skySteps;
        if(fps<46)steps.value=Math.max(8,steps.value-2);
        else if(fps>57)steps.value=Math.min(16,steps.value+2);
        this.frames=this.sampleTime=0;
      }
    }
    this.stormTime+=dt;
    this.drift+=dt*(0.28+this.uniforms.seaState.value*1.65+this.uniforms.rain.value*1.45+this.uniforms.gust.value*2.4);
    this.update();
    const strike=this.strike;
    if(strike && !strike.placed && this.stormTime>=strike.at){
      if(camera){
        camera.getWorldDirection(this.look);
        const spread=Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect);
        this.uniforms.bearing.value=Math.atan2(this.look.z,this.look.x)+(Math.random()-.5)*spread*1.16;
      }
      strike.placed=true;
      strike.heard=preview;
    }
  }

  advance(dt,camera) {
    if (dt <= 0) return;
    this.elapsed += dt;
    this.advanceSky(dt,camera);
  }

  get hour(){
    if(this.testing)return startHour;
    return this.fixed??((startHour+this.elapsed*24/daySeconds+this.offset+24)%24);
  }

  setHour(hour,freeze){
    this.fixed=freeze?hour:null;
    this.offset=hour-startHour-(this.elapsed*24/daySeconds)%24;
    this.shadowAfter=0;
    this.update();
  }

  update() {
    const hour = this.hour;
    const arc = (hour - 6) * Math.PI / 12;
    this.direction.set(Math.cos(arc) * 0.93, Math.sin(arc) * 0.96, -0.36).normalize();
    const elevation = this.direction.y;
    const daylight = MathUtils.smoothstep(elevation, -0.17, 0.27);
    const twilight = 1 - MathUtils.smoothstep(Math.abs(elevation - 0.035), 0.02, 0.31);
    const cycle=this.elapsed/94+.14*Math.sin(this.elapsed*.019);
    const i=Math.floor(cycle);
    const from=this.testing?'Brisa':this.climate==='Auto'?(i===0?'Brisa':front(i+this.seed)):this.climate;
    const to=this.testing || this.climate!=='Auto'?from:front(i+1+this.seed);
    const t=MathUtils.smoothstep(cycle-i,.44,1);
    this.current=t<.5?from:to;
    const a=climates[from],b=climates[to];
    const cover=MathUtils.lerp(a[0],b[0],t);
    const rain=MathUtils.lerp(a[1],b[1],t);
    const mist=MathUtils.lerp(a[3],b[3],t);
    const storm=MathUtils.smoothstep(rain,.78,1);
    const gust=storm*MathUtils.smoothstep(Math.sin(this.stormTime*1.34)+.53*Math.sin(this.stormTime*2.47),-.3,1.4);
    this.uniforms.gust.value=gust;
    if (!storm || this.testing) this.strike=null;
    else if (!this.strike || this.stormTime>this.strike.next) {
      const at=this.stormTime+.75+Math.random()*.65;
      this.strike={at,next:at+3.5+Math.random()*4};
      this.uniforms.bearing.value=Math.random()*Math.PI*2;
    }
    const age=this.strike ? this.stormTime-this.strike.at : -1;
    const flash=age<0?0:storm*(Math.exp(-age*6)+.63*Math.exp(-Math.abs(age-.24)*15));
    this.uniforms.flash.value=flash;
    this.uniforms.cover.value=cover;
    this.uniforms.mist.value=mist;
    this.uniforms.seaState.value=this.testing||this.sea<0?MathUtils.lerp(a[2],b[2],t):this.sea;
    this.uniforms.cloudDrift.value=this.drift;
    this.uniforms.daylight.value = daylight;
    this.uniforms.twilight.value = twilight;
    this.uniforms.rain.value = rain;
    const overcast = Math.max(
      MathUtils.smoothstep(cover, 0.35, 1.0) * (0.38 + 0.62 * rain),
      MathUtils.smoothstep(rain, 0.08, 0.28) * 0.88,
    );
    overcastHorizon.setRGB(
      MathUtils.lerp(0.025, 0.24, daylight),
      MathUtils.lerp(0.042, 0.32, daylight),
      MathUtils.lerp(0.072, 0.39, daylight),
    );
    mistHorizon.setRGB(
      MathUtils.lerp(0.022, 0.27, daylight),
      MathUtils.lerp(0.036, 0.33, daylight),
      MathUtils.lerp(0.062, 0.38, daylight),
    );
    this.horizon.setRGB(
      MathUtils.lerp(0.042, 0.42, daylight),
      MathUtils.lerp(0.071, 0.68, daylight),
      MathUtils.lerp(0.15, 0.84, daylight),
    ).lerp(duskHaze, twilight * 0.52 * (1 - rain))
      .lerp(overcastHorizon, overcast * 0.92)
      .lerp(mistHorizon, Math.min(0.85, mist * 0.70 * (1 - 0.45 * rain)));

    const { sun, ambient } = this.lighting;
    const sunlight = MathUtils.smoothstep(elevation, -0.09, 0.43);
    sun.color.copy(elevation < -0.09 ? moonTint : warmSun);
    if (elevation >= -0.09) sun.color.lerp(whiteSun, sunlight).lerp(stormSun, rain * 0.68);
    sun.intensity = 0.13 + sunlight * Math.max(0.18, 2.85 - rain * 1.25 - cover * 1.02 - mist * 0.82);
    sun.position.copy(sun.target.position).addScaledVector(this.direction, elevation < -0.09 ? -46 : 46);
    ambient.color.copy(deepSky).lerp(clearSky, daylight).lerp(rainSky, Math.max(rain * 0.8, mist * 0.45));
    ambient.groundColor.copy(nightGround).lerp(dayGround, daylight * (1 - rain * 0.38));
    ambient.intensity = flash*2.3 + 0.65 + daylight * (1.06 - rain * 0.28 - cover * 0.22 - mist * 0.20);
    if (this.elapsed >= this.shadowAfter) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowAfter = this.elapsed + 0.95;
    }
  }
}
