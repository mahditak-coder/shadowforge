/* QA ریشهای: سیلوئت مستقل، تست تکorporation مراحل و معیار سختگیرانه پیکسل */
import fs from 'node:fs';
const PORT = process.env.QA_PORT || '9400';
const t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json())
  .find(x => x.type === 'page' && x.url.includes('8137'));
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let seq = 0; const pend = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const send = (m, p = {}) => new Promise(r => { const i = ++seq; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value ?? String(r.result?.exceptionDetails?.exception?.description).slice(0, 400); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const touch = (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts });
const rect = id => ev(`(()=>{const r=document.getElementById('${id}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: true });
for (let i = 0; i < 100; i++) { try { if (await ev('window.__GAME_READY__ === true')) break; } catch (e) {} await sleep(100); }
await ev("__GAME__.applyQuality('low')");
await ev('__GAME__.startLevel(0)'); await sleep(400);
const R = { started: new Date().toISOString(), tests: [] };
const add = (id, expected, observed, status, evidence) => R.tests.push({ id, expected, observed, status, evidence });

const saveProbe = async (name, expr) => {
  const r = await ev(expr);
  if (r?.dataUrl) fs.writeFileSync(new URL('./' + name, import.meta.url), Buffer.from(r.dataUrl.split(',')[1], 'base64'));
  const { dataUrl, ...summary } = r || {};
  return summary;
};

/* ۱٫ صحنهٔ خالی، دوربین ثابت، متریال Unlit */
const iso = await saveProbe('root-iso.png', '__GAME__.softwareProbe(true)');
const parts = iso.parts || {};
const partOk = ['head','torso','armL','armR','legL','legR','weapon'].every(k => (parts[k]?.pixels || 0) > 0);
add('isolatedSilhouette', 'پیکسل بدن > ۵۰۰ و تمام اجزا (سر، تنه، دو دست، پاها، سلاح) > ۰',
  iso, iso.bodyPixels > 500 && partOk ? 'PASS' : 'FAIL', 'build/root-iso.png + build/qa-root-report.json');

/* ۲٫ رندر هندسه با رنگ واقعی و محیط (همان صحنه، نور و Fog در نرمافزارrologic) */
const scene = await saveProbe('root-scene-colors.png', '__GAME__.softwareProbe(false)');
add('sceneGeometry', 'پیکسل بدن > ۲۰۰ با رنگ متریال واقعی', scene,
  scene.bodyPixels > 200 ? 'PASS' : 'FAIL', 'build/root-scene-colors.png');

/* ۳٫ تست states با لمس واقعی */
const atk = await rect('btn-attack'), dg = await rect('btn-dodge'), jp = await rect('btn-jump'), jr = await rect('joy-zone');
const states = {};
const probeState = async name => {
  const s = await saveProbe('root-' + name + '.png', '__GAME__.softwareProbe(true)');
  states[name] = { pixels: s.bodyPixels, parts: Object.keys(s.parts || {}).length };
  return s;
};
await probeState('idle');
await touch('touchStart', [{ x: jr.x + jr.w * 0.3, y: jr.y, id: 1 }]); await sleep(350);
await probeState('walk'); await touch('touchEnd', []);
await touch('touchStart', [{ x: atk.x, y: atk.y, id: 2 }]); await sleep(120);
await probeState('attack'); await touch('touchEnd', []);
await ev('__GAME__.player.cooldowns.dodge = 0');
await touch('touchStart', [{ x: dg.x, y: dg.y, id: 3 }]); await sleep(100);
await probeState('dodge'); await touch('touchEnd', []);
for (let i = 0; i < 30; i++) { if (await ev('__GAME__.player.grounded')) break; await sleep(100); }
await touch('touchStart', [{ x: jp.x, y: jp.y, id: 4 }]); await sleep(160);
await probeState('jump'); await touch('touchEnd', []);
add('statesVisible', 'بدن در Idle/Walk/Attack/Dodge/Jump > ۲۰۰ پیکسل', states,
  Object.values(states).every(s => s.pixels > 200) ? 'PASS' : 'FAIL', 'build/root-*-state.png');

/* ۴٫ تست سختگیرانه visibilityProbe: صفر پیکسل نباید PASS شود */
const vis = await ev(`(()=>{const r=__GAME__.visibilityProbe();return {ok:r.ok,lost:r.lost,
  heroPixels:r.heroPixels,maxDiff:r.maxDiff,callsWith:r.drawCallsWithHero,callsWithout:r.drawCallsWithout};})()`);
const visStatus = vis.lost || !vis.ok ? 'BLOCKED' : vis.heroPixels > 100 ? 'PASS' : 'FAIL';
add('strictWebGLPixel', 'فقط با >۱۰۰ پیکسل بدن PASS؛ context lost => BLOCKED', vis, visStatus, 'build/qa-root-report.json');

R.summary = R.tests.reduce((a, x) => { a[x.status] = (a[x.status] || 0) + 1; return a; }, {});
fs.writeFileSync(new URL('./qa-root-report.json', import.meta.url), JSON.stringify(R, null, 2));
console.log(JSON.stringify(R, null, 2));
ws.close();
