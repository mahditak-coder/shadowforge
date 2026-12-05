/* صدای کاملاً رویهای با WebAudio — بدون Asset خارجی */
export class AudioKit {
  constructor() {
    this.ctx = null; this.master = null; this.musicGain = null; this.sfxGain = null;
    this.musicNodes = []; this.enabled = true; this.musicVol = 0.45; this.sfxVol = 0.75;
    this.noiseBuffer = null;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.8; this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = this.musicVol * 0.3; this.musicGain.connect(this.master);
    this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = this.sfxVol * 0.5; this.sfxGain.connect(this.master);
    const len = this.ctx.sampleRate * 1;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  setVolumes(music, sfx) {
    this.musicVol = music / 100; this.sfxVol = sfx / 100;
    if (this.musicGain) this.musicGain.gain.value = this.musicVol * 0.3;
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVol * 0.5;
  }
  tone(freq, dur, type = 'sine', gain = 0.3, slide = 0, delay = 0, dest = null) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, gain = 0.2, filter = 1200, delay = 0) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxGain);
    s.start(t); s.stop(t + dur);
  }
  play(name) {
    if (!this.ctx || !this.enabled) return;
    switch (name) {
      case 'ui': this.tone(620, 0.08, 'triangle', 0.18, 180); break;
      case 'swing': this.noise(0.16, 0.22, 2400); this.tone(380, 0.14, 'sawtooth', 0.08, -180); break;
      case 'hit': this.noise(0.12, 0.35, 900); this.tone(150, 0.14, 'square', 0.16, -70); break;
      case 'crit': this.noise(0.18, 0.4, 1500); this.tone(760, 0.2, 'triangle', 0.18, -420); break;
      case 'fire': this.noise(0.4, 0.3, 700); this.tone(220, 0.4, 'sawtooth', 0.15, 460); break;
      case 'ice': this.tone(980, 0.42, 'sine', 0.16, -520); this.tone(1480, 0.3, 'triangle', 0.09, -600, 0.04); break;
      case 'arrow': this.noise(0.1, 0.22, 3200); this.tone(1100, 0.12, 'triangle', 0.1, -700); break;
      case 'dodge': this.noise(0.18, 0.16, 1800); this.tone(520, 0.16, 'sine', 0.09, 320); break;
      case 'jump': this.tone(420, 0.22, 'triangle', 0.12, 380); this.noise(0.08, 0.1, 1400); break;
      case 'land': this.tone(160, 0.16, 'sine', 0.16, -70); this.noise(0.12, 0.14, 500); break;
      case 'hurt': this.tone(180, 0.28, 'sawtooth', 0.22, -100); this.noise(0.16, 0.18, 500); break;
      case 'death': this.tone(320, 0.7, 'sawtooth', 0.24, -250); this.noise(0.5, 0.16, 400); break;
      case 'boss': this.tone(90, 1.4, 'sawtooth', 0.3, 60); this.tone(135, 1.2, 'square', 0.12, 30, 0.1); break;
      case 'coin': this.tone(880, 0.12, 'sine', 0.14); this.tone(1320, 0.16, 'sine', 0.1, 0, 0.08); break;
      case 'ult': this.tone(140, 0.9, 'sawtooth', 0.25, 700); this.noise(0.8, 0.2, 2000); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.14, 0, i * 0.13)); break;
      case 'lose': [392, 330, 262].forEach((f, i) => this.tone(f, 0.6, 'sawtooth', 0.14, 0, i * 0.18)); break;
    }
  }
  startMusic(zoneIndex = 0) {
    if (!this.ctx) return;
    this.stopMusic();
    const roots = [110, 98, 123.47];
    const root = roots[zoneIndex % 3];
    const scale = [0, 3, 5, 7, 10, 12];
    const make = (f, type, gain) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.value = f; g.gain.value = gain;
      o.connect(g); g.connect(this.musicGain); o.start();
      this.musicNodes.push({ o, g });
    };
    make(root, 'sine', 0.5);
    make(root * 1.5, 'triangle', 0.16);
    make(root * 2, 'sine', 0.1);
    // melodie آرام
    let i = 0;
    this._musicTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const f = root * 2 * Math.pow(2, scale[(i * 3 + (i >> 2)) % scale.length] / 12);
      this.tone(f, 0.9, 'triangle', 0.06, 0, 0, this.musicGain);
      if (i % 4 === 0) this.tone(root / 2, 1.6, 'sine', 0.12, 0, 0, this.musicGain);
      i++;
    }, 1700);
  }
  stopMusic() {
    if (this._musicTimer) { clearInterval(this._musicTimer); this._musicTimer = null; }
    for (const n of this.musicNodes) { try { n.o.stop(); } catch (e) { /* already stopped */ } }
    this.musicNodes.length = 0;
  }
}
