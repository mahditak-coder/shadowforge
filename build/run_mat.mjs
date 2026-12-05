/* اجرای QA در Chromium تازه (هر اجرا پروفایل جداگانه) */
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
let httpUp = false;
try { await fetch('http://127.0.0.1:8137/index.html'); httpUp = true; } catch (e) {}
let http = null;
if (!httpUp) {
  http = spawn('python3', ['-m', 'http.server', '8137', '--bind', '127.0.0.1'],
    { stdio: 'ignore', detached: true });
  for (let i = 0; i < 30; i++) {
    try { await fetch('http://127.0.0.1:8137/index.html'); break; } catch (e) { await sleep(100); }
  }
}
const port = 9340 + Math.floor(Math.random() * 40);
const profile = `build/qa-profile-${port}`;
fs.rmSync(profile, { recursive: true, force: true });
const chrome = spawn('chromium-browser', [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
  '--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--window-size=1280,720', 'http://127.0.0.1:8137/index.html'
], { stdio: 'ignore', detached: true });
for (let i = 0; i < 50; i++) {
  try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch (e) { await sleep(150); }
}
await sleep(2200);
const qa = spawn(process.execPath, ['build/material-probe.mjs'], {
  stdio: 'inherit', env: { ...process.env, QA_PORT: String(port) }
});
const code = await new Promise(r => qa.on('exit', r));
try { process.kill(-chrome.pid, 'SIGKILL'); } catch (e) {}
fs.rmSync(profile, { recursive: true, force: true });
process.exit(code ?? 1);
