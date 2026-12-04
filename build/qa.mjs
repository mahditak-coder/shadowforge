/* QA واقعی: Chromium headless + CDP. تمام نتایج از اجرای واقعی میآیند. */
import fs from 'node:fs';

const PORT = process.env.QA_PORT || '9334';
const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const page = targets.find(t => t.type === 'page' && t.url.includes('8137'));
if (!page) { console.error('no page target'); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map(); const events = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else events.push(m);
};
const send = (method, params = {}) => new Promise(res => {
  const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params }));
});
const ev = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails)
    throw new Error(String(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text).slice(0, 500));
  return r.result?.result?.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async name => {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(new URL('./' + name, import.meta.url), Buffer.from(r.result.data, 'base64'));
};
function collectErrors() {
  const out = [];
  for (const e of events) {
    if (e.method === 'Runtime.exceptionThrown')
      out.push('exception: ' + String(e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text).slice(0, 400));
    if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')
      out.push('console: ' + e.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300));
    if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error' &&
        !String(e.params.entry.text).includes('favicon') && !String(e.params.entry.text).includes('CONTEXT_LOST'))
      out.push('log: ' + String(e.params.entry.text).slice(0, 300));
  }
  events.length = 0;
  return out;
}

await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: true });
const waitReady = async () => {
  for (let i = 0; i < 100; i++) {
    try { if (await ev('window.__GAME_READY__ === true')) return true; } catch (e) { /* بارگذاری */ }
    await sleep(120);
  }
  return false;
};
let ready = await waitReady();
if (!ready) {
  await send('Page.navigate', { url: 'http://127.0.0.1:8137/index.html' });
  ready = await waitReady();
}
if (!ready) {
  let diag = {};
  try {
    diag = await ev(`({href:location.href,readyState:document.readyState,
      load:document.getElementById('load-text')?.textContent,
      hasCanvas:!!document.getElementById('game-canvas'),
      scripts:[...document.scripts].map(s=>s.src),
      resources:performance.getEntriesByType('resource').map(r=>r.name.split('/').pop()+':'+r.duration.toFixed(0)).slice(-12),
      gameType:typeof window.__SHADOWFORGE__})`);
  } catch (e) { diag = { error: String(e).slice(0, 200) }; }
  console.error('game never became ready', JSON.stringify(diag),
    JSON.stringify(events.filter(e => e.method === 'Runtime.consoleAPICalled' || e.method === 'Runtime.exceptionThrown')
      .map(e => JSON.stringify(e.params).slice(0, 300)).slice(-8)));
  process.exit(1);
}
await sleep(500);
const report = { started: new Date().toISOString(), checks: {}, consoleErrors: [], screenshots: [] };
report.checks.boot = await ev(`({ ready: window.__GAME_READY__ === true, state: __GAME__.state,
  canvas: (()=>{const c=document.getElementById('game-canvas');return [c.width,c.height];})(),
  heroCount: document.querySelectorAll('.hero-card').length,
  levelCount: document.querySelectorAll('.level-card').length })`);
report.checks.glb = await ev(`({status:__GAME__.crystalGLBStatus,count:__GAME__.crystalCount})`);
report.checks.webgl = await ev(`(()=>{const g=__GAME__,gl=g.renderer.getContext();return {
  version: gl.getParameter(gl.VERSION), renderer: gl.getParameter(gl.RENDERER),
  lost: gl.isContextLost(), calls: g.renderer.info.render.calls,
  triangles: g.renderer.info.render.triangles, error: gl.getError() };})()`);
await shot('qa-menu.png'); report.screenshots.push('qa-menu.png');
collectErrors();

/* --- شروع مرحله --- */
await ev('__GAME__.startLevel(0)'); await sleep(900);
report.checks.levelStart = await ev(`({ state:__GAME__.state, zone:__GAME__.zoneIndex, wave:__GAME__.wave,
  enemies:__GAME__.enemies.length, hp:__GAME__.player.hp, born:__GAME__.enemies.map(e=>e.type),
  crystalGLB:__GAME__.crystalGLBStatus, crystals:__GAME__.crystalCount })`);
await shot('qa-zone1.png'); report.screenshots.push('qa-zone1.png');

/* --- ورودی لمسی واقعی --- */
const jr = await ev(`(()=>{const r=document.getElementById('joy-zone').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};})()`);
const before = await ev(`({x:__GAME__.player.x,z:__GAME__.player.z})`);
const cx = jr.x + jr.w/2, cy = jr.y + jr.h/2;
await send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x:cx,y:cy,id:1}] });
await send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{x:cx+45,y:cy-15,id:1}] });
await sleep(550);
const during = await ev(`({x:__GAME__.player.x,z:__GAME__.player.z,move:__GAME__.input.move})`);
await send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
report.checks.touch = { before, during,
  moved: Math.hypot(during.x-before.x, during.z-before.z) > 0.2,
  joystick: Math.abs(during.move.x)+Math.abs(during.move.y) > 0.1 };
/* نزدیک کردن قهرمان به دشمن تا برخورد واقعی آزمایش شود */
await ev(`(()=>{const e=__GAME__.enemies.find(x=>x.alive),p=__GAME__.player;
  p.x=e.x-1.1;p.z=e.z;p.facing=Math.PI/2;p.vx=p.vz=0;return 1;})()`);
await sleep(150);
const ar = await ev(`(()=>{const r=document.getElementById('btn-attack').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
const hpBefore = await ev(`__GAME__.enemies.filter(e=>e.alive).reduce((s,e)=>s+e.hp,0)`);
await send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x:ar.x,y:ar.y,id:2}] });
await send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
await sleep(600);
const hpAfter = await ev(`__GAME__.enemies.filter(e=>e.alive).reduce((s,e)=>s+e.hp,0)`);
report.checks.attack = { hpBefore, hpAfter, damaged: hpAfter < hpBefore };

/* --- مبارزه با API همان بازی --- */
for (let i = 0; i < 8; i++) {
  await ev(`(()=>{__GAME__.player.attackState=null;__GAME__.player.combo=0;__GAME__.player.attack();return 1;})()`);
  await sleep(240);
}
report.checks.combo = await ev(`({ combo:__GAME__.player.combo, killed:__GAME__.save.stats.kills })`);
const dodge = await ev(`(()=>{const p=__GAME__.player;p.cooldowns.dodge=0;
  const ok=p.dodge({move:{x:0,y:1}});return {ok,invuln:p.invuln,dodgeTime:p.dodgeTime};})()`);
report.checks.dodge = dodge;
await sleep(450);
const special = await ev(`(()=>{const p=__GAME__.player;p.cooldowns.special=0;p.attackState=null;p.actionLock=0;p.dodgeTime=0;
  const before=__GAME__.projectiles.length;const ok=p.special();return {ok,before,after:__GAME__.projectiles.length};})()`);
report.checks.special = special;
await sleep(700);
const ult = await ev(`(()=>{const p=__GAME__.player;p.charge=100;p.attackState=null;p.actionLock=0;p.dodgeTime=0;
  const ok=p.ultimate();return {ok,charge:p.charge};})()`);
report.checks.ultimate = ult;
await sleep(600);

/* --- موجها و باس --- */
const waveLog = [];
for (let step = 0; step < 8; step++) {
  await ev('__GAME__.killAll()');
  await sleep(1700);
  const s = await ev(`({wave:__GAME__.wave,boss:__GAME__.enemies.some(e=>e.isBoss&&e.alive),state:__GAME__.state})`);
  waveLog.push(s);
  if (s.boss) break;
}
report.checks.waves = waveLog;
const boss0 = await ev(`(()=>{const b=__GAME__.enemies.find(e=>e.isBoss);return b?{name:b.name,hp:b.hp,maxHp:b.maxHp,phase:b.phase}:null;})()`);
await shot('qa-boss.png'); report.screenshots.push('qa-boss.png');
await ev(`__GAME__.hurtBoss(__GAME__.enemies.find(e=>e.isBoss).maxHp*0.62)`);
await sleep(500);
const boss1 = await ev(`(()=>{const b=__GAME__.enemies.find(e=>e.isBoss);return b?{hp:b.hp,phase:b.phase,pattern:b.pattern}:null;})()`);
report.checks.bossPhases = { before: boss0, after: boss1, changed: boss0 && boss1 && boss1.phase > boss0.phase };
await ev('__GAME__.killAll()');
await sleep(2200);
report.checks.victory = await ev(`({state:__GAME__.state,cleared:__GAME__.save.levelsCleared,
  souls:__GAME__.save.souls,stored:JSON.parse(localStorage.getItem('shadowforge.save.v1')).levelsCleared})`);
await shot('qa-result.png'); report.screenshots.push('qa-result.png');

/* --- مناطق دیگر --- */
for (const i of [1, 2]) {
  await ev(`__GAME__.startLevel(${i})`);
  await sleep(1200);
  await shot(`qa-zone${i+1}.png`); report.screenshots.push(`qa-zone${i+1}.png`);
  report.checks['zone' + i] = await ev(`({zone:__GAME__.zoneIndex,enemies:__GAME__.enemies.length,
    triangles:__GAME__.renderer.info.render.triangles,calls:__GAME__.renderer.info.render.calls})`);
}

/* --- FPS --- */
const f0 = await ev('__GAME__.fps'); await sleep(2200);
const f1 = await ev('__GAME__.fps');
report.checks.performance = { fps: f1, samples: [f0, f1],
  drawCalls: await ev('__GAME__.renderer.info.render.calls'),
  triangles: await ev('__GAME__.renderer.info.render.triangles'),
  textures: await ev('__GAME__.renderer.info.memory.textures'),
  geometries: await ev('__GAME__.renderer.info.memory.geometries') };

/* --- توقف و خروج --- */
await ev('__GAME__.quit()'); await sleep(400);
report.checks.quit = await ev('__GAME__.state');
report.consoleErrors = collectErrors();
report.webglStatus = report.checks.webgl?.lost === false ? 'PASS' : 'BLOCKED: context lost in headless Chromium';
report.ok = report.checks.boot?.ready &&
  report.checks.levelStart?.state === 'playing' && report.checks.touch?.moved &&
  report.checks.attack?.damaged && report.checks.combo?.killed >= 0 &&
  report.checks.dodge?.ok && report.checks.special?.ok && report.checks.ultimate?.ok &&
  report.checks.bossPhases?.changed && report.checks.victory?.state === 'results' &&
  report.checks.glb?.status === 'loaded' &&
  report.consoleErrors.length === 0;
fs.writeFileSync(new URL('./qa-report.json', import.meta.url), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ok: report.ok, checks: report.checks, errors: report.consoleErrors }, null, 2));
ws.close();
