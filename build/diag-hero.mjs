/* تشخیص واقعی ناپدید شدن قهرمان: گراف صحنه، Frustum، Bounding Box و پیشبینی صفحه */
import fs from 'node:fs';
const PORT = process.env.QA_PORT || '9350';
const ts = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const t = ts.find(x => x.type === 'page' && x.url.includes('8137'));
if (!t) { console.error('no page'); process.exit(1); }
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let seq = 0; const pend = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++seq; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async x => {
  const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) return { ERR: String(r.result.exceptionDetails.exception?.description).slice(0, 400) };
  return r.result?.result?.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
await send('Runtime.enable'); await send('Page.enable');
for (let i = 0; i < 100; i++) { if (await ev('window.__GAME_READY__ === true')) break; await sleep(100); }
await ev('__GAME__.startLevel(0)'); await sleep(700);

const d = await ev(`(() => {
  const g = __GAME__, T = g.scene.children.find(o => o.isMesh && o.material?.vertexColors)?.constructor;
  const p = g.player, r = g.renderer, c = g.camera;
  p.root.updateMatrixWorld(true); c.updateMatrixWorld(true); c.updateProjectionMatrix();
  let meshes = 0, visibleMeshes = 0, spheres = 0, boxes = [];
  p.root.traverse(o => {
    if (o.isMesh) { meshes++; if (o.visible && o.material.visible) visibleMeshes++; }
    if (o.isSprite) spheres++;
  });
  const B = p.root.children.length;
  return {
    state: g.state,
    player: { exists: !!p, visible: p.root.visible, scale: p.root.scale.toArray(),
      position: p.root.position.toArray(), rotationY: p.root.rotation.y,
      hp: p.hp, alive: p.alive, children: B, meshes, visibleMeshes, sprites: spheres },
    camera: { position: c.position.toArray(), near: c.near, far: c.far,
      left: c.left, right: c.right, top: c.top, bottom: c.bottom,
      target: g.game.camTarget.toArray(), look: g.game.camLook.toArray() },
    frustum: (() => {
      const m = c.projectionMatrix.clone().multiply(c.matrixWorldInverse);
      const planes = [];
      for (let i = 0; i < 6; i++) {
        const e = m.elements;
        const a = e[i], b = e[4+i], cc = e[8+i], dd = e[12+i];
        const s = Math.hypot(a,b,cc) || 1;
        planes.push([a/s,b/s,cc/s,dd/s]);
      }
      const q = p.root.position;
      return planes.map(pl => (pl[0]*q.x + pl[1]*q.y + pl[2]*q.z + pl[3]).toFixed(3));
    })(),
    projected: (() => {
      const v = new p.root.position.constructor(p.root.position.x, p.root.position.y + 0.9, p.root.position.z);
      v.project(c);
      return { ndc: v.toArray(), onScreen: Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z >= -1 && v.z <= 1 };
    })(),
    fog: { near: g.scene.fog?.near, far: g.scene.fog?.far, color: g.scene.fog?.color?.getHexString() },
    renderer: { calls: r.info.render.calls, triangles: r.info.render.triangles,
      lost: r.getContext().isContextLost(), shadow: r.shadowMap.enabled,
      tone: r.toneMapping, exposure: r.toneMappingExposure },
    sceneChildren: g.scene.children.map(o => o.name || o.type).slice(0, 30)
  };
})()`);
console.log(JSON.stringify(d, null, 2));
fs.writeFileSync(new URL('./diag-hero.json', import.meta.url), JSON.stringify(d, null, 2));

/* تصویر واقعی از پیشبینی هندسی روی DOM (بدون WebGL) */
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: true });
await ev(`(() => {
  const D = ${JSON.stringify(d)};
  const g = __GAME__, c = g.camera, p = g.player;
  const old = document.getElementById('hero-diag');
  if (old) old.remove();
  const cv = document.createElement('canvas'); cv.id='hero-diag';
  cv.width=1280; cv.height=720;
  cv.style.cssText='position:fixed;inset:0;z-index:9999;pointer-events:none;background:rgba(4,7,13,.92)';
  document.body.appendChild(cv);
  const x=cv.getContext('2d');
  const proj=(vx,vy,vz)=>{const v=new p.root.position.constructor(vx,vy,vz);v.project(c);
    return [(v.x*.5+.5)*1280,(-v.y*.5+.5)*720];};
  const B=[]; p.root.updateMatrixWorld(true);
  p.root.traverse(o=>{if(!o.isMesh||!o.geometry)return;
    o.geometry.computeBoundingBox();const bb=o.geometry.boundingBox;
    for(const px of [bb.min.x,bb.max.x])for(const py of [bb.min.y,bb.max.y])for(const pz of [bb.min.z,bb.max.z]){
      const v=o.localToWorld(new p.root.position.constructor(px,py,pz));B.push(proj(v.x,v.y,v.z));}});
  if(B.length){const xs=B.map(b=>b[0]),ys=B.map(b=>b[1]);
    x.strokeStyle='#ffcf6b';x.lineWidth=3;
    x.strokeRect(Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));}
  const ctr=proj(p.root.position.x,p.root.position.y+0.9,p.root.position.z);
  x.fillStyle='#6ee39a';x.beginPath();x.arc(ctr[0],ctr[1],10,0,7);x.fill();
  x.fillStyle='#e9e2d4';x.font='20px sans-serif';
  x.fillText('HERO PROJECTION  '+ctr.map(n=>n.toFixed(0)).join(',')+'  onScreen='+JSON.stringify(D.projected.onScreen),40,40);
  x.fillText('camera '+JSON.stringify(D.camera.position.map(n=>+n.toFixed(1)))+'  dist='+Math.hypot(c.position.x-p.x,c.position.y,c.position.z-p.z).toFixed(1),40,70);
  x.fillText('scale '+JSON.stringify(p.root.scale.toArray())+' meshes='+D.player.meshes+' visible='+D.player.visibleMeshes,40,100);
  return 1;
})()`);
await sleep(300);
const shot = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(new URL('./diag-hero-projection.png', import.meta.url), Buffer.from(shot.result.data, 'base64'));
console.log('saved diag-hero-projection.png');
ws.close();
