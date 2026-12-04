/* ابزارهای مشترک — ریاضی، تصادفی، زمانبندی و اشکال هندسی */
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
export const smooth = t => t * t * (3 - 2 * t);
export const easeOut = t => 1 - Math.pow(1 - t, 3);
export const dist2 = (ax, az, bx, bz) => { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };
export const dist = (ax, az, bx, bz) => Math.sqrt(dist2(ax, az, bx, bz));
export const angleTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
export const angleDiff = (a, b) => { let d = (a - b + Math.PI) % TAU; if (d < 0) d += TAU; return d - Math.PI; };
export const dampAngle = (a, b, l, dt) => a + angleDiff(b, a) * (1 - Math.exp(-l * dt));
export const rand = (a = 1, b = 0) => b + Math.random() * (a - b);
export const randInt = (a, b) => Math.floor(rand(a, b));
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const chance = p => Math.random() < p;

/* RNG قابل تنظیم بذر برای محیطهای ثابت */
export function makeRNG(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/* یافتن نزدیکترین دشمن زنده */
export function nearest(list, x, z, maxDist = Infinity) {
  let best = null, bd = maxDist * maxDist;
  for (const e of list) {
    if (!e.alive) continue;
    const d = dist2(x, z, e.x, e.z);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

/* آیا هدف در مخروط حمله قرار دارد؟ */
export function inArc(px, pz, facing, tx, tz, range, halfAngle) {
  const dx = tx - px, dz = tz - pz;
  const d = Math.hypot(dx, dz);
  if (d > range) return false;
  if (d < 0.001) return true;
  const aim = Math.atan2(dx, dz);
  return Math.abs(angleDiff(aim, facing)) <= halfAngle;
}

/* اعداد فارسی برای رابط کاربری */
export function fa(n) {
  const s = String(Math.round(n));
  return s.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);
}
