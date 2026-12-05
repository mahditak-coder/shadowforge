/* ممیزی واقعی متریالها و رنگ رئوس تمام شخصیتها */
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
const d = await ev(`(() => {
  const g=__GAME__, out=[];
  const scan=(root,label)=>{
    let meshes=0,badCount=0,missing=0,zero=0,dark=0;
    const samples=[];
    root.traverse(o=>{
      if(!o.isMesh)return; meshes++;
      const a=o.geometry.attributes, pos=a.position, col=a.color;
      const m=o.material;
      if(m.vertexColors){
        if(!col){missing++;samples.push({err:'missing color',parent:o.parent?.name});}
        else {
          if(col.count!==pos.count)badCount++;
          let mn=1,mx=0,sum=0,n=0;
          for(let i=0;i<col.count;i++){const v=col.getX(i)+col.getY(i)+col.getZ(i);
            mn=Math.min(mn,v);mx=Math.max(mx,v);sum+=v;n++;}
          if(mx===0)zero++;
          if(sum/n<0.12)dark++;
          samples.push({parent:o.parent?.name,type:m.type,color:'#'+m.color.getHexString(),
            vc:m.vertexColors,op:m.opacity,tr:m.transparent,side:m.side,dw:m.depthWrite,dt:m.depthTest,
            tone:m.toneMapped,fog:m.fog,colCount:col.count,posCount:pos.count,min:+mn.toFixed(3),max:+mx.toFixed(3),avg:+(sum/n).toFixed(3)});
        }
      }
    });
    out.push({label,meshes,badCount,missing,zero,dark,samples:samples.slice(0,6)});
  };
  scan(g.player.root,'player');
  g.enemies.slice(0,3).forEach((e,i)=>scan(e.root,'enemy'+i));
  return out;
})()`);
fs.writeFileSync(new URL('./material-probe.json', import.meta.url), JSON.stringify(d, null, 2));
console.log(JSON.stringify(d.map(x => ({ label:x.label, meshes:x.meshes, missing:x.missing,
  badCount:x.badCount, zero:x.zero, dark:x.dark, sample:x.samples[0] })), null, 2));
ws.close();
