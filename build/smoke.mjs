import fs from 'node:fs';
const targets = await (await fetch('http://127.0.0.1:9334/json')).json();
const page = targets.find(t => t.type === 'page' && t.url.includes('8137'));
if (!page) { console.error('no page'); process.exit(1); }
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
  if (r.result?.exceptionDetails) return { ERROR: String(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text).slice(0,500) };
  return r.result?.result?.value;
};
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
await send('Page.reload', { ignoreCache: true });
await new Promise(r => setTimeout(r, 3500));
const out = {
  ready: await ev('window.__GAME_READY__ === true'),
  loadText: await ev(`document.getElementById('load-text').textContent`),
  state: await ev('window.__GAME__?.state'),
  canvas: await ev(`(()=>{const c=document.getElementById('game-canvas');return {w:c.width,h:c.height};})()`),
  errors: events.filter(e => e.method === 'Runtime.exceptionThrown').map(e => String(e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text).slice(0,400)),
  logs: events.filter(e => e.method === 'Runtime.consoleAPICalled' && ['error','warning'].includes(e.params.type)).map(e => e.params.args.map(a=>a.value??a.description??'').join(' ').slice(0,300)),
  entries: events.filter(e => e.method === 'Log.entryAdded').map(e => String(e.params.entry.text).slice(0,200))
};
console.log(JSON.stringify(out, null, 2));
ws.close();
