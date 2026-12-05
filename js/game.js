/* موتور بازی: صحنه، دوربین ایزومتریک، موجها، پرتابهها و حلقهٔ اصلی */
import * as THREE from '../vendor/three/three.module.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { modelStats } from './characters.js';
import { ZONES, QUALITY, ENEMIES, BOSSES } from './config.js';
import { Fighter, Enemy } from './combat.js';
import { World } from './world.js';
import { VFX } from './vfx.js';
import { AudioKit } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { save, upgradeBonus } from './save.js';
import { rand, clamp, damp, dist2, chance, TAU } from './utils.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    /* مدلها با متریال ساده و رنگپخته رندر میشوند؛ پاس دوم حذف شد */
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true,
      powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera = new THREE.OrthographicCamera(-16, 16, 9, -9, 0.1, 200);
    this.camAngle = Math.PI / 4;
    this.camDist = 34;
    this.camTarget = new THREE.Vector3(0, 0, 0);
    this.camLook = new THREE.Vector3(0, 0, 0);

    this.audio = new AudioKit();
    this.world = new World(this.scene);
    this.vfx = new VFX(this.scene, this.camera, document.getElementById('fx-overlay'));
    this.crystalTemplate = null;
    this.crystals = [];
    this.crystalGLBStatus = 'loading';
    new GLTFLoader().load('./assets/models/soul_crystal.glb', gltf => {
      this.crystalTemplate = gltf.scene;
      this.crystalGLBStatus = 'loaded';
      this.placeCrystals();
    }, undefined, err => {
      this.crystalGLBStatus = 'failed: ' + String(err?.message || err).slice(0, 100);
      console.warn('[shadowforge] GLB load failed', err);
    });
    this.input = new Input(this);
    this.ui = new UI(this);

    this.state = 'menu';
    this.zoneIndex = 0;
    this.difficulty = 0;
    this.wave = 0;
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.timers = [];
    this.player = null;
    this.runSouls = 0;
    this.runKills = 0;
    this.runDamage = 0;
    this.time = 0;
    this.hitStop = 0;
    this.debug = new URLSearchParams(location.search).has('debug');
    this.diagMode = new URLSearchParams(location.search).get('diag') || '';
    this.cameraFixed = false;
    this.capsule = null;
    this.consoleErrors = [];
    window.addEventListener('error', e => this.consoleErrors.push(String(e.message).slice(0, 200)));
    if (this.debug) {
      for (const [id, fn] of [['btn-debug-iso', () => this.toggleIsolatedView()],
        ['btn-debug-shot', () => this.captureScreenshot()],
        ['btn-debug-report', () => this.copyReport()],
        ['btn-debug-capsule', () => this.toggleCapsule()]]) {
        const b = document.getElementById(id);
        if (b) { b.classList.remove('hidden'); b.addEventListener('click', fn); }
      }
    }
    this.last = performance.now();
    this.fps = 0; this._fpsAcc = 0; this._fpsFrames = 0;
    this.shakeScale = save.data.settings.shake / 100;
    this.quality = QUALITY[save.data.settings.quality] || QUALITY.medium;
    this.applyQuality(save.data.settings.quality);
    this.world.build(0, this.quality);
    this.input.setCameraAngle(this.camAngle);
    this.updateCamera(0, true);
    this.bindDebug();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    this.ui.setLoading(100, 'آهنگاه آماده است');
    setTimeout(() => { this.ui.show('screen-menu'); this.ui.setLoading(100); }, 260);
    this.loop();
  }

  applyQuality(name) {
    this.quality = QUALITY[name] || QUALITY.medium;
    const q = this.quality;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    this.renderer.shadowMap.enabled = q.shadows;
    this.vfx.setQuality(q);
    this.resize();
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    const view = 18;
    const aspect = w / Math.max(h, 1);
    this.camera.left = -view * aspect / 2;
    this.camera.right = view * aspect / 2;
    this.camera.top = view / 2;
    this.camera.bottom = -view / 2;
    this.camera.updateProjectionMatrix();
  }
  updateCamera(dt, instant = false) {
    const p = this.player;
    if (p && !this.cameraFixed) this.camTarget.set(p.x, 0, p.z);
    const a = this.camAngle;
    const ox = Math.sin(a) * this.camDist, oz = Math.cos(a) * this.camDist;
    let sx = 0, sy = 0;
    if (this.vfx.shake > 0 && this.shakeScale > 0) {
      const s = this.vfx.shake * this.shakeScale;
      sx = rand(s, -s); sy = rand(s, -s);
    }
    const tx = this.camTarget.x + ox + sx, tz = this.camTarget.z + oz + sy;
    if (instant) this.camLook.set(tx, 26, tz);
    else {
      this.camLook.x = damp(this.camLook.x, tx, 5, dt);
      this.camLook.y = damp(this.camLook.y, 26, 5, dt);
      this.camLook.z = damp(this.camLook.z, tz, 5, dt);
    }
    this.camera.position.copy(this.camLook);
    this.camera.lookAt(this.camTarget.x, 0, this.camTarget.z);
  }
  shake(amount) { this.vfx.shake = Math.max(this.vfx.shake, amount); }

  /* ---- جریان بازی ---- */
  startLevel(index) {
    this.audio.init();
    this.clearEntities();
    this.zoneIndex = clamp(index, 0, ZONES.length - 1);
    this.difficulty = this.zoneIndex;
    this.wave = 0;
    this.runSouls = 0; this.runKills = 0; this.runDamage = 0;
    this.world.build(this.zoneIndex, this.quality);
    const heroId = save.data.hero in Object.fromEntries(['knight','mage','ranger','frost','assassin'].map(x => [x,1])) ? save.data.hero : 'knight';
    this.player = new Fighter(this, heroId);
    this.setupPlayerVisibility();
    this.input.clear();
    this.input.enabled = true;
    this.state = 'playing';
    this.ui.hideScreens();
    this.audio.startMusic(this.zoneIndex);
    this.spawnWave();
    if (this.diagMode) this.applyDiagMode(this.diagMode); /* پس از spawn دشمنان */
    this.placeCrystals();
    this.ui.toast(ZONES[this.zoneIndex].name);
    this.updateCamera(0, true);
  }
  /* قهرمان همیشه قابل تشخیص باشد: حلقهٔ زمینی + نور همراه + پالت کریستالی */
  setupPlayerVisibility() {
    if (!this.playerRing) {
      this.playerRing = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.68, 40),
        new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.85,
          side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      this.playerRing.rotation.x = -Math.PI / 2;
      this.scene.add(this.playerRing);
      this.playerLight = new THREE.PointLight(0xffd9a0, 1.6, 7, 2);
      this.scene.add(this.playerLight);
    }
    this.playerRing.visible = true;
    this.playerLight.visible = true;
  }
  placeCrystals() {
    for (const c of this.crystals) this.scene.remove(c);
    this.crystals.length = 0;
    if (!this.crystalTemplate || this.state !== 'playing') return;
    const spots = [[-8.2, -7.4], [8.4, -8.6], [9.6, 7.8], [-9.2, 8.4]];
    for (const [x, z] of spots) {
      if (this.world.isBlocked(x, z, 0.3)) continue;
      const c = this.crystalTemplate.clone(true);
      c.position.set(x, 1.05, z);
      c.scale.setScalar(1.4 + this.zoneIndex * 0.22);
      c.traverse(o => { if (o.isMesh) { o.castShadow = this.quality.shadows; o.receiveShadow = false; } });
      this.scene.add(c);
      this.crystals.push(c);
    }
  }
  clearEntities() {
    for (const c of this.crystals) this.scene.remove(c);
    this.crystals.length = 0;
    for (const e of this.enemies) e.dispose();
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    for (const p of this.pickups) this.scene.remove(p.mesh);
    this.enemies.length = 0; this.projectiles.length = 0; this.pickups.length = 0;
    this.timers.length = 0;
    this.vfx.clear();
    if (this.player) { this.player.dispose(); this.player = null; }
  }
  spawnWave() {
    const z = ZONES[this.zoneIndex];
    if (this.wave < z.waves.length) {
      const types = z.waves[this.wave];
      for (let i = 0; i < types.length; i++) this.spawnEnemy(types[i]);
      this.ui.toast('موج ' + (this.wave + 1) + ' — دشمنان در راهند');
    } else if (this.wave === z.waves.length) {
      this.spawnEnemy(z.boss, true);
      this.ui.toast('باس ظاهر شد: ' + BOSSES[z.boss].name);
    }
    this.wave++;
    save.recordWave(this.zoneIndex, this.wave);
  }
  spawnEnemy(type, isBoss = false) {
    let x = 0, z = 0, ok = false;
    for (let i = 0; i < 40; i++) {
      const a = rand(TAU), r = isBoss ? 11 : rand(13, 8);
      x = (this.player ? this.player.x : 0) + Math.sin(a) * r;
      z = (this.player ? this.player.z : 0) + Math.cos(a) * r;
      if (!this.world.isBlocked(x, z, 0.6)) { ok = true; break; }
    }
    if (!ok) { x = rand(8,-8); z = rand(8,-8); }
    const e = new Enemy(this, type, x, z, isBoss);
    this.enemies.push(e);
    return e;
  }
  schedule(delay, fn) { this.timers.push({ t: delay, fn }); }

  spawnProjectile(o) {
    const color = o.color || 0xffaa55;
    const geo = o.kind === 'arrow' ? new THREE.ConeGeometry(0.1, 0.7, 5)
      : o.kind === 'fireball' ? new THREE.IcosahedronGeometry(o.radius || 0.4, 0)
      : new THREE.OctahedronGeometry(o.radius || 0.28, 0);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(o.x, o.y, o.z);
    if (o.kind === 'arrow') mesh.rotation.x = Math.PI/2;
    this.scene.add(mesh);
    this.projectiles.push(Object.assign({ vy: 0, radius: 0.25, life: 1.5, pierce: 0,
      hit: [], ground: false, explode: 0, burn: 0, trailColor: color }, o, { mesh }));
  }
  removeProjectile(i) {
    const p = this.projectiles[i];
    this.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose();
    this.projectiles.splice(i, 1);
  }
  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt; p.z += p.vz * dt;
      p.vy -= 12 * dt;
      p.y += p.vy * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.kind === 'arrow') p.mesh.rotation.z += dt * 12;
      else p.mesh.rotation.y += dt * 8;
      if (chance(0.8)) this.vfx.trail(p.x, p.y, p.z, p.trailColor, 1);
      let consumed = false;
      if (p.y <= 0.12 && p.vy < 0) {
        if (p.ground || p.explode > 0) {
          this.vfx.explosion(p.x, 0.4, p.z, p.color, p.explode || 1.4);
          this.areaDamage(p.x, p.z, p.explode || 1.4, p.dmg, p.team, p.burn);
        }
        consumed = true;
      }
      if (!consumed && p.team === 'player') {
        for (const e of this.enemies) {
          if (!e.alive || p.hit.includes(e)) continue;
          if (dist2(p.x, p.z, e.x, e.z) < (p.radius + e.radius) ** 2 && Math.abs(p.y - 1) < 2.2) {
            e.takeDamage(p.dmg, this.player, 2.4);
            if (p.burn) e.burn(p.burn);
            p.hit.push(e);
            this.vfx.sparks(p.x, p.y, p.z, p.color, Math.atan2(p.vx, p.vz), 8);
            if (p.explode > 0) {
              this.vfx.explosion(p.x, p.y, p.z, p.color, p.explode);
              this.areaDamage(p.x, p.z, p.explode, p.dmg * 0.6, p.team, p.burn, e);
              consumed = true;
            } else if (p.hit.length > p.pierce) consumed = true;
            else this.audio.play('hit');
            break;
          }
        }
      } else if (!consumed && p.team === 'enemy' && this.player?.alive) {
        if (dist2(p.x, p.z, this.player.x, this.player.z) < (p.radius + this.player.radius) ** 2 && Math.abs(p.y - 1) < 2) {
          this.player.takeDamage(p.dmg, { x: p.x, z: p.z }, 2.5);
          this.vfx.sparks(p.x, p.y, p.z, p.color, Math.atan2(-p.vx, -p.vz), 8);
          consumed = true;
        }
      }
      if (consumed || p.life <= 0 || this.world.isBlocked(p.x, p.z, 0.1)) {
        if (consumed && p.explode > 0 && p.y > 0.12) {
          this.vfx.explosion(p.x, p.y, p.z, p.color, p.explode);
          this.areaDamage(p.x, p.z, p.explode, p.dmg * 0.6, p.team, p.burn);
        }
        this.removeProjectile(i);
      }
    }
  }
  areaDamage(x, z, radius, dmg, team, burn = 0, exclude = null) {
    if (team === 'player') {
      for (const e of this.enemies) if (e.alive && e !== exclude &&
        dist2(x, z, e.x, e.z) < (radius + e.radius)**2) {
        e.takeDamage(dmg, this.player, 3);
        if (burn) e.burn(burn);
      }
    } else if (this.player?.alive && dist2(x, z, this.player.x, this.player.z) < (radius + this.player.radius)**2)
      this.player.takeDamage(dmg, { x, z }, 3);
  }
  spawnPickup(x, z, type = 'soul') {
    const color = type === 'heal' ? 0x6ee39a : 0xd9a441;
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, toneMapped: false }));
    mesh.position.set(x, 0.6, z);
    this.scene.add(mesh);
    this.pickups.push({ x, z, type, mesh, life: 14, phase: rand(TAU) });
  }
  updatePickups(dt) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      p.mesh.rotation.y += dt * 3;
      p.mesh.position.y = 0.6 + Math.sin(this.time * 4 + p.phase) * 0.12;
      if (chance(dt * 3)) this.vfx.trail(p.x, 0.6, p.z, p.type === 'heal' ? 0x6ee39a : 0xd9a441, 1);
      if (this.player && dist2(p.x, p.z, this.player.x, this.player.z) < 1.2) {
        if (p.type === 'heal') { this.player.heal(18); this.ui.toast('+18 جان'); }
        else { save.addSouls(12); this.ui.toast('+12 روح'); }
        this.audio.play('coin');
        this.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose();
        this.pickups.splice(i, 1);
        continue;
      }
      if (p.life <= 0) {
        this.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose();
        this.pickups.splice(i, 1);
      }
    }
  }

  /* ---- رویدادها ---- */
  onEnemyKilled(e) {
    this.runKills++;
    save.recordKill();
    const reward = Math.round(e.def.souls * (1 + this.difficulty * 0.15));
    save.addSouls(reward);
    this.runSouls += reward;
    if (!e.isBoss && chance(0.13)) this.spawnPickup(e.x, e.z, chance(0.35) ? 'heal' : 'soul');
    if (e.isBoss) {
      save.recordBoss();
      this.vfx.explosion(e.x, 1.5, e.z, e.def.accent, 6);
      this.shake(0.9);
      this.schedule(1.2, () => this.finish(true));
    }
  }
  onBossPhase(e) { this.ui.toast(e.name + ' — فاز ' + (e.phase + 1)); }
  onPlayerDeath() {
    if (this.state !== 'playing') return;
    save.recordDeath();
    this.audio.play('lose');
    this.schedule(1.1, () => this.finish(false));
  }
  finish(win) {
    if (this.state !== 'playing') return;
    this.state = 'results';
    this.input.enabled = false;
    this.audio.stopMusic();
    if (win) {
      save.clearLevel(this.zoneIndex);
      this.player?.actor.sm.set('victory', true);
    }
    this.ui.showResults(win, { kills: this.runKills, souls: this.runSouls,
      damage: this.runDamage, wave: this.wave, zone: this.zoneIndex });
    this.ui.refreshMenu();
  }
  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused'; this.input.enabled = false; this.input.clear();
      this.ui.show('screen-pause');
    } else if (this.state === 'paused') {
      this.state = 'playing'; this.input.enabled = true;
      this.ui.hideScreens();
    }
  }
  quit() {
    this.clearEntities();
    this.state = 'menu';
    this.input.enabled = false;
    this.audio.stopMusic();
    this.world.build(0, this.quality);
    this.updateCamera(0, true);
    this.ui.show('screen-menu');
    this.ui.refreshMenu();
  }
  enemyName(id) {
    return (ENEMIES[id] || BOSSES[id] || { name: id }).name;
  }

  /* ---- حلقه ---- */
  loop() {
    requestAnimationFrame(() => this.loop());
    const now = performance.now();
    let dt = (now - this.last) / 1000;
    this.last = now;
    dt = Math.min(dt, 0.05);
    if (this.hitStop > 0 && this.state === 'playing') {
      this.hitStop = Math.max(0, this.hitStop - dt);
      dt *= 0.18;
    }
    this.time += dt;
    this._fpsAcc += dt; this._fpsFrames++;
    if (this._fpsAcc >= 0.5) { this.fps = this._fpsFrames / this._fpsAcc; this._fpsAcc = 0; this._fpsFrames = 0; }

    if (this.state === 'playing') {
      this.input.update();
      for (const a of this.input.take()) {
        if (a === 'attack') this.player?.attack();
        else if (a === 'dodge') this.player?.dodge(this.input);
        else if (a === 'jump') this.player?.jump();
        else if (a === 'special') this.player?.special();
        else if (a === 'ult') this.player?.ultimate();
      }
      this.player?.update(dt, this.input);
      for (const e of this.enemies) e.update(dt);
      this.updateProjectiles(dt);
      this.updatePickups(dt);
      for (let i = this.timers.length - 1; i >= 0; i--) {
        const t = this.timers[i]; t.t -= dt;
        if (t.t <= 0) { this.timers.splice(i, 1); t.fn(); }
      }
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        if (!this.enemies[i].alive && this.enemies[i].stateTime === undefined) {
          /* نگه داشتن برای انیمیشن مرگ */
        }
      }
      this.enemies = this.enemies.filter(e => {
        if (e.alive) return true;
        e.deadTime = (e.deadTime || 0) + dt;
        if (e.deadTime > 1.1) { e.dispose(); return false; }
        return true;
      });
      const remaining = this.enemies.some(e => e.alive);
      if (!remaining && this.timers.length === 0 && this.state === 'playing' && this.player?.alive) {
        this.schedule(1.3, () => this.spawnWave());
      }
      this.ui.updateHUD(this);
    } else if (this.state === 'paused') {
      /* انیمیشنها متوقف میشوند */
    }
    this.world.update(dt);
    if (this.player && this.playerRing) {
      this.playerRing.position.set(this.player.x, 0.045, this.player.z);
      this.playerRing.rotation.z += dt * 0.6;
      this.playerRing.material.opacity = 0.55 + Math.sin(this.time * 4) * 0.18;
      this.playerRing.scale.setScalar(this.player.grounded ? 1 : 1.25);
      this.playerLight.position.set(this.player.x, 2.2 + this.player.y, this.player.z);
      this.playerLight.intensity = 1.6 + Math.sin(this.time * 3) * 0.12;
    }
    if (this.debug) this.updateDebugPanel();
    for (let i = 0; i < this.crystals.length; i++) {
      this.crystals[i].rotation.y += dt * 0.6;
      this.crystals[i].position.y = 1.05 + Math.sin(this.time * 2 + i) * 0.09;
    }
    this.vfx.update(dt, this.camera, window.innerWidth, window.innerHeight);
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  /* حالتهای تشخیصی A..K — هر کدام یک لایه از زنجیره رندر را جدا میکند */
  setBrightMaterial(on) {
    const p = this.player;
    if (!p) return;
    if (!this.mBright) this.mBright = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false });
    if (on) {
      if (!this._matBackup) {
        this._matBackup = [];
        p.root.traverse(o => { if (o.isMesh && o.material?.vertexColors) {
          this._matBackup.push([o, o.material]); o.material = this.mBright;
        } });
      }
    } else if (this._matBackup) {
      for (const [o, m] of this._matBackup) o.material = m;
      this._matBackup = null;
    }
  }
  applyDiagMode(mode = '') {
    this.diagMode = mode;
    this.setBrightMaterial(false);
    const p = this.player;
    this.world.group.visible = true;
    if (p) {
      p.root.visible = true;
      if (p.actor?.mixer) p.actor.mixer.timeScale = 1;
      p.root.traverse(o => {
        if (o.isMesh && o.material?.userData?.diagOriginalColor)
          o.material.color.copy(o.material.userData.diagOriginalColor);
        if (o.isMesh && o.material?.vertexColors)
          o.material.userData.diagOriginalColor = o.material.color.clone();
      });
    }
    for (const e of this.enemies) e.root.visible = true;
    this.vfx.add.points.visible = true;
    this.vfx.soft.points.visible = true;
    if (this.playerRing) this.playerRing.visible = true;
    if (this.playerLight) this.playerLight.visible = true;
    this.cameraFixed = false;
    switch (mode) {
      case 'A': this.world.group.visible = false; this.enemies.forEach(e => e.root.visible = false);
        this.vfx.add.points.visible = this.vfx.soft.points.visible = false;
        if (this.playerRing) this.playerRing.visible = false;
        if (this.playerLight) this.playerLight.visible = false;
        break;
      case 'B': this.enemies.forEach(e => e.root.visible = false);
        this.vfx.add.points.visible = this.vfx.soft.points.visible = false;
        break;
      case 'C': if (p) p.root.visible = false; break;
      case 'E': p?.root.traverse(o => { if (o.isMesh && o.material?.color) o.material.color.setRGB(1, 1, 1); }); break;
      case 'M': this.setBrightMaterial(true); break;
      case 'F': if (p?.actor?.mixer) p.actor.mixer.timeScale = 0; break;
      case 'G': if (p?.actor?.mixer) p.actor.mixer.timeScale = 1; break;
      case 'J': this.cameraFixed = true; break;
      case 'K': this.cameraFixed = false; break;
      case 'D': case 'H': /* حالت پایهٔ صریح: همهٔ لایهها فعال، بدون پاس دوم */ break;
      case 'I': /* پاس دوم در 1.1.3 حذف شد؛ معادل H */ break;
      default: break;
    }
    return this.diagMode;
  }
  toggleCapsule() {
    if (this.capsule) {
      this.scene.remove(this.capsule);
      this.capsule.geometry.dispose(); this.capsule.material.dispose();
      this.capsule = null;
      return false;
    }
    this.capsule = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.1, 4, 8),
      new THREE.MeshBasicMaterial({ color: 0x00ffff, fog: false, depthTest: false, toneMapped: false }));
    this.capsule.renderOrder = 999;
    this.scene.add(this.capsule);
    return true;
  }
  diagReport() {
    const g = this, p = g.player, r = g.renderer, gl = r.getContext();
    const box = p ? new THREE.Box3().setFromObject(p.root) : null;
    let meshes = 0, visibleMeshes = 0;
    p?.root.traverse(o => { if (o.isMesh) { meshes++; if (o.visible && o.material.visible) visibleMeshes++; } });
    const probe = g.softwareProbe(true);
    const vis = g.visibilityProbe();
    return [
      `SHADOWFORGE DIAGNOSTIC REPORT v${'1.1.4'}`,
      `versionName=1.1.4 versionCode=10104 package=com.aifactory.test.shadowforge`,
      `webgl=${gl ? (gl.isContextLost() ? 'CONTEXT_LOST' : 'OK') : 'NONE'} error=${gl?.getError?.()}`,
      `webgl2=${gl instanceof WebGL2RenderingContext}`,
      `drawCalls=${r.info.render.calls} triangles=${r.info.render.triangles} programs=${r.info.programs?.length}`,
      `renderState=${g.state} diagMode=${g.diagMode || '-'} fps=${g.fps.toFixed(1)}`,
      `player.exists=${!!p} rootVisible=${p?.root.visible} meshes=${meshes} renderable=${visibleMeshes}`,
      `playerWorld=(${p?.x.toFixed(2)},${p?.y.toFixed(2)},${p?.z.toFixed(2)}) scale=${p?.root.scale.x}`,
      `bbox=${box ? box.min.toArray().map(n => n.toFixed(2)).join(',') + ' .. ' + box.max.toArray().map(n => n.toFixed(2)).join(',') : '-'}`,
      `camera=(${g.camera.position.x.toFixed(1)},${g.camera.position.y.toFixed(1)},${g.camera.position.z.toFixed(1)}) fixed=${g.cameraFixed}`,
      `frustumPass=${box ? new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(
        g.camera.projectionMatrix, g.camera.matrixWorldInverse)).intersectsBox(box) : '-'}`,
      `material=${(() => { let m = 'none'; p?.root.traverse(o => { if (o.isMesh && o.material?.vertexColors) m = o.material.type; }); return m; })()} emissiveFloor=0x2a2a30 light=follow+hemi`,
      `colorAudit=${JSON.stringify(p?.actor?.colorAudit || {})} brightMaterialMode=${this.diagMode === 'M'}`,
      `enemyColorAudits=${JSON.stringify(this.enemies.slice(0, 3).map(e => e.actor.colorAudit))}`,
      `animation=${p?.actor.sm.current} timeScale=${p?.actor.mixer.timeScale}`,
      `capsule=${g.capsule ? 'ON' : 'OFF'} pass2=REMOVED`,
      `softwareBodyPixels=${probe.bodyPixels} parts=${JSON.stringify(probe.parts || {})}`,
      `webglPixelProbe=${vis.lost ? 'BLOCKED(context-lost)' : vis.heroPixels > 100 ? 'PASS' : 'FAIL'} heroPixels=${vis.heroPixels ?? '-'}`,
      `consoleErrors=${JSON.stringify(g.consoleErrors.slice(-5))}`
    ].join('\n');
  }
  async copyReport() {
    const text = this.diagReport();
    try { await navigator.clipboard.writeText(text); this.ui?.toast('گزارش فنی کپی شد'); }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.cssText = 'position:fixed;z-index:99999;inset:20px;width:90%;height:80%';
      document.body.appendChild(ta); ta.select();
    }
    return text;
  }

  /* رندر نرمافزاری مستقل از هندسهٔ واقعی بازیکن: بدون WebGL، بدون مه، سایه، VFX و محیط.
    isolated=true دوربین ثابت ایزومتریک و متریال روشن یکدست برای تست سیلوئت. */
  softwareProbe(isolated = true) {
    const p = this.player;
    if (!p) return { ok: false, reason: 'no-player' };
    const w = 640, h = 360;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const cam = isolated ? new THREE.OrthographicCamera(-2.1, 2.1, 1.2, -1.2, 0.1, 60) : this.camera;
    if (isolated) {
      cam.position.set(p.x + 7, p.y + 5.5, p.z + 7);
      cam.lookAt(p.x, p.y + 1.1, p.z);
      cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
    }
    p.root.updateMatrixWorld(true);
    const tris = [], light = new THREE.Vector3(-0.4, 0.8, 0.5).normalize();
    const ab = new THREE.Vector3(), ac = new THREE.Vector3(), nrm = new THREE.Vector3();
    p.root.traverse(o => {
      if (!o.isMesh || !o.visible || !o.geometry?.attributes?.position) return;
      const pos = o.geometry.attributes.position, col = o.geometry.attributes.color, idx = o.geometry.index;
      const part = o.parent?.name || 'other';
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i + 2 < n; i += 3) {
        const vs = [];
        for (let k = 0; k < 3; k++) {
          const vi = idx ? idx.getX(i + k) : i + k;
          const v = new THREE.Vector3().fromBufferAttribute(pos, vi).applyMatrix4(o.matrixWorld);
          const cz = v.clone().applyMatrix4(cam.matrixWorldInverse).z;
          const sp = v.clone().project(cam);
          vs.push({ x: (sp.x * 0.5 + 0.5) * w, y: (-sp.y * 0.5 + 0.5) * h, z: cz });
        }
        if (vs.some(v => v.z >= -cam.near || v.z <= -cam.far)) continue;
        ab.subVectors(new THREE.Vector3(vs[1].x, vs[1].y, 0), new THREE.Vector3(vs[0].x, vs[0].y, 0));
        ac.subVectors(new THREE.Vector3(vs[2].x, vs[2].y, 0), new THREE.Vector3(vs[0].x, vs[0].y, 0));
        nrm.crossVectors(ab, ac).normalize();
        const shade = isolated ? 1 : Math.max(0.35, 0.55 + 0.45 * nrm.dot(light));
        let r = 0.85, g = 0.78, b = 0.62;
        if (col && !isolated) {
          r = Math.pow(Math.max(0, col.getX(idx ? idx.getX(i) : i)), 1 / 2.2);
          g = Math.pow(Math.max(0, col.getY(idx ? idx.getX(i) : i)), 1 / 2.2);
          b = Math.pow(Math.max(0, col.getZ(idx ? idx.getX(i) : i)), 1 / 2.2);
        }
        tris.push({ vs, depth: (vs[0].z + vs[1].z + vs[2].z) / 3, part,
          color: `rgb(${Math.round(clamp(r*shade*255,0,255))},${Math.round(clamp(g*shade*255,0,255))},${Math.round(clamp(b*shade*255,0,255))})` });
      }
    });
    tris.sort((a, b) => a.depth - b.depth);
    const paint = (list, target, colorOverride) => {
      for (const t of list) {
        target.fillStyle = colorOverride || t.color;
        target.beginPath();
        target.moveTo(t.vs[0].x, t.vs[0].y);
        target.lineTo(t.vs[1].x, t.vs[1].y);
        target.lineTo(t.vs[2].x, t.vs[2].y);
        target.closePath(); target.fill();
      }
    };
    paint(tris, ctx, isolated ? '#ffe6a8' : null);
    const data = ctx.getImageData(0, 0, w, h).data;
    let bodyPixels = 0, minx = w, miny = h, maxx = -1, maxy = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i] + data[i+1] + data[i+2] > 60) {
        bodyPixels++;
        if (x < minx) minx = x; if (x > maxx) maxx = x;
        if (y < miny) miny = y; if (y > maxy) maxy = y;
      }
    }
    const parts = {};
    for (const name of ['head','torso','armL','armR','legL','legR','weapon','cape']) {
      const list = tris.filter(t => t.part === name);
      if (!list.length) continue;
      const c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
      const x2 = c2.getContext('2d', { willReadFrequently: true });
      x2.fillStyle = '#000'; x2.fillRect(0, 0, w, h);
      paint(list, x2, '#ffffff');
      const dd = x2.getImageData(0, 0, w, h).data;
      let n = 0; for (let i = 0; i < dd.length; i += 4) if (dd[i] > 128) n++;
      parts[name] = { triangles: list.length, pixels: n };
    }
    return { ok: true, mode: isolated ? 'isolated-unlit' : 'scene-colors',
      width: w, height: h, bodyPixels, bbox: bodyPixels ? [minx, miny, maxx, maxy] : null,
      parts, dataUrl: cv.toDataURL('image/png') };
  }

  /* تست پیکسلی واقعی: دو رندر از همان صحنه، یکی با قهرمان و یکی بدون او.
     حلقهٔ زمینی و نور همراه در هر دو رندر خاموشاند، پس تفاوت فقط بدن و سلاح قهرمان است. */
  visibilityProbe() {
    const r = this.renderer, p = this.player;
    const out = { ok: false, lost: r.getContext().isContextLost() };
    if (!p || out.lost) return out;
    const gl = r.getContext();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const ring = this.playerRing, light = this.playerLight;
    const ringVis = ring?.visible, lightVis = light?.visible;
    if (ring) ring.visible = false;
    if (light) light.visible = false;
    const shot = withHero => {
      const vis = p.root.visible;
      p.root.visible = withHero;
      try {
        r.render(this.scene, this.camera);
        const stats = { calls: r.info.render.calls, triangles: r.info.render.triangles };
        const buf = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        return { buf, stats };
      } finally {
        p.root.visible = vis;   /* حتی در صورت خطا، بازیکن نامرئی نمیماند */
      }
    };
    try {
      const withHeroShot = shot(true), withoutShot = shot(false);
      const withHero = withHeroShot.buf, without = withoutShot.buf;
      let count = 0, any = 0, maxDiff = 0, minx = w, miny = h, maxx = -1, maxy = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const d = Math.abs(withHero[i] - without[i]) + Math.abs(withHero[i+1] - without[i+1]) +
          Math.abs(withHero[i+2] - without[i+2]);
        if (d > maxDiff) maxDiff = d;
        if (d > 5) any++;
        if (d > 30) { count++; if (x < minx) minx = x; if (x > maxx) maxx = x;
          if (y < miny) miny = y; if (y > maxy) maxy = y; }
      }
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d'), img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const si = ((h - 1 - y) * w + x) * 4, di = (y * w + x) * 4;
        img.data[di] = withHero[si]; img.data[di+1] = withHero[si+1];
        img.data[di+2] = withHero[si+2]; img.data[di+3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      if (count > 0) {
        ctx.strokeStyle = '#ff3b3b'; ctx.lineWidth = 2;
        ctx.strokeRect(minx, miny, maxx - minx + 1, maxy - miny + 1);
      }
      Object.assign(out, {
        ok: true, width: w, height: h, heroPixels: count, anyDiffPixels: any, maxDiff,
        ratio: +(count / (w * h)).toFixed(5),
        bbox: count ? [minx, miny, maxx, maxy] : null,
        dataUrl: cv.toDataURL('image/png'),
        drawCallsWithHero: withHeroShot.stats.calls, drawCallsWithout: withoutShot.stats.calls,
        trianglesWithHero: withHeroShot.stats.triangles, trianglesWithout: withoutShot.stats.triangles
      });
    } catch (e) {
      out.error = String(e?.message || e).slice(0, 200);
    } finally {
      if (ring) ring.visible = ringVis;
      if (light) light.visible = lightVis;
    }
    return out;
  }

  /* ابزار تشخیص داخل APK: سیلوئت مستقل و عکس واقعی کانvas + HUD */
  toggleIsolatedView() {
    let v = document.getElementById('iso-view');
    if (v) { v.remove(); return false; }
    const r = this.softwareProbe(true);
    this.lastSoftwareProbe = r;
    if (!r.ok) return false;
    v = document.createElement('div');
    v.id = 'iso-view';
    v.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#05070c;color:#e9e2d4;' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;font:15px Tahoma';
    const img = document.createElement('img');
    img.src = r.dataUrl;
    img.style.cssText = 'width:min(90vw,1100px);border:2px solid #d9a441;image-rendering:pixelated';
    const label = document.createElement('pre');
    label.style.cssText = 'font:13px monospace;color:#bfe8c0;text-align:right;direction:rtl';
    label.textContent = `پیکسل بدن: ${r.bodyPixels} | BBox: ${JSON.stringify(r.bbox)}\n` +
      Object.entries(r.parts).map(([k, v]) => `${k}: ${v.pixels}px / ${v.triangles} مثلث`).join('\n') +
      '\nI یا کلیک برای بستن';
    v.append(img, label); v.addEventListener('click', () => v.remove());
    document.body.appendChild(v);
    return true;
  }
  captureScreenshot() {
    const cv = this.renderer.domElement;
    let v = document.getElementById('capture-view');
    if (v) v.remove();
    v = document.createElement('div');
    v.id = 'capture-view';
    v.style.cssText = 'position:fixed;inset:0;z-index:9997;background:rgba(4,6,12,.96);' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#e9e2d4;font:15px Tahoma';
    const img = document.createElement('img');
    img.src = cv.toDataURL('image/png');
    img.style.cssText = 'width:min(92vw,1180px);border:2px solid #d9a441';
    const label = document.createElement('div');
    label.textContent = 'عکس واقعی Canvas + HUD — S یا کلیک برای بستن';
    v.append(img, label); v.addEventListener('click', () => v.remove());
    document.body.appendChild(v);
    return true;
  }

  togglePhotoMode() {
    let view = document.getElementById('photo-view');
    if (view) { view.remove(); return false; }
    const res = this.visibilityProbe();
    if (!res.ok) { this.ui?.toast('رندر واقعی در دسترس نیست'); return false; }
    view = document.createElement('div');
    view.id = 'photo-view';
    view.style.cssText = 'position:fixed;inset:0;z-index:9998;background:rgba(3,5,10,.96);display:flex;' +
      'flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#e9e2d4;font:16px Tahoma';
    const img = document.createElement('img');
    img.src = res.dataUrl;
    img.style.cssText = 'width:min(92vw,1100px);border:2px solid #d9a441;image-rendering:pixelated';
    const label = document.createElement('div');
    label.textContent = `پیکسلهای بدن قهرمان: ${res.heroPixels} | بسته: ${JSON.stringify(res.bbox)} | P برای بستن`;
    view.append(img, label);
    view.addEventListener('click', () => view.remove());
    document.body.appendChild(view);
    return true;
  }

  updateDebugPanel() {
    const el = document.getElementById('debug-panel');
    if (!el || !this.player) return;
    el.classList.remove('hidden');
    const p = this.player, c = this.camera;
    const v = new THREE.Vector3(p.x, p.y + 0.9, p.z).project(c);
    let meshes = 0, visible = 0;
    p.root.traverse(o => { if (o.isMesh) { meshes++; if (o.visible && o.material.visible) visible++; } });
    el.textContent = [
      'DEBUG — SHADOWFORGE 1.1.0',
      `state=${this.state} fps=${this.fps.toFixed(1)} hitStop=${this.hitStop.toFixed(2)}`,
      `hero=${p.id} pos=(${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)})`,
      `rotY=${p.facing.toFixed(2)} scale=${p.root.scale.x.toFixed(2)} grounded=${p.grounded}`,
      `visible=${p.root.visible} meshes=${meshes}/${visible}`,
      `camera=(${c.position.x.toFixed(1)},${c.position.y.toFixed(1)},${c.position.z.toFixed(1)})`,
      `NDC=(${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}) onScreen=${Math.abs(v.x)<1&&Math.abs(v.y)<1&&v.z>-1&&v.z<1}`,
      `enemies=${this.enemies.length} render.lost=${this.renderer.getContext().isContextLost()}`,
      `bbox=${JSON.stringify(new THREE.Box3().setFromObject(p.root).min.toArray().map(n => +n.toFixed(2)))}..${JSON.stringify(new THREE.Box3().setFromObject(p.root).max.toArray().map(n => +n.toFixed(2)))}`,
      `drawCalls=${this.renderer.info.render.calls} triangles=${this.renderer.info.render.triangles}`,
      `render=${this.state} fog=${this.scene.fog?.near}/${this.scene.fog?.far} tone=${this.renderer.toneMapping}`,
      `bodyPixels=${this.lastSoftwareProbe?.bodyPixels ?? 'not-probed'} parts=${JSON.stringify(this.lastSoftwareProbe?.parts || {})}`,
      `keys: I=silhouette P=photo S=screenshot`,
      `controls: size=${this.input.size.toFixed(2)} offset=${JSON.stringify(this.input.offsets)}`
    ].join('\n');
  }

  bindDebug() {
    const g = this;
    window.__GAME__ = {
      get state() { return g.state; },
      get ready() { return true; },
      get zoneIndex() { return g.zoneIndex; },
      get wave() { return g.wave; },
      get fps() { return g.fps; },
      get player() { return g.player; },
      get enemies() { return g.enemies; },
      get projectiles() { return g.projectiles; },
      get renderer() { return g.renderer; },
      get scene() { return g.scene; },
      get camera() { return g.camera; },
      get save() { return save.data; },
      get crystalGLBStatus() { return g.crystalGLBStatus; },
      get crystalCount() { return g.crystals.length; },
      get hitStop() { return g.hitStop; },
      get debug() { return g.debug; },
      jump: () => g.player?.jump(),
      applyQuality: name => g.applyQuality(name),
      modelStats: id => modelStats(id),
      visibilityProbe: () => g.visibilityProbe(),
      softwareProbe: isolated => g.softwareProbe(isolated),
      applyDiagMode: mode => g.applyDiagMode(mode),
      diagReport: () => g.diagReport(),
      toggleCapsule: () => g.toggleCapsule(),
      startLevel: i => g.startLevel(i),
      quit: () => g.quit(),
      spawn: (t, boss = false) => g.spawnEnemy(t, boss),
      killAll: () => { for (const e of g.enemies) if (e.alive) e.takeDamage(1e6, g.player, 0); },
      hurtBoss: n => { const b = g.enemies.find(e => e.isBoss && e.alive); if (b) b.takeDamage(n, g.player, 0); },
      setCharge: n => { if (g.player) g.player.charge = n; },
      input: g.input,
      ui: g.ui,
      three: THREE,
      game: g
    };
    window.__GAME_READY__ = true;
  }
}
