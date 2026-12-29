// node tools/look.mjs out.jpg pack [lod] [names...] : line models up on the town square and photograph them
import { open } from './browser.mjs'
import fs from 'node:fs'
const S = import.meta.dirname + '/../.work', [out, pack, lod = '0', ...names] = process.argv.slice(2), E = process.env, cols = +(E.C ?? 4), W = +(E.W ?? 1600), H = +(E.H ?? 900), dir = E.D ?? S + '/m'
const b = fs.readFileSync(`${dir}/${pack}.glb`), p = await open('/dev/?seed=7&mode=6&q=' + (E.Q ?? 'ultra'), { width: W, height: H })
try {
  await p.until('window.ready||window.failed', 40000)
  await p.eval(`window.B=''`); const b64 = b.toString('base64'); for (let i = 0; i < b64.length; i += 4e6) await p.eval(`B+=${JSON.stringify(b64.slice(i, i + 4e6))};0`)
  const r = await p.eval(`(async()=>{const {packMeshes}=await import('/src/assets.js');const u=Uint8Array.from(atob(B),c=>c.charCodeAt(0)),m=packMeshes([u]),R=D.R,d=R.dev;const up=(a,us)=>{const b=d.createBuffer({size:(a.byteLength+3)&~3,usage:us|8});d.queue.writeBuffer(b,0,a);return b};R.vb=up(m.verts,32);R.ib=up(m.idx,16);const T=m.table;R.table=Array.from({length:294},(_,i)=>T[i]??T[0]);
   const want=${JSON.stringify(names)},all=[];for(let i=0;i<T.length/3;i++){const nm=m.names[i*3].split('/')[0];if(!want.length||want.includes(nm))all.push(i)}
   const box=(i)=>{const t=T[i*3],f=new Float32Array(m.verts.buffer),x=new Uint32Array(m.idx.buffer);let hi=0,w=0;for(let k=0;k<t.count;k++){const v=(x[t.first+k]+t.base)*10;hi=Math.max(hi,f[v+1]);w=Math.max(w,Math.hypot(f[v],f[v+2]))}return[hi,w]};
   const h=D.s.hud(),X=h[D.H.x]+${E.X ?? 6},Z=h[D.H.z]+${E.Z ?? 9};D.step(2);const g=(x,z)=>{const a=D.s.f32(D.s.far[0]);const u=(x+2048)/8,v=(z+2048)/8,i=u|0,j=v|0,fx=u-i,fy=v-j,q=(a,b)=>D.s.f32(D.s.far[0])[b*512+a];return (q(i,j)*(1-fx)+q(i+1,j)*fx)*(1-fy)+(q(i,j+1)*(1-fx)+q(i+1,j+1)*fx)*fy};
   const B0=all.map(box),cell=${E.S ?? 0}||Math.max(...B0.map(b=>Math.max(b[0]*.9,b[1]*1.7))),C=Math.min(${cols},all.length),rows=Math.ceil(all.length/C),inst=[],bins=new Uint32Array(1176);const y0=g(X,Z)+.02;
   all.forEach((i,k)=>{const c=k%C,r=k/C|0;inst.push(X+(c-(C-1)/2)*cell,y0+(rows-1-r)*cell*1.15,Z,${E.YAW ?? .45},1,${E.PH ?? .9},0,0,10,0,0,${E.GO ?? .5});for(const q of [i*3+${lod},294+i*3+1]){bins[q*2]=k;bins[q*2+1]=1}});
   const s=D.s,f=new Float32Array(inst),fake=new Proxy(s,{get(o,k){if(k==='draw')return()=>all.length;if(k==='f32')return(p,n)=>p===o.inst?f:o.f32(p,n);if(k==='u32')return(p,n)=>p===o.bins?bins:o.u32(p,n);if(k==='decals')return()=>new Float32Array(0);const v=o[k];return typeof v==='function'?v.bind(o):v}});
   const draw=(v)=>{const hh=s.hud(),P=[X,y0,Z];R.partCpu.fill(-1e9);R.dev.queue.writeBuffer(R.part,0,R.partCpu);R.nums=[];R.arcs=[];R.frame(fake,v,{...window.MOOD(),solid:1,...${E.ENV ?? '{}'}},P,3,1/60)};const {mood}=await import('/src/env.js');window.MOOD=()=>mood(s.hud().slice(),D.H,1,{});
   const cx=X,cy=y0+(rows*cell*1.15)/2-cell*.06,tall=rows*cell*1.15,wide=C*cell,fov=.5,dist=Math.max(tall/2/Math.tan(fov/2),wide/2/Math.tan(fov/2)/(${W}/${H}))*1.04;const V={eye:[cx,cy+dist*${E.UP ?? .12},Z+dist],at:[cx,cy,Z],fov};for(let i=0;i<3;i++)draw(V);await new Promise(r=>setTimeout(r,150));draw(V);return all.map((i,k)=>m.names[i*3].split('/')[0]+' '+[0,1,2].map(l=>T[i*3+l].count/3).join('/')+' h'+B0[k][0].toFixed(2))})()`)
  await p.shot(out); console.log(r.join('  '))
} catch (e) { console.log(String(e.message).slice(0, 1500)) }
const l = [...new Set(p.logs.filter((l) => !/404/.test(l)))]; if (l.length) console.log(l.slice(0, 5).join('\n').slice(0, 1500)); await p.close()
