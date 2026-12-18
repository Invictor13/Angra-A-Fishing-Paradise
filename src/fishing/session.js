import { rig, activity } from './tackle.js';
import { chooseSpecies } from './species.js';

// Species-specific game lengths in cm, with individual variation at equal mass.
const lengths={Carapau:[21,39],Sargo:[22,42],Robalo:[36,73],Parati:[23,49],Garoupa:[42,87],DouradoMar:[74,128],Fantasma:[98,152]};
export const flightDuration = 0.93;
const activeStates = new Set(['casting', 'waiting', 'bite', 'hooked']);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export class FishingSession {
  constructor(random = Math.random) {
    this.random = random;
    this.rig = rig();
    this.bonuses = {};
    this.reset();
  }

  reset() {
    this.caught = 0;
    this.cancel();
  }

  get controlsRod() {
    return activeStates.has(this.state);
  }

  get hasInterest() {
    return !!this.fish && this.interest < clamp(this.appeal+this.lureAction,.08,.96);
  }

  cancel() {
    this.cast = null;
    this.lure = null;
    this.fish = null;
    this.distance = 0;
    this.tension = 0;
    this.stamina = 1;
    this.direction = 0;
    this.surge = 0;
    this.rod = { lift: 0, side: 0 };
    this.nearSchool = false;
    this.change('ready');
  }

  change(state) {
    this.state = state;
    this.elapsed = 0;
    this.reeling = false;
  }

  update(dt, { pressed, held, castKey, cancel }, aim, schoolNear, { yaw = 0, pitch = 0 } = {}) {
    if (cancel && this.controlsRod) {
      this.cancel();
      this.change('cancelled');
      return;
    }
    this.elapsed += dt;
    if (this.state === 'waiting' || this.state === 'hooked') {
      const gain = this.state === 'waiting' ? 1.9 : 3.2;
      this.rod.side = clamp(this.rod.side + yaw * gain, -1, 1);
      this.rod.lift = clamp(this.rod.lift - pitch * gain, -1, 1);
    }
    const winding = held || pressed;
    switch (this.state) {
      case 'casting':
        if (this.elapsed >= flightDuration) {
          this.lure = {side:0, pull:0, sideVelocity:0, pullVelocity:0, depth:.023, speed:0, reelSpeed:0, clicked:0};
          this.nearSchool = schoolNear(this.cast.landing);
          const {bait,line}=this.rig;
          const {weather,habitat}=this.cast;
          const f=chooseSpecies(this.random,this.nearSchool,habitat?.fish,bait,weather);
          const size=this.random()**1.4;
          const vigor=.87+this.random()*.26;
          this.fish={...f,kilograms:f.mass[0]+(f.mass[1]-f.mass[0])*size,
            power:f.power*vigor, tempo:f.tempo*(.84+.32*this.random()),
            stamina:f.stamina/(vigor*(.9+size*.24)),burst:1.2+this.random()*1.8};
          const [lo,hi]=lengths[f.id];
          this.fish.cm=Math.round((lo+(hi-lo)*size**.75)*(.94+.12*this.random()));
          const favorite=bait.fav.includes(f.id);
          const climate=activity(f.id,weather);
          const b = this.bonuses ?? {};
          const lowLight = Math.max(0, 1 - (weather?.daylight ?? 1));
          const nightExtra = lowLight * (b.nightBonus ?? 0);
          const climateExtra = Math.max(0, climate) * (b.climateAffinity ?? 0);
          this.appeal=(this.nearSchool ? .62:.36)+(favorite ? .18:0)+line.attraction+(b.attractionBonus ?? 0)+climate*.13+nightExtra+climateExtra;
          this.waitForBite=Math.max(2.6,((this.nearSchool?2.9:3.8)+this.random()*3.8-climate*.68-(favorite ? .32:0))*(b.biteSpeedFactor ?? 1));
          this.inspection=0;
          this.lastSide = 0;
          this.lastStroke = -1;
          this.drift = 0;
          this.interest = this.random();
          this.lureAction = 0;
          this.change('waiting');
        }
        break;
      case 'waiting':
        this.inspection=Math.min(1,this.elapsed/this.waitForBite);
        // Alternating twitches with short pauses entice fish. Constant pressure fades.
        if (Math.abs(this.rod.side) > .53 && Math.sign(this.rod.side) !== this.lastSide) {
          const gap = this.elapsed - this.lastStroke;
          this.lastStroke = this.elapsed;
          this.lastSide = Math.sign(this.rod.side);
          this.lureAction = clamp(this.lureAction + (gap < .36 ? -.11 : .105*this.rig.bait.action), 0, .26);
        }
        this.lureAction = Math.max(0,this.lureAction-dt*.012);
        this.moveLure(dt, pressed, held);
        if (this.state !== 'waiting') break;
        if (this.elapsed >= this.waitForBite) {
          if (this.hasInterest) this.change('bite');
          else {
            this.waitForBite = this.elapsed + 2.8 + this.random() * 2;
            this.interest = this.random();
          }
        }
        break;
      case 'bite':
        if (winding) {
          this.tension = 0.37;
          this.slackFor = 0;
          this.runPhase = this.random() * Math.PI * 2;
          this.change('hooked');
          this.jump = 0;
          this.jumpPhase = 0;
          this.nextJump = .85 + this.random() * .8;
        } else if (this.elapsed > this.fish.window + (this.bonuses?.windowBonus ?? 0)) {
          this.waitForBite = 3.4 + this.random() * 2.4;
          this.interest = this.random();
          this.lastStroke = -1;
          this.change('waiting');
        }
        break;
      case 'hooked':
        this.reel(dt, winding);
        break;
      default:
        if (pressed || castKey) this.begin(aim());
    }
  }

  moveLure(dt, pressed, held) {
    const lure = this.lure;
    const approach = (value, target, rate) => value + (target - value) * (1 - Math.exp(-rate * dt));
    if (pressed) lure.clicked = .23;
    lure.clicked = Math.max(0, lure.clicked - dt);
    const winding = held || lure.clicked > 0;
    lure.reelSpeed = approach(lure.reelSpeed, winding ? .68 * this.rig.reel.speed : 0, winding ? 4.5 : 7);
    this.reeling = winding;
    this.distance = Math.max(this.cast.reach, this.distance - lure.reelSpeed * dt);

    const reach = this.distance - this.cast.reach;
    const sideTarget = this.rod.side * Math.min(.86, reach * .23);
    const pullTarget = this.rod.lift * Math.min(.42, reach * .18);
    const strain = Math.min(1, Math.hypot(sideTarget-lure.side, pullTarget-lure.pull) / .94);
    const lift = clamp(.35 + this.rod.lift, 0, 1);
    this.tension = approach(this.tension, clamp(.56*strain+.26*lift+.47*lure.reelSpeed, 0, 1), 6.5);

    const response = 1.35 + this.tension * 1.25;
    lure.sideVelocity = approach(lure.sideVelocity, clamp((sideTarget-lure.side)*response,-.66,.66), 4.2);
    lure.pullVelocity = approach(lure.pullVelocity, clamp((pullTarget-lure.pull)*response,-.48,.48), 4.2);
    lure.side += lure.sideVelocity * dt;
    lure.pull += lure.pullVelocity * dt;
    lure.speed = Math.hypot(lure.sideVelocity,lure.pullVelocity) + lure.reelSpeed;
    const rise = clamp(lift*.82 + this.tension*.83 + lure.reelSpeed*.67, 0, 1);
    const depthTarget = .025 + 1.5*(1-rise)**2;
    lure.depth = approach(lure.depth, depthTarget, depthTarget > lure.depth ? .80 : 2.4);
    if (reach <= .01) {
      this.distance = this.cast.reach;
      this.change('retrieved');
    }
  }

  begin(cast) {
    this.cancel();
    if (!cast) {
      this.change('badAim');
      return;
    }
    this.cast = cast;
    this.distance = cast.distance;
    this.change('casting');
  }

  reel(dt, held) {
    const {line,reel}=this.rig;
    const phase = this.elapsed * this.fish.tempo + this.runPhase;
    const rain=this.cast.weather?.rain??0;
    let lateral = Math.sin(phase * .44) + Math.sin(phase * .83) * .28;
    const shelter = this.cast.habitat;
    const towardShelter = this.fish.id === 'Garoupa' && shelter?.id === 'Costao';
    if (towardShelter) {
      const { landing, direction } = this.cast;
      const cross = (shelter.z - landing.z) * direction.x - (shelter.x - landing.x) * direction.z;
      lateral += clamp(cross * .21, -.65, .65);
    }
    if(this.fish.id==='DouradoMar')lateral+=.58*Math.sin(phase*1.22);
    if(this.fish.id==='Fantasma')lateral*=Math.sin(.61*phase)>0?1:-1;
    this.direction = lateral > 0 ? 1 : -1;
    const pulse = .5 + .5 * Math.sin(phase);
    this.surge = this.fish.id === 'Carapau' ? pulse ** 4 : this.fish.id === 'Garoupa' ? pulse ** 1.15 : pulse ** this.fish.burst;
    if(this.fish.id==='Fantasma')this.surge=Math.max(this.surge,.78*Math.max(0,Math.sin(phase*1.8))**4);
    this.drift += (lateral * (.38 + this.surge) - this.drift) * (1-Math.exp(-dt*3));
    const airtime = .66;
    const air = (this.elapsed - this.nextJump) / airtime;
    this.jumpPhase = clamp(air, 0, 1);
    this.jump = air > 0 && air < 1 ? 4 * air * (1 - air) * (.43 + this.fish.power * .36) : 0;
    if (air >= 1) this.nextJump = this.elapsed + 1.5 + this.random() * 1.6;
    const power = (.91 + .18*this.fish.kilograms/this.fish.mass[1]) * this.fish.power * (.53 + .47 * this.stamina);
    const counter = -this.rod.side * this.direction;
    const b = this.bonuses ?? {};
    const effectiveLoad = line.load * (b.loadFactor ?? 1);
    const effectiveReserve = line.reserve + (b.reserveBonus ?? 0);
    const load = (held ? .30 : -.28) + power * this.surge * effectiveLoad * reel.drag + rain*.032*Math.sin(this.elapsed*5) + this.rod.lift * .25 - counter * .16;
    this.reeling = held;
    this.tension = Math.max(0, this.tension + dt * load);
    if (this.tension >= 1) {
      this.change('broken');
      return;
    }
    this.slackFor = this.tension < .12 ? this.slackFor + dt : 0;
    if (this.slackFor > 1.0) {
      this.change('escaped');
      return;
    }
    const stable = this.tension >= .27 && this.tension <= .79;
    if (stable) {
      this.stamina = Math.max(0, this.stamina - dt * this.fish.stamina * (.47 + Math.max(0,counter) * .55 + (held ? .21 : 0)));
    }
    const retrieval = held && stable ? 2.0*reel.speed + Math.max(0,counter) * .70 - power * this.surge * 2.35 : 0;
    const run = (.18 + power * this.surge * 2.2) * (1 - Math.max(0,counter) * .63) * (towardShelter ? 1.35 : 1);
    this.distance = clamp(this.distance + dt * (run - retrieval), this.cast.reach, this.cast.distance + effectiveReserve);
    if (this.distance >= this.cast.distance + effectiveReserve-.05) this.change('ranOut');
    else if (this.distance <= this.cast.reach + .01 && this.stamina <= .18) {
      this.caught++;
      this.change('landed');
    }
  }
}
