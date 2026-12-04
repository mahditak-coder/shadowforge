import { spawn } from 'node:child_process';
const name = process.argv[2] || 'disable-gpu';
const port = +(process.argv[3] || 9410);
const map = {
  'disable-gpu': ['--disable-gpu','--enable-unsafe-swiftshader'],
  'swiftshader-gl': ['--use-gl=swiftshader','--enable-unsafe-swiftshader'],
  'angle-sw': ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  'inprocess': ['--use-gl=angle','--use-angle=swiftshader-webgl','--enable-unsafe-swiftshader','--in-process-gpu']
};
const p = spawn('chromium-browser', ['--headless=new','--no-sandbox','--disable-dev-shm-usage',
  ...map[name], `--remote-debugging-port=${port}`, `--user-data-dir=build/t2-${name}`,
  '--window-size=800,600','http://127.0.0.1:8137/build/min.html'], { stdio: 'ignore', detached: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
await sleep(4000);
let out = 'no-page';
try {
  const ts = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const t = ts.find(x => x.type === 'page');
  if (t) {
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise(r => ws.onopen = r);
    const r = await new Promise(res => {
      ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id === 1) res(m); };
      ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{
        expression:`({t:typeof __MIN__,lost:__MIN__?.lost(),calls:__MIN__?.r.info.render.calls})`,returnByValue:true}}));
    });
    out = JSON.stringify(r.result?.result?.value || r.result?.exceptionDetails?.exception?.description?.slice(0,100));
    ws.close();
  }
} catch (e) { out = 'ERR ' + e.message.slice(0,80); }
console.log(name, out);
try { process.kill(-p.pid, 'SIGKILL'); } catch (e) {}
process.exit(0);
