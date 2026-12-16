// File: cricket3d.js
// 3D Cricket Stadium Scene + Global window.Cricket3D controller
// Works both in player3d.html and inside your main index.html (#cricket3d-viewport).

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CricketPlayer3D } from './player3d.js';

class Cricket3DStudio {
  constructor() {
    this.container = null;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.player = null;
    this.clock = new THREE.Clock();
    this.statusEl = null;
    this.started = false;
  }

  async init(containerId = 'cricket3d-viewport', options = {}) {
    this.container = document.getElementById(containerId);
    if (!this.container || this.started) return;
    this.started = true;

    const showInlineHUD = options.showInlineHUD !== undefined
      ? options.showInlineHUD
      : !document.getElementById('studio-controls');

    this.container.style.position = 'relative';
    this.container.style.overflow = 'hidden';

    // 1. Scene, Camera & Renderer
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.Fog(0x0f172a, 10, 28);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || 420;
    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    this.camera.position.set(0, 1.55, 3.8);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0.95, 0);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.update();

    // 2. Build Pitch, Stumps & Lights
    this.buildStadium();

    // 3. Status overlay
    this.statusEl = document.getElementById('status-bar');
    if (!this.statusEl) {
      this.statusEl = document.createElement('div');
      Object.assign(this.statusEl.style, {
        position: 'absolute', top: '10px', left: '10px', zIndex: '5',
        background: 'rgba(15,23,42,0.84)', color: '#e2e8f0',
        padding: '7px 11px', borderRadius: '8px', fontSize: '12px',
        border: '1px solid rgba(148,163,184,0.25)', maxWidth: '88%'
      });
      this.container.appendChild(this.statusEl);
    }

    if (showInlineHUD) {
      this.buildInlineHUD();
    }

    // 4. Create 3D Player
    this.player = new CricketPlayer3D({
      basePath: './animations/',
      jersey: '#1d4ed8',
      accent: '#facc15',
      pants: '#0f172a',
      helmet: '#1e3a8a',
      onStatus: (msg) => {
        if (this.statusEl) this.statusEl.textContent = msg;
      },
      onClipLoaded: (name, ok) => {
        const badge = document.getElementById('st-' + name);
        if (badge) {
          badge.textContent = ok ? 'LOADED' : 'WAIT';
          badge.className = 'badge ' + (ok ? 'ok' : 'wait');
        }
      }
    });

    this.scene.add(this.player.group);
    await this.player.loadAll();

    // Keep canvas sharp on orientation / container changes
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(this.container);
    window.addEventListener('resize', () => this.resize());

    // Keyboard shortcuts (1-4)
    window.addEventListener('keydown', (e) => {
      if (e.key === '1') this.play('idle');
      if (e.key === '2') this.play('running');
      if (e.key === '3') this.play('batting');
      if (e.key === '4') this.play('throw');
    });

    this.animate();
  }

  buildStadium() {
    this.scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 1.15));

    const sun = new THREE.DirectionalLight(0xffffff, 2.0);
    sun.position.set(4, 8, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    this.scene.add(sun);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(15, 48),
      new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.9 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 10),
      new THREE.MeshStandardMaterial({ color: 0xd6b88a, roughness: 0.95 })
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.005;
    pitch.receiveShadow = true;
    this.scene.add(pitch);

    // Crease line
    const crease = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    crease.rotation.x = -Math.PI / 2;
    crease.position.set(0, 0.008, 0.25);
    this.scene.add(crease);

    // 3 Wooden Stumps + Bails behind batsman
    const stumpMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.5 });
    [-0.11, 0, 0.11].forEach((x) => {
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.72, 10), stumpMat);
      stump.position.set(x, 0.36, -0.95);
      stump.castShadow = true;
      this.scene.add(stump);
    });
    const bail = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.23, 8), stumpMat);
    bail.rotation.z = Math.PI / 2;
    bail.position.set(0, 0.73, -0.95);
    this.scene.add(bail);
  }

  buildInlineHUD() {
    const bar = document.createElement('div');
    Object.assign(bar.style, {
      position: 'absolute', bottom: '10px', left: '50%', transform: 'translateX(-50%)',
      zIndex: '5', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '6px',
      background: 'rgba(15,23,42,0.85)', padding: '6px 8px', borderRadius: '10px',
      border: '1px solid rgba(148,163,184,0.25)', width: '92%', maxWidth: '520px'
    });

    const btnStyle = 'background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:6px;padding:6px 10px;font-size:12px;cursor:pointer;font-weight:600;';
    bar.innerHTML = `
      <button style="${btnStyle}" data-act="idle">Idle</button>
      <button style="${btnStyle}" data-act="running">Running</button>
      <button style="${btnStyle}" data-act="batting">Batting</button>
      <button style="${btnStyle}" data-act="throw">Throw</button>
      <button style="${btnStyle}" data-kit="blue">Blue Kit</button>
      <button style="${btnStyle}" data-kit="green">Green Kit</button>
      <button style="${btnStyle}" data-kit="white">Test White</button>
      <button style="${btnStyle}" data-bot="toggle">Bot Full Uniform</button>
    `;

    bar.addEventListener('click', (e) => {
      const act = e.target.getAttribute('data-act');
      const kit = e.target.getAttribute('data-kit');
      const bot = e.target.getAttribute('data-bot');
      if (act) this.play(act);
      if (kit === 'blue') this.setUniform('#1d4ed8', '#facc15', '#0f172a', '#1e3a8a');
      if (kit === 'green') this.setUniform('#15803d', '#fde047', '#14532d', '#14532d');
      if (kit === 'white') this.setUniform('#f8fafc', '#1e3a8a', '#e2e8f0', '#1e3a8a');
      if (bot && this.player) {
        this.player.applyUniform({ fullBody: !this.player.uniform.fullBody });
      }
    });

    this.container.appendChild(bar);
  }

  play(name, opts) {
    if (!this.player) return;
    // Automatically hide bat during Throw animation
    const batCheckbox = document.getElementById('toggle-bat');
    const userWantsBat = batCheckbox ? batCheckbox.checked : true;
    this.player.setBatVisible(name === 'throw' ? false : userWantsBat);

    const ok = this.player.play(name, opts);
    if (ok) {
      document.querySelectorAll('[data-anim-btn]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-anim-btn') === name);
      });
    } else if (this.statusEl) {
      this.statusEl.textContent = `Pehle animations/${name}.fbx upload ya load karein.`;
    }
  }

  setUniform(jersey, accent, pants, helmet, fullBody) {
    if (!this.player) return;
    const opts = { jersey, accent, pants, helmet: helmet || jersey };
    if (typeof fullBody === 'boolean') opts.fullBody = fullBody;
    this.player.applyUniform(opts);
  }

  loadLocalFBX(name, file) {
    if (!this.player || !file) return;
    this.player.loadLocalFile(name, file);
  }

  // Trigger animations from match-engine.js based on ball result
  onBallOutcome(outcome) {
    if (!this.player) return;
    if (outcome === 'W' || outcome === 'OUT') {
      this.play('throw', { once: true });
    } else if (outcome === 1 || outcome === 2 || outcome === 3) {
      this.play('batting', { once: true });
      setTimeout(() => this.play('running'), 900);
      setTimeout(() => this.play('idle'), 2600);
    } else {
      this.play('batting', { once: true });
    }
  }

  resize() {
    if (!this.container || !this.renderer || !this.camera) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const delta = this.clock.getDelta();
    if (this.player) this.player.update(delta);
    if (this.controls) this.controls.update();
    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }
}

const studio = new Cricket3DStudio();
window.Cricket3D = studio;

window.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('cricket3d-viewport')) {
    studio.init('cricket3d-viewport');
  }
});
