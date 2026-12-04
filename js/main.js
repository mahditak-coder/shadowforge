/* نقطهٔ ورود */
import { Game } from './game.js';

function fail(err) {
  console.error('[shadowforge] init failed', err);
  const t = document.getElementById('load-text');
  if (t) t.textContent = 'خطا در راهاندازی: ' + String(err?.message || err).slice(0, 160);
}

try {
  const canvas = document.getElementById('game-canvas');
  window.__SHADOWFORGE__ = new Game(canvas);
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('contextmenu', e => e.preventDefault());
} catch (err) { fail(err); }
