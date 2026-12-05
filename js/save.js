/* ذخیرهٔ آفلاین پیشرفت — localStorage با schema و migration ساده */
const KEY = 'shadowforge.save.v1';

const DEFAULTS = {
  version: 1,
  souls: 0,
  unlocked: ['knight'],
  hero: 'knight',
  levelsCleared: 0,
  bestWave: [0, 0, 0],
  upgrades: { might: 0, vitality: 0, swift: 0, focus: 0 },
  stats: { kills: 0, deaths: 0, bosses: 0, damage: 0 },
  settings: { quality: 'medium', music: 45, sfx: 75, shake: 100, sensitivity: 100, size: 100,
    offsetX: 0, offsetY: 0, joyX: 0, joyY: 0, btnSize: 100, btnAlpha: 90 }
};

function deepMerge(base, over) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  if (!over || typeof over !== 'object') return out;
  for (const k of Object.keys(over)) {
    if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && base[k] && typeof base[k] === 'object')
      out[k] = deepMerge(base[k], over[k]);
    else if (over[k] !== undefined) out[k] = over[k];
  }
  return out;
}

let data = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    const parsed = JSON.parse(raw);
    return deepMerge(DEFAULTS, parsed);
  } catch (e) {
    console.warn('[save] falling back to defaults', e);
    return structuredClone(DEFAULTS);
  }
}

export const save = {
  get data() { return data; },
  flush() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch (e) { console.warn('[save] write failed', e); return false; }
  },
  set(path, value) {
    const parts = path.split('.');
    let node = data;
    for (let i = 0; i < parts.length - 1; i++) node = node[parts[i]];
    node[parts[parts.length - 1]] = value;
    this.flush();
  },
  addSouls(n) { data.souls = Math.max(0, Math.round(data.souls + n)); this.flush(); },
  spendSouls(n) { if (data.souls < n) return false; data.souls -= n; this.flush(); return true; },
  unlock(id) { if (!data.unlocked.includes(id)) { data.unlocked.push(id); this.flush(); } },
  recordKill() { data.stats.kills++; this.flush(); },
  recordDeath() { data.stats.deaths++; this.flush(); },
  recordBoss() { data.stats.bosses++; this.flush(); },
  clearLevel(i) {
    data.levelsCleared = Math.max(data.levelsCleared, i + 1);
    this.flush();
  },
  recordWave(zone, wave) {
    data.bestWave[zone] = Math.max(data.bestWave[zone] || 0, wave);
    this.flush();
  },
  reset() { data = structuredClone(DEFAULTS); this.flush(); }
};

export function upgradeBonus(id) {
  const n = data.upgrades[id] || 0;
  if (id === 'might') return 1 + n * 0.08;
  if (id === 'vitality') return n * 12;
  if (id === 'swift') return 1 + n * 0.04;
  if (id === 'focus') return 1 - n * 0.08;
  return 1;
}
