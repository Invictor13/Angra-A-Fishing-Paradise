import { MathUtils, Ray, Vector3 } from 'three';
import { FishingSession } from './session.js';
import { schoolAtLure } from '../world/marine-life.js';
import { fishingSite } from '../world/dive-habitats.js';

const results = {
  badAim: 'Mire em água aberta',
  broken: 'A linha rompeu',
  escaped: 'O peixe soltou a linha',
  ranOut: 'O peixe levou a linha toda',
  retrieved: 'Isca recolhida',
  cancelled: 'Pesca cancelada',
};

export class Fishing {
  constructor(markers, collision, gear, school, boat) {
    this.level = markers.datum.y;
    this.collision = collision;
    this.gear = gear;
    this.school = school;
    this.boat = boat;
    this.session = new FishingSession();
    this.platform = null;
    this.selected = false;
    this.touch = false;
    this.noticeFor = 0;
    this.notice = '';
    this.castRay = new Ray();
    this.castProbe = new Vector3();
    this.schoolNear = point => this.school.near(point) || schoolAtLure(point, this.waterTime,this.daylight);
  }

  select(selected) {
    if (selected === this.selected) return;
    this.selected = selected;
    this.platform = null;
    this.noticeFor = 0;
    this.session.cancel();
  }

  reset() {
    this.select(false);
    this.session.reset();
    this.gear.hide();
  }

  platformAt(player) {
    if (!this.selected) return null;
    if (this.boat.aboard) return this.boat.anchored ? 'boat' : null;
    return player.swimming || player.mode === 'dive' || !player.grounded ? null : 'shore';
  }

  aim(player, weather) {
    const { x: pitch, y: yaw } = player.camera.rotation;
    const direction = new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const afloat = this.platform === 'boat';
    const reachBonus = this.session.bonuses?.reachBonus ?? 0;
    const distance = MathUtils.clamp((player.eye.y - this.level) / Math.max(0.16, -Math.tan(pitch)), afloat ? 4.5 : 3.9, this.session.rig.reel.reach + reachBonus);
    const origin = player.eye.clone();
    origin.y = this.level;
    const probe = new Vector3();
    const clearWater = metres => {
      probe.copy(origin).addScaledVector(direction, metres);
      return !this.boat.coversWater(probe) && this.collision.ground(probe, 2, 0.48) === null;
    };
    if (!clearWater(distance)) return null;
    const landing = probe.clone();
    const { origin: arcOrigin, direction: arcDirection } = this.castRay;
    arcOrigin.copy(player.eye);
    for (let i = 1; i <= 4; i++) {
      const progress = i / 4;
      this.castProbe.lerpVectors(player.eye, landing, progress);
      this.castProbe.y += Math.sin(progress * Math.PI) * 1.95;
      arcDirection.subVectors(this.castProbe, arcOrigin);
      const length = arcDirection.length();
      arcDirection.divideScalar(length);
      if (this.collision.blocksView(this.castRay, length - (i === 4 ? 0.2 : 0))) return null;
      arcOrigin.copy(this.castProbe);
    }

    // Keep the catch on the open-water side of the deck or hull.
    let reach = 1.55;
    for (let metres = distance - 0.25; metres >= reach; metres -= 0.25) {
      if (!clearWater(metres)) {
        reach = metres + 0.45;
        break;
      }
    }
    if (distance - reach < 1) return null;
    return { origin, direction, distance, reach, landing, weather, habitat: fishingSite(landing) };
  }

  update(dt, input, player, ocean, look) {
    this.noticeFor = Math.max(0, this.noticeFor - dt);
    const platform = this.platformAt(player);
    if (platform !== this.platform) {
      this.platform = platform;
      this.noticeFor = 0;
      this.session.cancel();
    }
    if (platform) {
      this.waterTime = ocean.time;
      this.daylight = ocean.uniforms.daylight.value;
      this.session.update(dt,input,()=>this.aim(player,{
        daylight:ocean.uniforms.daylight.value,twilight:ocean.uniforms.twilight.value,rain:ocean.uniforms.rain.value,
      }),this.schoolNear,look);
    }
    else if (this.selected && (input.pressed || input.castKey)) {
      this.notice = this.boat.aboard ? (this.touch ? 'Use Âncora para pescar' : 'Ancore com G para pescar') : 'Saia da água para arremessar';
      this.noticeFor = 2.4;
    }

    const drawn = this.selected && !player.swimming && (!this.boat.aboard || this.boat.anchored);
    this.gear.update(dt, this.session, ocean, drawn);
  }

  feedback(pitch) {
    if (this.noticeFor > 0) return this.notice;
    if (!this.platform) return '';
    const { state, elapsed, nearSchool, tension, fish, direction, waitForBite } = this.session;
    if (state === 'bite') return this.touch ? 'Fisgue agora · Toque em Fisgar!' : 'Fisgue agora · Clique esquerdo';
    if (state === 'hooked') {
      const counter = direction > 0 ? 'esquerda' : 'direita';
      if (tension >= .79) return this.touch
        ? `Tensão alta · Solte Recolher e arraste ↓ · ${counter}`
        : `Tensão alta · Solte o recolhimento e abaixe a vara com o mouse · Mova para a ${counter}`;
      if (tension <= .23) return this.touch
        ? `Linha frouxa · Arraste ↑ · ${counter}`
        : `Linha frouxa · Levante a vara com o mouse · Mova para a ${counter}`;
      return this.touch
        ? `${fish.name} puxando · Arraste para a ${counter} e segure Recolher`
        : `${fish.name} puxando para a ${direction > 0 ? 'direita' : 'esquerda'} · ${counter} para compensar · Segure o clique esquerdo para recolher`;
    }
    if (state === 'waiting' && nearSchool && elapsed < 2.1) return 'Cardume perto da boia';
    if (state === 'waiting' && elapsed < 3 && !this.session.lureAction) {
      return this.touch ? 'Arraste a tela com pausas para animar a isca' : 'Mova o mouse com pausas para animar a isca';
    }
    if (state === 'ready' && pitch < -0.14) return this.touch ? 'Toque em Arremessar para lançar' : 'F · Arremessar   J · Equipar';
    if (elapsed > 2.4) return '';
    if (state === 'landed') return `${fish.rarity ? fish.rarity+' · ' : ''}${fish.name} · ${fish.kilograms.toFixed(2).replace('.', ',')} kg · ${fish.cm} cm`;
    return results[state] ?? '';
  }
}
