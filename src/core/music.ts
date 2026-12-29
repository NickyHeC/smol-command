/**
 * Calm music for a long watch. Written for this place and played by the code: no recording, no sample.
 * Eight slow chords in D, two minutes round. The harmony returns; the bells and the far voice over it are drawn again each time, so it never loops exactly.
 * D because the ship's own sounds (a gate, a question, a split) are G, D and A: whatever happens on screen lands in tune.
 */
export const BAR = 15, CHORDS: { bass: number; pad: number[] }[] = [
  { bass: 38, pad: [57, 61, 64, 66] }, { bass: 35, pad: [57, 62, 64, 66] }, { bass: 43, pad: [59, 62, 66, 69] }, { bass: 42, pad: [57, 62, 64, 69] },
  { bass: 40, pad: [55, 59, 62, 66] }, { bass: 43, pad: [59, 62, 64, 66] }, { bass: 45, pad: [59, 62, 64, 69] }, { bass: 38, pad: [57, 62, 64, 66] },
];
/** How full each chord is: the two minutes rise once, ease, and settle. */
const FULL = [.5, .68, .95, 1.1, .8, .66, 1, .6];
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** Notes for the bells and the voice, from D E F# A B, so none can rub against a chord. Kept to the middle of the keyboard: higher ones stood out over the chords. */
const BELLS = [62, 64, 66, 69, 71, 74, 76], FAR = [57, 59, 62, 64, 66, 69];

export class Score {
  private c: BaseAudioContext; private dry: GainNode; private wet: GainNode; private echo: GainNode; private r: number;
  constructor(c: BaseAudioContext, out: AudioNode, seed = 1) {
    this.c = c; this.r = seed >>> 0 || 1; this.dry = c.createGain(); this.dry.gain.value = .55; this.dry.connect(out);
    // A very large, soft hall: seven seconds of fading noise, darker as it fades.
    const n = Math.floor(c.sampleRate * 7), hall = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = hall.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const x = i / n, k = .5 * (1 - x) ** 2 + .03; y += ((this.rnd() * 2 - 1) - y) * k; d[i] = y * Math.exp(-5.2 * x) * Math.min(1, i / (c.sampleRate * .03)); } }
    const rev = c.createConvolver(); rev.buffer = hall; this.wet = c.createGain(); this.wet.gain.value = 1; this.wet.connect(rev).connect(out);
    this.echo = c.createGain(); const d1 = c.createDelay(2), back = c.createGain(), soft = c.createBiquadFilter(); d1.delayTime.value = .9375; back.gain.value = .42; soft.type = 'lowpass'; soft.frequency.value = 2200; this.echo.connect(d1); d1.connect(soft); soft.connect(back).connect(d1); soft.connect(this.wet);
  }
  private rnd() { this.r = (this.r + 0x6d2b79f5) >>> 0; let t = this.r; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  private osc(type: OscillatorType, f: number, t: number, end: number, to: AudioNode, cents = 0) { const o = this.c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents; o.connect(to); o.start(t); o.stop(end); return o; }
  /** A level that breathes in, holds and breathes out, always to true silence, so nothing clicks. */
  private swell(t: number, g: number, rise: number, hold: number, fall: number) { const a = this.c.createGain(), p = a.gain; p.setValueAtTime(0, t); const N = 32, up = new Float32Array(N), dn = new Float32Array(N); for (let i = 0; i < N; i++) { const s = Math.sin(i / (N - 1) * Math.PI / 2) ** 2; up[i] = g * s; dn[N - 1 - i] = g * s; } p.setValueCurveAtTime(up, t, rise); p.setValueCurveAtTime(dn, t + rise + hold, fall); return a; }
  private pan(x: number, ...to: AudioNode[]) { const p = this.c.createStereoPanner(); p.pan.value = x; for (const k of to) p.connect(k); return p; }

  /** Everything that belongs to one chord, `i` counting up for ever, starting at `t`. */
  bar(i: number, t: number) {
    const c = this.c, ch = CHORDS[i % CHORDS.length], rise = 6.5, fall = 9, end = t + BAR + fall, turn = Math.floor(i / CHORDS.length), full = FULL[i % FULL.length];
    // The pad: soft strings, opening and closing like breath.
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = .3; lp.frequency.setValueAtTime(460, t); lp.frequency.linearRampToValueAtTime(900 + 700 * full + 200 * this.rnd(), t + BAR * .6); lp.frequency.linearRampToValueAtTime(420, end); const pad = this.swell(t, .050 * full, rise, BAR - rise, fall); lp.connect(pad); pad.connect(this.dry); pad.connect(this.wet);
    ch.pad.forEach((m, k) => { const p = this.pan((k / 3 - .5) * 1.1, lp); for (const cents of [-8.5, -2, 3.5, 7]) this.osc('sawtooth', hz(m), t, end, p, cents + (this.rnd() - .5) * 4); });
    // Air above it, an octave up and barely there.
    const air = this.swell(t + 2, .008 * full, 7, 2, 11); air.connect(this.wet); for (const m of ch.pad.slice(1)) this.osc('sine', hz(m + 12), t + 2, t + 22, air, (this.rnd() - .5) * 8);
    // The ground: a deep, slow note, with enough of its octave to be heard on a laptop.
    const low = this.swell(t, .062 + .02 * full, 4, BAR - 4.5, 5); low.connect(this.dry); this.osc('sine', hz(ch.bass), t, end, low); const oct = c.createGain(); oct.gain.value = .34; oct.connect(low); this.osc('triangle', hz(ch.bass + 12), t, end, oct);
    // Bells, far apart, like lights passing.
    if (i > 0) for (let at = 2 + this.rnd() * 5; at < BAR; at += 4 + this.rnd() * 6) { const m = BELLS[Math.floor(this.rnd() * BELLS.length)]; this.bell(m, t + at, (.016 + .012 * this.rnd()) * (m > 71 ? .6 : 1)); }
    // A far voice, every other chord from the third on: two or three long notes that settle.
    if (i > 1 && (i + turn) % 2 === 0) { let k = 1 + Math.floor(this.rnd() * 4), at = t + 2.5; for (let j = 0; j < 3; j++) { const len = 3.2 + this.rnd() * 1.6; if (at + len > t + BAR + 1) break; this.voice(FAR[k], at, len); at += len * .86; k = Math.max(0, Math.min(FAR.length - 1, k + (this.rnd() < .6 ? -1 : 1))); } }
  }
  private bell(m: number, t: number, g: number) { const p = this.pan(this.rnd() * 1.4 - .7, this.wet, this.echo, this.dry); for (const [k, v, len] of [[1, 1, 5], [2, .10, 2.4]]) { const a = this.c.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g * v, t + .14); a.gain.setTargetAtTime(0, t + .14, len / 5); a.connect(p); this.osc('sine', hz(m) * k, t, t + len * 1.6, a); } }
  private voice(m: number, t: number, len: number) { const a = this.swell(t, .036, len * .42, len * .12, len * .9), end = t + len * 1.5; a.connect(this.wet); const lp = this.c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 760; lp.connect(a); const o = [this.osc('triangle', hz(m), t, end, lp, -3), this.osc('sine', hz(m), t, end, lp, 4)]; const v = this.c.createOscillator(), d = this.c.createGain(); v.frequency.value = 4.3; d.gain.setValueAtTime(0, t); d.gain.linearRampToValueAtTime(7, t + len); v.connect(d); for (const x of o) d.connect(x.detune); v.start(t); v.stop(end); }
}

/** The score, played live. Off until switched on; it fades both ways, and rests (no work at all) while off. */
export class Music {
  on = false; private c: AudioContext | null = null; private out!: GainNode; private score!: Score; private next = 0; private i = 0; private rest = 0;
  toggle() {
    this.on = !this.on; clearTimeout(this.rest);
    if (!this.c) { const c = this.c = new AudioContext(); this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination); this.score = new Score(c, this.out, Date.now()); this.next = c.currentTime + .1; setInterval(() => this.ahead(), 1000); }
    const c = this.c; void c.resume(); this.ahead(); this.out.gain.cancelScheduledValues(c.currentTime); this.out.gain.setTargetAtTime(this.on ? LEVEL : 0, c.currentTime, this.on ? 1.2 : .5);
    if (!this.on) this.rest = window.setTimeout(() => void c.suspend(), 3000);
  }
  private ahead() { const c = this.c!; if (!this.on) return; if (this.next < c.currentTime) this.next = c.currentTime + .1; while (this.next < c.currentTime + 6) { this.score.bar(this.i++, this.next); this.next += BAR; } }
}
/** Loud enough to notice when it stops, quiet enough to work beside. */
export const LEVEL = 1;
