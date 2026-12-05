/* محیطهای سهگانه: ویرانهها، دژ آتش، قلعه یخی */
import * as THREE from '../vendor/three/three.module.js';
import { ZONES } from './config.js';
import { makeRNG, rand, TAU, clamp } from './utils.js';

export class World {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'world';
    scene.add(this.group);
    this.colliders = [];
    this.lights = [];
    this.zone = null;
    this.zoneIndex = 0;
    this.torches = [];
    this.time = 0;
  }
  dispose() {
    this.group.traverse(o => {
      if (o.isMesh || o.isPoints) {
        o.geometry?.dispose();
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
        else o.material?.dispose();
      }
      if (o.isLight && o.shadow?.map) o.shadow.map.dispose();
    });
    this.scene.remove(this.group);
    this.group = new THREE.Group(); this.group.name = 'world'; this.scene.add(this.group);
    this.colliders.length = 0; this.lights.length = 0; this.torches.length = 0;
  }
  build(index, quality) {
    this.dispose();
    this.zoneIndex = index;
    const z = this.zone = ZONES[index];
    const rng = makeRNG(9137 + index * 7919);
    this.scene.background = new THREE.Color(z.sky);
    this.scene.fog = quality.fog ? new THREE.Fog(z.fog, 30, 88) : null;

    /* نورها */
    const hemi = new THREE.HemisphereLight(z.key, z.ground, 0.85);
    this.group.add(hemi); this.lights.push(hemi);
    const key = new THREE.DirectionalLight(z.key, 1.85);
    key.position.set(-14, 24, 10);
    if (quality.shadows) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -26; key.shadow.camera.right = 26;
      key.shadow.camera.top = 26; key.shadow.camera.bottom = -26;
      key.shadow.camera.near = 1; key.shadow.camera.far = 70;
      key.shadow.bias = -0.0012;
      key.shadow.normalBias = 0.03;
    }
    this.group.add(key); this.group.add(key.target); this.lights.push(key);
    const fill = new THREE.DirectionalLight(z.fill, index === 1 ? 0.8 : 0.4);
    fill.position.set(12, 8, -14);
    this.group.add(fill); this.lights.push(fill);

    /* کف: کاشیهای نامنظم با ارتفاع و رنگ متفاوت */
    const N = 24, S = 1.55, half = N * S / 2;
    const geo = new THREE.BoxGeometry(S * 0.97, 1, S * 0.97);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: false, roughness: 0.95, metalness: 0.02, flatShading: true });
    const tiles = new THREE.InstancedMesh(geo, mat, N * N);
    tiles.receiveShadow = quality.shadows;
    const dummy = new THREE.Object3D();
    const c1 = new THREE.Color(z.ground), c2 = new THREE.Color(z.ground2);
    const col = new THREE.Color();
    let k = 0;
    for (let ix = 0; ix < N; ix++) for (let iz = 0; iz < N; iz++) {
      const wob = (rng() - 0.5) * 0.16;
      const h = 0.5 + rng() * 0.18;
      dummy.position.set(-half + ix * S + wob, -h / 2 + rng() * 0.05, -half + iz * S + (rng() - 0.5) * 0.16);
      dummy.rotation.y = (rng() - 0.5) * 0.06;
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      tiles.setMatrixAt(k, dummy.matrix);
      col.copy(c1).lerp(c2, rng());
      if (rng() < 0.07) col.multiplyScalar(0.78);
      tiles.setColorAt(k, col);
      k++;
    }
    tiles.instanceMatrix.needsUpdate = true;
    if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
    this.group.add(tiles);
    this.half = half;

    /* بستر زیرین */
    const base = new THREE.Mesh(new THREE.BoxGeometry(N*S + 6, 1.5, N*S + 6),
      new THREE.MeshStandardMaterial({ color: z.ground, roughness: 1 }));
    base.position.y = -1.1; base.receiveShadow = quality.shadows;
    this.group.add(base);

    /* دیوارهای مرزی نامرئی + دیوارهای کوتاه تزئینی */
    const wallMat = new THREE.MeshStandardMaterial({ color: z.tile, roughness: 0.9, flatShading: true });
    const trimMat = new THREE.MeshStandardMaterial({ color: z.accent || z.tile, roughness: 0.55, metalness: 0.3 });
    for (let i = -half; i <= half; i += 3.1) {
      for (const s of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.0 + rng()*0.5, 0.9), wallMat);
        w.position.set(i, 0.5, s * (half + 1.2));
        w.rotation.y = (rng() - 0.5) * 0.08;
        w.castShadow = quality.shadows; w.receiveShadow = quality.shadows;
        this.group.add(w);
        const w2 = w.clone(); w2.position.set(s * (half + 1.2), 0.5, i); w2.rotation.y = Math.PI/2;
        this.group.add(w2);
      }
    }

    /* ستونها، طاقها و موانع */
    const pillarGeo = new THREE.CylinderGeometry(0.55, 0.68, 1, 8);
    const pillarMat = new THREE.MeshStandardMaterial({ color: z.tile, roughness: 0.85, flatShading: true });
    const capGeo = new THREE.BoxGeometry(1.5, 0.28, 1.5);
    const spots = [];
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * TAU + rng()*0.2;
      const r = half - 3.6 - rng()*3;
      const x = Math.sin(a) * r, zz = Math.cos(a) * r;
      if (Math.hypot(x, zz) < 8) continue;
      spots.push([x, zz, 2.4 + rng()*2.2]);
    }
    for (let i = 0; i < 5; i++) {
      const a = rng()*TAU, r = 10 + rng()*7;
      spots.push([Math.sin(a)*r, Math.cos(a)*r, 1.4 + rng()*1.8]);
    }
    for (const [x, zz, h] of spots) {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(x, h/2, zz); p.scale.y = h;
      p.rotation.y = rng()*TAU;
      p.castShadow = quality.shadows; p.receiveShadow = quality.shadows;
      this.group.add(p);
      const cap = new THREE.Mesh(capGeo, trimMat);
      cap.position.set(x, h, zz); cap.rotation.y = p.rotation.y;
      cap.castShadow = quality.shadows;
      this.group.add(cap);
      if (rng() < 0.45) {
        const broken = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 0.6), wallMat);
        broken.position.set(x + rand(1.6,-1.6), 0.15, zz + rand(1.6,-1.6));
        broken.rotation.set(rand(0.3,-0.3), rng()*TAU, rand(0.2,-0.2));
        this.group.add(broken);
      }
      this.colliders.push({ x, z: zz, r: 0.85 });
    }

    /* طاق ورودی */
    const archX = 0, archZ = -half + 2.4;
    for (const s of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.2, 4.2, 1.2), wallMat);
      col.position.set(archX + s*2.6, 2.1, archZ);
      col.castShadow = quality.shadows;
      this.group.add(col);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.0, 1.4), trimMat);
    top.position.set(archX, 4.5, archZ); top.castShadow = quality.shadows;
    this.group.add(top);

    /* مشعلها / چراغها */
    const flameColors = [0xffb45e, 0xff5a18, 0x8fdcff];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + 0.3;
      const r = half - 2.2;
      const x = Math.sin(a)*r, zz = Math.cos(a)*r;
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 1.5, 6),
        new THREE.MeshStandardMaterial({ color: index === 1 ? 0x3a2118 : 0x4a4b52, roughness: 0.7, metalness: 0.4 }));
      stand.position.set(x, 0.75, zz); stand.castShadow = quality.shadows;
      this.group.add(stand);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.2, 0.24, 8), trimMat);
      bowl.position.set(x, 1.55, zz); this.group.add(bowl);
      const light = new THREE.PointLight(flameColors[index], index === 1 ? 3.2 : 2.2, 11, 2);
      light.position.set(x, 2.0, zz);
      this.group.add(light);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6),
        new THREE.MeshBasicMaterial({ color: flameColors[index], transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, toneMapped: false }));
      flame.position.set(x, 1.85, zz);
      this.group.add(flame);
      this.torches.push({ light, flame, phase: rng()*TAU });
      this.colliders.push({ x, z: zz, r: 0.45 });
    }

    /* جزئیات منطقه */
    if (index === 0) this.decorateRuins(rng, quality);
    else if (index === 1) this.decorateInferno(rng, quality);
    else this.decorateCitadel(rng, quality);

    return this;
  }
  decorateRuins(rng, q) {
    const stone = new THREE.MeshStandardMaterial({ color: 0x6a645b, roughness: 1, flatShading: true });
    const moss = new THREE.MeshStandardMaterial({ color: 0x3d5a43, roughness: 1, flatShading: true });
    for (let i = 0; i < 22; i++) {
      const a = rng()*TAU, r = 7 + rng()*(this.half - 9);
      const b = new THREE.Mesh(new THREE.BoxGeometry(rand(1.4,0.4), rand(0.8,0.2), rand(1.0,0.3)), rng()<0.3 ? moss : stone);
      b.position.set(Math.sin(a)*r, 0.12, Math.cos(a)*r);
      b.rotation.set(rand(0.2,-0.2), rng()*TAU, rand(0.2,-0.2));
      b.castShadow = q.shadows; this.group.add(b);
    }
    /* مجسمهٔ شکسته */
    const s = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.4, 0.8), stone);
    s.position.set(-9, 1.2, 8); s.rotation.z = 0.2; s.castShadow = q.shadows;
    this.group.add(s);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), stone);
    head.position.set(-9.5, 2.7, 8); this.group.add(head);
    this.colliders.push({ x: -9, z: 8, r: 0.9 });

    /* ارتقای Vertical Slice: طاق شکسته، پلکان، پرچم، سنگهای رونیدار و درخت خشک */
    const rune = new THREE.MeshBasicMaterial({ color: 0xffc76b, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, toneMapped: false });
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU + 0.5, r = this.half - 6.5;
      const x = Math.sin(a)*r, z = Math.cos(a)*r;
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 1.0), stone);
      step.position.set(x, 0.11, z); step.rotation.y = -a;
      step.receiveShadow = q.shadows; this.group.add(step);
      const glyph = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), rune);
      glyph.rotation.x = -Math.PI/2; glyph.position.set(x, 0.23, z);
      this.group.add(glyph);
    }
    for (const [x, z] of [[-11,-11], [12,10], [10,-12]]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 2.6, 6),
        new THREE.MeshStandardMaterial({ color: 0x3a2d24, roughness: 1, flatShading: true }));
      trunk.position.set(x, 1.3, z); trunk.rotation.z = 0.12;
      trunk.castShadow = q.shadows; this.group.add(trunk);
      for (let k = 0; k < 3; k++) {
        const br = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 0.1), trunk.material);
        br.position.set(x + (k-1)*0.2, 2.0 + k*0.25, z);
        br.rotation.z = 0.5 - k*0.5; br.rotation.y = k;
        this.group.add(br);
      }
    }
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x6b2f36, roughness: 0.95, side: THREE.DoubleSide }));
    banner.position.set(0, 2.4, -this.half + 3.1);
    banner.rotation.y = Math.PI;
    this.group.add(banner);
  }
  decorateInferno(rng, q) {
    const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5a12, transparent: true, opacity: 0.85, toneMapped: false });
    const rock = new THREE.MeshStandardMaterial({ color: 0x3d2119, roughness: 0.9, flatShading: true });
    for (let i = 0; i < 9; i++) {
      const a = rng()*TAU, r = 8 + rng()*(this.half - 10);
      const x = Math.sin(a)*r, z = Math.cos(a)*r;
      if (Math.hypot(x,z) < 9) continue;
      const pool = new THREE.Mesh(new THREE.CircleGeometry(rand(2.1,0.8), 12), lavaMat);
      pool.rotation.x = -Math.PI/2; pool.position.set(x, 0.035, z);
      this.group.add(pool);
      const light = new THREE.PointLight(0xff4a10, 2.0, 8, 2);
      light.position.set(x, 0.6, z); this.group.add(light);
      for (let j = 0; j < 4; j++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(rand(0.7,0.3), rand(0.6,0.2), rand(0.7,0.3)), rock);
        b.position.set(x + rand(2.4,-2.4), 0.2, z + rand(2.4,-2.4));
        b.rotation.y = rng()*TAU; this.group.add(b);
      }
    }
  }
  decorateCitadel(rng, q) {
    const ice = new THREE.MeshStandardMaterial({ color: 0x9ad8f5, roughness: 0.2, metalness: 0.15,
      transparent: true, opacity: 0.8, flatShading: true });
    for (let i = 0; i < 20; i++) {
      const a = rng()*TAU, r = 6 + rng()*(this.half - 8);
      const h = rand(2.4, 0.7);
      const cr = new THREE.Mesh(new THREE.ConeGeometry(rand(0.5,0.2), h, 5), ice);
      cr.position.set(Math.sin(a)*r, h/2, Math.cos(a)*r);
      cr.rotation.set(rand(0.25,-0.25), rng()*TAU, rand(0.25,-0.25));
      cr.castShadow = q.shadows; this.group.add(cr);
    }
    /* یخبندان مرکزی */
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), ice);
    core.position.set(-8, 1.6, -7); core.castShadow = q.shadows;
    this.group.add(core);
    this.colliders.push({ x: -8, z: -7, r: 1.3 });
  }
  isBlocked(x, z, radius = 0.4) {
    const m = this.half - 0.6;
    if (x < -m || x > m || z < -m || z > m) return true;
    for (const c of this.colliders) {
      const dx = x - c.x, dz = z - c.z, rr = c.r + radius;
      if (dx*dx + dz*dz < rr*rr) return true;
    }
    return false;
  }
  resolve(x, z, radius = 0.4) {
    let nx = x, nz = z;
    for (const c of this.colliders) {
      const dx = nx - c.x, dz = nz - c.z, rr = c.r + radius;
      const d2 = dx*dx + dz*dz;
      if (d2 < rr*rr && d2 > 0.0001) {
        const d = Math.sqrt(d2), push = (rr - d) / d;
        nx += dx * push; nz += dz * push;
      }
    }
    const m = this.half - 0.6;
    nx = clamp(nx, -m, m); nz = clamp(nz, -m, m);
    return [nx, nz];
  }
  update(dt) {
    this.time += dt;
    for (const t of this.torches) {
      const f = 0.85 + Math.sin(this.time * 9 + t.phase) * 0.09 + Math.random() * 0.06;
      t.light.intensity *= 1;
      t.flame.scale.set(f, f * 1.25, f);
      t.flame.position.y = 1.85 + Math.sin(this.time * 6 + t.phase) * 0.04;
    }
  }
}
