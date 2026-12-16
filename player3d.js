// File: player3d.js
// Loads Mixamo FBX animations (idle, running, batting, throw) and applies
// custom cricket uniform, 3D cricket bat, and 3D cricket helmet.

import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

export class CricketPlayer3D {
  constructor(options = {}) {
    this.basePath = options.basePath || './animations/';
    this.uniform = {
      jersey: options.jersey || '#1d4ed8',
      accent: options.accent || '#facc15',
      pants: options.pants || '#0f172a',
      helmet: options.helmet || '#1e3a8a',
      fullBody: Boolean(options.fullBody)
    };
    this.inPlace = options.inPlace !== false;
    this.showBat = options.showBat !== false;
    this.showHelmet = options.showHelmet !== false;

    this.loader = new FBXLoader();
    this.group = new THREE.Group();
    this.model = null;
    this.mixer = null;
    this.activeAction = null;
    this.currentAnim = 'idle';
    this.animSpeed = 1.0;

    this.boneMap = new Map();
    this.rawClips = {};
    this.actions = {};
    this.batMesh = null;
    this.helmetMesh = null;
    this.onStatus = options.onStatus || (() => {});
    this.onClipLoaded = options.onClipLoaded || (() => {});
  }

  cleanBoneName(name) {
    return name.replace(/^mixamorig\d*[:_]?/i, '').toLowerCase();
  }

  // Auto-load all 4 Mixamo FBX files from ./animations/
  async loadAll() {
    this.onStatus('Character (animations/idle.fbx) load ho raha hai...');
    const idleOk = await this.loadFromURL('idle', `${this.basePath}idle.fbx`);
    if (!idleOk) {
      this.onStatus(
        'animations/idle.fbx nahi mili. Folder naam "animations" aur file names lowercase check karein (ya niche se local file test karein).'
      );
      return false;
    }

    this.onStatus('Running, Batting aur Throw animations load ho rahi hain...');
    const results = await Promise.all([
      this.loadFromURL('running', `${this.basePath}running.fbx`),
      this.loadFromURL('batting', `${this.basePath}batting.fbx`),
      this.loadFromURL('throw', `${this.basePath}throw.fbx`)
    ]);

    const loadedCount = 1 + results.filter(Boolean).length;
    this.onStatus(`3D Player ready! (${loadedCount}/4 animations loaded)`);
    return true;
  }

  loadFromURL(name, url) {
    return new Promise((resolve) => {
      this.loader.load(
        url,
        (fbx) => {
          if (name === 'idle') {
            this.setupBaseModel(fbx);
          } else if (fbx.animations && fbx.animations.length > 0) {
            this.registerClip(name, fbx.animations[0]);
          }
          resolve(true);
        },
        undefined,
        () => resolve(false)
      );
    });
  }

  // Load a local FBX file directly from mobile/desktop file picker
  async loadLocalFile(name, file) {
    if (!file) return false;
    const blobUrl = URL.createObjectURL(file);
    this.onStatus(`${name}.fbx load ho rahi hai...`);
    const ok = await this.loadFromURL(name, blobUrl);
    URL.revokeObjectURL(blobUrl);
    if (ok) {
      this.onStatus(`${name.toUpperCase()} animation load ho gayi!`);
    } else {
      this.onStatus(`${name}.fbx load nahi ho payi. Valid Mixamo FBX file check karein.`);
    }
    return ok;
  }

  setupBaseModel(fbx) {
    if (this.model) this.group.remove(this.model);
    this.model = fbx;
    this.boneMap.clear();

    // Normalize character height to ~1.8m
    const box = new THREE.Box3().setFromObject(this.model);
    const size = box.getSize(new THREE.Vector3());
    const scale = size.y > 0 ? 1.8 / size.y : 0.01;
    this.model.scale.setScalar(scale);

    // Place feet cleanly on ground (y = 0)
    const scaledBox = new THREE.Box3().setFromObject(this.model);
    this.model.position.y = -scaledBox.min.y;

    let rightHandBone = null;
    let headBone = null;

    this.model.traverse((child) => {
      if (child.isBone) {
        const cleaned = this.cleanBoneName(child.name);
        this.boneMap.set(cleaned, child.name);
        if (cleaned === 'righthand') rightHandBone = child;
        if (cleaned === 'head') headBone = child;
      }
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        child.material = Array.isArray(child.material)
          ? child.material.map((m) => m.clone())
          : child.material.clone();
      }
    });

    // Compensate for root model scale so bat & helmet keep realistic proportions
    const invScale = 1 / scale;

    if (rightHandBone) {
      this.batMesh = this.createCricketBat(invScale);
      this.batMesh.visible = this.showBat;
      rightHandBone.add(this.batMesh);
    }

    if (headBone) {
      this.helmetMesh = this.createCricketHelmet(invScale);
      this.helmetMesh.visible = this.showHelmet;
      headBone.add(this.helmetMesh);
    }

    this.group.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);

    this.applyUniform(this.uniform);

    if (fbx.animations && fbx.animations.length > 0) {
      this.registerClip('idle', fbx.animations[0]);
    }
    // Re-bind any clips that were loaded before idle.fbx
    Object.keys(this.rawClips).forEach((clipName) => {
      if (clipName !== 'idle') {
        this.registerClip(clipName, this.rawClips[clipName]);
      }
    });

    this.play('idle');
  }

  createCricketBat(invScale) {
    const bat = new THREE.Group();

    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.28, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
    );
    handle.position.y = 0.14;
    bat.add(handle);

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.108, 0.56, 0.038),
      new THREE.MeshStandardMaterial({ color: 0xe7cba9, roughness: 0.55 })
    );
    blade.position.y = 0.54;
    blade.castShadow = true;
    bat.add(blade);

    const sticker = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.14, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 })
    );
    sticker.position.y = 0.48;
    bat.add(sticker);

    bat.scale.setScalar(invScale);
    bat.position.set(0.02 * invScale, 0.06 * invScale, 0.03 * invScale);
    bat.rotation.set(Math.PI / 2, 0, -0.2);
    return bat;
  }

  createCricketHelmet(invScale) {
    const helmet = new THREE.Group();

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.125, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
      new THREE.MeshStandardMaterial({
        color: this.uniform.helmet,
        roughness: 0.35,
        metalness: 0.15
      })
    );
    dome.name = 'helmetDome';
    dome.castShadow = true;
    helmet.add(dome);

    const peak = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.012, 0.085),
      new THREE.MeshStandardMaterial({ color: this.uniform.helmet, roughness: 0.4 })
    );
    peak.name = 'helmetPeak';
    peak.position.set(0, 0.015, 0.12);
    peak.rotation.x = 0.18;
    helmet.add(peak);

    const grilleMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.7,
      roughness: 0.3
    });
    for (let i = 0; i < 3; i++) {
      const bar = new THREE.Mesh(
        new THREE.TorusGeometry(0.115, 0.004, 6, 16, Math.PI * 0.65),
        grilleMat
      );
      bar.rotation.x = Math.PI / 2;
      bar.rotation.z = Math.PI * 0.175;
      bar.position.set(0, -0.025 - i * 0.024, 0.035);
      helmet.add(bar);
    }

    helmet.scale.setScalar(invScale);
    helmet.position.set(0, 0.11 * invScale, 0.01 * invScale);
    return helmet;
  }

  buildJerseyTexture(primaryHex, accentHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = primaryHex;
    ctx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.28;
    for (let i = -512; i < 1024; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 20, 0);
      ctx.lineTo(i - 160, 512);
      ctx.lineTo(i - 180, 512);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 512, 24);
    ctx.fillRect(0, 488, 512, 24);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  applyUniform(opts = {}) {
    this.uniform = { ...this.uniform, ...opts };
    if (!this.model) return;

    const jerseyTex = this.buildJerseyTexture(this.uniform.jersey, this.uniform.accent);
    const pantsColor = new THREE.Color(this.uniform.pants);
    const shoeColor = new THREE.Color('#f8fafc');

    this.model.traverse((child) => {
      if (!child.isMesh) return;
      if (this.batMesh && this.isDescendant(child, this.batMesh)) return;
      if (this.helmetMesh && this.isDescendant(child, this.helmetMesh)) return;

      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((mat) => {
        const id = (child.name + ' ' + (mat.name || '')).toLowerCase();
        if (!this.uniform.fullBody && /skin|head|face|eye|lash|brow|hair|teeth|beard|hand/.test(id)) {
          return;
        }
        if (/shoe|boot|foot|sneaker/.test(id)) {
          mat.map = null;
          mat.color.copy(shoeColor);
          mat.roughness = 0.5;
        } else if (/pant|bottom|trouser|leg|short|joint/.test(id)) {
          mat.map = null;
          mat.color.copy(pantsColor);
          mat.roughness = 0.85;
        } else {
          mat.map = jerseyTex;
          mat.color.set('#ffffff');
          mat.roughness = 0.72;
        }
        mat.needsUpdate = true;
      });
    });

    if (this.helmetMesh) {
      const helmetCol = new THREE.Color(this.uniform.helmet || this.uniform.jersey);
      this.helmetMesh.traverse((c) => {
        if (c.isMesh && (c.name === 'helmetDome' || c.name === 'helmetPeak')) {
          c.material.color.copy(helmetCol);
        }
      });
    }
  }

  isDescendant(node, parent) {
    let cur = node;
    while (cur) {
      if (cur === parent) return true;
      cur = cur.parent;
    }
    return false;
  }

  prepareClip(sourceClip, name) {
    const clip = sourceClip.clone();
    clip.name = name;

    clip.tracks.forEach((track) => {
      const dotIdx = track.name.indexOf('.');
      if (dotIdx === -1) return;
      const rawBone = track.name.slice(0, dotIdx);
      const prop = track.name.slice(dotIdx);
      const cleaned = this.cleanBoneName(rawBone);

      if (this.boneMap.has(cleaned)) {
        track.name = this.boneMap.get(cleaned) + prop;
      }

      // Lock horizontal root motion so running stays on pitch
      if (this.inPlace && cleaned === 'hips' && prop === '.position') {
        const vals = track.values;
        const x0 = vals[0];
        const z0 = vals[2];
        for (let i = 0; i < vals.length; i += 3) {
          vals[i] = x0;
          vals[i + 2] = z0;
        }
      }
    });
    return clip;
  }

  registerClip(name, clip) {
    this.rawClips[name] = clip;
    this.onClipLoaded(name, true);
    if (!this.mixer) return;
    const prepared = this.prepareClip(clip, name);
    this.actions[name] = this.mixer.clipAction(prepared);
  }

  setInPlace(flag) {
    this.inPlace = Boolean(flag);
    if (!this.mixer) return;
    const cur = this.currentAnim;
    this.mixer.stopAllAction();
    Object.keys(this.rawClips).forEach((name) => {
      const prepared = this.prepareClip(this.rawClips[name], name);
      this.actions[name] = this.mixer.clipAction(prepared);
    });
    this.activeAction = null;
    if (this.actions[cur]) this.play(cur);
  }

  play(name, { once = false, fade = 0.25 } = {}) {
    const next = this.actions[name];
    if (!next) return false;

    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.setEffectiveTimeScale(this.animSpeed);
    next.setEffectiveWeight(1);

    if (this.activeAction && this.activeAction !== next) {
      next.play();
      this.activeAction.crossFadeTo(next, fade, false);
    } else {
      next.play();
    }

    this.activeAction = next;
    this.currentAnim = name;

    if (once && this.mixer) {
      const onFinish = (e) => {
        if (e.action === next) {
          this.mixer.removeEventListener('finished', onFinish);
          this.play('idle');
        }
      };
      this.mixer.addEventListener('finished', onFinish);
    }
    return true;
  }

  setBatVisible(v) {
    this.showBat = Boolean(v);
    if (this.batMesh) this.batMesh.visible = this.showBat;
  }

  setHelmetVisible(v) {
    this.showHelmet = Boolean(v);
    if (this.helmetMesh) this.helmetMesh.visible = this.showHelmet;
  }

  setSpeed(speed) {
    this.animSpeed = speed;
    if (this.activeAction) this.activeAction.setEffectiveTimeScale(speed);
  }

  update(delta) {
    if (this.mixer) this.mixer.update(delta);
  }
}
