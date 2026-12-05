/* شخصیتهای ووکسل با جزئیات بالا + AnimationMixer + ماشین 상태
   همهٔ مدلها رویهای (procedural) ساخته میشوند؛ هیچ Asset موقتی وجود ندارد. */
import * as THREE from '../vendor/three/three.module.js';
import { HEROES, ENEMIES, BOSSES } from './config.js';
import { TAU, clamp, damp } from './utils.js';

/* سایهٔ وجوه مستقیماً در رنگ رئوس پخته میشود تا مدل به Shader نور پیچیده وابسته نباشد */
const FACE_SHADE = [1.0, 0.82, 0.92, 0.86, 1.18, 0.55];
const BOX_FACES = [
  { n: [0, 0, 1],  v: [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]] },
  { n: [0, 0,-1],  v: [[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1]] },
  { n: [1, 0, 0],  v: [[1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1]] },
  { n: [-1,0, 0],  v: [[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1]] },
  { n: [0, 1, 0],  v: [[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]] },
  { n: [0,-1, 0],  v: [[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]] }
];

let boxCounter = 0;
class VoxelBatch {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; this.count = 0; }
  add(x, y, z, sx, sy, sz, color, rotY = 0) {
    boxCounter++;
    const c = new THREE.Color(color);
    const cos = Math.cos(rotY), sin = Math.sin(rotY);
    for (let f = 0; f < BOX_FACES.length; f++) {
      const face = BOX_FACES[f];
      const shade = FACE_SHADE[f];
      const base = this.count * 4;
      const nx = face.n[0] * cos + face.n[2] * sin;
      const nz = -face.n[0] * sin + face.n[2] * cos;
      for (const v of face.v) {
        const vx = v[0] * sx * 0.5, vy = v[1] * sy * 0.5, vz = v[2] * sz * 0.5;
        this.pos.push(x + vx * cos + vz * sin, y + vy, z - vx * sin + vz * cos);
        this.nor.push(nx, face.n[1], nz);
        this.col.push(clamp(c.r * shade, 0, 1), clamp(c.g * shade, 0, 1), clamp(c.b * shade, 0, 1));
      }
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      this.count += 4;
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
  get empty() { return this.count === 0; }
}

/* نور نقطهای مشترک برای چشمها و کریستالها */
let glowTexture = null;
function getGlowTexture() {
  if (glowTexture) return glowTexture;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  glowTexture = new THREE.CanvasTexture(c);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

/* MeshLambertMaterial: Shader ساده و سازگار با WebGL1/WebView، برخلاف MeshBasic
   به نور واقعی واکنش میدهد و emissive ملایم دارد تا بدن در تاریکی سیاه نشود. */
const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true,
  emissive: 0x2a2a30, emissiveIntensity: 0.4, fog: false });
const metalMat = new THREE.MeshLambertMaterial({ vertexColors: true,
  emissive: 0x30343c, emissiveIntensity: 0.45, fog: false });
const glowMat  = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

function joint(name, parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.name = name; g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function attachBatch(batch, parent, material = solidMat) {
  if (batch.empty) return null;
  const mesh = new THREE.Mesh(batch.geometry(), material);
  mesh.castShadow = true; mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}

function addGlow(parent, color, x, y, z, size = 0.22) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getGlowTexture(), color, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false
  }));
  s.position.set(x, y, z); s.scale.set(size, size, 1);
  parent.add(s);
  return s;
}

/* ---- ساخت مدل بر اساس نوع ---- */
function buildBody(root, cfg) {
  const rig = {};
  rig.root = root;
  rig.hips = joint('hips', root, 0, (cfg.hipY ?? 0.62) + 0.07, 0);
  rig.torso = joint('torso', rig.hips, 0, 0.12, 0);
  rig.head = joint('head', rig.torso, 0, cfg.headY ?? 0.52, 0);
  rig.armL = joint('armL', rig.torso, -(cfg.shoulder ?? 0.30), 0.34, 0);
  rig.armR = joint('armR', rig.torso,  (cfg.shoulder ?? 0.30), 0.34, 0);
  rig.foreL = joint('foreL', rig.armL, 0, -0.30, 0);
  rig.foreR = joint('foreR', rig.armR, 0, -0.30, 0);
  rig.legL = joint('legL', rig.hips, -0.15, -0.04, 0);
  rig.legR = joint('legR', rig.hips,  0.15, -0.04, 0);
  rig.shinL = joint('shinL', rig.legL, 0, -0.30, 0);
  rig.shinR = joint('shinR', rig.legR, 0, -0.30, 0);
  rig.cape = joint('cape', rig.torso, 0, 0.30, -0.17);
  rig.weapon = joint('weapon', rig.foreR, 0, -0.26, 0.04);

  const P = cfg.palette;
  const add = (b, ...a) => b.add(...a);
  const t = new VoxelBatch(), h = new VoxelBatch(), al = new VoxelBatch(), ar = new VoxelBatch();
  const ll = new VoxelBatch(), lr = new VoxelBatch(), cp = new VoxelBatch(), wp = new VoxelBatch();
  const metal = new VoxelBatch(), glow = new VoxelBatch();

  const s = cfg.scale ?? 1;
  /* تنه: لایههای زره، کمربند، سینهساز */
  add(t, 0, 0.04, 0, 0.52*s, 0.46*s, 0.34*s, P.body);
  add(t, 0, 0.20, 0.17*s, 0.40*s, 0.24*s, 0.08*s, P.trim);
  add(t, 0, -0.12, 0, 0.48*s, 0.12*s, 0.36*s, P.dark);
  add(t, 0, 0.02, 0.19*s, 0.14*s, 0.18*s, 0.06*s, P.accent);
  add(t, 0, 0.10, -0.19*s, 0.30*s, 0.30*s, 0.10*s, P.dark);
  if (cfg.features.plate) {
    add(metal, -0.14*s, 0.14*s, 0.19*s, 0.20*s, 0.26*s, 0.09*s, P.metal);
    add(metal,  0.14*s, 0.14*s, 0.19*s, 0.20*s, 0.26*s, 0.09*s, P.metal);
    add(glow, 0, 0.06*s, 0.245*s, 0.06*s, 0.12*s, 0.03*s, P.glow);
  }
  if (cfg.features.ribs) {
    for (let i = 0; i < 3; i++) add(t, 0, (0.14 - i*0.13)*s, 0.18*s, (0.36 - i*0.03)*s, 0.045*s, 0.06*s, P.bone);
  }
  if (cfg.features.crystalCore) add(glow, 0, 0.04*s, 0.21*s, 0.16*s, 0.20*s, 0.08*s, P.glow);

  /* سر و کلاه */
  add(h, 0, 0, 0, 0.32*s, 0.30*s, 0.30*s, P.skin);
  add(h, 0, 0.16*s, 0, 0.36*s, 0.12*s, 0.34*s, P.helm);
  add(h, 0, 0.23*s, -0.02*s, 0.22*s, 0.08*s, 0.26*s, P.trim);
  add(h, -0.10*s, 0.01*s, 0.16*s, 0.07*s, 0.07*s, 0.04*s, P.glow);
  add(h,  0.10*s, 0.01*s, 0.16*s, 0.07*s, 0.07*s, 0.04*s, P.glow);
  if (cfg.features.horn) {
    add(h, -0.21*s, 0.26*s, 0, 0.09*s, 0.26*s, 0.09*s, P.accent, -0.25);
    add(h,  0.21*s, 0.26*s, 0, 0.09*s, 0.26*s, 0.09*s, P.accent,  0.25);
  }
  if (cfg.features.crest) {
    add(h, 0, 0.34*s, -0.06*s, 0.08*s, 0.30*s, 0.18*s, P.accent);
    add(glow, 0, 0.46*s, -0.06*s, 0.05*s, 0.10*s, 0.05*s, P.glow);
  }
  if (cfg.features.hood) {
    add(h, 0, 0.12*s, -0.06*s, 0.40*s, 0.34*s, 0.34*s, P.body);
    add(h, 0, -0.02*s, 0.14*s, 0.30*s, 0.14*s, 0.10*s, P.dark);
  }
  if (cfg.features.mask) add(h, 0, -0.04*s, 0.16*s, 0.28*s, 0.12*s, 0.06*s, P.dark);

  /* بازوها و شانهها */
  for (const [b, sign] of [[al, -1], [ar, 1]]) {
    add(b, 0, -0.14*s, 0, 0.20*s, 0.30*s, 0.20*s, P.body);
    add(b, sign*0.02*s, 0.04*s, 0, 0.28*s, 0.16*s, 0.28*s, P.trim);
    add(b, 0, -0.30*s, 0, 0.16*s, 0.18*s, 0.16*s, P.dark);
  }
  if (cfg.features.pauldrons) {
    for (const [b, sign] of [[al, -1], [ar, 1]]) {
      add(metal, sign*0.06*s, 0.08*s, 0, 0.30*s, 0.18*s, 0.32*s, P.metal);
      add(glow, sign*0.10*s, 0.18*s, 0.08*s, 0.05*s, 0.05*s, 0.05*s, P.glow);
    }
  }
  /* پاها */
  for (const [b, sign] of [[ll, -1], [lr, 1]]) {
    add(b, 0, -0.16*s, 0, 0.20*s, 0.34*s, 0.22*s, P.body);
    add(b, 0, -0.30*s, 0.02*s, 0.18*s, 0.20*s, 0.20*s, P.dark);
  }
  /* شنل / پارچه */
  if (cfg.features.cape) {
    for (let i = 0; i < 3; i++) {
      const w = (0.44 - i*0.05)*s;
      add(cp, 0, -0.10*i*s, -0.02*i*s, w, 0.14*s, 0.08*s, i === 0 ? P.trim : P.cloth);
    }
    add(cp, 0, -0.34*s, -0.08*s, 0.34*s, 0.14*s, 0.08*s, P.cloth);
  }
  if (cfg.features.scarf) {
    for (let i = 0; i < 4; i++) add(cp, (0.06*i)*s, (-0.12*i)*s, (-0.03*i)*s, 0.12*s, 0.10*s, 0.07*s, P.cloth);
  }

  /* سلاح */
  const W = cfg.weapon;
  if (W === 'sword') {
    add(wp, 0, -0.30*s, 0, 0.08*s, 0.62*s, 0.05*s, P.metal);
    add(metal, 0, -0.62*s, 0, 0.055*s, 0.26*s, 0.03*s, 0xe8f2ff);
    add(wp, 0, 0.02*s, 0, 0.30*s, 0.07*s, 0.09*s, P.accent);
    add(wp, 0, 0.10*s, 0, 0.07*s, 0.16*s, 0.07*s, P.dark);
    add(glow, 0, -0.62*s, 0.02*s, 0.05*s, 0.30*s, 0.03*s, P.glow);
    if (cfg.features.shield) {
      const sh = new VoxelBatch();
      for (let i = 0; i < 3; i++) sh.add(0, 0, 0, (0.42-i*0.04)*s, (0.50-i*0.04)*s, 0.07*s, i === 1 ? P.accent : P.metal);
      attachBatch(sh, rig.foreL, metalMat);
      addGlow(rig.foreL, P.glow, 0, 0, 0.08*s, 0.16*s);
    }
  } else if (W === 'staff') {
    add(wp, 0, -0.34*s, 0, 0.07*s, 0.86*s, 0.07*s, P.dark);
    add(glow, 0, -0.80*s, 0, 0.22*s, 0.26*s, 0.22*s, P.glow);
    add(wp, 0, -0.80*s, 0, 0.12*s, 0.14*s, 0.12*s, P.accent);
    add(glow, 0, -0.80*s, 0, 0.14*s, 0.16*s, 0.14*s, 0xffffff);
  } else if (W === 'bow') {
    add(wp, 0, -0.28*s, 0, 0.06*s, 0.70*s, 0.07*s, P.dark, 0.16);
    add(wp, 0.08*s, -0.28*s, 0, 0.03*s, 0.68*s, 0.03*s, P.accent, 0.16);
    add(wp, 0, -0.60*s, 0, 0.20*s, 0.06*s, 0.07*s, P.metal);
    add(glow, 0.08*s, -0.28*s, 0, 0.02*s, 0.30*s, 0.02*s, P.glow);
  } else if (W === 'axe') {
    add(wp, 0, -0.34*s, 0, 0.08*s, 0.80*s, 0.08*s, P.dark);
    add(metal, 0.12*s, -0.70*s, 0, 0.34*s, 0.30*s, 0.07*s, P.metal);
    add(metal, -0.10*s, -0.70*s, 0, 0.18*s, 0.22*s, 0.07*s, P.metal);
    add(glow, 0.14*s, -0.70*s, 0.04*s, 0.20*s, 0.18*s, 0.04*s, P.glow);
  } else if (W === 'daggers') {
    for (const sx of [-0.10, 0.10]) {
      add(metal, sx*s, -0.26*s, 0, 0.06*s, 0.34*s, 0.04*s, 0xd9e4f0);
      add(wp, sx*s, -0.10*s, 0, 0.08*s, 0.08*s, 0.08*s, P.dark);
      add(glow, sx*s, -0.40*s, 0, 0.03*s, 0.14*s, 0.03*s, P.glow);
    }
    const d2 = new VoxelBatch();
    for (const sx of [-0.10, 0.10]) {
      d2.add(sx*s, -0.26*s, 0, 0.06*s, 0.34*s, 0.04*s, 0xd9e4f0);
      d2.add(sx*s, -0.40*s, 0, 0.03*s, 0.12*s, 0.03*s, P.glow);
    }
    attachBatch(d2, rig.foreL, metalMat);
  } else if (W === 'mace') {
    add(wp, 0, -0.32*s, 0, 0.09*s, 0.76*s, 0.09*s, P.dark);
    add(metal, 0, -0.72*s, 0, 0.28*s, 0.28*s, 0.28*s, P.metal);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      add(metal, Math.sin(a)*0.17*s, -0.72*s, Math.cos(a)*0.17*s, 0.10*s, 0.12*s, 0.10*s, P.accent);
    }
  } else if (W === 'claws') {
    for (const sx of [-0.08, 0, 0.08]) {
      add(metal, sx*s, -0.32*s, 0.04*s, 0.05*s, 0.24*s, 0.05*s, P.accent);
    }
  }

  attachBatch(t, rig.torso, solidMat);
  attachBatch(metal, rig.torso, metalMat);
  attachBatch(glow, rig.torso, glowMat);
  attachBatch(h, rig.head, solidMat);
  attachBatch(al, rig.armL, solidMat);
  attachBatch(ar, rig.armR, solidMat);
  attachBatch(ll, rig.legL, solidMat);
  attachBatch(lr, rig.legR, solidMat);
  attachBatch(cp, rig.cape, solidMat);
  attachBatch(wp, rig.weapon, metalMat);

  /* چشمها و شعاع کریستال */
  addGlow(rig.head, P.glow, -0.10*s, 0.01*s, 0.18*s, 0.11*s);
  addGlow(rig.head, P.glow,  0.10*s, 0.01*s, 0.18*s, 0.11*s);

  if (cfg.features.flyer) {
    rig.hips.position.y = 1.05;
    const wings = new VoxelBatch();
    for (let i = 0; i < 3; i++) {
      wings.add(-0.28*s - i*0.14*s, 0.18*s - i*0.04*s, -0.10*s, 0.20*s, 0.12*s, 0.36*s, P.cloth, 0.3 + i*0.2);
      wings.add( 0.28*s + i*0.14*s, 0.18*s - i*0.04*s, -0.10*s, 0.20*s, 0.12*s, 0.36*s, P.cloth, -0.3 - i*0.2);
    }
    attachBatch(wings, rig.torso, solidMat);
  }
  if (cfg.features.mane) {
    const m = new VoxelBatch();
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * TAU;
      m.add(Math.sin(a)*0.20*s, 0.24*s + Math.sin(i*2)*0.05*s, Math.cos(a)*0.20*s, 0.09*s, 0.22*s, 0.09*s, i % 2 ? P.glow : P.accent);
    }
    attachBatch(m, rig.head, glowMat);
  }
  if (cfg.features.spikes) {
    const sp = new VoxelBatch();
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU;
      sp.add(Math.sin(a)*0.22*s, 0.30*s, Math.cos(a)*0.22*s, 0.08*s, 0.26*s, 0.08*s, P.accent);
    }
    attachBatch(sp, rig.torso, metalMat);
  }
  if (cfg.features.aura) {
    addGlow(rig.hips, P.glow, 0, -0.5, 0, 1.5*s);
  }

  /* ---- جزئیات اختصاصی شوالیهٔ معیار (Sword Knight) ---- */
  if (cfg.features.knight) {
    const GOLD = 0xf1c76b, STEEL = 0xdbe8f5, LEATHER = 0x5a3b28, BLUE = 0x2c4f8f;
    const fh = new VoxelBatch(), ft = new VoxelBatch(), fa = new VoxelBatch();
    const fl = new VoxelBatch(), fw = new VoxelBatch(), fg = new VoxelBatch();
    /* چهره: ابرو، بینی، دهان، گونه و چشمان لایهدار */
    add(fh, -0.105*s, 0.055*s, 0.17*s, 0.08*s, 0.022*s, 0.03*s, 0x2a2018);
    add(fh,  0.105*s, 0.055*s, 0.17*s, 0.08*s, 0.022*s, 0.03*s, 0x2a2018);
    add(fh, -0.10*s, 0.008*s, 0.174*s, 0.065*s, 0.045*s, 0.026*s, 0xf4f1e6);
    add(fh,  0.10*s, 0.008*s, 0.174*s, 0.065*s, 0.045*s, 0.026*s, 0xf4f1e6);
    add(fh, -0.10*s, 0.006*s, 0.19*s, 0.026*s, 0.036*s, 0.014*s, 0x1b2b3a);
    add(fh,  0.10*s, 0.006*s, 0.19*s, 0.026*s, 0.036*s, 0.014*s, 0x1b2b3a);
    add(fh, 0, -0.035*s, 0.185*s, 0.035*s, 0.07*s, 0.035*s, 0xc99d78);
    add(fh, 0, -0.105*s, 0.175*s, 0.09*s, 0.018*s, 0.02*s, 0x5c3428);
    /* مو و محافظ گونه */
    for (let i = 0; i < 4; i++) {
      add(fh, (-0.16 + i*0.105)*s, -0.13*s, -0.15*s, 0.09*s, 0.16*s, 0.07*s, 0x6b4a2c);
      add(fh, (-0.16 + i*0.105)*s, 0.08*s, -0.17*s, 0.08*s, 0.20*s, 0.06*s, 0x6b4a2c);
    }
    add(fh, -0.17*s, -0.02*s, 0.10*s, 0.055*s, 0.20*s, 0.09*s, STEEL);
    add(fh,  0.17*s, -0.02*s, 0.10*s, 0.055*s, 0.20*s, 0.09*s, STEEL);
    add(fh, 0, 0.12*s, 0.18*s, 0.34*s, 0.05*s, 0.06*s, GOLD);
    add(fg, 0, 0.25*s, 0.10*s, 0.05*s, 0.16*s, 0.03*s, 0xffb43a);
    /* سینهساز لایهدار، کمربند و سگک */
    add(ft, 0, 0.16*s, 0.205*s, 0.44*s, 0.20*s, 0.05*s, STEEL);
    add(ft, 0, 0.04*s, 0.215*s, 0.36*s, 0.10*s, 0.05*s, 0xa8b9cd);
    add(ft, 0, -0.06*s, 0.21*s, 0.30*s, 0.07*s, 0.05*s, 0x8fa2b8);
    add(ft, 0, -0.13*s, 0, 0.52*s, 0.07*s, 0.38*s, LEATHER);
    add(ft, 0, -0.13*s, 0.20*s, 0.12*s, 0.09*s, 0.04*s, GOLD);
    for (let i = 0; i < 3; i++) add(ft, (-0.18 + i*0.18)*s, -0.13*s, 0.205*s, 0.04*s, 0.07*s, 0.03*s, GOLD);
    /* یقه و زره شانه */
    add(ft, 0, 0.36*s, 0, 0.30*s, 0.08*s, 0.26*s, STEEL);
    for (const sx of [-0.27, 0.27]) {
      add(ft, sx*s, 0.30*s, 0, 0.20*s, 0.10*s, 0.28*s, GOLD);
      add(ft, sx*s, 0.36*s, 0, 0.16*s, 0.09*s, 0.24*s, STEEL);
    }
    /* غلاف شمشیر روی کمر */
    add(ft, -0.28*s, -0.12*s, -0.12*s, 0.07*s, 0.55*s, 0.07*s, LEATHER, -0.3);
    add(ft, -0.36*s, -0.38*s, -0.20*s, 0.10*s, 0.08*s, 0.10*s, GOLD);
    /* بازوها: ساعدبند، میخها و دستکش انگشتدار */
    for (const [b, sx] of [[fa,-1],[fa,1]]) {
      add(fa, sx*0.01*s, -0.32*s, 0.03*s, 0.19*s, 0.20*s, 0.20*s, STEEL);
      for (let i = 0; i < 3; i++) add(fa, sx*0.04*s, (-0.26 + i*0.06)*s, 0.14*s, 0.035*s, 0.035*s, 0.035*s, GOLD);
      add(fa, 0, -0.45*s, 0.02*s, 0.17*s, 0.10*s, 0.17*s, LEATHER);
      for (let i = 0; i < 3; i++) add(fa, (-0.06 + i*0.06)*s, -0.52*s, 0.06*s, 0.04*s, 0.08*s, 0.05*s, STEEL);
    }
    /* پاها: زانوبند، ساقپوش و چکمه */
    for (const sx of [-0.15, 0.15]) {
      add(fl, sx*s, -0.31*s, 0.05*s, 0.21*s, 0.12*s, 0.22*s, STEEL);
      add(fl, sx*s, -0.44*s, 0.05*s, 0.19*s, 0.18*s, 0.21*s, 0x9fb2c8);
      add(fl, sx*s, -0.57*s, 0.07*s, 0.21*s, 0.12*s, 0.30*s, LEATHER);
      add(fl, sx*s, -0.62*s, 0.16*s, 0.20*s, 0.06*s, 0.10*s, STEEL);
    }
    /* شنل آبی با حاشیهٔ طلایی */
    for (let i = 0; i < 5; i++) {
      const w = (0.46 - i*0.035)*s;
      add(cp, 0, -0.12*i*s, -0.02*i*s, w, 0.13*s, 0.07*s, i === 0 ? GOLD : BLUE);
    }
    add(cp, 0, -0.66*s, -0.10*s, 0.36*s, 0.12*s, 0.07*s, GOLD);
    /* شمشیر: محافظ بالدار، شیار تیغه، دسته و کریستال قبضه */
    add(fw, 0, 0.02*s, 0, 0.42*s, 0.07*s, 0.10*s, GOLD);
    add(fw, -0.23*s, 0.02*s, 0, 0.10*s, 0.09*s, 0.08*s, STEEL);
    add(fw,  0.23*s, 0.02*s, 0, 0.10*s, 0.09*s, 0.08*s, STEEL);
    add(fw, 0, -0.30*s, 0.035*s, 0.018*s, 0.60*s, 0.012*s, 0x8fa5c0);
    add(fw, 0, 0.14*s, 0, 0.09*s, 0.12*s, 0.09*s, LEATHER);
    add(fw, 0, 0.23*s, 0, 0.11*s, 0.06*s, 0.11*s, GOLD);
    add(fg, 0, 0.23*s, 0.06*s, 0.05*s, 0.05*s, 0.03*s, 0xff5e4a);
    /* سپر: حاشیه، صفحه و نشان برجسته (لایهها همپوشانی ندارند) */
    const sh = new VoxelBatch();
    sh.add(0, 0, 0, 0.46*s, 0.54*s, 0.06*s, STEEL);
    sh.add(0, 0, 0.035*s, 0.36*s, 0.44*s, 0.03*s, 0x3d5f9c);
    sh.add(0, 0, 0.055*s, 0.07*s, 0.34*s, 0.02*s, GOLD);
    sh.add(0, 0, 0.055*s, 0.30*s, 0.07*s, 0.02*s, GOLD);
    sh.add(0, 0, 0.07*s, 0.10*s, 0.10*s, 0.02*s, 0xffc95e);
    attachBatch(sh, rig.foreL, metalMat);
    attachBatch(fh, rig.head, solidMat);
    attachBatch(ft, rig.torso, solidMat);
    attachBatch(fa, rig.armL, metalMat);
    attachBatch(fa, rig.armR, metalMat);
    attachBatch(fl, rig.legL, solidMat);
    attachBatch(fl, rig.legR, solidMat);
    attachBatch(fw, rig.weapon, metalMat);
    attachBatch(fg, rig.weapon, glowMat);
    addGlow(rig.head, 0xffc66a, 0, 0.27*s, 0.1*s, 0.09*s);
  }
  return rig;
}

/* ---- کلیپهای انیمیشن ---- */
function trackFromSamples(name, prop, times, values) {
  if (prop === 'quaternion') return new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, values);
  return new THREE.VectorKeyframeTrack(`${name}.position`, times, values);
}

function makeClip(name, duration, poseFn, loop = true) {
  const times = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) times.push(duration * i / steps);
  const joints = ['hips','torso','head','armL','armR','foreL','foreR','legL','legR','shinL','shinR','cape','weapon'];
  const tracks = [];
  const tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();
  for (const j of joints) {
    const vals = [];
    for (const t of times) {
      const p = poseFn(t / duration, t);
      const e = p[j] || [0, 0, 0];
      tmpE.set(e[0], e[1], e[2]);
      tmpQ.setFromEuler(tmpE);
      vals.push(tmpQ.x, tmpQ.y, tmpQ.z, tmpQ.w);
    }
    tracks.push(trackFromSamples(j, 'quaternion', times, vals));
  }
  const clip = new THREE.AnimationClip(name, duration, tracks);
  if (!loop) clip.loop = THREE.LoopOnce;
  return clip;
}

const Q = (x = 0, y = 0, z = 0) => [x, y, z];

function buildClips(cfg) {
  const swing = cfg.weapon === 'bow' || cfg.weapon === 'staff' ? 0.35 : 1;
  return {
    idle: makeClip('idle', 2.4, u => {
      const b = Math.sin(u * TAU), b2 = Math.sin(u * TAU * 2);
      return {
        torso: Q(0.02*b, 0.03*b, 0), head: Q(-0.03*b, 0.10*b, 0),
        armL: Q(0.06*b, 0, -0.10), armR: Q(-0.05*b, 0, 0.10),
        foreL: Q(-0.18 - 0.04*b, 0, 0), foreR: Q(-0.18 + 0.04*b, 0, 0),
        cape: Q(0.05 + 0.07*b, 0, 0.04*b2), weapon: Q(0, 0, 0)
      };
    }),
    walk: makeClip('walk', 0.72, u => {
      const a = u * TAU, s = Math.sin(a), c = Math.cos(a);
      return {
        torso: Q(0.10, 0.08*s, 0), head: Q(-0.06, -0.06*s, 0),
        armL: Q(-0.65*s, 0, -0.08), armR: Q(0.65*s, 0, 0.08),
        foreL: Q(-0.35, 0, 0), foreR: Q(-0.35, 0, 0),
        legL: Q(0.75*s, 0, 0), legR: Q(-0.75*s, 0, 0),
        shinL: Q(-0.35*Math.max(0, -s), 0, 0), shinR: Q(-0.35*Math.max(0, s), 0, 0),
        cape: Q(0.22 + 0.10*s, 0, 0), weapon: Q(0, 0, 0)
      };
    }),
    run: makeClip('run', 0.46, u => {
      const a = u * TAU, s = Math.sin(a);
      return {
        torso: Q(0.20, 0.10*s, 0), head: Q(-0.12, -0.08*s, 0),
        armL: Q(-0.95*s, 0, -0.12), armR: Q(0.95*s, 0, 0.12),
        foreL: Q(-0.55, 0, 0), foreR: Q(-0.55, 0, 0),
        legL: Q(1.0*s, 0, 0), legR: Q(-1.0*s, 0, 0),
        shinL: Q(-0.6*Math.max(0, -s), 0, 0), shinR: Q(-0.6*Math.max(0, s), 0, 0),
        cape: Q(0.42 + 0.12*s, 0, 0.06*s), weapon: Q(0, 0, 0)
      };
    }),
    attack: makeClip('attack', 0.46, u => {
      let k;
      if (u < 0.28) k = -0.9 * (u / 0.28);                 // windup
      else if (u < 0.55) k = -0.9 + 2.5 * ((u - 0.28) / 0.27); // swing
      else k = 1.6 - 1.6 * ((u - 0.55) / 0.45);
      return {
        torso: Q(0.05, -0.45*k, 0), head: Q(0, -0.12*k, 0),
        armR: Q(-0.4 + k*0.9*swing, 0, 0.25), foreR: Q(-0.5 - 0.4*k, 0, 0),
        armL: Q(0.3*k, 0, -0.2), foreL: Q(-0.4, 0, 0),
        legL: Q(0.2, 0, 0), legR: Q(-0.2, 0, 0),
        cape: Q(0.15, 0, 0.2*k), weapon: Q(k*0.5, 0, 0)
      };
    }, false),
    attack2: makeClip('attack2', 0.44, u => {
      const k = u < 0.3 ? -1.1 * u / 0.3 : (u < 0.6 ? -1.1 + 2.4 * (u - 0.3) / 0.3 : 1.3 * (1 - (u - 0.6) / 0.4));
      return {
        torso: Q(0, 0.5*k, 0), head: Q(0, 0.1*k, 0),
        armL: Q(-0.3 + k*0.9*swing, 0, -0.3), foreL: Q(-0.4 - 0.3*k, 0, 0),
        armR: Q(-0.2*k, 0, 0.2), foreR: Q(-0.5, 0, 0),
        cape: Q(0.18, 0, -0.18*k), weapon: Q(-k*0.4, 0, 0)
      };
    }, false),
    attack3: makeClip('attack3', 0.62, u => {
      const k = u < 0.32 ? -1.3 * u / 0.32 : (u < 0.58 ? -1.3 + 3.2 * (u - 0.32) / 0.26 : 1.9 * (1 - (u - 0.58) / 0.42));
      return {
        torso: Q(0.12, 1.1*k, 0), head: Q(-0.15, 0.2*k, 0),
        armR: Q(-0.6 + k*1.2*swing, 0, 0.4), foreR: Q(-0.3 - 0.5*k, 0, 0),
        armL: Q(0.5*k, 0, -0.4), legL: Q(0.4, 0, 0), legR: Q(-0.4, 0, 0),
        cape: Q(0.3, 0, 0.3*k), weapon: Q(k*0.8, 0, 0)
      };
    }, false),
    hit: makeClip('hit', 0.28, u => {
      const k = Math.sin(u * Math.PI);
      return { torso: Q(-0.45*k, 0.2*k, 0), head: Q(0.3*k, 0, 0), armL: Q(0.5*k, 0, 0), armR: Q(0.5*k, 0, 0), cape: Q(-0.3*k, 0, 0) };
    }, false),
    dodge: makeClip('dodge', 0.42, u => {
      const k = Math.sin(u * Math.PI);
      return { hips: Q(0.9*k, 0, 0), torso: Q(0.5*k, 0, 0), head: Q(-0.4*k, 0, 0),
        armL: Q(1.0*k, 0, -0.4), armR: Q(1.0*k, 0, 0.4), legL: Q(1.2*k, 0, 0), legR: Q(1.0*k, 0, 0), cape: Q(0.8*k, 0, 0) };
    }, false),
    death: makeClip('death', 0.9, u => {
      const k = u;
      return { hips: Q(-1.3*k, 0, 0.2*k), torso: Q(-0.5*k, 0, 0), head: Q(0.5*k, 0, 0),
        armL: Q(1.2*k, 0, -0.5), armR: Q(1.2*k, 0, 0.5), legL: Q(-0.6*k, 0, 0), legR: Q(-0.4*k, 0, 0), cape: Q(0.6*k, 0, 0) };
    }, false),
    jump: makeClip('jump', 0.34, u => {
      const k = u;
      return { hips: Q(-0.22*k, 0, 0), torso: Q(-0.16*k, 0, 0), head: Q(0.12*k, 0, 0),
        armL: Q(-1.35*k, 0, -0.25), armR: Q(-1.35*k, 0, 0.25),
        foreL: Q(-0.5*k, 0, 0), foreR: Q(-0.5*k, 0, 0),
        legL: Q(0.75*k, 0, 0), legR: Q(-0.35*k, 0, 0),
        shinL: Q(-0.9*k, 0, 0), shinR: Q(-0.30*k, 0, 0), cape: Q(0.5*k, 0, 0) };
    }, false),
    fall: makeClip('fall', 0.4, u => {
      const k = u;
      return { hips: Q(0.08*k, 0, 0), torso: Q(0.20*k, 0, 0), head: Q(-0.10*k, 0, 0),
        armL: Q(-2.0 + 0.5*k, 0, -0.55), armR: Q(-2.0 + 0.5*k, 0, 0.55),
        foreL: Q(-0.35, 0, 0), foreR: Q(-0.35, 0, 0),
        legL: Q(-0.45*k, 0, 0), legR: Q(0.35*k, 0, 0),
        shinL: Q(0.55*k, 0, 0), shinR: Q(0.35*k, 0, 0), cape: Q(0.65, 0, 0) };
    }, true),
    land: makeClip('land', 0.26, u => {
      const k = 1 - u;
      return { hips: Q(-0.6*k, 0, 0), torso: Q(-0.4*k, 0, 0), head: Q(0.25*k, 0, 0),
        armL: Q(-0.9*k, 0, -0.5), armR: Q(-0.9*k, 0, 0.5),
        legL: Q(0.9*k, 0, 0), legR: Q(0.9*k, 0, 0),
        shinL: Q(-1.1*k, 0, 0), shinR: Q(-1.1*k, 0, 0), cape: Q(0.45*k, 0, 0) };
    }, false),
    victory: makeClip('victory', 1.4, u => {
      const k = Math.sin(u * Math.PI);
      return { torso: Q(-0.12*k, 0.25*k, 0), head: Q(-0.18*k, -0.2*k, 0),
        armR: Q(-2.6*k, 0, 0.25), foreR: Q(-0.3*k, 0, 0),
        armL: Q(0.4*k, 0, -0.3), legL: Q(0.15*k, 0, 0), legR: Q(-0.15*k, 0, 0),
        cape: Q(0.25*k, 0, 0.15*k) };
    }, false),
    cast: makeClip('cast', 0.7, u => {
      const k = Math.sin(u * Math.PI);
      return { torso: Q(-0.15*k, 0, 0), head: Q(-0.2*k, 0, 0),
        armR: Q(-1.5*k, 0, 0.3), foreR: Q(-0.5*k, 0, 0), armL: Q(-0.9*k, 0, -0.3),
        cape: Q(0.2*k, 0, 0), weapon: Q(0.4*k, 0, 0) };
    }, false)
  };
}

/* ---- ماشین حالت ---- */
export class CharacterStateMachine {
  constructor(actor) {
    this.actor = actor; this.current = 'idle'; this.prev = 'idle'; this.time = 0;
    this.onEvent = null;
  }
  set(name, force = false) {
    if (this.current === name && !force) return false;
    this.prev = this.current;
    this.current = name;
    this.time = 0;
    const a = this.actor.actions[name];
    if (a) {
      const looping = name === 'idle' || name === 'walk' || name === 'run' || name === 'fall';
      a.reset();
      a.setLoop(looping ? THREE.LoopRepeat : THREE.LoopOnce, looping ? Infinity : 1);
      a.clampWhenFinished = !looping;
      const dur = a.getClip().duration;
      a.play();
      for (const o of this.actor.actionList) {
        if (o !== a && o.isRunning()) { o.crossFadeTo(a, 0.12, false); break; }
      }
      a.timeScale = name === 'run' ? 1.15 : 1;
      a._dur = dur;
    }
    return true;
  }
  update(dt) {
    this.time += dt;
    const a = this.actor.actions[this.current];
    if (a && !['idle','walk','run','fall'].includes(this.current) && this.time >= (a._dur || 0.5)) {
      if (this.onEvent) this.onEvent('finished', this.current);
      return true;
    }
    return false;
  }
}

/* بررسی و تعمیر programmatic رنگ رئوس تمام مدلها (قهرمان، دشمن، باس) */
export function validateColors(root) {
  let meshes = 0, repaired = 0, total = 0;
  root.traverse(o => {
    if (!o.isMesh || !o.material?.vertexColors) return;
    meshes++;
    const pos = o.geometry?.attributes?.position, col = o.geometry?.attributes?.color;
    if (!pos || !col || col.count !== pos.count) {
      o.material.vertexColors = false;
      o.material.color.setHex(0xc8d4e4);
      repaired++;
      return;
    }
    let sum = 0;
    for (let i = 0; i < col.count; i++) sum += (col.getX(i) + col.getY(i) + col.getZ(i)) / 3;
    const avg = sum / col.count;
    if (avg < 0.34) {
      const k = Math.min(6, 0.34 / Math.max(avg, 0.02));
      for (let i = 0; i < col.count; i++) {
        col.setXYZ(i, Math.min(1, Math.max(0.16, col.getX(i) * k)),
          Math.min(1, Math.max(0.16, col.getY(i) * k)),
          Math.min(1, Math.max(0.16, col.getZ(i) * k)));
      }
      col.needsUpdate = true;
      repaired++;
    }
    let after = 0;
    for (let i = 0; i < col.count; i++) after += (col.getX(i) + col.getY(i) + col.getZ(i)) / 3;
    total += after / col.count;
  });
  return { meshes, repaired, avg: meshes ? +(total / meshes).toFixed(3) : 0 };
}

/* ---- ساخت شخصیت ---- */
export function makeCharacter(id, opts = {}) {
  const isHero = !!HEROES.find(h => h.id === id);
  const enemy = ENEMIES[id], boss = BOSSES[id];
  const src = isHero ? HEROES.find(h => h.id === id) : (enemy || boss);
  const s = opts.scale || (src.scale || 1);
  const P = {
    body: opts.body ?? new THREE.Color(src.color ?? 0x888888).lerp(new THREE.Color(0xffffff), 0.14).getHex(),
    trim: opts.trim ?? src.accent ?? 0xffffff,
    dark: opts.dark ?? new THREE.Color(src.color ?? 0x555555).multiplyScalar(0.68).getHex(),
    metal: opts.metal ?? 0xb9c6d4,
    bone: 0xd8d2be,
    skin: opts.skin ?? (isHero ? 0xd7b491 : 0x9a9184),
    helm: opts.helm ?? (isHero ? src.color : new THREE.Color(src.color).multiplyScalar(0.8).getHex()),
    cloth: opts.cloth ?? (id === 'knight' ? 0x2c4f8f : src.accent ?? 0x884422),
    accent: opts.accent ?? src.accent ?? 0xffaa55,
    glow: opts.glow ?? src.glow ?? src.accent ?? 0xffaa55
  };
  const F = {
    plate: isHero && (id === 'knight' || id === 'frost'),
    ribs: id === 'skeleton',
    horn: id === 'brute' || id === 'inferno' || id === 'warden',
    crest: id === 'knight' || id === 'warden',
    knight: id === 'knight',
    hood: id === 'darkArcher' || id === 'darkMage' || id === 'ranger' || id === 'assassin',
    mask: id === 'assassin' || id === 'wraith',
    pauldrons: id === 'knight' || id === 'armored' || id === 'frost' || !!boss,
    cape: id === 'knight' || id === 'mage' || id === 'ranger' || id === 'frost' || !!boss || id === 'darkMage',
    scarf: id === 'assassin' || id === 'swift',
    shield: id === 'knight' || id === 'armored',
    crystalCore: id === 'stoneGolem' || id === 'wraith' || id === 'frostqueen',
    flyer: id === 'wraith',
    mane: id === 'fireBeast' || id === 'inferno',
    spikes: id === 'iceThing' || id === 'frostqueen' || id === 'stoneGolem',
    aura: !!boss || id === 'wraith'
  };
  const weaponMap = {
    knight: 'sword', mage: 'staff', ranger: 'bow', frost: 'axe', assassin: 'daggers',
    skeleton: 'sword', darkArcher: 'bow', armored: 'mace', stoneGolem: 'claws',
    wraith: 'claws', darkMage: 'staff', fireBeast: 'claws', iceThing: 'claws',
    swift: 'daggers', brute: 'mace', warden: 'mace', inferno: 'axe', frostqueen: 'staff'
  };
  const cfg = { palette: P, features: F, weapon: weaponMap[id] || 'sword', scale: s,
    shoulder: 0.30 * s, hipY: 0.62 * s, headY: 0.52 * s };

  const root = new THREE.Group();
  root.name = 'char-' + id;
  const rig = buildBody(root, cfg);
  const mixer = new THREE.AnimationMixer(root);
  const clips = buildClips(cfg);
  const actions = {};
  for (const [k, c] of Object.entries(clips)) actions[k] = mixer.clipAction(c);
  const actor = { root, rig, mixer, actions, actionList: Object.values(actions), cfg, id, isHero, isBoss: !!boss,
    shadow: null, alive: true, sm: null, effects: { frozen: 0, burning: 0 } };
  /* هر بازیگر کپی اختصاصی از متریالها دارد تا فلاش ضربه روی بقیه اثر نگذارد */
  actor.flashMaterials = [];
  root.traverse(o => {
    if (o.isMesh && o.material?.isMeshLambertMaterial && o.material.vertexColors) {
      o.material = o.material.clone();
      actor.flashMaterials.push({ mat: o.material, emissive: o.material.emissive.clone() });
    }
  });
  actor.flash = 0;
  actor.colorAudit = validateColors(root);
  actor.sm = new CharacterStateMachine(actor);
  actor.sm.set('idle', true);
  return actor;
}

export function updateCharacter(actor, dt) {
  actor.mixer.update(dt);
  actor.sm.update(dt);
  const f = actor.effects;
  if (f.frozen > 0) f.frozen = Math.max(0, f.frozen - dt);
  if (f.burning > 0) f.burning = Math.max(0, f.burning - dt);
  if (f.frozen > 0 && !actor._frostTint) {
    actor._frostTint = true;
    actor.root.scale.setScalar(actor.cfg.scale * 1.02);
  } else if (f.frozen <= 0 && actor._frostTint) {
    actor._frostTint = false;
    actor.root.scale.setScalar(actor.cfg.scale);
  }
  if (actor.flash > 0) {
    actor.flash = Math.max(0, actor.flash - dt);
    const k = actor.flash / 0.18;
    for (const e of actor.flashMaterials)
      e.mat.emissive.copy(e.emissive).lerp(new THREE.Color(0xffd9c0), k * 0.8);
    actor._flashing = true;
  } else if (actor._flashing) {
    for (const e of actor.flashMaterials) e.mat.emissive.copy(e.emissive);
    actor._flashing = false;
  }
}

export function flashCharacter(actor, duration = 0.18) {
  if (actor) actor.flash = Math.max(actor.flash, duration);
}

export function disposeCharacter(actor) {
  actor.root.traverse(o => {
    if (o.isMesh && o.geometry) o.geometry.dispose();
    if (o.isSprite && o.material) o.material.dispose();
  });
  if (actor.flashMaterials) for (const e of actor.flashMaterials) e.mat.dispose();
}

/* آمار واقعی مدل: تعداد جعبهها، مشها و رئوس — بدون اعداد تخمینی */
export function modelStats(id = 'knight') {
  boxCounter = 0;
  const actor = makeCharacter(id);
  let meshes = 0, vertices = 0, sprites = 0;
  actor.root.traverse(o => {
    if (o.isMesh) { meshes++; vertices += o.geometry?.attributes?.position?.count || 0; }
    if (o.isSprite) sprites++;
  });
  const stats = { id, boxes: boxCounter, meshes, vertices, sprites, colorAudit: actor.colorAudit };
  disposeCharacter(actor);
  return stats;
}
