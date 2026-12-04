import fs from 'node:fs';
const t=(await (await fetch('http://127.0.0.1:9334/json')).json()).find(x=>x.type==='page'&&x.url.includes('8137'));
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
let seq=0;const pend=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id)}};
const send=(m,p={})=>new Promise(r=>{const id=++seq;pend.set(id,r);ws.send(JSON.stringify({id,method:m,params:p}))});
const ev=async x=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});
 if(r.result?.exceptionDetails)return {ERR:String(r.result.exceptionDetails.exception?.description).slice(0,300)};return r.result?.result?.value};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const shot=async n=>{const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(new URL('./'+n,import.meta.url),Buffer.from(r.result.data,'base64'))};
await ev('__GAME__.startLevel(0)');await sleep(700);
console.log('info',JSON.stringify(await ev(`(()=>{const g=__GAME__,r=g.renderer,gl=r.getContext();
 const px=new Uint8Array(4);gl.readPixels(gl.drawingBufferWidth/2|0,gl.drawingBufferHeight/2|0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
 return {clear:r.getClearColor(new (g.scene.children[0].constructor?Object:Object)),alpha:r.getClearAlpha(),
  autoClear:r.autoClear,px:Array.from(px),size:[gl.drawingBufferWidth,gl.drawingBufferHeight],
  camera:{pos:g.camera.position.toArray(),near:g.camera.near,far:g.camera.far,left:g.camera.left,right:g.camera.right,top:g.camera.top,bottom:g.camera.bottom},
  sceneChildren:g.scene.children.map(o=>o.name||o.type).slice(0,20)};})()`),null,2));
await ev(`document.getElementById('game-canvas').style.display='none'`);await sleep(300);await shot('dbg-nocanvas.png');
await ev(`document.getElementById('game-canvas').style.display='block';document.querySelector('.vignette').style.display='none';document.querySelector('.grain').style.display='none'`);await sleep(200);await shot('dbg-novignette.png');
await ev(`__GAME__.renderer.render=()=>{}`);await sleep(300);await shot('dbg-norender.png');
ws.close();
