/* اندازهگیری واقعی Transform مفاصل با mixer خاموش و روشن */
import fs from 'node:fs';
const t = (await (await fetch(`http://127.0.0.1:${process.env.QA_PORT}/json`)).json())
  .find(x => x.type === 'page' && x.url.includes('8137'));
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let seq = 0; const pend = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const send = (m, p = {}) => new Promise(r => { const i = ++seq; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value ?? String(r.result?.exceptionDetails?.exception?.description).slice(0, 400); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 100; i++) { try { if (await ev('window.__GAME_READY__ === true')) break; } catch (e) {} await sleep(100); }
await ev('__GAME__.startLevel(0)'); await sleep(400);
const sample = async label => ev(`(() => {
  const g=__GAME__, p=g.player, T=g.three, rig=p.actor.rig;
  p.root.updateMatrixWorld(true);
  const out={state:p.actor.sm.current,timeScale:p.actor.mixer.timeScale,joints:{}};
  for(const [k,o] of Object.entries(rig)) {
    if(!o||!o.isObject3D)continue;
    const w=o.getWorldPosition(new T.Vector3());
    out.joints[k]={local:o.position.toArray().map(v=>+v.toFixed(3)),
      world:w.toArray().map(v=>+v.toFixed(3)),
      scale:o.scale.toArray().map(v=>+v.toFixed(3)),
      quat:o.quaternion.toArray().map(v=>+v.toFixed(3))};
  }
  return out;
})()`);
const result = {};
result.mixerOff = await ev(`(()=>{const p=__GAME__.player;p.actor.mixer.timeScale=0;return p.actor.mixer.timeScale;})()`);
await sleep(200); result.off = await sample('off');
result.mixerOn = await ev(`(()=>{const p=__GAME__.player;p.actor.mixer.timeScale=1;p.actor.sm.set('idle',true);return 1;})()`);
await sleep(500); result.idle = await sample('idle');
await ev(`__GAME__.player.startAttack(1)`); await sleep(220); result.attack = await sample('attack');
fs.writeFileSync(new URL('./rig-probe.json', import.meta.url), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ offArmL: result.off.joints.armL, offArmR: result.off.joints.armR,
  idleArmL: result.idle.joints.armL, idleArmR: result.idle.joints.armR,
  attackArmR: result.attack.joints.armR, offHead: result.off.joints.head,
  idleHead: result.idle.joints.head }, null, 2));
ws.close();
