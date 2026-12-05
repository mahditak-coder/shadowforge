import fs from 'node:fs';
const t = (await (await fetch(`http://127.0.0.1:${process.env.QA_PORT}/json`)).json()).find(x => x.type === 'page' && x.url.includes('8137'));
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let seq = 0; const p = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } };
const send = (m, params = {}) => new Promise(r => { const i = ++seq; p.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params })); });
const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value ?? String(r.result?.exceptionDetails?.exception?.description).slice(0, 300); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 100; i++) { if (await ev('window.__GAME_READY__ === true')) break; await sleep(100); }
await ev("__GAME__.applyQuality('low')");
await ev('__GAME__.startLevel(0)'); await sleep(120);
const res = await ev('__GAME__.visibilityProbe()');
console.log(JSON.stringify({ ok: res.ok, lost: res.lost, heroPixels: res.heroPixels,
  anyDiffPixels: res.anyDiffPixels, maxDiff: res.maxDiff, bbox: res.bbox,
  drawCallsWithHero: res.drawCallsWithHero, drawCallsWithout: res.drawCallsWithout,
  trianglesWithHero: res.trianglesWithHero, trianglesWithout: res.trianglesWithout,
  error: res.error }, null, 2));
if (res.dataUrl) fs.writeFileSync(new URL('./probe-hero.png', import.meta.url), Buffer.from(res.dataUrl.split(',')[1], 'base64'));
ws.close();
