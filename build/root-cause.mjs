/* تشخیص ریشهای ناپدید شدن بازیکن — ۱۵ دسته اندازهگیری واقعی */
import fs from 'node:fs';
const t = (await (await fetch(`http://127.0.0.1:${process.env.QA_PORT}/json`)).json())
  .find(x => x.type === 'page' && x.url.includes('8137'));
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let seq = 0; const pend = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const send = (m, p = {}) => new Promise(r => { const i = ++seq; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value ?? String(r.result?.exceptionDetails?.exception?.description).slice(0, 400); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
await send('Runtime.enable');
for (let i = 0; i < 100; i++) { try { if (await ev('window.__GAME_READY__ === true')) break; } catch (e) {} await sleep(100); }
await ev("__GAME__.applyQuality('medium')");
await ev('__GAME__.startLevel(0)'); await sleep(500);

const d = await ev(`(() => {
  const G=__GAME__, g=G.game, T=G.three, p=G.player, r=G.renderer, c=G.camera;
  g.scene.updateMatrixWorld(true); p.root.updateMatrixWorld(true); c.updateMatrixWorld(true);
  const meshes=[]; let hasColor=0,hasNormal=0,badMat=0;
  p.root.traverse(o=>{
    if(!o.isMesh)return;
    const a=o.geometry.attributes;
    if(a.color)hasColor++;if(a.normal)hasNormal++;
    const m=o.material;
    if(!m||!m.visible||m.opacity===0)badMat++;
    meshes.push({name:o.parent?.name||'-',geo:o.geometry.type,verts:a.position?.count,
      colorAttr:!!a.color,normalAttr:!!a.normal,material:m.type,vertexColors:m.vertexColors,
      transparent:m.transparent,opacity:m.opacity,side:m.side,blending:m.blending,
      depthTest:m.depthTest,depthWrite:m.depthWrite,toneMapped:m.toneMapped,
      renderOrder:o.renderOrder,layer:o.layers.mask,visible:o.visible,
      program:!!m.program,err:m.program?.diagnostics?.error?.slice?.(0,200)});
  });
  const joints=[];
  p.root.traverse(o=>{if(o.type==='Group'&&o.name)joints.push({name:o.name,
    pos:o.position.toArray().map(v=>+v.toFixed(3)),
    world:o.getWorldPosition(new T.Vector3()).toArray().map(v=>+v.toFixed(3)),
    quat:o.quaternion.toArray().map(v=>+v.toFixed(3))});});
  const box=new T.Box3().setFromObject(p.root);
  const sph=box.getBoundingSphere(new T.Sphere());
  const fr=new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
  const feetY=box.min.y;
  const light=[];
  g.scene.traverse(o=>{if(o.isLight)light.push({type:o.type,intensity:o.intensity,
    pos:o.getWorldPosition(new T.Vector3()).toArray().map(v=>+v.toFixed(1))});});
  return {
    "1_model":{meshCount:meshes.length,hasColor,hasNormal,badMat,sample:meshes.slice(0,4)},
    "2_hierarchy":joints,
    "3_transform":{rootPos:p.root.position.toArray(),rootScale:p.root.scale.toArray(),
      rootQuat:p.root.quaternion.toArray(),rootVisible:p.root.visible,
      matrixDet:+p.root.matrixWorld.determinant().toFixed(4)},
    "4_playerWorld":{x:p.x,y:p.y,z:p.z,facing:p.facing,radius:p.radius},
    "5_camera":{pos:c.position.toArray().map(v=>+v.toFixed(2)),
      target:g.camTarget.toArray(),look:g.camLook.toArray(),
      left:c.left,right:c.right,near:c.near,far:c.far},
    "6_frustum":{intersects:fr.intersectsBox(box),boxMin:box.min.toArray().map(v=>+v.toFixed(3)),
      boxMax:box.max.toArray().map(v=>+v.toFixed(3)),sphere:sph.center.toArray().map(v=>+v.toFixed(2)),radius:+sph.radius.toFixed(2)},
    "7_depth":{feetY:+feetY.toFixed(3),groundTopApprox:0.09,renderOrder:meshes.map(m=>m.renderOrder).slice(0,5),
      layers:[...new Set(meshes.map(m=>m.layer))]},
    "8_materials":meshes.filter(m=>m.material!=='MeshBasicMaterial').slice(0,8),
    "9_lightFog":{lights:light,fog:g.scene.fog?{near:g.scene.fog.near,far:g.scene.fog.far}:null,
      tone:r.toneMapping,exposure:r.toneMappingExposure,shadow:r.shadowMap.enabled},
    "10_zfight":{feetY:+feetY.toFixed(3),groundApprox:0.09,gap:+(feetY-0.09).toFixed(3)},
    "11_animation":{state:p.actor.sm.current,time:+p.actor.sm.time.toFixed(3),
      armLquat:p.actor.rig.armL.quaternion.toArray().map(v=>+v.toFixed(3))},
    "12_loop":{state:G.state,fps:+G.fps.toFixed(1),calls:r.info.render.calls,triangles:r.info.render.triangles,
      lost:r.getContext().isContextLost(),lostNow:r.getContext().isContextLost()},
    "13_assets":{glb:g.crystalGLBStatus,crystals:g.crystals.length},
    "14_wave":{wave:g.wave,enemies:g.enemies.length,zone:g.zoneIndex},
    "15_renderPrograms":r.info.programs?.length
  };
})()`);
fs.writeFileSync(new URL('./root-cause.json', import.meta.url), JSON.stringify(d, null, 2));
console.log(JSON.stringify({
  mesh:d['1_model'].meshCount,bad:d['1_model'].badMat,hasColor:d['1_model'].hasColor,
  frustum:d['6_frustum'].intersects,feet:d['10_zfight'].feetY,gap:d['10_zfight'].gap,
  materials:d['9_lightFog'].tone,lights:d['9_lightFog'].lights.length,
  state:d['12_loop'].state,lost:d['12_loop'].lost,glb:d['13_assets'].glb,
  joints:d['2_hierarchy'].length
}, null, 2));
ws.close();
