// app.js — Focus timer state machine, HUD bindings, keyboard shortcuts, and
// coordination between the DOM HUD, the 3D scene and the Web Audio engine.

import { FocusAudioEngine, LAYER_IDS } from './audio-engine.js';
import { SanctuaryScene } from './scene.js';

const PRESETS = {
  '25-5':  { focus: 25 * 60, brk: 5 * 60,  label: '25 / 5' },
  '15-3':  { focus: 15 * 60, brk: 3 * 60,  label: '15 / 3' },
  '45-10': { focus: 45 * 60, brk: 10 * 60, label: '45 / 10' },
};

const LAYER_NAMES = { rain: 'Soft Rain', wind: 'Deep Wind', pad: 'Sanctuary Pad', binaural: 'Binaural Focus' };

const $ = (id) => document.getElementById(id);

function formatTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
}

class FocusTimer {
  constructor(presetId = '25-5') {
    this.presetId = presetId;
    this.mode = 'focus';
    this.running = false;
    this.cycles = 0;           // completed focus + break rounds
    this.duration = PRESETS[presetId].focus;
    this.remaining = this.duration;
    this.endAt = 0;
  }
  get preset() { return PRESETS[this.presetId]; }
  start() {
    if (this.running) return;
    this.running = true;
    this.endAt = performance.now() + this.remaining * 1000;
  }
  pause() {
    if (!this.running) return;
    this.remaining = Math.max(0, (this.endAt - performance.now()) / 1000);
    this.running = false;
  }
  reset() {
    this.running = false;
    this.mode = 'focus';
    this.duration = this.preset.focus;
    this.remaining = this.duration;
  }
  setPreset(id) {
    if (!PRESETS[id]) return;
    this.presetId = id;
    this.reset();
  }
  // Returns an event name when a phase ends, else null.
  tick() {
    if (!this.running) return null;
    this.remaining = Math.max(0, (this.endAt - performance.now()) / 1000);
    if (this.remaining > 0) return null;
    if (this.mode === 'focus') {
      // Focus done -> break starts automatically.
      this.mode = 'break';
      this.duration = this.preset.brk;
      this.remaining = this.duration;
      this.endAt = performance.now() + this.remaining * 1000;
      return 'breakStart';
    }
    // Break done -> round complete, pause at the start of the next focus.
    this.cycles += 1;
    this.mode = 'focus';
    this.duration = this.preset.focus;
    this.remaining = this.duration;
    this.running = false;
    return 'complete';
  }
}

// ---------------- setup ----------------

const audio = new FocusAudioEngine();
const timer = new FocusTimer('25-5');

const els = {
  status: $('status'),
  time: $('hud-time'),
  mode: $('hud-mode'),
  cycles: $('hud-cycles'),
  startPause: $('btn-start'),
  reset: $('btn-reset'),
  mute: $('btn-mute'),
  vr: $('btn-vr'),
  master: $('master-volume'),
  binaural: $('toggle-binaural'),
  beat: $('binaural-beat'),
  meter: $('level-meter'),
  panel: $('hud'),
  panelToggle: $('btn-panel'),
};

let scene = null;
let sceneError = null;
try {
  scene = new SanctuaryScene($('scene'), {
    onOrbSelect: (id) => onOrbSelect(id),
    onXRChange: (active) => onXRChange(active),
  });
} catch (e) {
  sceneError = e;
  console.warn('3D view unavailable:', e);
  $('scene-fallback').hidden = false;
}

function announce(msg) { els.status.textContent = msg; }

async function ensureAudio() {
  try { await audio.init(); } catch (e) { console.warn('Audio unavailable:', e); }
}

// ---------------- UI sync ----------------

function syncUI() {
  const t = formatTime(timer.remaining);
  els.time.textContent = t;
  els.mode.textContent = timer.mode === 'break' ? 'Break' : 'Focus';
  els.mode.dataset.mode = timer.mode;
  els.cycles.textContent = String(timer.cycles);
  els.startPause.textContent = timer.running ? 'Pause' : 'Start';
  els.startPause.setAttribute('aria-pressed', String(timer.running));
  document.title = t + ' · ' + (timer.mode === 'break' ? 'Break' : 'Focus') + ' · Spatial Focus Sanctuary';

  for (const id of LAYER_IDS) {
    const btn = $('toggle-' + id);
    const on = audio.isLayerOn(id);
    if (btn) {
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? 'On' : 'Off';
      btn.closest('.layer').dataset.on = String(on);
    }
  }
  els.mute.setAttribute('aria-pressed', String(audio.muted));
  els.mute.textContent = audio.muted ? 'Unmute' : 'Mute';

  if (scene) {
    scene.setTimerState({ remaining: timer.remaining, duration: timer.duration, mode: timer.mode, running: timer.running });
    for (const id of LAYER_IDS) scene.setLayerState(id, audio.isLayerOn(id), audio.getLayerLevel(id));
  }
}

// ---------------- actions ----------------

async function toggleRun() {
  await ensureAudio();
  if (timer.running) {
    timer.pause();
    announce('Paused.');
  } else {
    const fresh = timer.remaining >= timer.duration - 0.01;
    timer.start();
    if (fresh) audio.playChime(timer.mode === 'break' ? 'breakStart' : 'focusStart');
    announce(timer.mode === 'break' ? 'Break started.' : 'Focus started.');
  }
  syncUI();
}

function resetTimer() {
  timer.reset();
  announce('Timer reset.');
  syncUI();
}

async function toggleLayer(id) {
  await ensureAudio();
  const on = audio.toggleLayer(id);
  announce(LAYER_NAMES[id] + (on ? ' on.' : ' off.'));
  syncUI();
}

async function toggleMute() {
  await ensureAudio();
  const m = audio.toggleMute();
  announce(m ? 'Sound muted.' : 'Sound on.');
  syncUI();
}

function onOrbSelect(id) {
  if (id === 'timer') toggleRun();
  else if (LAYER_IDS.includes(id)) toggleLayer(id);
}

function setPreset(id) {
  timer.setPreset(id);
  for (const b of document.querySelectorAll('[data-preset]')) {
    b.setAttribute('aria-pressed', String(b.dataset.preset === id));
  }
  announce('Preset ' + PRESETS[id].label + '.');
  syncUI();
}

// ---------------- VR ----------------

function onXRChange(active) {
  els.vr.textContent = active ? 'Exit VR' : 'Enter VR';
  document.body.classList.toggle('in-vr', active);
  announce(active ? 'VR on.' : 'VR off.');
}

async function setupVRButton() {
  const supported = scene ? await scene.checkXRSupport() : false;
  if (supported) {
    els.vr.textContent = 'Enter VR';
    els.vr.disabled = false;
    els.vr.addEventListener('click', async () => {
      await ensureAudio();
      try {
        if (scene.renderer.xr.isPresenting) await scene.exitVR();
        else await scene.enterVR();
      } catch (e) {
        announce('Could not start VR. You can keep using Desktop 3D Mode.');
        console.warn(e);
      }
    });
  } else {
    els.vr.textContent = 'Desktop 3D Mode';
    els.vr.disabled = true;
    els.vr.title = 'WebXR VR is not available in this browser.';
  }
}

// ---------------- bindings ----------------

els.startPause.addEventListener('click', toggleRun);
els.reset.addEventListener('click', resetTimer);
els.mute.addEventListener('click', toggleMute);

for (const b of document.querySelectorAll('[data-preset]')) {
  b.addEventListener('click', () => setPreset(b.dataset.preset));
}

for (const id of LAYER_IDS) {
  const btn = $('toggle-' + id);
  const slider = $('level-' + id);
  if (btn) btn.addEventListener('click', () => toggleLayer(id));
  if (slider) {
    slider.value = String(Math.round(audio.getLayerLevel(id) * 100));
    slider.addEventListener('input', async () => {
      await ensureAudio();
      audio.setLayerLevel(id, Number(slider.value) / 100);
      if (!audio.isLayerOn(id) && Number(slider.value) > 0) audio.setLayerOn(id, true);
      syncUI();
    });
  }
}

els.master.value = String(Math.round(audio.masterVolume * 100));
els.master.addEventListener('input', async () => {
  await ensureAudio();
  audio.setMasterVolume(Number(els.master.value) / 100);
});

els.beat.addEventListener('change', async () => {
  await ensureAudio();
  const b = audio.setBinauralBeat(Number(els.beat.value));
  announce('Binaural beat set to ' + b + ' Hz.');
});

els.panelToggle.addEventListener('click', () => {
  const hidden = document.body.classList.toggle('panel-hidden');
  els.panelToggle.setAttribute('aria-expanded', String(!hidden));
  els.panelToggle.textContent = hidden ? 'Show panel' : 'Hide panel';
});

window.addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName) || '';
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Space') {
    if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT') return; // let the control handle it
    e.preventDefault();
    toggleRun();
  } else if (e.key === 'r' || e.key === 'R') {
    resetTimer();
  } else if (e.key === 'm' || e.key === 'M') {
    toggleMute();
  }
});

// Resume audio gently when returning to the tab, if it was started before.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
});

// ---------------- loop ----------------

let lastSecond = -1;
let meterTick = 0;

function frame(dt) {
  const ev = timer.tick();
  if (ev === 'breakStart') {
    audio.playChime('breakStart');
    announce('Focus done. Break time.');
  } else if (ev === 'complete') {
    audio.playChime('complete');
    announce('Round complete. Press Start for the next focus.');
  }
  const sec = Math.ceil(timer.remaining);
  if (sec !== lastSecond || ev) { lastSecond = sec; syncUI(); }

  if (scene) {
    const pose = scene.getListenerPose();
    audio.updateListener(pose.pos, pose.fwd, pose.up);
  }

  meterTick += dt;
  if (meterTick > 0.1) {
    meterTick = 0;
    const { peak } = audio.getOutputLevel();
    const db = peak > 0 ? 20 * Math.log10(peak) : -60;
    const pct = Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
    els.meter.style.width = pct.toFixed(1) + '%';
  }
}

if (scene) {
  scene.start(frame);
} else {
  // No WebGL: keep the timer and audio working with a plain interval loop.
  let prev = performance.now();
  setInterval(() => { const now = performance.now(); frame((now - prev) / 1000); prev = now; }, 50);
}

setupVRButton();
syncUI();

// Small debug/testing hook (read-only use). Handy for automated smoke tests.
window.__sanctuary = { audio, timer, scene, sceneError, getState: () => ({
  mode: timer.mode, running: timer.running, remaining: timer.remaining, cycles: timer.cycles,
  audioState: audio.ctx ? audio.ctx.state : 'none',
}) };
