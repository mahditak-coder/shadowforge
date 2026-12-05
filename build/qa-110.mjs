/* QA 1.1.0: تست ورودی واقعی بازی (لمس همزمان)، پرش، تلهگراف،hit-stop و تشخیص قهرمان */
import fs from 'node:fs';
const PORT = process.env.QA_PORT || '9360';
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
const rect = id => ev(`(()=>{const r=document.getElementById('${id}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: true });
for (let i = 0; i < 100; i++) { try { if (await ev('window.__GAME_READY__ === true')) break; } catch (e) {} await sleep(100); }
await sleep(300);
const R = { started: new Date().toISOString(), checks: {}, errors: [] };
R.checks.version = await ev(`({version:__GAME__.game ? 'ok' : 'missing', debug:__GAME__.debug})`);

/* --- تشخیص قهرمان --- */
await ev('__GAME__.startLevel(0)'); await sleep(600);
R.checks.heroVisible = await ev(`(() => { const g=__GAME__,p=g.player,c=g.camera;
  p.root.updateMatrixWorld(true);c.updateMatrixWorld(true);
  const v=new (p.root.position.constructor)(p.x,p.y+0.9,p.z).project(c);
  let m=0,vis=0;p.root.traverse(o=>{if(o.isMesh){m++;if(o.visible&&o.material.visible)vis++;}});
  return {exists:!!p,visible:p.root.visible,meshes:m,visibleMeshes:vis,scale:p.root.scale.x,
    onScreen:Math.abs(v.x)<1&&Math.abs(v.y)<1&&v.z>-1&&v.z<1,
    radius:p.radius,fogNear:g.scene.fog?.near,ring:!!g.game.playerRing,light:!!g.game.playerLight};})()`);

/* --- پرش با لمس واقعی --- */
const jump = await rect('btn-jump');
await touch('touchStart', [{ x: jump.x, y: jump.y, id: 11 }]); await sleep(60);
await touch('touchEnd', []); await sleep(120);
const jm = await ev(`({grounded:__GAME__.player.grounded,y:__GAME__.player.y,vy:__GAME__.player.vy,state:__GAME__.player.actor.sm.current})`);
await sleep(900);
const jl = await ev(`({grounded:__GAME__.player.grounded,y:__GAME__.player.y,state:__GAME__.player.actor.sm.current})`);
R.checks.jump = { airborne: jm, landed: jl, pass: !jm.grounded && jm.y > 0 && jl.grounded && jl.y === 0 };

/* --- لمس همزمان حرکت + حمله --- */
const jr = await ev(`(()=>{const r=document.getElementById('joy-zone').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
const atk = await rect('btn-attack');
/* دشمن را در جهت حرکت جویاستیک قرار میدهیم تا برخورد واقعی بررسی شود */
await ev(`(()=>{const p=__GAME__.player,e=__GAME__.enemies.find(x=>x.alive);
  const a=__GAME__.input.cameraAngle,jx=42/80,jy=8/80;
  const dx=jx*Math.cos(a)-jy*Math.sin(a), dz=-jx*Math.sin(a)-jy*Math.cos(a);
  const m=Math.hypot(dx,dz);p.x=e.x-dx/m*1.2;p.z=e.z-dz/m*1.2;p.facing=Math.atan2(dx,dz);return 1;})()`);
await sleep(100);
const before = await ev(`({x:__GAME__.player.x,z:__GAME__.player.z,hp:__GAME__.enemies.filter(e=>e.alive).reduce((s,e)=>s+e.hp,0)})`);
await touch('touchStart', [
  { x: jr.x + 42, y: jr.y - 8, id: 21 },
  { x: atk.x, y: atk.y, id: 22 }
]);
await sleep(450);
const during = await ev(`({x:__GAME__.player.x,z:__GAME__.player.z,hp:__GAME__.enemies.filter(e=>e.alive).reduce((s,e)=>s+e.hp,0),
  combo:__GAME__.player.combo,attackState:__GAME__.player.attackState,
  moveMag:Math.hypot(__GAME__.input.move.x,__GAME__.input.move.y),
  speed:Math.hypot(__GAME__.player.vx,__GAME__.player.vz)})`);
await touch('touchEnd', []);
R.checks.simultaneousMoveAttack = { before, during,
  moved: Math.hypot(during.x - before.x, during.z - before.z) > 0.15, damaged: during.hp < before.hp,
  pass: during.moveMag > 0.1 && (during.hp < before.hp || during.combo > 0 || !!during.attackState) };

/* --- لمس همزمان حرکت + جاخالی --- */
await ev('__GAME__.player.cooldowns.dodge=0');
const dg = await rect('btn-dodge');
await touch('touchStart', [{ x: jr.x + 40, y: jr.y, id: 31 }, { x: dg.x, y: dg.y, id: 32 }]);
await sleep(120);
const dgState = await ev(`({dodgeTime:__GAME__.player.dodgeTime,invuln:__GAME__.player.invuln,move:__GAME__.input.move})`);
await touch('touchEnd', []);
R.checks.simultaneousMoveDodge = { ...dgState, pass: dgState.dodgeTime > 0 && dgState.invuln > 0 &&
  Math.abs(dgState.move.x) + Math.abs(dgState.move.y) > 0.1 };

/* --- کمبو با ورودی متوالی دکمه --- */
await ev(`(()=>{const p=__GAME__.player;p.attackState=null;p.combo=0;p.actionLock=0;p.dodgeTime=0;p.grounded=true;return 1;})()`);
for (let i = 0; i < 3; i++) {
  await touch('touchStart', [{ x: atk.x, y: atk.y, id: 40 + i }]); await sleep(90);
  await touch('touchEnd', []); await sleep(130);
}
R.checks.comboInput = await ev(`({combo:__GAME__.player.combo,state:__GAME__.player.attackState})`);

/* --- Hit-stop و تلهگراف تکراری --- */
R.checks.hitStop = await ev(`(()=>{const g=__GAME__,e=g.enemies.find(x=>x.alive);
  if(!e)return{triggered:false};e.takeDamage(5,g.player,0);return {triggered:g.hitStop>0,hitStop:g.hitStop};})()`);
const tel = await ev(`(()=>{const g=__GAME__,e=g.spawn('armored',false);
  const out=[];for(let i=0;i<2;i++){e.changeState('windup');e.stateTime=0.4;e.makeTelegraph();
    out.push(!!e.telegraph);e.changeState('recover');}e.takeDamage(1e6,g.player,0);return out;})()`);
R.checks.telegraphRepeat = { attempts: tel, pass: tel.every(Boolean) };

/* --- تنظیمات لمسی ذخیره --- */
await ev(`(()=>{const s=document.getElementById('set-size');s.value=120;s.dispatchEvent(new Event('input',{bubbles:true}));
  return 1;})()`);
R.checks.settingsPersist = await ev(`(()=>{const d=JSON.parse(localStorage.getItem('shadowforge.save.v1'));
  return {saved:d.settings.size,css:getComputedStyle(document.documentElement).getPropertyValue('--ctrl-scale').trim()};})()`);

/* --- خطاها --- */
for (const e of events) {
  if (e.method === 'Runtime.exceptionThrown') R.errors.push(String(e.params.exceptionDetails.exception?.description).slice(0, 300));
  if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')
    R.errors.push(e.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 250));
}
R.ok = R.checks.heroVisible.onScreen && R.checks.heroVisible.visibleMeshes > 0 &&
  R.checks.jump.pass && R.checks.simultaneousMoveAttack.pass &&
  R.checks.simultaneousMoveDodge.pass && R.checks.hitStop.triggered && R.checks.telegraphRepeat.pass &&
  R.checks.settingsPersist.saved === 120 && R.errors.length === 0;
fs.writeFileSync(new URL('./qa-110-report.json', import.meta.url), JSON.stringify(R, null, 2));
console.log(JSON.stringify(R, null, 2));
ws.close();
