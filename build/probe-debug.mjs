import fs from 'node:fs';
const t = (await (await fetch(`http://127.0.0.1:${process.env.QA_PORT}/json`)).json()).find(x => x.type === 'page' && x.url.includes('8137'));
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let seq = 0; const p = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } };
const send = (m, params = {}) => new Promise(r => { const i = ++seq; p.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params })); });
const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value ?? String(r.result?.exceptionDetails?.exception?.description).slice(0, 400); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 100; i++) { if (await ev('window.__GAME_READY__ === true')) break; await sleep(100); }
await ev("__GAME__.applyQuality('low')");
await ev('__GAME__.startLevel(0)'); await sleep(120);
console.log('defaultFB', JSON.stringify(await ev(`(()=>{const g=__GAME__,r=g.renderer,gl=r.getContext();
  r.render(g.scene,g.camera);
  const px=new Uint8Array(4);gl.readPixels(gl.drawingBufferWidth/2|0,gl.drawingBufferHeight/2|0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
  return {px:Array.from(px),lost:gl.isContextLost(),size:[gl.drawingBufferWidth,gl.drawingBufferHeight],
    camPos:g.camera.position.toArray(),bg:g.scene.background?.getHexString()};})()`)));
console.log('probe', JSON.stringify(await ev(`(()=>{const r=__GAME__.visibilityProbe();return {heroPixels:r.heroPixels,maxDiff:r.maxDiff,ok:r.ok,lost:r.lost};})()`)));
ws.close();
