/* کنترل لمسی landscape + کیبورد — Pointer Eventssingle-path (بدون دوبل شدن رویداد) */
import { clamp } from './utils.js';

const ACTIONS = [
  ['btn-attack', 'attack'], ['btn-dodge', 'dodge'], ['btn-jump', 'jump'],
  ['btn-special', 'special'], ['btn-ult', 'ult']
];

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
    this.deadZone = 0.16;
    this.joyId = null;
    this.joyCenter = { x: 0, y: 0 };
    this.joyRadius = 80;
    this.offsets = {};
    this.keys = new Set();
    this.bind();
  }
  setCameraAngle(a) { this.cameraAngle = a; }
  setSize(pct) {
    this.size = clamp(pct / 100, 0.7, 1.5);
    document.documentElement.style.setProperty('--ctrl-scale', String(this.size));
  }
  setButtonStyle(sizePct, alphaPct) {
    document.documentElement.style.setProperty('--btn-scale', String(clamp(sizePct / 100, 0.7, 1.5)));
    document.documentElement.style.setProperty('--btn-alpha', String(clamp(alphaPct / 100, 0.4, 1)));
  }
  setOffset(id, x, y) {
    this.offsets[id] = { x, y };
    const el = document.getElementById(id);
    if (el) {
      el.style.setProperty('--dx', x + 'px');
      el.style.setProperty('--dy', y + 'px');
    }
  }
  applyLayout(settings = {}) {
    this.setSize(settings.size ?? 100);
    this.setButtonStyle(settings.btnSize ?? 100, settings.btnAlpha ?? 90);
    this.sensitivity = (settings.sensitivity ?? 100) / 100;
    for (const [id] of ACTIONS) {
      const o = settings.offsets?.[id] || { x: 0, y: 0 };
      this.setOffset(id, o.x, o.y);
    }
    if (settings.offsets?.['joy-zone']) {
      const o = settings.offsets['joy-zone'];
      const z = document.getElementById('joy-zone');
      z?.style.setProperty('--dx', o.x + 'px');
      z?.style.setProperty('--dy', o.y + 'px');
    }
  }
  bind() {
    const zone = document.getElementById('joy-zone');
    const base = document.getElementById('joy-base');
    const knob = document.getElementById('joy-knob');
    const updateJoy = (cx, cy) => {
      const dx = cx - this.joyCenter.x, dy = cy - this.joyCenter.y;
      const d = Math.hypot(dx, dy), r = this.joyRadius;
      if (d < r * this.deadZone) {
        this.raw.x = this.raw.y = 0;
      } else {
        const k = Math.min(d, r) / d;
        this.raw.x = clamp(dx * k / r, -1, 1);
        this.raw.y = clamp(-dy * k / r, -1, 1);
      }
      if (base) base.style.transform = `translate(${this.raw.x*r*0.35}px,${-this.raw.y*r*0.35}px)`;
      if (knob) knob.style.transform = `translate(${this.raw.x*r*0.65}px,${-this.raw.y*r*0.65}px)`;
      this.applyMove();
    };
    const resetJoy = () => {
      this.joyId = null; this.raw.x = this.raw.y = 0;
      if (base) base.style.transform = '';
      if (knob) knob.style.transform = '';
      this.applyMove();
    };
    /* لمس و ماوس هر دو پشتیبانی میشوند؛ ورودی دوم همان لمس نادیده گرفته میشود */
    const joyStart = e => {
      if (!this.enabled || this.joyId !== null) return;
      e.preventDefault();
      const r = zone.getBoundingClientRect();
      this.joyCenter = { x: r.x + r.width/2, y: r.y + r.height/2 };
      this.joyRadius = Math.min(r.width, r.height) * 0.42;
      this.joyId = e.pointerId ?? ('t' + (e.changedTouches?.[0]?.identifier ?? 0));
      updateJoy(e.clientX, e.clientY);
    };
    const nearJoy = (x, y) => Math.hypot(x - this.joyCenter.x, y - this.joyCenter.y) < this.joyRadius * 2.2;
    const joyMove = e => {
      if (!this.enabled || this.joyId === null) return;
      const p = e.changedTouches ? [...e.changedTouches][0] : e;
      if (!p || !nearJoy(p.clientX, p.clientY)) return;
      e.preventDefault(); updateJoy(p.clientX, p.clientY);
    };
    const joyEnd = e => {
      if (this.joyId === null) return;
      const p = e.changedTouches ? [...e.changedTouches][0] : e;
      if (p && !nearJoy(p.clientX, p.clientY)) return;
      resetJoy();
    };
    zone?.addEventListener('pointerdown', joyStart);
    zone?.addEventListener('touchstart', joyStart, { passive: false });
    window.addEventListener('pointermove', joyMove);
    window.addEventListener('touchmove', joyMove, { passive: false });
    window.addEventListener('pointerup', joyEnd);
    window.addEventListener('pointercancel', joyEnd);
    window.addEventListener('touchend', joyEnd);
    window.addEventListener('touchcancel', joyEnd);

    this.lastAction = {};
    this.held = {};
    this.lastRepeat = 0;
    for (const [id, action] of ACTIONS) {
      const el = document.getElementById(id);
      if (!el) continue;
      const press = e => {
        if (!this.enabled) return;
        e.preventDefault(); e.stopPropagation();
        const now = performance.now();
        if (now - (this.lastAction[action] || 0) < 80) return; /* همان لمس دوبار شمارش نشود */
        this.lastAction[action] = now;
        if (action === 'attack') this.held.attack = true;
        this.queue.push(action);
        this.game.audio?.init();
        el.classList.add('pressed');
      };
      const up = () => { if (action === 'attack') this.held.attack = false; el.classList.remove('pressed'); };
      el.addEventListener('pointerdown', press);
      el.addEventListener('touchstart', press, { passive: false });
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('touchend', up);
      el.addEventListener('touchcancel', up);
      el.addEventListener('pointerleave', up);
    }
    document.getElementById('btn-pause')?.addEventListener('click', () => {
      if (this.enabled) this.game.togglePause();
    });

    window.addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (!this.enabled) return;
      if (k === ' ' || k === 'spacebar') { e.preventDefault(); this.queue.push('jump'); }
      else if (k === 'j') this.queue.push('attack');
      else if (k === 'k') this.queue.push('dodge');
      else if (k === 'l') this.queue.push('special');
      else if (k === 'u') this.queue.push('ult');
      else if (k === 'p') this.game.togglePhotoMode();
      else if (k === 'i') this.game.toggleIsolatedView();
      else if (k === 's') this.game.captureScreenshot();
      else if (k === 'escape') this.game.togglePause();
      if (e.key.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
  }
  applyMove() {
    const a = this.cameraAngle;
    const jx = this.raw.x * this.sensitivity, jy = this.raw.y * this.sensitivity;
    this.move.x = jx * Math.cos(a) - jy * Math.sin(a);
    this.move.y = -jx * Math.sin(a) - jy * Math.cos(a);
  }
  update() {
    /* نگه داشتن دکمهٔ حمله: تکرار با فاصلهٔ کنترلشده */
    if (this.enabled && this.held.attack) {
      const now = performance.now();
      if (now - this.lastRepeat > 280) { this.lastRepeat = now; this.queue.push('attack'); }
    }
    let kx = 0, ky = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) kx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) kx += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) ky += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) ky -= 1;
    if (kx || ky) {
      const m = Math.hypot(kx, ky), a = this.cameraAngle;
      this.move.x = (kx/m) * Math.cos(a) - (ky/m) * Math.sin(a);
      this.move.y = -(kx/m) * Math.sin(a) - (ky/m) * Math.cos(a);
    } else if (this.joyId === null) {
      this.move.x = this.raw.x = 0; this.move.y = this.raw.y = 0;
    }
  }
  take() { const q = this.queue; this.queue = []; return q; }
  clear() { this.queue.length = 0; this.keys.clear(); this.joyId = null; this.lastAction = {}; this.held = {}; this.raw.x = this.raw.y = 0; this.move.x = this.move.y = 0; }
}
