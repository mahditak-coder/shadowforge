/* تصاویر واقعی از رابط کاربری (DOM) — CSS رندر واقعی کروم */
import fs from 'node:fs';
const PORT = process.env.QA_PORT || '9338';
const ts = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const t = ts.find(x => x.type === 'page' && x.url.includes('8137'));
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let seq = 0; const p = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++seq; p.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async x => {
  const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value ?? String(r.result?.exceptionDetails?.exception?.description).slice(0,150);
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: true });
await sleep(500);
const shots = [
  ['ui-menu.png', `__GAME__.quit();'ok'`],
  ['ui-heroes.png', `__GAME__.ui.buildHeroGrid();__GAME__.ui.show('screen-heroes');'ok'`],
  ['ui-levels.png', `__GAME__.ui.buildLevels();__GAME__.ui.show('screen-levels');'ok'`],
  ['ui-shop.png', `__GAME__.ui.buildShop();__GAME__.ui.show('screen-shop');'ok'`],
  ['ui-settings.png', `__GAME__.ui.show('screen-settings');'ok'`],
  ['ui-guide.png', `__GAME__.ui.show('screen-guide');'ok'`]
];
for (const [name, expr] of shots) {
  await ev(expr); await sleep(350);
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(new URL('./' + name, import.meta.url), Buffer.from(r.result.data, 'base64'));
  console.log('saved', name);
}
ws.close();
