/* VFX: ذرات GPU، حلقههای هشدار، اعداد آسیب و افکتهای مبارزه */
import * as THREE from '../vendor/three/three.module.js';
import { TAU, rand, clamp, easeOut } from './utils.js';

function sparkTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,.95)');
  g.addColorStop(0.5, 'rgba(255,255,255,.32)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const VERT = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vColor = aColor; vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * (260.0 / max(-mv.z, 0.1));
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform sampler2D uMap;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  gl_FragColor = vec4(vColor, vAlpha * t.a);
}`;

class ParticleLayer {
  constructor(scene, max, blending, texture) {
    this.max = max; this.items = []; this.free = [];
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: texture } }, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, blending, toneMapped: false
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  spawn(p) {
    if (this.items.length >= this.max) this.items.shift();
    this.items.push(Object.assign({ life: 0, maxLife: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      g: -4, drag: 0.9, size: 10, color: 0xffffff, fade: 1 }, p));
  }
  update(dt) {
    const items = this.items;
    for (let i = items.length - 1; i >= 0; i--) {
      const p = items[i];
      p.life += dt;
      if (p.life >= p.maxLife) { items.splice(i, 1); continue; }
      p.vy += p.g * dt;
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.02 && p.g < 0) { p.y = 0.02; p.vy *= -0.25; p.vx *= 0.6; p.vz *= 0.6; }
      const t = p.life / p.maxLife;
      const c = new THREE.Color(p.color);
      const o = i * 3;
      this.pos[o] = p.x; this.pos[o + 1] = p.y; this.pos[o + 2] = p.z;
      this.col[o] = c.r; this.col[o + 1] = c.g; this.col[o + 2] = c.b;
      this.size[i] = p.size * (1 - t * 0.55);
      this.alpha[i] = clamp((1 - t) * p.fade, 0, 1);
    }
    this.geo.setDrawRange(0, items.length);
    for (const k of ['position', 'aColor', 'aSize', 'aAlpha']) this.geo.attributes[k].needsUpdate = true;
  }
  clear() { this.items.length = 0; this.geo.setDrawRange(0, 0); }
}

export class VFX {
  constructor(scene, camera, overlay) {
    this.scene = scene; this.camera = camera; this.overlay = overlay;
    const tex = sparkTexture();
    this.add = new ParticleLayer(scene, 900, THREE.AdditiveBlending, tex);
    this.soft = new ParticleLayer(scene, 500, THREE.NormalBlending, tex);
    this.rings = [];
    this.flashes = [];
    this.numbers = [];
    this.shake = 0;
    this.quality = 1;
  }
  setQuality(q) { this.quality = q.particles; }
  clear() {
    this.add.clear(); this.soft.clear();
    for (const r of this.rings) this.scene.remove(r.mesh);
    for (const f of this.flashes) this.scene.remove(f.mesh);
    this.rings.length = 0; this.flashes.length = 0;
    if (this.overlay) this.overlay.innerHTML = '';
    this.numbers.length = 0;
  }

  burst(x, y, z, color, count = 16, opts = {}) {
    const n = Math.round(count * this.quality);
    const { speed = 3.2, spread = 1, size = 14, life = 0.55, g = -4, layer = this.add } = opts;
    for (let i = 0; i < n; i++) {
      const a = rand(TAU), e = rand(1, -0.2);
      const v = speed * rand(1.2, 0.4);
      layer.spawn({ x, y, z, vx: Math.cos(a) * v * spread, vy: e * v + 1.2, vz: Math.sin(a) * v * spread,
        g, drag: 0.92, size: size * rand(1.4, 0.6), maxLife: life * rand(1.4, 0.7), color,
        fade: 1 });
    }
  }
  sparks(x, y, z, color = 0xffd27a, dir = 0, count = 14) {
    const n = Math.round(count * this.quality);
    for (let i = 0; i < n; i++) {
      const a = dir + rand(1.3, -1.3), v = rand(6, 2);
      this.add.spawn({ x, y, z, vx: Math.cos(a) * v, vy: rand(4, 0.5), vz: Math.sin(a) * v,
        g: -9, drag: 0.86, size: rand(16, 6), maxLife: rand(0.45, 0.18), color });
    }
  }
  trail(x, y, z, color, count = 3) {
    for (let i = 0; i < Math.round(count * this.quality); i++)
      this.add.spawn({ x: x + rand(0.2,-0.2), y: y + rand(0.2,-0.2), z: z + rand(0.2,-0.2),
        vx: rand(0.6,-0.6), vy: rand(0.9,0.1), vz: rand(0.6,-0.6), g: 0.4, drag: 0.9,
        size: rand(13, 6), maxLife: rand(0.5, 0.25), color });
  }
  ring(x, z, radius, color, opts = {}) {
    const { life = 0.6, thickness = 0.16, y = 0.06, grow = 1.25 } = opts;
    const g = new THREE.RingGeometry(radius - thickness, radius, 48);
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const mesh = new THREE.Mesh(g, m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.rings.push({ mesh, life: 0, max: life, r: radius, grow });
    return this.rings[this.rings.length - 1];
  }
  flash(x, y, z, color, radius = 1, life = 0.28) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 8),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.position.set(x, y, z); this.scene.add(m);
    this.flashes.push({ mesh: m, life: 0, max: life, r: radius });
  }
  slash(x, y, z, facing, color, radius = 2.1) {
    const n = Math.round(18 * this.quality);
    for (let i = 0; i < n; i++) {
      const a = facing - 1.0 + (i / n) * 2.0;
      const r = radius * rand(1.05, 0.75);
      this.add.spawn({ x: x + Math.sin(a) * r, y: y + rand(0.5, -0.4), z: z + Math.cos(a) * r,
        vx: Math.sin(a) * 1.6, vy: rand(1.6, 0.2), vz: Math.cos(a) * 1.6,
        g: -2, drag: 0.9, size: rand(17, 8), maxLife: rand(0.34, 0.16), color });
    }
  }
  explosion(x, y, z, color, radius = 2.5) {
    this.flash(x, y, z, color, radius * 0.55, 0.3);
    this.ring(x, z, radius * 0.7, color, { life: 0.5, grow: 1.5, thickness: 0.22 });
    this.burst(x, y, z, color, Math.round(34 * this.quality), { speed: 5.5, size: 20, life: 0.7 });
    this.burst(x, y, z, 0xffffff, Math.round(12 * this.quality), { speed: 3.0, size: 12, life: 0.35 });
    this.shake = Math.max(this.shake, 0.35);
  }
  frostNova(x, z, radius = 4) {
    this.ring(x, z, radius * 0.5, 0x9fe8ff, { life: 0.7, grow: 2.1, thickness: 0.3 });
    for (let i = 0; i < Math.round(40 * this.quality); i++) {
      const a = rand(TAU), r = rand(radius, 0.3), v = rand(8, 3);
      this.soft.spawn({ x: x + Math.sin(a)*r, y: rand(1.6, 0.1), z: z + Math.cos(a)*r,
        vx: Math.sin(a)*v, vy: rand(1.5,-0.5), vz: Math.cos(a)*v, g: -2, drag: 0.93,
        size: rand(16, 6), maxLife: rand(1.1, 0.5), color: i % 3 ? 0xbff0ff : 0xffffff });
    }
  }
  meteor(x, z, color = 0xff6a20) {
    this.flash(x, 0.4, z, color, 1.6, 0.4);
    this.explosion(x, 0.5, z, color, 3.2);
  }
  damageNumber(x, y, z, value, crit = false, color = null) {
    if (!this.overlay) return;
    const el = document.createElement('div');
    el.className = 'dmg-num' + (crit ? ' crit' : '') + (this.quality < 0.5 ? ' compact' : '');
    el.textContent = Math.round(value);
    if (color) el.style.color = color;
    this.overlay.appendChild(el);
    this.numbers.push({ el, x, y, z, life: 0, max: 0.85 });
  }
  update(dt, camera, w, h) {
    this.add.update(dt); this.soft.update(dt);
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.life += dt;
      const t = r.life / r.max;
      if (t >= 1) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); this.rings.splice(i, 1); continue; }
      const sc = 1 + t * (r.grow - 1);
      r.mesh.scale.setScalar(sc);
      r.mesh.material.opacity = 0.9 * (1 - t) * (1 - t);
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i]; f.life += dt;
      const t = f.life / f.max;
      if (t >= 1) { this.scene.remove(f.mesh); f.mesh.geometry.dispose(); f.mesh.material.dispose(); this.flashes.splice(i, 1); continue; }
      f.mesh.scale.setScalar(1 + t * 1.5);
      f.mesh.material.opacity = 0.75 * (1 - t);
    }
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i]; n.life += dt;
      const t = n.life / n.max;
      if (t >= 1) { n.el.remove(); this.numbers.splice(i, 1); continue; }
      const v = new THREE.Vector3(n.x, n.y + t * 1.4, n.z).project(camera);
      n.el.style.transform = `translate(-50%,-50%) translate(${(v.x*0.5+0.5)*w}px,${(-v.y*0.5+0.5)*h}px) scale(${1 + (1-t)*0.3})`;
      n.el.style.opacity = String(1 - t*t);
    }
    this.shake = Math.max(0, this.shake - dt * 1.8);
  }
}
