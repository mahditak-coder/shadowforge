/* کنترل لمسی landscape + کیبورد fallback */
import { clamp } from './utils.js';

export class Input {
  constructor(game) {
    this.game = game;
    this.move = { x: 0, y: 0 };
    this.raw = { x: 0, y: 0 };
    this.queue = [];
    this.face = null;
    this.aim = false;
    this.cameraAngle = Math.PI / 4;
    this.enabled = false;
    this.size = 1;
    this.sensitivity = 1;
    this.joyId = null;
    this.joyCenter = { x: 0, y: 0 };
    this.joyRadius = 60;
    this.keys = new Set();
    this.bind();
  }
  setCameraAngle(a) { this.cameraAngle = a; }
  setSize(pct) {
    this.size = pct / 100;
    const zone = document.getElementById('joy-zone');
    if (zone) zone.style.transform = `scale(${this.size})`;
    document.querySelectorAll('.action-btn').forEach(b => b.style.transform = `scale(${this.size})`);
  }
  bind() {
    const zone = document.getElementById('joy-zone');
    const base = document.getElementById('joy-base');
    const knob = document.getElementById('joy-knob');
    const updateJoy = (cx, cy) => {
      const dx = cx - this.joyCenter.x, dy = cy - this.joyCenter.y;
      const d = Math.hypot(dx, dy), r = this.joyRadius * this.size;
      const k = d > r ? r / d : 1;
      this.raw.x = clamp(dx * k / r, -1, 1);
      this.raw.y = clamp(-dy * k / r, -1, 1);
      if (base) base.style.transform = `translate(${this.raw.x*r*0.35}px,${-this.raw.y*r*0.35}px)`;
      if (knob) knob.style.transform = `translate(${this.raw.x*r*0.7}px,${-this.raw.y*r*0.7}px)`;
      this.applyMove();
    };
    const resetJoy = () => {
      this.joyId = null; this.raw.x = this.raw.y = 0;
      if (base) base.style.transform = '';
      if (knob) knob.style.transform = '';
      this.applyMove();
    };
    const start = e => {
      if (!this.enabled) return;
      e.preventDefault();
      const p = e.changedTouches ? e.changedTouches[0] : e;
      const r = zone.getBoundingClientRect();
      this.joyCenter = { x: r.x + r.width/2, y: r.y + r.height/2 };
      this.joyId = p.identifier ?? 'mouse';
      updateJoy(p.clientX, p.clientY);
    };
    const move = e => {
      if (!this.enabled || this.joyId === null) return;
      e.preventDefault();
      const ts = e.changedTouches ? [...e.changedTouches] : [e];
      const p = ts.find(t => (t.identifier ?? 'mouse') === this.joyId);
      if (p) updateJoy(p.clientX, p.clientY);
    };
    const end = e => {
      const ts = e.changedTouches ? [...e.changedTouches] : [e];
      if (ts.some(t => (t.identifier ?? 'mouse') === this.joyId)) resetJoy();
    };
    zone?.addEventListener('touchstart', start, { passive: false });
    zone?.addEventListener('touchmove', move, { passive: false });
    zone?.addEventListener('touchend', end);
    zone?.addEventListener('touchcancel', end);
    zone?.addEventListener('pointerdown', start);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);

    for (const [id, action] of [['btn-attack','attack'], ['btn-dodge','dodge'],
      ['btn-special','special'], ['btn-ult','ult']]) {
      const el = document.getElementById(id);
      if (!el) continue;
      const press = e => {
        if (!this.enabled) return;
        e.preventDefault();
        this.queue.push(action);
        this.game.audio?.init();
        el.classList.add('pressed');
      };
      const release = () => el.classList.remove('pressed');
      el.addEventListener('touchstart', press, { passive: false });
      el.addEventListener('pointerdown', press);
      el.addEventListener('touchend', release);
      el.addEventListener('pointerup', release);
      el.addEventListener('pointerleave', release);
    }
    const pause = document.getElementById('btn-pause');
    pause?.addEventListener('click', () => { if (this.enabled) this.game.togglePause(); });

    window.addEventListener('keydown', e => {
      this.keys.add(e.key.toLowerCase());
      if (!this.enabled) return;
      if (e.key === ' ') { e.preventDefault(); this.queue.push('attack'); }
      else if (e.key.toLowerCase() === 'j') this.queue.push('attack');
      else if (e.key.toLowerCase() === 'k') this.queue.push('dodge');
      else if (e.key.toLowerCase() === 'l') this.queue.push('special');
      else if (e.key.toLowerCase() === 'u') this.queue.push('ult');
      else if (e.key === 'Escape') this.game.togglePause();
      if (e.key.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
  }
  applyMove() {
    /* چرخش جهت جویاستیک مطابق دوربین ایزومتریک */
    const a = this.cameraAngle;
    const jx = this.raw.x * this.sensitivity, jy = this.raw.y * this.sensitivity;
    this.move.x = jx * Math.cos(a) - jy * Math.sin(a);
    this.move.y = -jx * Math.sin(a) - jy * Math.cos(a);
  }
  update() {
    let kx = 0, ky = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) kx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) kx += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) ky += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) ky -= 1;
    if (kx || ky) {
      const m = Math.hypot(kx, ky);
      const a = this.cameraAngle;
      this.move.x = (kx/m) * Math.cos(a) - (ky/m) * Math.sin(a);
      this.move.y = -(kx/m) * Math.sin(a) - (ky/m) * Math.cos(a);
    } else if (this.joyId === null) {
      this.move.x = this.raw.x = 0; this.move.y = this.raw.y = 0;
    }
  }
  take() { const q = this.queue; this.queue = []; return q; }
  clear() { this.queue.length = 0; this.keys.clear(); this.raw.x = this.raw.y = 0; this.move.x = this.move.y = 0; }
}
