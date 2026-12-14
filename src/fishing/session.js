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

  update(dt, { pressed, held, cancel }, aim, schoolNear, { forward = 0, strafe = 0 } = {}) {
    if (cancel && this.controlsRod) {
      this.cancel();
      this.change('retrieved');
      return;
    }
    this.elapsed += dt;
    const ease = 1 - Math.exp(-9 * dt);
    this.rod.side += ((this.controlsRod ? strafe : 0) - this.rod.side) * ease;
    this.rod.lift += ((this.controlsRod ? forward : 0) - this.rod.lift) * ease;
    switch (this.state) {
      case 'casting':
        if (this.elapsed >= flightDuration) {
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
          this.appeal=(this.nearSchool ? .62:.36)+(favorite ? .18:0)+line.attraction+climate*.13;
          this.waitForBite=Math.max(2.6,(this.nearSchool?2.9:3.8)+this.random()*3.8-climate*.68-(favorite ? .32:0));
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
        if (pressed) this.change('early');
        else if (this.elapsed >= this.waitForBite) {
          this.change(this.hasInterest ? 'bite' : 'noBite');
        }
        break;
      case 'bite':
        if (this.elapsed > this.fish.window) this.change('missed');
        else if (pressed) {
          this.tension = 0.37;
          this.slackFor = 0;
          this.runPhase = this.random() * Math.PI * 2;
          this.change('hooked');
        }
        break;
      case 'hooked':
        this.reel(dt, held);
        break;
      default:
        if (pressed) this.begin(aim());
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
    const power = (.91 + .18*this.fish.kilograms/this.fish.mass[1]) * this.fish.power * (.53 + .47 * this.stamina);
    const counter = -this.rod.side * this.direction;
    const load = (held ? .30 : -.28) + power * this.surge * line.load * reel.drag + rain*.032*Math.sin(this.elapsed*5) + this.rod.lift * .25 - counter * .16;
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
    this.distance = clamp(this.distance + dt * (run - retrieval), this.cast.reach, this.cast.distance + line.reserve);
    if (this.distance >= this.cast.distance + line.reserve-.05) this.change('ranOut');
    else if (this.distance <= this.cast.reach + .01 && this.stamina <= .18) {
      this.caught++;
      this.change('landed');
    }
  }
}
