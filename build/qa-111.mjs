/* QA 1.1.1 — تست ورودی واقعی، بدون جعل موقعیت/HP.
   هر چک با روش اجرا و نتیجه مشاهدهشده ثبت میشود. */
import fs from 'node:fs';
const PORT = process.env.QA_PORT || '9380';
const ts = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const t = ts.find(x => x.type === 'page' && x.url.includes('8137'));
if (!t) { console.error('no page'); process.exit(1); }
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let seq = 0; const pend = new Map(); const events = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else events.push(m); };
const send = (m, p = {}) => new Promise(r => { const i = ++seq; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async x => {
  const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(String(r.result.exceptionDetails.exception?.description).slice(0, 400));
  return r.result?.result?.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const touch = (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts });
const rect = id => ev(`(()=>{const r=document.getElementById('${id}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height};})()`);
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: true });
for (let i = 0; i < 100; i++) { try { if (await ev('window.__GAME_READY__ === true')) break; } catch (e) {} await sleep(100); }
const R = { started: new Date().toISOString(), tests: [] };
const add = (id, method, expected, observed, status, evidence) =>
  R.tests.push({ id, method, expected, observed, status, evidence });

await ev("__GAME__.applyQuality('low')");
await ev('__GAME__.startLevel(0)'); await sleep(700);

/* --- ۰٫ آمار واقعی مدل --- */
const model = await ev(`__GAME__.modelStats('knight')`);
add('modelStats', 'شمارش واقعی جعبه/مش/رئوس مدل شوالیه', 'اعداد واقعی جداگانه',
  model, model.boxes > 50 && model.meshes > 15 ? 'PASS' : 'FAIL', 'build/qa-111-report.json');

/* --- ۱٫ کمبوی واقعی سهمرحلهای --- */
await ev('__GAME__.player.attackLog.length=0');
const atk = await rect('btn-attack');
for (let i = 0; i < 3; i++) {
  await touch('touchStart', [{ x: atk.x, y: atk.y, id: 10 + i }]);
  await sleep(60); await touch('touchEnd', []);
  await sleep(150);
}
await sleep(900);
const log = await ev('__GAME__.player.attackLog.slice(-8)');
const stages = ['attack','attack2','attack3'].filter(s => log.includes(s));
add('combo3', 'لمس متوالی واقعی دکمهٔ حمله', 'attack, attack2, attack3',
  log.join(','), stages.length === 3 ? 'PASS' : 'FAIL', 'build/qa-111-report.json');

/* --- ۲٫ حمله با نگه داشتن انگشت --- */
await ev('__GAME__.player.attackLog.length=0');
await touch('touchStart', [{ x: atk.x, y: atk.y, id: 19 }]);
await sleep(1000); await touch('touchEnd', []);
const held = await ev('__GAME__.player.attackLog.length');
add('holdAttack', 'نگهداشتن انگشت روی دکمهٔ حمله به مدت ۱ ثانیه', '>=2 حمله', held,
  held >= 2 ? 'PASS' : 'FAIL', 'build/qa-111-report.json');

/* --- ۳٫ حرکت + حمله (جابهجایی واقعی، بدون جعل موقعیت) --- */
await sleep(800);
for (let i = 0; i < 40; i++) {
  const near = await ev(`(()=>{const p=__GAME__.player;return __GAME__.enemies.some(e=>e.alive&&
    (e.x-p.x)**2+(e.z-p.z)**2 < (p.range*0.9)**2);})()`);
  if (near) break;
  await sleep(120);
}
const jr = await rect('joy-zone');
const aim = await ev(`(()=>{const g=__GAME__,p=g.player,c=g.camera;
  let e=null,bd=1e9;for(const x of g.enemies){if(!x.alive)continue;
    const d=(x.x-p.x)**2+(x.z-p.z)**2;if(d<bd){bd=d;e=x;}}
  if(!e)return null;
  const dx=e.x-p.x,dz=e.z-p.z,m=Math.hypot(dx,dz)||1;
  const a=g.input.cameraAngle;
  return {jx:(dx/m)*Math.cos(a)-(dz/m)*Math.sin(a),jy:-(dx/m)*Math.sin(a)-(dz/m)*Math.cos(a),
    hp:g.enemies.filter(x=>x.alive).reduce((s,x)=>s+x.hp,0),x:p.x,z:p.z};})()`);
if (aim) {
  const logBefore = await ev('__GAME__.player.attackLog.length');
  await touch('touchStart', [
    { x: jr.x + aim.jx * jr.w * 0.32, y: jr.y - aim.jy * jr.h * 0.32, id: 21 },
    { x: atk.x, y: atk.y, id: 22 }
  ]);
  await sleep(850);
  const after = await ev(`({x:__GAME__.player.x,z:__GAME__.player.z,
    hp:__GAME__.enemies.filter(x=>x.alive).reduce((s,x)=>s+x.hp,0),
    dmg:__GAME__.game.runDamage,move:Math.hypot(__GAME__.input.move.x,__GAME__.input.move.y),
    attackState:__GAME__.player.attackState,busy:__GAME__.player.busy,
    joyId:__GAME__.input.joyId,attacks:__GAME__.player.attackLog.length})`);
  await touch('touchEnd', []);
  const moved = Math.hypot(after.x - aim.x, after.z - aim.z);
  add('moveAttack', 'لمس همزمان جویاستیک و حمله', 'جابهجایی > 0.2 و اجرای حمله در همان بازه',
    { moved: +moved.toFixed(3), attacksBefore: logBefore, attacksAfter: after.attacks,
      hpBefore: aim.hp, hpAfter: after.hp, runDamageCumulative: after.dmg, move: after.move,
      attackState: after.attackState, busy: after.busy, joyId: after.joyId, aim },
    moved > 0.2 && after.attacks > logBefore ? 'PASS' : 'FAIL', 'build/qa-111-report.json');
}

/* --- ۴٫ حرکت + جاخالی --- */
for (let i = 0; i < 30; i++) {
  const ready = await ev('__GAME__.player.cooldowns.dodge <= 0');
  if (ready) break;
  await sleep(100);
}
const dg = await rect('btn-dodge');
await touch('touchStart', [{ x: jr.x + jr.w*0.25, y: jr.y, id: 31 }, { x: dg.x, y: dg.y, id: 32 }]);
const d0 = await ev('({x:__GAME__.player.x,z:__GAME__.player.z})');
await sleep(260);
const d1 = await ev(`({x:__GAME__.player.x,z:__GAME__.player.z,dodge:__GAME__.player.dodgeTime,
  inv:__GAME__.player.invuln})`);
await touch('touchEnd', []);
const dm = Math.hypot(d1.x - d0.x, d1.z - d0.z);
add('moveDodge', 'لمس همزمان جویاستیک و جاخالی', 'جابهجایی > 0.3 و مصونیت',
  { moved: +dm.toFixed(3), dodge: d1.dodge, inv: d1.inv },
  dm > 0.3 && d1.inv > 0 ? 'PASS' : 'FAIL', 'build/qa-111-report.json');

/* --- ۵٫ پرش هنگام حرکت --- */
for (let i = 0; i < 30; i++) {
  const ready = await ev('__GAME__.player.grounded && __GAME__.player.jumpLock <= 0');
  if (ready) break;
  await sleep(100);
}
const jp = await rect('btn-jump');
await touch('touchStart', [{ x: jr.x, y: jr.y - jr.h*0.25, id: 41 }, { x: jp.x, y: jp.y, id: 42 }]);
await sleep(220);
const jr1 = await ev(`({y:__GAME__.player.y,vy:__GAME__.player.vy,grounded:__GAME__.player.grounded,
  state:__GAME__.player.actor.sm.current})`);
await touch('touchEnd', []);
add('moveJump', 'لمس همزمان جویاستیک و پرش', 'y>0 و حالت jump/fall',
  jr1, jr1.y > 0 && !jr1.grounded && ['jump','fall'].includes(jr1.state) ? 'PASS' : 'FAIL', 'build/qa-111-report.json');

/* --- ۶٫ تشخیص پیکسلی واقعی --- */
const full = await ev('__GAME__.visibilityProbe()');
const { dataUrl, ...probe } = full || {};
if (dataUrl) fs.writeFileSync(new URL('./probe-hero-111.png', import.meta.url), Buffer.from(dataUrl.split(',')[1], 'base64'));
const submitted = probe.callsWith > probe.callsWithout && probe.trianglesWith > probe.trianglesWithout;
const pixelStatus = !probe.ok || probe.lost ? 'BLOCKED' :
  probe.heroPixels > 100 ? 'PASS' : 'FAIL';
add('pixelVisibility', 'دو رندر واقعی با/بدون قهرمان + readPixels', 'پیکسلهای بدن قهرمان > ۱۰۰',
  probe, pixelStatus,
  'draw-call delta=' + submitted + (pixelStatus === 'BLOCKED' ? '; headless context lost / zero framebuffer' : ''));

/* --- ۷٫ اندازههای مختلف نمایشگر --- */
for (const [w, h] of [[1024, 600], [1920, 1080]]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
  await sleep(250);
  const layout = await ev(`(()=>{const ids=['joy-zone','btn-attack','btn-dodge','btn-jump','btn-special','btn-ult'];
    return ids.map(id=>{const r=document.getElementById(id).getBoundingClientRect();
      return {id,inside:r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,w:Math.round(r.width)};});})()`);
  add('layout-' + w, 'تغییر اندازهٔ واقعی نمایشگر', 'همهٔ کنترلها داخل کادر', layout,
    layout.every(x => x.inside) ? 'PASS' : 'FAIL', 'build/qa-111-report.json');
}

/* --- ۸٫ ذخیره و بارگذاری --- */
await ev(`(()=>{const s=document.getElementById('set-btn-size');s.value=130;s.dispatchEvent(new Event('input',{bubbles:true}));return 1;})()`);
const persisted = await ev(`({saved:JSON.parse(localStorage.getItem('shadowforge.save.v1')).settings.btnSize,
  css:getComputedStyle(document.documentElement).getPropertyValue('--btn-scale').trim()})`);
add('settings', 'رویداد مصنوعی input روی اسلایدر (لمس واقعی NOT TESTED)', '.btnSize=130 و --btn-scale=1.3',
  persisted, persisted.saved === 130 && persisted.css === '1.3' ? 'PASS' : 'FAIL', 'build/qa-111-report.json');

for (const e of events) {
  if (e.method === 'Runtime.exceptionThrown') add('console', 'جمعآوری خطا', '۰ خطا',
    String(e.params.exceptionDetails.exception?.description).slice(0, 300), 'FAIL', 'CDP');
  if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')
    add('console', 'جمعآوری خطا', '۰ خطا',
      e.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 250), 'FAIL', 'CDP');
}
R.summary = R.tests.reduce((a, x) => { a[x.status] = (a[x.status] || 0) + 1; return a; }, {});
R.okNoFail = !R.tests.some(x => x.status === 'FAIL');
R.releaseReady = R.okNoFail && !R.tests.some(x => x.status === 'BLOCKED' || x.status === 'NOT TESTED');
fs.writeFileSync(new URL('./qa-111-report.json', import.meta.url), JSON.stringify(R, null, 2));
console.log(JSON.stringify(R, null, 2));
ws.close();
