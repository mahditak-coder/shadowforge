/* SHADOWFORGE: Realms of Chaos — data layer.
   تمام اعداد و تعاریف در اینجا هستند تا balancing متمرکز بماند. */
export const VERSION = '1.1.1';

export const HEROES = [
  {
    id: 'knight', name: 'شوالیه شمشیر', latin: 'SWORD KNIGHT', role: 'متعادل / کمبو',
    desc: 'شمشیرزنی با زره فولادین؛ حملات سریع، کمبوی سهمرحلهای و ضربهٔ چرخشی.',
    color: 0x8fa7c4, accent: 0xffcf6b, glow: 0xffa93a, weapon: 'sword', scale: 1.12,
    stats: { hp: 130, dmg: 15, speed: 5.2, rate: 0.36, range: 2.35, armor: 0.12, crit: 0.08 },
    special: { name: 'طوفان شمشیر', cd: 7, kind: 'whirl', cost: 0 },
    ultimate: { name: 'دادگاه سوزان', cost: 100, kind: 'infernoSlash' },
    unlock: 0
  },
  {
    id: 'mage', name: 'جادوگر آتش', latin: 'FIRE MAGE', role: 'انفجاری / محدوده',
    desc: 'گلولههای آتشین و انفجاری که دشمنان را در شعاع زیادی میسوزاند.',
    color: 0x9a3f2a, accent: 0xff7a2f, glow: 0xff3a10, weapon: 'staff',
    stats: { hp: 92, dmg: 19, speed: 4.6, rate: 0.62, range: 7.5, armor: 0.04, crit: 0.12 },
    special: { name: 'کرهٔ آتش', cd: 6, kind: 'fireball', cost: 0 },
    ultimate: { name: 'طوفان شهاب', cost: 100, kind: 'meteor' },
    unlock: 180
  },
  {
    id: 'ranger', name: 'کماندار سایه', latin: 'RANGER', role: 'دوربرد / دقیق',
    desc: 'تیرهای نفوذگر و بارانی از تیر که از دور دشمنان را از پا درمیآورد.',
    color: 0x3f7a5b, accent: 0xc8e083, glow: 0x8dff9a, weapon: 'bow',
    stats: { hp: 100, dmg: 17, speed: 5.6, rate: 0.46, range: 9.5, armor: 0.06, crit: 0.22 },
    special: { name: 'تیر نفوذگر', cd: 6.5, kind: 'pierceArrow', cost: 0 },
    ultimate: { name: 'باران تیر', cost: 100, kind: 'arrowRain' },
    unlock: 320
  },
  {
    id: 'frost', name: 'جنگجوی یخی', latin: 'FROST WARRIOR', role: 'کنترل / انجماد',
    desc: 'با تبر یخی دشمنان را کند میکند و موجی از سرما آن‌ها را منجمد میسازد.',
    color: 0x5c86a8, accent: 0xa9e8ff, glow: 0x66d9ff, weapon: 'axe',
    stats: { hp: 155, dmg: 16, speed: 4.8, rate: 0.54, range: 2.6, armor: 0.2, crit: 0.06 },
    special: { name: 'موج یخی', cd: 7.5, kind: 'frostWave', cost: 0 },
    ultimate: { name: 'عصر یخبندان', cost: 100, kind: 'blizzard' },
    unlock: 480
  },
  {
    id: 'assassin', name: 'قاتل سایه', latin: 'SHADOW ASSASSIN', role: 'سرعت / جاخالی',
    desc: 'جاخالی سریع، حرکت ناگهانی و ضربات مرگبار از پشت.',
    color: 0x3a3550, accent: 0xc45cff, glow: 0xb14cff, weapon: 'daggers',
    stats: { hp: 88, dmg: 14, speed: 6.6, rate: 0.28, range: 2.0, armor: 0.04, crit: 0.3 },
    special: { name: 'گام سایه', cd: 5.5, kind: 'blinkStrike', cost: 0 },
    ultimate: { name: 'پردهٔ تاریکی', cost: 100, kind: 'shadowStorm' },
    unlock: 650
  }
];

export const ENEMIES = {
  skeleton:    { name: 'اسکلت شمشیرزن', hp: 46,  dmg: 9,  speed: 2.6, range: 1.7, rate: 1.35, kind: 'melee',   souls: 8,  scale: 1.0,  color: 0xd8d2be, accent: 0x8c3b2e },
  darkArcher:  { name: 'تیرانداز تاریکی', hp: 36, dmg: 11, speed: 2.2, range: 8.0, rate: 1.9,  kind: 'ranged',  souls: 11, scale: 0.95, color: 0x4b3a58, accent: 0x9b5cff },
  armored:     { name: 'جنگجوی زرهپوش', hp: 95, dmg: 14, speed: 1.8, range: 1.9, rate: 1.7,  kind: 'melee',   souls: 16, scale: 1.15, color: 0x697383, accent: 0xc9a24a, armor: 0.22 },
  stoneGolem:  { name: 'هیولای سنگی', hp: 130, dmg: 19, speed: 1.35, range: 2.2, rate: 2.1,  kind: 'heavy',   souls: 22, scale: 1.35, color: 0x77716a, accent: 0x9ad6c1, armor: 0.3 },
  wraith:      { name: 'شبح سرگردان', hp: 42, dmg: 12, speed: 3.3, range: 1.9, rate: 1.25, kind: 'flyer',   souls: 14, scale: 0.9,  color: 0x4c4368, accent: 0xb99bff },
  darkMage:    { name: 'جادوگر تاریکی', hp: 58, dmg: 16, speed: 2.0, range: 7.5, rate: 2.0,  kind: 'caster',  souls: 19, scale: 1.0,  color: 0x38314f, accent: 0xd34dff },
  fireBeast:   { name: 'هیولای آتش', hp: 88, dmg: 18, speed: 3.0, range: 2.0, rate: 1.5,  kind: 'melee',   souls: 20, scale: 1.1,  color: 0x7b2f20, accent: 0xff8a2a },
  iceThing:    { name: 'موجود یخی', hp: 80, dmg: 15, speed: 2.4, range: 2.0, rate: 1.6,  kind: 'melee',   souls: 18, scale: 1.05, color: 0x4c7b96, accent: 0xa8ecff },
  swift:       { name: 'دشمن چابک', hp: 34, dmg: 8,  speed: 4.8, range: 1.5, rate: 0.85, kind: 'melee',   souls: 12, scale: 0.85, color: 0x6d4b3f, accent: 0xffb35c },
  brute:       { name: 'غول جنگجو', hp: 165, dmg: 26, speed: 1.5, range: 2.4, rate: 2.3,  kind: 'heavy',   souls: 30, scale: 1.4,  color: 0x55504f, accent: 0xff6a3d, armor: 0.26 }
};

export const BOSSES = {
  warden: {
    name: 'نگهبان ویرانهها', hp: 620, dmg: 22, speed: 2.1, scale: 1.7,
    color: 0x555d6b, accent: 0xffc25e, souls: 160,
    phases: [
      { hp: 1.0, pattern: ['slam', 'chase', 'slam'], ring: 4.5 },
      { hp: 0.5, pattern: ['fan', 'charge', 'slam', 'fan'], ring: 5.5 }
    ]
  },
  inferno: {
    name: 'ارباب دژ آتش', hp: 880, dmg: 27, speed: 2.3, scale: 1.8,
    color: 0x7a2a1b, accent: 0xff7a1a, souls: 240,
    phases: [
      { hp: 1.0, pattern: ['meteor', 'chase', 'slam'], ring: 5.0 },
      { hp: 0.6, pattern: ['fan', 'meteor', 'charge', 'slam'], ring: 6.0 },
      { hp: 0.28, pattern: ['meteor', 'fan', 'charge', 'meteor'], ring: 7.0 }
    ]
  },
  frostqueen: {
    name: 'ملکه قلعه یخی', hp: 1050, dmg: 30, speed: 2.0, scale: 1.75,
    color: 0x4d7794, accent: 0xa6ecff, souls: 320,
    phases: [
      { hp: 1.0, pattern: ['frostNova', 'chase', 'fan'], ring: 5.2 },
      { hp: 0.55, pattern: ['frostNova', 'charge', 'fan', 'meteor'], ring: 6.5 }
    ]
  }
};

export const ZONES = [
  {
    id: 'ruins', name: 'ویرانههای نفرینشده', latin: 'CURSED RUINS',
    ground: 0x3b3a3d, ground2: 0x4a4641, tile: 0x585049, accent: 0xffc76b, fog: 0x12141a,
    sky: 0x171a23, key: 0xb8c6ff, fill: 0xffb26b, particle: 'dust',
    enemies: ['skeleton', 'darkArcher', 'armored', 'swift', 'stoneGolem'], boss: 'warden',
    waves: [['skeleton', 'skeleton', 'darkArcher'], ['skeleton', 'armored', 'swift', 'darkArcher'], ['stoneGolem', 'armored', 'swift']],
    mood: 'سنگهای خاکستری، شمعهای نقرهای و مهی سرد.'
  },
  {
    id: 'inferno', name: 'دژ آتش', latin: 'INFERNO FORTRESS',
    ground: 0x3a201c, ground2: 0x4d271d, tile: 0x6b3424, accent: 0xff7a3a, fog: 0x1e0d0a,
    sky: 0x2a0e08, key: 0xffb26b, fill: 0xff4a1e, particle: 'ember',
    enemies: ['fireBeast', 'brute', 'darkMage', 'swift', 'armored'], boss: 'inferno',
    waves: [['fireBeast', 'swift', 'darkMage'], ['brute', 'fireBeast', 'darkArcher'], ['brute', 'fireBeast', 'darkMage', 'swift']],
    mood: 'گدازه، دیوارهای داغ و جرقههای پروانهای.'
  },
  {
    id: 'citadel', name: 'قلعه یخزده', latin: 'FROZEN CITADEL',
    ground: 0x2c4354, ground2: 0x3a5b70, tile: 0x62889b, accent: 0xa6ecff, fog: 0x0d1a26,
    sky: 0x112336, key: 0xa9deff, fill: 0x6fa8ff, particle: 'snow',
    enemies: ['iceThing', 'wraith', 'darkMage', 'armored', 'stoneGolem'], boss: 'frostqueen',
    waves: [['iceThing', 'wraith', 'darkMage'], ['iceThing', 'iceThing', 'armored', 'wraith'], ['stoneGolem', 'darkMage', 'iceThing', 'wraith']],
    mood: 'یخ، برف و نور آبی سرد.'
  }
];

export const UPGRADES = [
  { id: 'might', name: 'قدرت جنگی', desc: '+۸٪ آسیب', max: 8, base: 60 },
  { id: 'vitality', name: 'نشاط حیاتی', desc: '+۱۲ HP', max: 8, base: 60 },
  { id: 'swift', name: 'چابکی', desc: '+۴٪ سرعت', max: 5, base: 90 },
  { id: 'focus', name: 'تمرکز', desc: '-۸٪ کولداون', max: 5, base: 110 }
];

export const QUALITY = {
  low:    { pixelRatio: 1,   shadows: false, particles: 0.4, antialias: false, fog: true },
  medium: { pixelRatio: 1.4, shadows: true,  particles: 0.75, antialias: true,  fog: true },
  high:   { pixelRatio: 2,   shadows: true,  particles: 1.0,  antialias: true,  fog: true }
};
