export class WorldAudio {
  start() {
    if (!this.context && typeof AudioContext !== 'undefined') {
      this.context = new AudioContext();
      const { context } = this;
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      const foam = context.createBufferSource();
      const low = context.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 175;
      this.filter=context.createBiquadFilter();
      this.filter.type='lowpass';
      this.filter.frequency.value=18000;
      this.filter.connect(context.destination);
      this.breath=context.createGain();
      this.breath.gain.value=0;
      const hiss=context.createBiquadFilter();
      hiss.type='bandpass';
      hiss.frequency.value=645;
      foam.connect(hiss).connect(this.breath).connect(context.destination);
      this.water = context.createGain();
      this.water.gain.value = 0;
      this.rumble=context.createGain();
      this.rumble.gain.value=0;
      low.connect(this.rumble).connect(this.filter);
      foam.buffer = buffer;
      foam.loop = true;
      foam.connect(low).connect(this.water).connect(context.destination);
      foam.start();
    }
    this.context?.resume().catch(() => {});
  }

  tone(from, to, duration, volume, type = 'sine') {
    if (this.context?.state !== 'running') return;
    const audio = this.context;
    const time = audio.currentTime;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, time);
    oscillator.frequency.exponentialRampToValueAtTime(to, time + duration);
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
    oscillator.connect(gain).connect(this.filter);
    oscillator.start(time);
    oscillator.stop(time + duration);
  }

  update(time, fishing, depth, stroke, dive) {
    const { state, reeling, tension, elapsed, waitForBite, hasInterest } = fishing;
    if (state === 'bite' && state !== this.previous) this.tone(420, 110, .13, .055, 'triangle');
    if (state === 'waiting' && hasInterest && waitForBite - elapsed < .7 && time > (this.nextClick ?? 0)) {
      this.tone(285, 110, .09, .023, 'triangle');
      this.nextClick = time + .28;
    }
    if (state === 'hooked' && reeling && time > (this.nextClick ?? 0)) {
      this.tone(140 + tension * 340, 105 + tension * 190, .045, .022, 'triangle');
      this.nextClick = time + .072 + tension * .035;
    }
    if(this.context){
      const now=this.context.currentTime;
      if(this.submerged!==dive.submerged || time>=(this.nextMix??0)){
        this.submerged=dive.submerged;
        this.filter.frequency.setTargetAtTime(dive.submerged?220+530*Math.exp(-depth*.16):18000,now,.085);
        this.water.gain.setTargetAtTime(dive.submerged ? .16+Math.min(2,stroke)*.026:0,now,.16);
        this.nextMix=time+.12;
      }
      if(dive.exhale){
        const g=this.breath.gain;
        g.cancelScheduledValues(now);
        g.setValueAtTime(.001,now);
        g.linearRampToValueAtTime(.068,now+.18);
        g.exponentialRampToValueAtTime(.001,now+.92);
        this.tone(118,49,.55,.03);
        this.tone(280,460,.15,.021);
      }
      if(dive.warning)this.tone(340,165,.54,.062);
    }
    this.previous = state;
  }

  thunder() {
    if(!this.rumble)return;
    const gain=this.rumble.gain, now=this.context.currentTime;
    gain.setValueAtTime(0,now);
    gain.linearRampToValueAtTime(.95,now+.09);
    gain.linearRampToValueAtTime(.36,now+.48);
    gain.linearRampToValueAtTime(.64,now+.67);
    gain.exponentialRampToValueAtTime(.001,now+3.6);
  }

  quiet() {
    if(this.rumble){
      this.rumble.gain.cancelScheduledValues(this.context.currentTime);
      this.rumble.gain.setTargetAtTime(0,this.context.currentTime,.07);
    }
    this.nextMix=0;
    if(this.breath){
      this.breath.gain.cancelScheduledValues(this.context.currentTime);
      this.breath.gain.setTargetAtTime(0,this.context.currentTime,.05);
    }
    this.water?.gain.setTargetAtTime(0, this.context.currentTime, .12);
  }
}
