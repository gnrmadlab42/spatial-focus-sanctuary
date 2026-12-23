// audio-engine.js — 100% procedural Web Audio engine for Spatial Focus Sanctuary.
// No audio files. Every sound is synthesized in the browser.
//
// Safety chain (always on):
//   layers -> master bus -> 24 Hz high-pass -> master gain -> safety limiter -> destination
// All level changes use smooth ramps (setTargetAtTime), so there are no clicks or pops.

export const LAYER_IDS = ['rain', 'wind', 'pad', 'binaural'];

// 3D positions (metres) of the sound orbs, relative to the listener's start point
// (listener starts at the origin, looking down -Z). The 3D scene uses the same table,
// so each PannerNode sits exactly where its orb is drawn.
export const ORB_POSITIONS = {
  rain:     { x: -2.4, y: 1.5, z: -2.6 }, // front-left
  wind:     { x:  2.4, y: 1.5, z: -2.6 }, // front-right
  pad:      { x: -2.8, y: 2.6, z:  2.2 }, // back-left, raised
  binaural: { x:  2.8, y: 2.6, z:  2.2 }, // back-right, raised (visual anchor only)
};

const DEFAULT_LEVELS = { rain: 0.6, wind: 0.45, pad: 0.35, binaural: 0.3 };
const DEFAULT_ON = { rain: true, wind: true, pad: true, binaural: false };
const DEFAULT_MASTER = 0.5;

const LAYER_TRIM = { rain: 1.0, wind: 0.9, pad: 0.6, binaural: 0.45 };

const RAMP = 0.12;        // seconds, time constant for normal level changes
const FADE_IN = 1.2;      // seconds, time constant when a layer turns on (gentle fade)
const FADE_OUT = 0.6;     // seconds, time constant when a layer turns off
const HIGHPASS_HZ = 24;   // nothing below 20 Hz reaches the output

// ---------- small helpers ----------

function clamp01(v) { v = Number(v); return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0; }

// Slider position (0..1) -> linear gain with a gentle curve, so the lower half
// of the slider gives fine control over quiet levels.
// (Mild curve: a squared curve made the default mix too quiet.)
function levelToGain(level) { return Math.pow(clamp01(level), 1.5); }

function ramp(param, value, ctx, tc = RAMP) {
  const t = ctx.currentTime;
  if (typeof param.cancelScheduledValues === 'function') param.cancelScheduledValues(t);
  param.setTargetAtTime(value, t, tc);
}

function setParam(param, value) {
  if (!param) return;
  if (typeof param.value !== 'undefined') param.value = value;
}

// Crossfade the end of a looping buffer into its start so the loop point is seamless.
function makeSeamlessLoop(data, fadeSamples) {
  const n = data.length;
  const f = Math.min(fadeSamples, Math.floor(n / 4));
  for (let i = 0; i < f; i++) {
    const w = i / f; // 0 -> 1
    data[n - f + i] = data[n - f + i] * (1 - w) + data[i] * w;
  }
}

function normalize(data, peak = 0.9) {
  let max = 0;
  for (let i = 0; i < data.length; i++) max = Math.max(max, Math.abs(data[i]));
  if (max > 0) { const k = peak / max; for (let i = 0; i < data.length; i++) data[i] *= k; }
}

// Paul Kellet's refined pink-noise filter (public-domain algorithm, widely published).
function makePinkBuffer(ctx, seconds = 8) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    d[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
  }
  normalize(d);
  makeSeamlessLoop(d, Math.floor(sr * 0.25));
  return buf;
}

// Brown noise: leaky integration of white noise (-6 dB per octave).
function makeBrownBuffer(ctx, seconds = 8) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    d[i] = last;
  }
  normalize(d);
  makeSeamlessLoop(d, Math.floor(sr * 0.25));
  return buf;
}

// Chime recipes. Soft attack (about 70-90 ms) so the cue never startles.
// Ratios follow a simple bell-like set (fundamental, octave, and a soft twelfth).
const CHIMES = {
  focusStart: [
    { t: 0.0, f: 523.25 },  // C5
    { t: 0.45, f: 783.99 }, // G5
  ],
  breakStart: [
    { t: 0.0, f: 659.25 },  // E5
    { t: 0.5, f: 523.25 },  // C5 (gentle falling step: time to rest)
  ],
  complete: [
    { t: 0.0, f: 523.25 },  // C5
    { t: 0.4, f: 659.25 },  // E5
    { t: 0.8, f: 783.99 },  // G5
  ],
};

export class FocusAudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.masterVolume = DEFAULT_MASTER;
    this.muted = false;
    this.layers = {};
    for (const id of LAYER_IDS) {
      this.layers[id] = { on: DEFAULT_ON[id], level: DEFAULT_LEVELS[id], gain: null };
    }
    this.binauralBeatHz = 10;
    this.binauralOsc = null;
    this.analyser = null;
    this._meterBuf = null;
  }

  get isRunning() { return !!this.ctx && this.ctx.state === 'running'; }

  // Must be called from a user gesture (click / key / VR select).
  async init() {
    if (!this.ctx) this._build();
    if (this.ctx.state !== 'running') {
      try { await this.ctx.resume(); } catch (e) { /* will retry on next gesture */ }
    }
    return this.ctx.state;
  }

  _build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC({ latencyHint: 'playback' });
    this.ctx = ctx;

    // ----- master safety chain -----
    this.masterBus = ctx.createGain();
    this.masterBus.gain.value = 1;

    // Two cascaded 24 Hz high-pass sections (24 dB/octave) keep sub-20 Hz energy out.
    this.highpass = ctx.createBiquadFilter();
    this.highpass.type = 'highpass';
    this.highpass.frequency.value = HIGHPASS_HZ;
    this.highpass.Q.value = 0.707;
    this.highpass2 = ctx.createBiquadFilter();
    this.highpass2.type = 'highpass';
    this.highpass2.frequency.value = HIGHPASS_HZ;
    this.highpass2.Q.value = 0.707;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0; // fade up from silence

    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -6;  // dB
    this.limiter.knee.value = 3;
    this.limiter.ratio.value = 20;      // limiter-like
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.25;

    // Analyser after the limiter, used only for the on-screen level meter / testing.
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this._meterBuf = new Float32Array(this.analyser.fftSize);

    this.masterBus.connect(this.highpass);
    this.highpass.connect(this.highpass2);
    this.highpass2.connect(this.masterGain);
    this.masterGain.connect(this.limiter);
    this.limiter.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // Listener starts at the origin, facing -Z.
    const L = ctx.listener;
    if (L.positionX) {
      setParam(L.positionX, 0); setParam(L.positionY, 0); setParam(L.positionZ, 0);
      setParam(L.forwardX, 0); setParam(L.forwardY, 0); setParam(L.forwardZ, -1);
      setParam(L.upX, 0); setParam(L.upY, 1); setParam(L.upZ, 0);
    } else if (L.setPosition) {
      L.setPosition(0, 0, 0);
      L.setOrientation(0, 0, -1, 0, 1, 0);
    }

    this._buildRain();
    this._buildWind();
    this._buildPad();
    this._buildBinaural();

    this.chimeBus = ctx.createGain();
    this.chimeBus.gain.value = 0.5;
    this.chimeBus.connect(this.masterBus);

    for (const id of LAYER_IDS) this._applyLayer(id, 0.01);
    this.ready = true;
    this._applyMaster(1.5); // gentle fade up from silence
  }

  _makePanner(id) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = 1.5;
    p.maxDistance = 20;
    p.rolloffFactor = 0.6;
    const pos = ORB_POSITIONS[id];
    if (p.positionX) {
      p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z;
    } else if (p.setPosition) {
      p.setPosition(pos.x, pos.y, pos.z);
    }
    p.connect(this.masterBus);
    return p;
  }

  _loopSource(buffer) {
    const s = this.ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.start();
    return s;
  }

  // Slow LFO that nudges an AudioParam. Kept well under 0.5 Hz.
  _lfo(freq, depth, target, type = 'sine') {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = depth;
    o.connect(g);
    g.connect(target);
    o.start();
    return o;
  }

  // 1. Soft Rain — pink noise, band-shaped, with slow air movement.
  _buildRain() {
    const ctx = this.ctx;
    const src = this._loopSource(makePinkBuffer(ctx));

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 220; hp.Q.value = 0.6;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 5200; lp.Q.value = 0.5;

    // Slow drift of the brightness (0.05 Hz) = gentle "air movement".
    this._lfo(0.05, 900, lp.frequency);

    // Very slow swell of level (0.03 Hz), shallow depth.
    const swell = ctx.createGain();
    swell.gain.value = 1;
    this._lfo(0.03, 0.12, swell.gain);

    const g = ctx.createGain();
    g.gain.value = 0;
    const panner = this._makePanner('rain');

    src.connect(hp); hp.connect(lp); lp.connect(swell); swell.connect(g); g.connect(panner);
    this.layers.rain.gain = g;
    this.layers.rain.trim = LAYER_TRIM.rain;
  }

  // 2. Deep Wind — brown noise, 24 Hz high-pass, warm low-pass, slow gusts.
  _buildWind() {
    const ctx = this.ctx;
    const src = this._loopSource(makeBrownBuffer(ctx));

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = HIGHPASS_HZ; hp.Q.value = 0.707;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.7;

    const gust = ctx.createGain();
    gust.gain.value = 0.85;
    this._lfo(0.04, 0.15, gust.gain);
    this._lfo(0.07, 90, lp.frequency);

    const g = ctx.createGain();
    g.gain.value = 0;
    const panner = this._makePanner('wind');

    src.connect(hp); hp.connect(lp); lp.connect(gust); gust.connect(g); g.connect(panner);
    this.layers.wind.gain = g;
    this.layers.wind.trim = LAYER_TRIM.wind;
  }

  // 3. Sanctuary Pad — warm detuned partials: C3, G3 (open fifth), C4, D4 (major 9th),
  //    plus a soft E4 colour. Low-passed, with slow breathing.
  _buildPad() {
    const ctx = this.ctx;
    const partials = [
      { f: 130.81, type: 'sine',     amp: 0.55, detune: -4 }, // C3
      { f: 130.81, type: 'triangle', amp: 0.22, detune: +5 }, // C3 detuned
      { f: 196.00, type: 'sine',     amp: 0.42, detune: +3 }, // G3
      { f: 196.00, type: 'triangle', amp: 0.14, detune: -6 }, // G3 detuned
      { f: 261.63, type: 'sine',     amp: 0.22, detune: +2 }, // C4
      { f: 293.66, type: 'sine',     amp: 0.20, detune: -3 }, // D4 (major 9th)
      { f: 329.63, type: 'sine',     amp: 0.08, detune: +4 }, // E4 (soft colour)
    ];
    const mix = ctx.createGain();
    mix.gain.value = 0.5;
    for (const p of partials) {
      const o = ctx.createOscillator();
      o.type = p.type;
      o.frequency.value = p.f;
      o.detune.value = p.detune;
      const a = ctx.createGain();
      a.gain.value = p.amp;
      o.connect(a); a.connect(mix);
      o.start();
    }

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.5;
    this._lfo(0.06, 250, lp.frequency); // slow brightness breathing

    const breathe = ctx.createGain();
    breathe.gain.value = 0.8;
    this._lfo(0.08, 0.2, breathe.gain); // ~12.5 s breath cycle

    const g = ctx.createGain();
    g.gain.value = 0;
    const panner = this._makePanner('pad');

    mix.connect(lp); lp.connect(breathe); breathe.connect(g); g.connect(panner);
    this.layers.pad.gain = g;
    this.layers.pad.trim = LAYER_TRIM.pad;
  }

  // 4. Optional Binaural layer — OFF by default, headphones required.
  //    Left ear 200 Hz, right ear 200 + beat Hz. Kept stereo and NOT sent through a
  //    PannerNode, because spatial panning would mix the ears and destroy the beat.
  _buildBinaural() {
    const ctx = this.ctx;
    const merger = ctx.createChannelMerger(2);

    const left = ctx.createOscillator();
    left.type = 'sine'; left.frequency.value = 200;
    const right = ctx.createOscillator();
    right.type = 'sine'; right.frequency.value = 200 + this.binauralBeatHz;

    const lg = ctx.createGain(); lg.gain.value = 0.5;
    const rg = ctx.createGain(); rg.gain.value = 0.5;
    left.connect(lg); lg.connect(merger, 0, 0);
    right.connect(rg); rg.connect(merger, 0, 1);
    left.start(); right.start();

    const g = ctx.createGain();
    g.gain.value = 0;
    merger.connect(g);
    g.connect(this.masterBus);

    this.binauralOsc = { left, right };
    this.layers.binaural.gain = g;
    this.layers.binaural.trim = LAYER_TRIM.binaural;
    this.layers.binaural.headphonesRequired = true;
  }

  setBinauralBeat(hz) {
    const beat = (Number(hz) === 14) ? 14 : 10;
    this.binauralBeatHz = beat;
    if (this.binauralOsc) ramp(this.binauralOsc.right.frequency, 200 + beat, this.ctx, 0.3);
    return beat;
  }

  _applyLayer(id, tc) {
    const L = this.layers[id];
    if (!L || !L.gain) return;
    const target = L.on ? levelToGain(L.level) * L.trim : 0;
    const t = tc !== undefined ? tc : (L.on ? FADE_IN : FADE_OUT);
    ramp(L.gain.gain, target, this.ctx, t);
  }

  setLayerOn(id, on) {
    if (!this.layers[id]) return false;
    this.layers[id].on = !!on;
    if (this.ready) this._applyLayer(id);
    return this.layers[id].on;
  }

  toggleLayer(id) {
    if (!this.layers[id]) return false;
    return this.setLayerOn(id, !this.layers[id].on);
  }

  setLayerLevel(id, level) {
    if (!this.layers[id]) return;
    this.layers[id].level = clamp01(level);
    if (this.ready) this._applyLayer(id, RAMP);
  }

  isLayerOn(id) { return !!(this.layers[id] && this.layers[id].on); }
  getLayerLevel(id) { return this.layers[id] ? this.layers[id].level : 0; }

  _applyMaster(tc) {
    if (!this.ready) return;
    const target = this.muted ? 0 : levelToGain(this.masterVolume);
    ramp(this.masterGain.gain, target, this.ctx, this.muted ? 0.08 : tc);
  }

  setMasterVolume(v) {
    this.masterVolume = clamp01(v);
    this._applyMaster(RAMP);
  }

  setMuted(m) {
    this.muted = !!m;
    this._applyMaster(0.15);
    return this.muted;
  }

  toggleMute() { return this.setMuted(!this.muted); }

  // 5. Transition chimes — soft-attack bell tones, centred (not spatial) so the cue is clear.
  playChime(kind) {
    if (!this.ready || this.ctx.state !== 'running') return;
    const notes = CHIMES[kind] || CHIMES.focusStart;
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.02;
    const partials = [
      { ratio: 1.0, amp: 1.0, decay: 2.6 },
      { ratio: 2.0, amp: 0.28, decay: 1.7 },
      { ratio: 3.0, amp: 0.10, decay: 1.1 },
    ];
    for (const n of notes) {
      const t0 = now + n.t;
      for (const p of partials) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = n.f * p.ratio;
        const env = ctx.createGain();
        const peak = 0.22 * p.amp;
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(peak, t0 + 0.08);           // soft attack
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08 + p.decay); // natural decay
        o.connect(env); env.connect(this.chimeBus);
        o.start(t0);
        o.stop(t0 + 0.1 + p.decay);
        o.onended = () => { try { o.disconnect(); env.disconnect(); } catch (e) {} };
      }
    }
  }

  // Copy the camera / XR head pose into the AudioListener. Call once per frame.
  // pos, fwd, up: {x, y, z}
  updateListener(pos, fwd, up) {
    if (!this.ready || !pos || !fwd || !up) return;
    const L = this.ctx.listener;
    const t = this.ctx.currentTime;
    if (L.positionX) {
      L.positionX.setTargetAtTime(pos.x, t, 0.02);
      L.positionY.setTargetAtTime(pos.y, t, 0.02);
      L.positionZ.setTargetAtTime(pos.z, t, 0.02);
      L.forwardX.setTargetAtTime(fwd.x, t, 0.02);
      L.forwardY.setTargetAtTime(fwd.y, t, 0.02);
      L.forwardZ.setTargetAtTime(fwd.z, t, 0.02);
      L.upX.setTargetAtTime(up.x, t, 0.02);
      L.upY.setTargetAtTime(up.y, t, 0.02);
      L.upZ.setTargetAtTime(up.z, t, 0.02);
    } else if (L.setPosition) {
      L.setPosition(pos.x, pos.y, pos.z);
      L.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
    }
  }

  // Output level after the limiter (RMS and peak, linear 0..1). For the meter / tests.
  getOutputLevel() {
    if (!this.analyser) return { rms: 0, peak: 0 };
    this.analyser.getFloatTimeDomainData(this._meterBuf);
    let sum = 0, peak = 0;
    for (let i = 0; i < this._meterBuf.length; i++) {
      const v = this._meterBuf[i];
      sum += v * v;
      peak = Math.max(peak, Math.abs(v));
    }
    return { rms: Math.sqrt(sum / this._meterBuf.length), peak };
  }
}
