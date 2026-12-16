import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Matrix4, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three';
import { oceanFragment, oceanVertex } from './ocean-surface.js';
import { createOceanAtlas } from './ocean-atlas.js';
import { createSky } from './sky.js';
import { coastalLift, createSpray } from './breakers.js';
import { waveHeight } from './waves.js';
import { Wake } from './wake.js';

const clearWater = new Color('#148ca5');
const deepWater = new Color('#07356b');
const nightWater = new Color('#152334');
const stormWater = new Color('#254f60');

function oceanGrid(radius, limited = false) {
  // Dense surf zone rings (0..54 m) keep breaking waves smooth without facets;
  // sparse exponential outer rings reach the horizon with minimal vertex/pixel cost.
  const innerRings = limited ? 26 : 36;
  const outerRings = limited ? 16 : 22;
  const rings = innerRings + outerRings;
  const sides = limited ? 88 : 128;
  const surfSpan = 54;
  const vertices = [0, 0, 0];
  const indices = [];

  const growth = Math.log(1 + Math.max(1, radius - surfSpan) * 0.42);
  for (let ring = 0; ring < rings; ring++) {
    let distance;
    if (ring < innerRings) {
      const t = (ring + 1) / innerRings;
      distance = surfSpan * (0.22 * t + 0.78 * t * t);
    } else {
      const t = (ring - innerRings + 1) / outerRings;
      distance = surfSpan + Math.expm1(growth * t) / 0.42;
    }
    for (let i = 0; i < sides; i++) {
      const angle = 2 * Math.PI * i / sides;
      vertices.push(Math.sin(angle) * distance, 0, Math.cos(angle) * distance);
      const a = 1 + ring * sides + i;
      const b = 1 + ring * sides + (i + 1) % sides;
      if (ring === 0) indices.push(0, a, b);
      else indices.push(a - sides, a, b, a - sides, b, b - sides);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  return geometry;
}

export class Ocean {
  constructor(scene, seaLevel, far, weather, coast, limited = false) {
    this.seaLevel = seaLevel;
    this.time = 0;
    this.weather = weather;
    this.wake = new Wake();
    this.wakePosition = new Vector3();
    this.uniforms = {
      ...weather.uniforms,
      ...coast,
      oceanAtlas: { value: createOceanAtlas() },
      time: { value: 0 },
      diveDepth: { value: 0 },
      opticalDensity: { value: 1 },
      immersed: { value: 0 },
      waterFog: { value: new Color() },
      motor: { value: 0 },
      boatCenter: { value: new Vector2(1e9, 1e9) },
      worldToHull: { value: new Matrix4() },
      practiceLure: { value: new Vector3(0,-10000,0) },
      schoolCenter: { value: new Vector2(1e9, 1e9) },
      waveOffset: { value: new Vector2(Math.random() * 320, Math.random() * 320) },
      wakeEvents: { value: this.wake.events },
    };

    this.spray=createSpray(scene,this.uniforms,seaLevel);
    this.sky = createSky(far, this.uniforms);
    this.mesh = new Mesh(oceanGrid(far * 1.3, limited), new ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
      vertexShader: oceanVertex,
      fragmentShader: oceanFragment,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.sky, this.mesh);
    this.scene = scene;
  }

  surface(x, z) {
    const offset = this.uniforms.waveOffset.value;
    const swell = waveHeight(x + offset.x, z + offset.y, this.time, this.uniforms.seaState.value,this.uniforms.gust.value);
    return this.seaLevel + swell + coastalLift(this.uniforms,x,z,this.time,swell)
      + this.wake.heightAt(x, z, this.time);
  }

  advance(dt) {
    this.time += dt;
    this.uniforms.time.value = this.time;
  }

  trackBoat(position, yaw, speed, hull) {
    this.uniforms.motor.value = Math.min(1,Math.abs(speed)/3.4);
    this.uniforms.boatCenter.value.set(position.x, position.z);
    hull.updateWorldMatrix(true, false);
    this.uniforms.worldToHull.value.copy(hull.matrixWorld).invert();
    const stern = -1.35 * Math.sign(speed);
    this.wakePosition.copy(position);
    this.wakePosition.x -= stern * Math.sin(yaw);
    this.wakePosition.z -= stern * Math.cos(yaw);
    this.wake.emit('boat', this.wakePosition, this.time, Math.min(1.2, Math.abs(speed) / 4.2), 0.22);
  }

  trackSwimmer(player) {
    if (!player.swimming) {
      this.inWater = false;
      return;
    }
    if (!this.inWater) {
      this.wake.emit('entry', player.eye, this.time, 1.18, .55);
      this.inWater = true;
    }
    const { x, y, z } = player.eye;
    const surfaceContact = Math.max(0, 1 - Math.abs(y - this.surface(x, z)) / 0.55);
    this.wakePosition.copy(player.eye).addScaledVector(player.velocity, -0.24);
    this.wake.emit('swimmer', this.wakePosition, this.time, Math.min(0.27, player.pace * 0.15) * surfaceContact, 0.38);
  }

  trackSchool(center) {
    this.uniforms.schoolCenter.value.set(center.x, center.z);
  }

  follow(camera) {
    const { x, y, z } = camera.position;
    this.mesh.position.set(x, this.seaLevel, z);
    this.sky.position.copy(camera.position);
    const depth = this.surface(x, z) - y;
    const immersion = Math.min(1, Math.max(0, (depth + 0.020) / 0.13));
    this.uniforms.immersed.value = immersion;
    if(this.spray)this.spray.visible=immersion<.8 && x*x+z*z<10000;
    this.uniforms.diveDepth.value = Math.max(0,this.seaLevel-y);
    const rain = this.uniforms.rain.value;
    const daylight = this.uniforms.daylight.value;
    const waterFog = this.uniforms.waterFog.value.copy(clearWater).lerp(deepWater, 1-Math.exp(-Math.max(0,depth)*.14))
      .lerp(stormWater, rain * 0.75).lerp(nightWater, (1 - daylight) * 0.86);
    this.scene.fog.color.copy(this.weather.horizon).lerp(waterFog, immersion);
    this.scene.fog.density = 0.0032 + rain * 0.009 + this.uniforms.mist.value*.043 + (0.037 + rain * 0.023 + Math.min(0.034, Math.max(0, depth) * 0.003)) * immersion;
  }
}

