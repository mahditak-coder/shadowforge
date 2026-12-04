import fs from 'node:fs';
const PORT='9334';
const t=(await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(x=>x.type==='page'&&x.url.includes('8137'));
const ws=new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
let seq=0;const pend=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}};
const send=(method,params={})=>new Promise(r=>{const id=++seq;pend.set(id,r);ws.send(JSON.stringify({id,method,params}))});
const ev=async x=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});
  if(r.result?.exceptionDetails)return {ERR:String(r.result.exceptionDetails.exception?.description).slice(0,300)};
  return r.result?.result?.value};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const shot=async n=>{const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(new URL('./'+n,import.meta.url),Buffer.from(r.result.data,'base64'))};
await ev('__GAME__.startLevel(0)');await sleep(900);
console.log('scene',JSON.stringify(await ev(`(()=>{let sprites=[],lights=[],basic=[];
  __GAME__.scene.traverse(o=>{
    if(o.isSprite)sprites.push({s:o.scale.x,c:o.material.color?.getHexString(),pos:o.position.toArray()});
    if(o.isLight)lights.push({t:o.type,i:o.intensity,d:o.distance,c:o.color?.getHexString()});
    if(o.isMesh&&o.material?.isMeshBasicMaterial)basic.push({g:o.geometry.type,c:o.material.color?.getHexString(),t:o.material.toneMapped});
  });return {sprites:sprites.slice(0,20),spriteCount:sprites.length,lights,basicCount:basic.length,basic:basic.slice(0,12),
   exposure:__GAME__.renderer.toneMappingExposure, toneMapping:__GAME__.renderer.toneMapping,
   fog:__GAME__.scene.fog?.color?.getHexString(),bg:__GAME__.scene.background?.getHexString()};})()`),null,2));
await shot('dbg-baseline.png');
await ev(`__GAME__.scene.traverse(o=>{if(o.isSprite)o.visible=false})`);await sleep(300);await shot('dbg-nosprite.png');
await ev(`__GAME__.scene.traverse(o=>{if(o.isLight)o.intensity=0.3})`);await sleep(300);await shot('dbg-lowlight.png');
await ev(`__GAME__.scene.traverse(o=>{if(o.isMesh&&o.material?.isMeshBasicMaterial)o.visible=false})`);await sleep(300);await shot('dbg-nobasic.png');
await ev(`__GAME__.scene.fog=null;__GAME__.renderer.toneMapping=0`);await sleep(300);await shot('dbg-notone.png');
ws.close();
