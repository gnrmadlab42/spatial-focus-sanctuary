// scene.js — Three.js + WebXR 3D Sanctuary Room for Spatial Focus Sanctuary.
// Desktop: mouse/touch drag to look around, click orbs. VR (PICO Browser): controller laser + trigger.
//
// Visual safety: every breathing / glow motion is slower than 0.5 Hz (far below the 3 Hz limit).
// A solid floor platform and a horizon ring give a stable reference to reduce VR discomfort.

import * as THREE from 'three';
import { ORB_POSITIONS } from './audio-engine.js';

const FOCUS_COLORS = { core: new THREE.Color('#4f6bd8'), glow: new THREE.Color('#3fd1c5'), ring: new THREE.Color('#6fe3d8') };
const BREAK_COLORS = { core: new THREE.Color('#d99a4e'), glow: new THREE.Color('#9fd3a8'), ring: new THREE.Color('#f2c27a') };

const TIMER_POS = new THREE.Vector3(0, 1.5, -2.6);

const SOUND_ORBS = [
  { id: 'rain',     label: 'Soft Rain' },
  { id: 'wind',     label: 'Deep Wind' },
  { id: 'pad',      label: 'Sanctuary Pad' },
  { id: 'binaural', label: 'Binaural (optional)' },
];

function formatTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

// ---------- canvas textures ----------

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeLabelTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.font = '600 52px Verdana, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const w = Math.min(480, g.measureText(text).width + 56);
  g.fillStyle = 'rgba(10, 14, 32, 0.78)';
  g.beginPath();
  g.roundRect((512 - w) / 2, 20, w, 88, 30);
  g.fill();
  g.fillStyle = '#f3f1ea';
  g.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

class TimerReadout {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512; this.canvas.height = 320;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.last = '';
  }
  draw(text, mode, running, accent) {
    const key = text + '|' + mode + '|' + running + '|' + accent;
    if (key === this.last) return;
    this.last = key;
    const g = this.ctx;
    g.clearRect(0, 0, 512, 320);
    g.fillStyle = 'rgba(8, 11, 26, 0.62)';
    g.beginPath();
    g.roundRect(16, 16, 480, 288, 48);
    g.fill();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#f7f5ef';
    g.font = '700 132px Verdana, system-ui, sans-serif';
    g.fillText(text, 256, 140);
    g.fillStyle = accent;
    g.font = '600 48px Verdana, system-ui, sans-serif';
    g.fillText(mode + (running ? '' : '  ·  PAUSED'), 256, 250);
    this.texture.needsUpdate = true;
  }
}

// ---------- progress ring shader (a torus whose arc fills with progress) ----------

function makeProgressMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uColor: { value: color.clone() },
      uTrack: { value: new THREE.Color('#2a3158') },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uProgress;
      uniform vec3 uColor;
      uniform vec3 uTrack;
      varying vec2 vUv;
      void main() {
        // TorusGeometry: uv.x runs around the ring. Start at the top and go clockwise.
        float a = fract(0.25 - vUv.x + 1.0);
        float filled = step(a, uProgress);
        vec3 col = mix(uTrack, uColor, filled);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

export class SanctuaryScene {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} handlers  { onOrbSelect(id), onHoverChange(), onXRChange(active) }
   */
  constructor(canvas, handlers = {}) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType('local-floor');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#070a1a');
    this.scene.fog = new THREE.Fog('#070a1a', 14, 40);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 200);
    // A "rig" holds the desktop camera. In VR the headset moves the camera inside the rig.
    this.rig = new THREE.Group();
    this.rig.add(this.camera);
    this.scene.add(this.rig);
    // Desktop: step back so the timer orb, the front sound orbs and the floor all fit.
    // In VR the headset pose replaces this, and it is restored on VR exit.
    this.desktopCamZ = 1.8;
    this.camera.position.set(0, 1.6, this.desktopCamZ);

    this.glowTex = makeGlowTexture();
    this.clickable = [];
    this.orbs = {};

    this._buildLights();
    this._buildDome();
    this._buildFloor();
    this._buildTimerOrb();
    this._buildSoundOrbs();
    this._buildControllers();
    this._bindDesktopInput();

    this.state = {
      remaining: 25 * 60, duration: 25 * 60, mode: 'focus', running: false,
      layers: {
        rain: { on: true, level: 0.6 }, wind: { on: true, level: 0.45 },
        pad: { on: true, level: 0.35 }, binaural: { on: false, level: 0.3 },
      },
    };
    this.modeMix = 0; // 0 = focus colours, 1 = break colours

    // Desktop view: start looking slightly down toward the timer orb.
    this.yaw = 0;
    this.pitch = -0.1;
    this._applyDesktopLook();

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-10, -10);
    this.hovered = null;
    this.clock = new THREE.Clock();
    this.elapsed = 0;

    this._tmpPos = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpFwd = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
    this._tmpMat = new THREE.Matrix4();

    this.xrSupported = false;
    this.session = null;

    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
    this.resize();

    this.renderer.xr.addEventListener('sessionstart', () => {
      this.handlers.onXRChange && this.handlers.onXRChange(true);
    });
    this.renderer.xr.addEventListener('sessionend', () => {
      this.session = null;
      this.camera.position.set(0, 1.6, this.desktopCamZ);
      this._applyDesktopLook();
      this.handlers.onXRChange && this.handlers.onXRChange(false);
    });
  }

  // ---------- building ----------

  _buildLights() {
    this.scene.add(new THREE.HemisphereLight('#8f9bd6', '#1a1c30', 0.9));
    const key = new THREE.DirectionalLight('#cfd6ff', 0.6);
    key.position.set(2, 5, 3);
    this.scene.add(key);
  }

  _buildDome() {
    // Twilight gradient sky dome.
    const geo = new THREE.SphereGeometry(60, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color('#05071a') },
        uMid: { value: new THREE.Color('#141a3d') },
        uHorizon: { value: new THREE.Color('#2b2a55') },
      },
      vertexShader: /* glsl */`
        varying float vH;
        void main() {
          vH = normalize(position).y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon;
        varying float vH;
        void main() {
          float h = clamp(vH, -0.2, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(-0.05, 0.25, h));
          col = mix(col, uTop, smoothstep(0.2, 0.9, h));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.scene.add(new THREE.Mesh(geo, mat));

    // Stars (static; no twinkle, to keep the view calm).
    const N = 1400;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const u = Math.random(), v = Math.random();
      const theta = 2 * Math.PI * u;
      const y = 0.02 + 0.98 * v; // upper hemisphere only
      const r = Math.sqrt(1 - y * y);
      const R = 55;
      pos[i * 3] = R * r * Math.cos(theta);
      pos[i * 3 + 1] = R * y;
      pos[i * 3 + 2] = R * r * Math.sin(theta);
      const b = 0.55 + Math.random() * 0.45;
      c.setHSL(0.6 + Math.random() * 0.1, 0.25, b * 0.8);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const sm = new THREE.PointsMaterial({ size: 0.35, vertexColors: true, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false });
    this.scene.add(new THREE.Points(sg, sm));
  }

  _buildFloor() {
    // Ground far below the platform (stable dark base).
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(60, 64),
      new THREE.MeshStandardMaterial({ color: '#0b0e22', roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    this.scene.add(ground);

    // Grounded circular platform the user stands on.
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.4, 0.12, 72),
      new THREE.MeshStandardMaterial({ color: '#1b2144', roughness: 0.85, metalness: 0.05 })
    );
    platform.position.y = -0.06;
    this.scene.add(platform);

    // Subtle floor rings (static reference lines).
    for (const r of [1.2, 2.4, 3.6]) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.012, r + 0.012, 96),
        new THREE.MeshBasicMaterial({ color: '#3a4278', transparent: true, opacity: 0.55, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.002;
      this.scene.add(ring);
    }

    // Platform edge ring.
    const edge = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 0.025, 8, 128),
      new THREE.MeshBasicMaterial({ color: '#5964a8' })
    );
    edge.rotation.x = Math.PI / 2;
    edge.position.y = 0.0;
    this.scene.add(edge);

    // Horizon ring far away: a steady horizon line for comfort.
    const horizon = new THREE.Mesh(
      new THREE.TorusGeometry(30, 0.08, 8, 160),
      new THREE.MeshBasicMaterial({ color: '#4b4f86', transparent: true, opacity: 0.7 })
    );
    horizon.rotation.x = Math.PI / 2;
    horizon.position.y = 0.0;
    this.scene.add(horizon);
  }

  _buildTimerOrb() {
    const group = new THREE.Group();
    group.position.copy(TIMER_POS);
    this.scene.add(group);
    this.timerGroup = group;

    // Glass orb.
    const glass = new THREE.MeshPhysicalMaterial({
      color: FOCUS_COLORS.core.clone(),
      roughness: 0.15,
      metalness: 0.0,
      transparent: true,
      opacity: 0.55,
      clearcoat: 0.6,
      emissive: FOCUS_COLORS.glow.clone(),
      emissiveIntensity: 0.25,
    });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.62, 48, 32), glass);
    orb.userData.orbId = 'timer';
    group.add(orb);
    this.timerOrb = orb;
    this.timerGlass = glass;
    this.clickable.push(orb);

    // Inner glow.
    const inner = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 32, 24),
      new THREE.MeshBasicMaterial({ color: FOCUS_COLORS.glow.clone(), transparent: true, opacity: 0.35 })
    );
    group.add(inner);
    this.timerInner = inner;

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTex, color: FOCUS_COLORS.glow.clone(), transparent: true, opacity: 0.45,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    halo.scale.set(2.6, 2.6, 1);
    group.add(halo);
    this.timerHalo = halo;

    // Progress ring around the orb, facing the user.
    this.progressMat = makeProgressMaterial(FOCUS_COLORS.ring);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.035, 12, 160), this.progressMat);
    group.add(ring);
    this.progressRing = ring;

    // Readout panel just below the orb, facing the user.
    this.readout = new TimerReadout();
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.96, 0.6),
      new THREE.MeshBasicMaterial({ map: this.readout.texture, transparent: true, depthWrite: false })
    );
    panel.position.set(0, -0.02, 0.66);
    group.add(panel);
    this.readoutPanel = panel;

    // Small stand so the orb feels grounded.
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.08, 0.9, 16),
      new THREE.MeshStandardMaterial({ color: '#2a315e', roughness: 0.7 })
    );
    stand.position.set(0, -1.05, 0);
    group.add(stand);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.06, 32),
      new THREE.MeshStandardMaterial({ color: '#242a52', roughness: 0.8 })
    );
    base.position.set(0, -1.47, 0);
    group.add(base);
  }

  _buildSoundOrbs() {
    for (const def of SOUND_ORBS) {
      const p = ORB_POSITIONS[def.id];
      const group = new THREE.Group();
      group.position.set(p.x, p.y, p.z);
      this.scene.add(group);

      const mat = new THREE.MeshStandardMaterial({
        color: '#39427a', emissive: '#6f7fd6', emissiveIntensity: 0.2,
        roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.92,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 32, 24), mat);
      mesh.userData.orbId = def.id;
      group.add(mesh);
      this.clickable.push(mesh);

      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glowTex, color: '#8f9cf0', transparent: true, opacity: 0.25,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      halo.scale.set(1.1, 1.1, 1);
      group.add(halo);

      const label = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeLabelTexture(def.label), transparent: true, depthWrite: false, opacity: 0.9,
      }));
      label.scale.set(1.2, 0.3, 1);
      label.position.set(0, -0.48, 0);
      group.add(label);

      this.orbs[def.id] = { group, mesh, mat, halo, label, hover: 0, phase: Math.random() * Math.PI * 2 };
    }
  }

  _buildControllers() {
    this.controllers = [];
    for (let i = 0; i < 2; i++) {
      const c = this.renderer.xr.getController(i);
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
        new THREE.LineBasicMaterial({ color: '#b9c4ff', transparent: true, opacity: 0.7 })
      );
      line.scale.z = 6;
      c.add(line);
      c.userData.line = line;
      c.addEventListener('selectstart', () => this._onControllerSelect(c));
      this.rig.add(c);
      this.controllers.push(c);
    }
  }

  // ---------- desktop input ----------

  _bindDesktopInput() {
    const el = this.canvas;
    let dragging = false, moved = 0, lastX = 0, lastY = 0, pid = null;

    el.addEventListener('pointerdown', (e) => {
      if (this.renderer.xr.isPresenting) return;
      dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY; pid = e.pointerId;
      try { el.setPointerCapture(pid); } catch (err) {}
    });
    el.addEventListener('pointermove', (e) => {
      if (this.renderer.xr.isPresenting) return;
      this._setPointerFromEvent(e);
      if (!dragging) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 5) {
        this.yaw += dx * 0.0045;
        this.pitch += dy * 0.0035;
        this.pitch = Math.max(-1.1, Math.min(1.0, this.pitch));
        this._applyDesktopLook();
        el.style.cursor = 'grabbing';
      }
    });
    const end = (e) => {
      if (!dragging) return;
      dragging = false;
      el.style.cursor = 'grab';
      try { el.releasePointerCapture(pid); } catch (err) {}
      if (moved <= 5 && !this.renderer.xr.isPresenting) {
        this._setPointerFromEvent(e);
        const hit = this._pickFromPointer();
        if (hit) this._select(hit);
      }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', () => { dragging = false; });
    el.style.cursor = 'grab';
    el.style.touchAction = 'none';
  }

  _setPointerFromEvent(e) {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  }

  _applyDesktopLook() {
    this.camera.rotation.set(0, 0, 0);
    this.camera.rotateY(this.yaw);
    this.camera.rotateX(this.pitch);
  }

  _pickFromPointer() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickable, false);
    return hits.length ? hits[0].object.userData.orbId : null;
  }

  _controllerRay(c) {
    this._tmpMat.identity().extractRotation(c.matrixWorld);
    this.raycaster.ray.origin.setFromMatrixPosition(c.matrixWorld);
    this.raycaster.ray.direction.set(0, 0, -1).applyMatrix4(this._tmpMat);
  }

  _onControllerSelect(c) {
    c.updateMatrixWorld(true);
    this._controllerRay(c);
    const hits = this.raycaster.intersectObjects(this.clickable, false);
    if (hits.length) this._select(hits[0].object.userData.orbId);
  }

  _select(id) {
    this.handlers.onOrbSelect && this.handlers.onOrbSelect(id);
  }

  _updateHover() {
    let hit = null;
    if (this.renderer.xr.isPresenting) {
      let best = Infinity;
      for (const c of this.controllers) {
        if (!c.visible) continue;
        this._controllerRay(c);
        const hits = this.raycaster.intersectObjects(this.clickable, false);
        if (hits.length && hits[0].distance < best) { best = hits[0].distance; hit = hits[0].object.userData.orbId; }
      }
    } else {
      hit = this._pickFromPointer();
    }
    if (hit !== this.hovered) {
      this.hovered = hit;
      if (!this.renderer.xr.isPresenting) this.canvas.style.cursor = hit ? 'pointer' : 'grab';
    }
  }

  // ---------- WebXR ----------

  async checkXRSupport() {
    if (!('xr' in navigator) || !navigator.xr || !navigator.xr.isSessionSupported) return false;
    try { this.xrSupported = await navigator.xr.isSessionSupported('immersive-vr'); }
    catch (e) { this.xrSupported = false; }
    return this.xrSupported;
  }

  async enterVR() {
    if (!this.xrSupported) return false;
    const opts = { optionalFeatures: ['local-floor', 'bounded-floor'] };
    const session = await navigator.xr.requestSession('immersive-vr', opts);
    this.session = session;
    await this.renderer.xr.setSession(session);
    return true;
  }

  async exitVR() {
    const s = this.renderer.xr.getSession();
    if (s) await s.end();
  }

  // ---------- state from app ----------

  setTimerState(s) { Object.assign(this.state, s); }

  setLayerState(id, on, level) {
    if (this.state.layers[id]) {
      if (on !== undefined) this.state.layers[id].on = !!on;
      if (level !== undefined) this.state.layers[id].level = level;
    }
  }

  // Head pose for the audio listener.
  getListenerPose() {
    const cam = this.renderer.xr.isPresenting ? this.renderer.xr.getCamera() : this.camera;
    cam.updateMatrixWorld();
    cam.getWorldPosition(this._tmpPos);
    cam.getWorldQuaternion(this._tmpQuat);
    this._tmpFwd.set(0, 0, -1).applyQuaternion(this._tmpQuat);
    this._tmpUp.set(0, 1, 0).applyQuaternion(this._tmpQuat);
    return {
      pos: { x: this._tmpPos.x, y: this._tmpPos.y, z: this._tmpPos.z },
      fwd: { x: this._tmpFwd.x, y: this._tmpFwd.y, z: this._tmpFwd.z },
      up: { x: this._tmpUp.x, y: this._tmpUp.y, z: this._tmpUp.z },
    };
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  // ---------- frame ----------

  start(onFrame) {
    this.renderer.setAnimationLoop(() => {
      const dt = Math.min(0.1, this.clock.getDelta());
      this.elapsed += dt;
      this._update(dt);
      onFrame && onFrame(dt);
      this.renderer.render(this.scene, this.camera);
    });
  }

  _update(dt) {
    const t = this.elapsed;
    const motion = this.reducedMotion ? 0.25 : 1.0;
    const st = this.state;

    // Mode colour blend: slow, about 2 seconds.
    const target = st.mode === 'break' ? 1 : 0;
    this.modeMix += (target - this.modeMix) * Math.min(1, dt * 1.2);
    const m = this.modeMix;

    const core = FOCUS_COLORS.core.clone().lerp(BREAK_COLORS.core, m);
    const glow = FOCUS_COLORS.glow.clone().lerp(BREAK_COLORS.glow, m);
    const ringC = FOCUS_COLORS.ring.clone().lerp(BREAK_COLORS.ring, m);

    // Timer orb breathing: 0.12 Hz (one breath about every 8 s), gentle.
    const breath = Math.sin(2 * Math.PI * 0.12 * t) * motion;
    this.timerOrb.scale.setScalar(1 + 0.025 * breath);
    this.timerGlass.color.copy(core);
    this.timerGlass.emissive.copy(glow);
    const timerHover = this.hovered === 'timer' ? 1 : 0;
    this.timerGlass.emissiveIntensity = 0.22 + 0.08 * breath + 0.25 * timerHover + (st.running ? 0.08 : 0);
    this.timerInner.material.color.copy(glow);
    this.timerInner.material.opacity = 0.3 + 0.08 * breath;
    this.timerHalo.material.color.copy(glow);
    this.timerHalo.material.opacity = 0.38 + 0.08 * breath + 0.15 * timerHover;
    this.timerHalo.scale.setScalar(2.6 + 0.12 * breath);

    // Progress ring.
    const progress = st.duration > 0 ? 1 - st.remaining / st.duration : 0;
    this.progressMat.uniforms.uProgress.value = Math.min(1, Math.max(0, progress));
    this.progressMat.uniforms.uColor.value.copy(ringC);

    // Readout.
    const accent = '#' + ringC.getHexString();
    this.readout.draw(formatTime(st.remaining), st.mode === 'break' ? 'BREAK' : 'FOCUS', st.running, accent);

    // Sound orbs: breathe at 0.1 Hz, size and glow follow the active level.
    for (const def of SOUND_ORBS) {
      const o = this.orbs[def.id];
      const L = st.layers[def.id];
      const active = L.on ? L.level : 0;
      const b = Math.sin(2 * Math.PI * 0.1 * t + o.phase) * motion;
      o.hover += ((this.hovered === def.id ? 1 : 0) - o.hover) * Math.min(1, dt * 6);
      const s = 0.85 + 0.35 * active + 0.05 * b * (0.3 + active) + 0.12 * o.hover;
      o.mesh.scale.setScalar(s);
      o.mat.emissiveIntensity = (L.on ? 0.25 + 0.7 * active : 0.06) + 0.06 * b + 0.4 * o.hover;
      o.mat.color.set(L.on ? '#46508f' : '#23284a');
      o.halo.scale.setScalar((1.0 + 0.9 * active) * (1 + 0.04 * b) + 0.2 * o.hover);
      o.halo.material.opacity = (L.on ? 0.18 + 0.35 * active : 0.05) + 0.2 * o.hover;
      o.label.material.opacity = L.on ? 0.95 : 0.55;
    }

    this._updateHover();
  }
}
