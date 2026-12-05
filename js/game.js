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
    if (p) this.camTarget.set(p.x, 0, p.z);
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
      this.playerLight = new THREE.PointLight(0xffd9a0, 2.4, 7, 2);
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
      this.playerLight.intensity = 2.2 + Math.sin(this.time * 3) * 0.2;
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
      r.render(this.scene, this.camera);
      const stats = { calls: r.info.render.calls, triangles: r.info.render.triangles };
      const buf = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      p.root.visible = vis;
      return { buf, stats };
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
      startLevel: i => g.startLevel(i),
      quit: () => g.quit(),
      spawn: (t, boss = false) => g.spawnEnemy(t, boss),
      killAll: () => { for (const e of g.enemies) if (e.alive) e.takeDamage(1e6, g.player, 0); },
      hurtBoss: n => { const b = g.enemies.find(e => e.isBoss && e.alive); if (b) b.takeDamage(n, g.player, 0); },
      setCharge: n => { if (g.player) g.player.charge = n; },
      input: g.input,
      ui: g.ui,
      game: g
    };
    window.__GAME_READY__ = true;
  }
}
