/* مبارزه: قهرمان، هوش مصنوعی دشمن، باسهای چندمرحلهای، پرتابهها */
import * as THREE from '../vendor/three/three.module.js';
import { makeCharacter, updateCharacter, disposeCharacter, flashCharacter } from './characters.js';
import { HEROES, ENEMIES, BOSSES } from './config.js';
import { upgradeBonus, save } from './save.js';
import { clamp, damp, dampAngle, dist, dist2, angleTo, inArc, nearest, rand, chance, TAU } from './utils.js';

const HIT_COLOR = 0xffd08a;

function healthBar(color) {
  const g = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.11),
    new THREE.MeshBasicMaterial({ color: 0x120c10, transparent: true, opacity: 0.85, depthTest: false, toneMapped: false }));
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.075),
    new THREE.MeshBasicMaterial({ color, depthTest: false, toneMapped: false }));
  fg.position.z = 0.01;
  g.add(bg, fg); g.renderOrder = 20;
  g.userData = { fg, bg };
  return g;
}

export class Fighter {
  constructor(game, heroId) {
    this.game = game;
    this.id = heroId;
    this.def = HEROES.find(h => h.id === heroId) || HEROES[0];
    this.actor = makeCharacter(heroId);
    this.root = this.actor.root;
    this.root.scale.setScalar(this.actor.cfg.scale);
    game.scene.add(this.root);
    /* فاصلهٔ اندازهگیری شده از کف: پاها ۰٫۱۱۵ واحد داخل کاشیها فرو میرفتند */
    this.x = 0; this.z = 6; this.y = 0.12;
    this.radius = 0.42;
    this.vy = 0; this.grounded = true; this.jumpLock = 0; this.landTime = 0;
    this.facing = Math.PI;
    this.vx = 0; this.vz = 0;
    this.alive = true;
    this.attackState = null;
    this.attackTime = 0;
    this.attackHit = false;
    this.combo = 0;
    this.attackLog = [];
    this.queued = false;
    this.cooldowns = { dodge: 0, special: 0 };
    this.charge = 0;
    this.invuln = 0;
    this.dodgeTime = 0;
    this.dodgeDir = { x: 0, z: 0 };
    this.hitFlash = 0;
    this.knockX = 0; this.knockZ = 0;
    this.bar = healthBar(0x63e08a);
    this.root.add(this.bar);
    this.bar.position.y = 1.85;
    this.recalc();
    this.hp = this.maxHp;
    this.actionLock = 0;
  }
  recalc() {
    const s = this.def.stats;
    this.maxHp = s.hp + upgradeBonus('vitality');
    this.dmg = s.dmg * upgradeBonus('might');
    this.speed = s.speed * upgradeBonus('swift');
    this.rate = s.rate * upgradeBonus('focus');
    this.range = s.range;
    this.armor = s.armor;
    this.crit = s.crit;
  }
  /* حالتهای ناسازگار با یکدیگر قفل میشوند؛ حرکت در هوا آزاد میماند. */
  get busy() { return this.attackState !== null || this.dodgeTime > 0 || this.actionLock > 0 || !this.grounded; }
  get ultimateReady() { return this.charge >= 100; }

  jump() {
    if (!this.alive || !this.grounded || this.jumpLock > 0 || this.attackState || this.dodgeTime > 0) return false;
    this.grounded = false;
    this.vy = 8.4;
    this.attackState = null; this.combo = 0;
    this.actor.sm.set('jump', true);
    this.game.audio.play('jump');
    this.game.vfx.burst(this.x, 0.15, this.z, 0xbfae93, 10, { speed: 2.2, life: 0.35, g: -3 });
    return true;
  }
  onLand() {
    this.landTime = 0.18;
    this.actor.sm.set('land', true);
    this.game.audio.play('land');
    this.game.vfx.burst(this.x, 0.12, this.z, 0xbfae93, 8, { speed: 1.8, life: 0.3, g: -3 });
    this.game.shake(0.08);
  }

  update(dt, input) {
    if (!this.alive) { updateCharacter(this.actor, dt); return; }
    const g = this.game;
    for (const k in this.cooldowns) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.actionLock = Math.max(0, this.actionLock - dt);
    this.jumpLock = Math.max(0, this.jumpLock - dt);
    this.landTime = Math.max(0, this.landTime - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);

    /* پرش واقعی: شتاب، اوج، فرود و برخورد با زمین */
    if (!this.grounded) {
      this.vy -= 22 * dt;
      this.y += this.vy * dt;
      if (this.y <= 0.12) {
        this.y = 0.12; this.vy = 0; this.grounded = true;
        this.onLand();
      }
    }

    let mx = input.move.x, mz = input.move.y;
    const mag = Math.hypot(mx, mz);
    if (mag > 1) { mx /= mag; mz /= mag; }

    /* جاخالی */
    if (this.dodgeTime > 0) {
      this.dodgeTime -= dt;
      const sp = 15;
      this.vx = this.dodgeDir.x * sp; this.vz = this.dodgeDir.z * sp;
      if (chance(0.7)) g.vfx.trail(this.x, 0.8, this.z, this.def.glow, 2);
    } else if (this.attackState) {
      this.attackTime += dt;
      const stage = this.attackState;
      const hitAt = stage === 'attack3' ? 0.26 : 0.17;
      if (!this.attackHit && this.attackTime >= hitAt) {
        this.attackHit = true;
        this.resolveAttack(stage);
      }
      const dur = this.actor.actions[stage]?._dur || 0.46;
      if (this.attackTime >= dur) {
        if (this.queued && this.combo < 3) {
          this.queued = false;
          const next = this.combo + 1;
          this.attackState = null;
          this.startAttack(next);
        } else {
          this.attackState = null; this.combo = 0;
          this.actor.sm.set('idle', true);
        }
      }
      const dampen = 1 - clamp(this.attackTime / dur, 0, 1) * 0.55;
      const moveFactor = 0.6 * dampen;
      this.vx = damp(this.vx, mx * this.speed * moveFactor, 12, dt);
      this.vz = damp(this.vz, mz * this.speed * moveFactor, 12, dt);
    } else {
      const effSpeed = this.speed * (this.actor.effects.frozen > 0 ? 0.45 : 1);
      this.vx = damp(this.vx, mx * effSpeed, 12, dt);
      this.vz = damp(this.vz, mz * effSpeed, 12, dt);
      if (mag > 0.15 && this.actionLock <= 0) {
        const want = Math.atan2(mx, mz);
        this.facing = dampAngle(this.facing, want, 11, dt);
      }
    }
    if (input.aim && mag < 0.15) {
      const target = nearest(g.enemies, this.x, this.z, 14);
      if (target) this.facing = dampAngle(this.facing, angleTo(this.x, this.z, target.x, target.z), 8, dt);
    }
    this.facing = dampAngle(this.facing, input.face || this.facing, 9, dt);

    /* حرکت + برخورد */
    this.x += (this.vx + this.knockX) * dt;
    this.z += (this.vz + this.knockZ) * dt;
    this.knockX = damp(this.knockX, 0, 9, dt);
    this.knockZ = damp(this.knockZ, 0, 9, dt);
    const [nx, nz] = g.world.resolve(this.x, this.z, 0.38);
    this.x = nx; this.z = nz;
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.y = this.facing;
    this.bar.quaternion.copy(g.camera.quaternion);
    this.bar.userData.fg.scale.x = clamp(this.hp / this.maxHp, 0, 1);
    this.bar.userData.fg.position.x = -(1 - this.hp / this.maxHp) * 0.48;
    this.bar.visible = this.hp < this.maxHp;

    /* حالت انیمیشن */
    if (!this.grounded) {
      this.actor.sm.set(this.vy > 0.4 ? 'jump' : 'fall');
    } else if (this.landTime > 0) {
      this.actor.sm.set('land');
    } else if (!this.attackState && this.dodgeTime <= 0 && this.actionLock <= 0) {
      const sp = Math.hypot(this.vx, this.vz);
      if (sp > this.speed * 0.75) this.actor.sm.set('run');
      else if (sp > 0.5) this.actor.sm.set('walk');
      else this.actor.sm.set('idle');
    }
    updateCharacter(this.actor, dt);
  }

  startAttack(index = 1) {
    if (!this.alive || this.busy || this.dodgeTime > 0) return false;
    const stage = index === 2 ? 'attack2' : index === 3 ? 'attack3' : 'attack';
    this.attackState = stage;
    this.attackTime = 0; this.attackHit = false;
    this.combo = index; this.queued = false;
    this.attackLog.push(stage);
    if (this.attackLog.length > 30) this.attackLog.shift();
    const inp = this.game.input;
    if (inp && Math.hypot(inp.move.x, inp.move.y) < 0.4) {
      const t = nearest(this.game.enemies, this.x, this.z, this.range * 1.6);
      if (t) this.facing = angleTo(this.x, this.z, t.x, t.z);
    }
    this.actor.sm.set(stage, true);
    this.game.audio.play('swing');
    return true;
  }
  attack() {
    if (this.attackState) { if (this.attackTime > 0.1) this.queued = true; return false; }
    return this.startAttack(this.combo === 3 ? 1 : this.combo + 1);
  }
  resolveAttack(stage) {
    const g = this.game;
    const mult = stage === 'attack3' ? 1.65 : stage === 'attack2' ? 1.2 : 1;
    if (this.def.weapon === 'bow' || this.def.weapon === 'staff') {
      const dir = this.facing;
      g.spawnProjectile({ x: this.x + Math.sin(dir)*0.6, y: 1.05, z: this.z + Math.cos(dir)*0.6,
        vx: Math.sin(dir)*18, vz: Math.cos(dir)*18, team: 'player', dmg: this.dmg * mult,
        radius: this.def.weapon === 'staff' ? 0.42 : 0.25, life: 1.4,
        color: this.def.glow, kind: this.def.weapon === 'staff' ? 'fire' : 'arrow',
        pierce: this.def.weapon === 'bow' && stage === 'attack3' ? 3 : 0 });
      g.audio.play(this.def.weapon === 'bow' ? 'arrow' : 'fire');
    } else {
      const range = this.range * (stage === 'attack3' ? 1.15 : 1);
      g.vfx.slash(this.x + Math.sin(this.facing)*0.9, 1.0, this.z + Math.cos(this.facing)*0.9,
        this.facing, this.def.glow, range * 0.8);
      let hits = 0;
      for (const e of g.enemies) {
        if (!e.alive) continue;
        if (inArc(this.x, this.z, this.facing, e.x, e.z, range + e.radius, 1.05)) {
          e.takeDamage(this.dmg * mult, this, 2.6);
          hits++;
        }
      }
      if (hits) g.audio.play(stage === 'attack3' ? 'crit' : 'hit');
    }
  }
  dodge(input) {
    if (!this.alive || this.dodgeTime > 0 || this.cooldowns.dodge > 0) return false;
    let dx = input.move.x, dz = input.move.y;
    if (Math.hypot(dx, dz) < 0.1) { dx = Math.sin(this.facing); dz = Math.cos(this.facing); }
    const m = Math.hypot(dx, dz);
    this.dodgeDir = { x: dx / m, z: dz / m };
    this.dodgeTime = 0.24;
    this.attackState = null; this.combo = 0;
    this.invuln = 0.34;
    this.cooldowns.dodge = 1.5;
    this.actor.sm.set('dodge', true);
    this.game.audio.play('dodge');
    this.game.vfx.burst(this.x, 0.4, this.z, this.def.glow, 12, { speed: 2.5, life: 0.35 });
    return true;
  }
  special() {
    if (!this.alive || this.busy || this.cooldowns.special > 0) return false;
    const g = this.game, k = this.def.special.kind;
    this.cooldowns.special = this.def.special.cd * upgradeBonus('focus');
    this.actionLock = 0.42;
    this.actor.sm.set(k === 'fireball' || k === 'frostWave' ? 'cast' : 'attack3', true);
    g.audio.play(k === 'frostWave' ? 'ice' : k === 'fireball' ? 'fire' : 'swing');
    g.vfx.ring(this.x, this.z, 1.4, this.def.glow, { life: 0.45, grow: 2.2 });

    if (k === 'whirl') {
      for (const e of g.enemies) if (e.alive && dist(this.x, this.z, e.x, e.z) < 3.6 + e.radius)
        e.takeDamage(this.dmg * 2.1, this, 4.5);
      g.vfx.slash(this.x, 1, this.z, this.facing, this.def.glow, 3.5);
      g.vfx.slash(this.x, 1, this.z, this.facing + Math.PI, this.def.glow, 3.5);
      g.vfx.burst(this.x, 1, this.z, this.def.glow, 30, { speed: 5 });
    } else if (k === 'fireball') {
      g.spawnProjectile({ x: this.x + Math.sin(this.facing), y: 1.1, z: this.z + Math.cos(this.facing),
        vx: Math.sin(this.facing)*13, vz: Math.cos(this.facing)*13, team: 'player',
        dmg: this.dmg * 2.6, radius: 0.55, life: 2.0, color: 0xff6a20, kind: 'fireball',
        explode: 2.8, burn: 3 });
    } else if (k === 'pierceArrow') {
      g.spawnProjectile({ x: this.x + Math.sin(this.facing)*0.6, y: 1.1, z: this.z + Math.cos(this.facing)*0.6,
        vx: Math.sin(this.facing)*26, vz: Math.cos(this.facing)*26, team: 'player',
        dmg: this.dmg * 2.4, radius: 0.4, life: 1.6, color: 0xaaffb0, kind: 'arrow', pierce: 6 });
      g.audio.play('arrow');
    } else if (k === 'frostWave') {
      g.vfx.frostNova(this.x, this.z, 4.2);
      for (const e of g.enemies) if (e.alive && dist(this.x, this.z, e.x, e.z) < 4.2 + e.radius) {
        e.takeDamage(this.dmg * 1.7, this, 2.2); e.freeze(2.6);
      }
    } else if (k === 'blinkStrike') {
      const t = nearest(g.enemies, this.x, this.z, 12);
      if (t) {
        const a = angleTo(t.x, t.z, this.x, this.z);
        this.x = t.x + Math.sin(a) * 1.4; this.z = t.z + Math.cos(a) * 1.4;
        const [nx, nz] = g.world.resolve(this.x, this.z, 0.4); this.x = nx; this.z = nz;
        this.facing = angleTo(this.x, this.z, t.x, t.z);
        g.vfx.burst(this.x, 1, this.z, this.def.glow, 22, { speed: 4 });
        t.takeDamage(this.dmg * 3.0, this, 3.2);
        this.invuln = 0.4;
      }
    }
    return true;
  }
  ultimate() {
    if (!this.alive || !this.ultimateReady || this.busy) return false;
    const g = this.game, k = this.def.ultimate.kind;
    this.charge = 0;
    this.actionLock = 0.9;
    this.invuln = Math.max(this.invuln, 0.7);
    this.actor.sm.set('cast', true);
    g.audio.play('ult');
    g.vfx.ring(this.x, this.z, 2, 0xffffff, { life: 0.8, grow: 5, thickness: 0.4 });
    if (k === 'infernoSlash') {
      g.vfx.explosion(this.x + Math.sin(this.facing)*2, 1, this.z + Math.cos(this.facing)*2, 0xff7a2a, 4);
      for (const e of g.enemies) if (e.alive && inArc(this.x, this.z, this.facing, e.x, e.z, 7.5 + e.radius, 1.7))
        e.takeDamage(this.dmg * 4.5, this, 6);
    } else if (k === 'meteor') {
      const targets = g.enemies.filter(e => e.alive).slice(0, 6);
      for (let i = 0; i < Math.max(3, targets.length); i++) {
        const t = targets[i % targets.length];
        const tx = t ? t.x + rand(1.5,-1.5) : this.x + rand(5,-5);
        const tz = t ? t.z + rand(1.5,-1.5) : this.z + rand(5,-5);
        g.schedule(0.25 + i * 0.16, () => {
          g.vfx.meteor(tx, tz);
          g.audio.play('fire');
          for (const e of g.enemies) if (e.alive && dist(tx, tz, e.x, e.z) < 3.1 + e.radius)
            e.takeDamage(this.dmg * 2.6, this, 3.5);
        });
      }
    } else if (k === 'arrowRain') {
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * TAU, r = rand(7, 1);
        g.schedule(i * 0.05, () => g.spawnProjectile({ x: this.x + Math.sin(a)*r, y: 8,
          z: this.z + Math.cos(a)*r, vx: 0, vz: 0, vy: -14, team: 'player', dmg: this.dmg * 1.5,
          radius: 0.35, life: 1.2, color: 0xb6ff9c, kind: 'arrow', ground: true, explode: 0 }));
      }
    } else if (k === 'blizzard') {
      for (let i = 0; i < 3; i++) g.schedule(i * 0.22, () => {
        g.vfx.frostNova(this.x, this.z, 6 + i);
        for (const e of g.enemies) if (e.alive && dist(this.x, this.z, e.x, e.z) < 6 + i + e.radius) {
          e.takeDamage(this.dmg * 1.3, this, 2); e.freeze(3.2);
        }
      });
      g.audio.play('ice');
    } else if (k === 'shadowStorm') {
      for (let i = 0; i < 5; i++) g.schedule(i * 0.14, () => {
        const t = nearest(g.enemies, this.x, this.z, 14);
        if (!t) return;
        g.vfx.explosion(t.x, 1, t.z, 0xb14cff, 2.4);
        t.takeDamage(this.dmg * 2.2, this, 2.5);
      });
    }
    return true;
  }
  takeDamage(amount, source, knock = 0) {
    if (!this.alive || this.invuln > 0) return false;
    const dmg = Math.max(1, Math.round(amount * (1 - this.armor)));
    this.hp -= dmg;
    this.invuln = 0.42;
    this.hitFlash = 0.2;
    flashCharacter(this.actor, 0.18);
    this.charge = Math.min(100, this.charge + 2.5);
    this.game.vfx.damageNumber(this.x, 1.7, this.z, dmg, false, '#ff8f8f');
    this.game.vfx.sparks(this.x, 1.1, this.z, 0xff6666, this.facing + Math.PI, 8);
    this.game.audio.play('hurt');
    this.game.shake(0.25);
    this.game.hitStop = Math.max(this.game.hitStop || 0, 0.05);
    if (source) {
      const a = angleTo(source.x, source.z, this.x, this.z);
      this.knockX = Math.sin(a) * knock; this.knockZ = Math.cos(a) * knock;
    }
    if (this.hp <= 0) {
      this.hp = 0; this.alive = false;
      this.actor.sm.set('death', true);
      this.game.audio.play('death');
      this.game.vfx.burst(this.x, 1, this.z, this.def.glow, 24, { speed: 3 });
      this.game.onPlayerDeath();
    } else {
      this.attackState = null; this.combo = 0;
      this.actor.sm.set('hit', true);
    }
    return true;
  }
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }
  dispose() { this.game.scene.remove(this.root); disposeCharacter(this.actor); }
}

export class Enemy {
  constructor(game, type, x, z, isBoss = false) {
    this.game = game;
    this.type = type;
    this.def = isBoss ? BOSSES[type] : ENEMIES[type];
    this.isBoss = isBoss;
    this.name = this.def.name;
    this.actor = makeCharacter(type, { scale: this.def.scale || 1 });
    this.root = this.actor.root;
    this.root.scale.setScalar(this.def.scale || 1);
    this.root.position.set(x, 0, z);
    game.scene.add(this.root);
    this.x = x; this.z = z;
    this.radius = 0.45 * (this.def.scale || 1) + (isBoss ? 0.5 : 0);
    this.maxHp = this.def.hp * (1 + game.difficulty * 0.12);
    this.hp = this.maxHp;
    this.dmg = this.def.dmg * (1 + game.difficulty * 0.1);
    this.speed = this.def.speed;
    this.alive = true;
    this.state = 'idle';
    this.stateTime = 0;
    this.facing = rand(TAU);
    this.knockX = 0; this.knockZ = 0;
    this.attackDone = false;
    this.telegraph = null;
    this.phase = 0;
    this.patternIndex = 0;
    this.pattern = null;
    this.chargeTime = 0;
    this.vx = 0; this.vz = 0;
    this.bar = healthBar(isBoss ? 0xff6a5a : 0xd06060);
    this.bar.position.y = 1.75 * (this.def.scale || 1);
    this.bar.scale.setScalar(isBoss ? 1.6 : 0.9);
    this.root.add(this.bar);
    this.bar.visible = !isBoss;
    this.flash = 0;
    if (isBoss) {
      game.audio.play('boss');
      game.vfx.ring(x, z, 3, this.def.accent, { life: 1.2, grow: 3, thickness: 0.3 });
    }
  }
  freeze(t) { this.actor.effects.frozen = Math.max(this.actor.effects.frozen, t); }
  burn(t) { this.actor.effects.burning = Math.max(this.actor.effects.burning, t); }
  changeState(s) { this.state = s; this.stateTime = 0; this.attackDone = false; this.telegraph = null; }

  update(dt) {
    if (!this.alive) { updateCharacter(this.actor, dt); return; }
    const g = this.game, p = g.player;
    this.stateTime += dt;
    this.flash = Math.max(0, this.flash - dt);
    const frozen = this.actor.effects.frozen > 0;
    const slow = frozen ? 0.28 : 1;
    const d = dist(this.x, this.z, p.x, p.z);
    const want = angleTo(this.x, this.z, p.x, p.z);
    if (this.state !== 'charge') this.facing = dampAngle(this.facing, want, frozen ? 2 : 6, dt);

    if (this.actor.effects.burning > 0 && chance(dt * 2.2)) {
      this.takeDamage(this.dmg * 0.08, p, 0, true);
      g.vfx.trail(this.x, 1.0, this.z, 0xff7a2a, 2);
    }

    switch (this.state) {
      case 'idle':
        this.actor.sm.set('idle');
        this.vx = damp(this.vx, 0, 8, dt); this.vz = damp(this.vz, 0, 8, dt);
        if (d < 22 && p.alive) this.changeState('chase');
        break;
      case 'chase': {
        this.actor.sm.set(d > 3 ? 'run' : 'walk');
        const ranged = this.def.kind === 'ranged' || this.def.kind === 'caster';
        let tx = p.x, tz = p.z;
        if (ranged) {
          const ideal = this.def.range * 0.72;
          if (d < ideal * 0.8) { tx = this.x - Math.sin(want)*2; tz = this.z - Math.cos(want)*2; }
          else if (d < ideal * 1.2) {
            tx = this.x + Math.cos(want) * Math.sin(this.stateTime*1.6) * 2;
            tz = this.z - Math.sin(want) * Math.sin(this.stateTime*1.6) * 2;
          }
        }
        const a = angleTo(this.x, this.z, tx, tz);
        const sp = this.speed * slow;
        this.vx = damp(this.vx, Math.sin(a)*sp, 6, dt);
        this.vz = damp(this.vz, Math.cos(a)*sp, 6, dt);
        if (this.isBoss) this.bossChase(dt, d);
        else {
          const ready = ranged ? d < this.def.range * 1.15 : d < this.def.range + p.radius;
          if (ready && this.stateTime > 0.4) this.changeState('windup');
        }
        break;
      }
      case 'windup': {
        this.actor.sm.set('attack');
        this.vx = damp(this.vx, 0, 8, dt); this.vz = damp(this.vz, 0, 8, dt);
        const wind = this.isBoss ? 0.75 : (this.def.kind === 'heavy' ? 0.7 : 0.45);
        if (!this.telegraph && this.stateTime > wind * 0.25) this.makeTelegraph();
        if (this.stateTime >= wind) this.changeState('attack');
        break;
      }
      case 'attack':
        if (!this.attackDone) { this.attackDone = true; this.executeAttack(); }
        this.actor.sm.set('attack');
        if (this.stateTime > 0.45) this.changeState('recover');
        break;
      case 'recover':
        this.actor.sm.set('idle');
        if (this.stateTime > (this.isBoss ? 0.5 : 0.35)) this.changeState('chase');
        break;
      case 'stagger':
        this.actor.sm.set('hit');
        if (this.stateTime > 0.32) this.changeState('chase');
        break;
      case 'charge': {
        const a = this.chargeAngle;
        this.vx = Math.sin(a) * 12; this.vz = Math.cos(a) * 12;
        this.facing = a;
        this.actor.sm.set('run');
        if (chance(0.8)) g.vfx.trail(this.x, 1, this.z, this.def.accent, 2);
        if (d < this.radius + p.radius + 0.4 && !this.attackDone) {
          this.attackDone = true;
          p.takeDamage(this.dmg * 1.4, this, 5);
        }
        if (this.stateTime > 0.75 || g.world.isBlocked(this.x, this.z, this.radius)) {
          this.chargeTime = 0; this.changeState('recover');
        }
        break;
      }
    }

    if (this.state !== 'charge') {
      this.x += (this.vx + this.knockX) * dt;
      this.z += (this.vz + this.knockZ) * dt;
    }
    this.knockX = damp(this.knockX, 0, 8, dt);
    this.knockZ = damp(this.knockZ, 0, 8, dt);
    const [nx, nz] = g.world.resolve(this.x, this.z, this.radius);
    this.x = nx; this.z = nz;
    const hover = this.def.kind === 'flyer' ? 0.5 + Math.sin(g.time * 3 + this.x) * 0.16 : 0;
    this.root.position.set(this.x, hover, this.z);
    this.root.rotation.y = this.facing;
    this.bar.quaternion.copy(g.camera.quaternion);
    this.bar.userData.fg.scale.x = clamp(this.hp / this.maxHp, 0, 1);
    this.bar.userData.fg.position.x = -(1 - this.hp / this.maxHp) * 0.48;
    updateCharacter(this.actor, dt);
  }

  bossChase(dt, d) {
    const ph = this.def.phases[this.phase];
    if (this.stateTime > 2.2 || (d < 4 && this.stateTime > 0.9)) {
      this.pattern = ph.pattern[this.patternIndex % ph.pattern.length];
      this.patternIndex++;
      this.changeState('windup');
      this.game.audio.play('boss');
    }
  }
  makeTelegraph() {
    const g = this.game, p = g.player;
    let x = p.x, z = p.z, r = 2.2, color = 0xff5a4a;
    if (this.isBoss) {
      const ph = this.def.phases[this.phase];
      const pat = this.pattern || ph.pattern[0];
      r = ph.ring;
      if (pat === 'frostNova') color = 0x7fd8ff;
      else if (pat === 'meteor') { r = ph.ring * 0.7; color = 0xff8a2a; }
      else if (pat === 'charge') color = 0xffc04a;
    } else if (this.def.kind === 'ranged' || this.def.kind === 'caster') {
      r = 1.0; color = 0xc06aff;
    } else { r = 1.8; }
    this.telegraph = g.vfx.ring(x, z, r, color, { life: this.isBoss ? 0.85 : 0.5, grow: 1.0, thickness: 0.2 });
    this.telegraphX = x; this.telegraphZ = z;
  }
  executeAttack() {
    const g = this.game, p = g.player;
    if (this.isBoss) { this.executeBossAttack(); return; }
    const a = angleTo(this.x, this.z, p.x, p.z);
    g.vfx.slash(this.x + Math.sin(a)*0.8, 1, this.z + Math.cos(a)*0.8, a, this.def.accent, this.def.range);
    if (this.def.kind === 'ranged' || this.def.kind === 'caster') {
      const col = this.type === 'iceThing' ? 0x9fe8ff : (this.type === 'darkMage' || this.type === 'darkArcher') ? 0xc06aff : 0xff6a3a;
      for (let i = 0; i < (this.type === 'darkMage' ? 3 : 1); i++) {
        const off = (i - 1) * 0.18;
        g.spawnProjectile({ x: this.x + Math.sin(a)*0.7, y: 1.1, z: this.z + Math.cos(a)*0.7,
          vx: Math.sin(a+off)*9, vz: Math.cos(a+off)*9, team: 'enemy', dmg: this.dmg,
          radius: 0.28, life: 2.2, color: col, kind: this.type === 'darkMage' ? 'magic' : 'arrow' });
      }
      g.audio.play(this.type === 'darkMage' ? 'fire' : 'arrow');
    } else if (inArc(this.x, this.z, this.facing, p.x, p.z, this.def.range + p.radius, 1.2)) {
      p.takeDamage(this.dmg, this, 3);
    } else g.audio.play('swing');
  }
  executeBossAttack() {
    const g = this.game, p = g.player;
    const pat = this.pattern || 'slam';
    const dmg = this.dmg;
    const accent = this.def.accent;
    if (pat === 'slam') {
      g.vfx.explosion(this.x, 0.6, this.z, accent, 3.4);
      g.audio.play('hit');
      if (dist(this.x, this.z, p.x, p.z) < this.def.phases[this.phase].ring + p.radius) p.takeDamage(dmg, this, 5);
    } else if (pat === 'fan') {
      const a = angleTo(this.x, this.z, p.x, p.z);
      for (let i = -2; i <= 2; i++) {
        const off = i * 0.22;
        g.spawnProjectile({ x: this.x + Math.sin(a)*1.1, y: 1.2, z: this.z + Math.cos(a)*1.1,
          vx: Math.sin(a+off)*11, vz: Math.cos(a+off)*11, team: 'enemy', dmg: dmg*0.65,
          radius: 0.32, life: 2.4, color: accent, kind: 'magic' });
      }
      g.audio.play('fire');
    } else if (pat === 'charge') {
      this.chargeAngle = angleTo(this.x, this.z, p.x, p.z);
      this.changeState('charge');
      g.audio.play('swing');
    } else if (pat === 'meteor') {
      const shots = this.phase >= 1 ? 5 : 3;
      for (let i = 0; i < shots; i++) g.schedule(i*0.15, () => {
        const tx = p.x + rand(3,-3), tz = p.z + rand(3,-3);
        g.vfx.meteor(tx, tz, accent);
        g.audio.play('fire');
        if (dist(tx, tz, p.x, p.z) < 2.6) p.takeDamage(dmg*0.7, this, 3);
      });
    } else if (pat === 'frostNova') {
      g.vfx.frostNova(this.x, this.z, this.def.phases[this.phase].ring + 1);
      g.audio.play('ice');
      if (dist(this.x, this.z, p.x, p.z) < this.def.phases[this.phase].ring + 1 + p.radius) {
        p.takeDamage(dmg*0.8, this, 4);
        p.actor.effects.frozen = Math.max(p.actor.effects.frozen, 1.2);
      }
    } else this.executeAttack();
  }
  takeDamage(amount, source, knock = 0, dot = false) {
    if (!this.alive) return false;
    const armor = this.def.armor || (this.isBoss ? 0.12 : 0);
    const dmg = Math.max(1, Math.round(amount * (1 - armor)));
    this.hp -= dmg;
    this.flash = 0.12;
    flashCharacter(this.actor, 0.12);
    this.game.runDamage += dmg;
    if (!dot) {
      this.game.vfx.damageNumber(this.x, 1.7 * (this.def.scale||1), this.z, dmg,
        dmg > this.dmg * 1.4, this.isBoss ? '#ffd76a' : null);
      this.game.vfx.sparks(this.x, 1.0, this.z, HIT_COLOR, angleTo(source?.x ?? this.x, source?.z ?? this.z, this.x, this.z), 10);
      this.game.hitStop = Math.max(this.game.hitStop || 0, this.isBoss ? 0.02 : 0.035);
      if (source) {
        const a = angleTo(source.x, source.z, this.x, this.z);
        const resist = this.def.kind === 'heavy' || this.isBoss ? 0.35 : 1;
        this.knockX += Math.sin(a) * knock * resist;
        this.knockZ += Math.cos(a) * knock * resist;
      }
      const critChance = source?.def?.stats?.crit || 0;
      if (critChance > 0 && chance(critChance)) {
        const bonus = Math.round(amount * 0.5);
        this.hp -= bonus;
        this.game.vfx.damageNumber(this.x, 2.1, this.z, bonus, true, '#ffe27a');
      }
      this.game.player.charge = Math.min(100, this.game.player.charge + (this.isBoss ? 1 : 2.4));
      if (!this.isBoss && this.def.kind !== 'heavy' && knock > 0 && chance(0.35)) this.changeState('stagger');
    }
    if (this.isBoss) {
      for (let i = this.def.phases.length - 1; i >= 0; i--) {
        if (this.hp / this.maxHp <= this.def.phases[i].hp && i > this.phase) {
          this.phase = i;
          this.patternIndex = 0;
          this.changeState('recover');
          this.game.vfx.explosion(this.x, 1.5, this.z, this.def.accent, 4.5);
          this.game.vfx.ring(this.x, this.z, 6, 0xffffff, { life: 1, grow: 2 });
          this.game.audio.play('boss');
          this.game.shake(0.6);
          this.game.onBossPhase(this);
          break;
        }
      }
    }
    if (this.hp <= 0) {
      this.hp = 0; this.alive = false;
      this.actor.sm.set('death', true);
      this.game.vfx.explosion(this.x, 1, this.z, this.def.accent, this.isBoss ? 5 : 2);
      this.game.audio.play('death');
      this.game.onEnemyKilled(this);
      if (this.telegraph) { /* حلقهها بهطور خودکار ناپدید میشوند */ }
    }
    return true;
  }
  dispose() { this.game.scene.remove(this.root); disposeCharacter(this.actor); }
}
