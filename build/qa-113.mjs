/* QA 1.1.3 — حالتهای تشخیصی A..K، کپسول، گزارش متنی و رندر واقعی WebGL */
import fs from 'node:fs';
const PORT = process.env.QA_PORT || '9420';
const t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json())
  .find(x => x.type === 'page' && x.url.includes('8137'));
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let seq = 0; const pend = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const send = (m, p = {}) => new Promise(r => { const i = ++seq; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value ?? String(r.result?.exceptionDetails?.exception?.description).slice(0, 400); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: true });
for (let i = 0; i < 100; i++) { try { if (await ev('window.__GAME_READY__ === true')) break; } catch (e) {} await sleep(100); }
await ev("__GAME__.applyQuality('low')");
await ev('__GAME__.startLevel(0)'); await sleep(400);
const R = { started: new Date().toISOString(), modes: [], tests: [] };
const add = (id, expected, observed, status, evidence) => R.tests.push({ id, expected, observed, status, evidence });

const modes = [
  ['A','فقط player، بدون محیط/افکت'],['B','player + محیط، بدون افکت'],
  ['C','محیط و افکت بدون player'],['D','همه چیز'],['E','متریال ساده و روشن'],
  ['F','انیمیشن خاموش'],['G','انیمیشن فعال'],['H','بدون پاس دوم'],
  ['I','پاس دوم (حذفشده)'],['J','دوربین ثابت'],['K','دوربین دنبالکننده'],
  ['M','متریال ساده و روشن برای مقایسه']
];
for (const [m, desc] of modes) {
  await ev(`__GAME__.applyDiagMode('${m}')`); await sleep(180);
  const state = await ev(`(()=>{const g=__GAME__.game,p=g.player;return {
    world:g.world.group.visible,hero:p.root.visible,
    enemies:g.enemies.map(e=>e.root.visible),vfx:g.vfx.add.points.visible,
    mixer:p.actor.mixer.timeScale,cameraFixed:g.cameraFixed,
    probe:(()=>{const r=g.visibilityProbe();return {lost:r.lost,pixels:r.heroPixels||0};})()
  };})()`);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(new URL(`./mode-${m}.png`, import.meta.url), Buffer.from(shot.result.data, 'base64'));
  R.modes.push({ mode: m, desc, state, image: `build/mode-${m}.png` });
}
await ev("__GAME__.applyDiagMode('D')");
const cap = await ev(`(()=>{const a=__GAME__.toggleCapsule();const b=__GAME__.toggleCapsule();return {on:a,off:b};})()`);
add('capsule', 'کپسول آزمایشی روشن قابل فعال/غیرفعال', cap,
  cap.on && !cap.off ? 'PASS' : 'FAIL', 'build/qa-113-report.json');
const report = await ev('__GAME__.diagReport()');
const required = ['versionName=1.1.3','webgl=','drawCalls=','player.exists=','playerWorld=',
  'bbox=','camera=','frustumPass=','material=','colorAudit=','enemyColorAudits=',
  'animation=','capsule=','softwareBodyPixels=','webglPixelProbe=','consoleErrors='];
const missing = required.filter(k => !String(report).includes(k));
fs.writeFileSync(new URL('./diag-report.txt', import.meta.url), String(report));
add('textReport', 'گزارش متنی قابل کپی با تمام فیلدها', { missing, lines: String(report).split('\n').length },
  missing.length === 0 ? 'PASS' : 'FAIL', 'build/diag-report.txt');
const allModels = await ev(`(() => {
  const ids=['knight','mage','ranger','frost','assassin','skeleton','darkArcher','armored',
    'stoneGolem','wraith','darkMage','fireBeast','iceThing','swift','brute','warden','inferno','frostqueen'];
  return ids.map(id => { const s=__GAME__.modelStats(id); return {id,avg:s.colorAudit.avg,
    repaired:s.colorAudit.repaired,meshes:s.meshes}; });
})()`);
fs.writeFileSync(new URL('./model-audit-114.json', import.meta.url), JSON.stringify(allModels, null, 2));
add('allModels', '۱۸ مدل با میانگین رنگ بعد از تعمیر > ۰٫۲۵', allModels,
  allModels.every(m => m.avg > 0.25 && m.meshes > 5) ? 'PASS' : 'FAIL', 'build/model-audit-114.json');
const iso = await ev('(()=>{const r=__GAME__.softwareProbe(true);return {pixels:r.bodyPixels,parts:r.parts};})()');
add('silhouette', 'پیکسل بدن > ۵۰۰ و اجزا > ۰', iso,
  iso.pixels > 500 && Object.values(iso.parts || {}).every(p => p.pixels > 0) ? 'PASS' : 'FAIL', 'build/qa-113-report.json');
R.summary = R.tests.reduce((a, x) => { a[x.status] = (a[x.status] || 0) + 1; return a; }, {});
fs.writeFileSync(new URL('./qa-113-report.json', import.meta.url), JSON.stringify(R, null, 2));
console.log(JSON.stringify({ summary: R.summary, modes: R.modes.map(m => [m.mode, m.state.probe.lost ? 'BLOCKED' : 'OK', m.state.hero]), tests: R.tests }, null, 2));
ws.close();
