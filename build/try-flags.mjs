import { spawn } from 'node:child_process';
const sets = [
  ['disable-gpu', ['--disable-gpu','--enable-unsafe-swiftshader']],
  ['swiftshader-gl', ['--use-gl=swiftshader','--enable-unsafe-swiftshader']],
  ['angle-swiftshader', ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']],
  ['inprocess', ['--use-gl=angle','--use-angle=swiftshader-webgl','--enable-unsafe-swiftshader','--in-process-gpu']],
  ['singleprocess', ['--use-gl=angle','--use-angle=swiftshader-webgl','--enable-unsafe-swiftshader','--single-process']],
  ['nogpusandbox', ['--use-gl=angle','--use-angle=swiftshader-webgl','--enable-unsafe-swiftshader','--disable-gpu-sandbox','--disable-software-rasterizer=false']]
];
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (const [name, flags] of sets) {
  const port = 9400 + sets.findIndex(s => s[0] === name);
  const args = ['--headless=new','--no-sandbox','--disable-dev-shm-usage', ...flags,
    `--remote-debugging-port=${port}`, `--user-data-dir=build/flags-${name}`,
    '--window-size=800,600', 'http://127.0.0.1:8137/build/min.html'];
  const p = spawn('chromium-browser', args, { cwd: process.cwd(), stdio: 'ignore', detached: true });
  await sleep(3500);
  let result = 'no-page';
  try {
    const ts = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    const t = ts.find(x => x.type === 'page');
    if (t) {
      const ws = new WebSocket(t.webSocketDebuggerUrl);
      await new Promise(r => ws.onopen = r);
      const r = await new Promise(res => {
        ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id === 1) res(m); };
        ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate',
          params: { expression: `({t:typeof __MIN__,lost:__MIN__?.lost(),calls:__MIN__?.r.info.render.calls})`, returnByValue: true } }));
      });
      result = JSON.stringify(r.result?.result?.value || r.result?.exceptionDetails?.exception?.description?.slice(0,80));
      ws.close();
    }
  } catch (e) { result = 'ERR ' + e.message.slice(0, 60); }
  console.log(name.padEnd(18), result);
  try { process.kill(-p.pid, 'SIGKILL'); } catch (e) {}
  await sleep(400);
}
