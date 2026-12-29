/** All sound is made here, from oscillators and noise. Silent until switched on, and it says only what has just happened. */
export class Sound {
  on = false; private c: AudioContext | null = null; private out!: GainNode; private room!: GainNode; private noise!: AudioBuffer;
  toggle() { this.on = !this.on; if (this.on && !this.c) this.build(); if (this.c) { void this.c.resume(); this.out.gain.setTargetAtTime(this.on ? .5 : 0, this.c.currentTime, .25); } }
  private build() {
    const c = this.c = new AudioContext(); this.out = c.createGain(); this.out.gain.value = 0; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate); const d = this.noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * .98 + (Math.random() * 2 - 1) * .02; d[i] = b * 9; }
    // The room: air handling and a very low hum, as heard from inside the town. There is no sound outside.
    this.room = c.createGain(); this.room.gain.value = .10; this.room.connect(this.out); const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 210; n.connect(f).connect(this.room); n.start(); for (const [hz, g] of [[46, .5], [69.2, .22], [92.4, .10]]) { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = hz; a.gain.value = g; o.connect(a).connect(this.room); o.start(); }
  }
  private tone(hz: number, at: number, len: number, g: number, type: OscillatorType = 'sine', to?: number) { if (!this.on || !this.c) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(hz, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .012); a.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(a).connect(this.out); o.start(t); o.stop(t + len + .05); }
  private air(at: number, len: number, g: number, f0: number, f1: number, rise = .3) { if (!this.on || !this.c) return; const c = this.c, t = c.currentTime + at, n = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); n.buffer = this.noise; n.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + len * rise); a.gain.linearRampToValueAtTime(0, t + len); n.connect(f).connect(a).connect(this.out); n.start(t); n.stop(t + len); }
  tick() { this.tone(1250, 0, .05, .05); } whoosh() { this.air(0, 2.8, .30, 160, 900, .7); }
  launch() { this.tone(70, .9, .22, .5, 'triangle', 42); this.tone(64, 1.05, .22, .4, 'triangle', 40); this.air(3.0, 11, .85, 90, 420, .35); }
  split() { for (let i = 0; i < 3; i++) this.tone(392 * Math.pow(1.5, i), i * .16, 1.6, .10); this.air(0, 5, .25, 300, 1400, .5); }
  gate(ok: boolean) { if (ok) { this.tone(784, 0, .5, .10); this.tone(1176, .05, .5, .05); } else { this.tone(196, 0, .5, .16, 'triangle'); this.tone(185, .18, .6, .16, 'triangle'); } }
  ask() { this.tone(587, 0, .5, .13); this.tone(880, .16, .9, .13); } dark() { this.tone(220, 0, 1.6, .16, 'triangle', 73); }
}
