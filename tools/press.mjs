// Pictures for the site, taken from the running game. node tools/press.mjs regions|bosses|heroes|wide [from] [to]
import { open } from './browser.mjs'
import fs from 'node:fs'
const [what, from = 0, to = 99] = process.argv.slice(2), out = 'web/assets/press'; fs.mkdirSync(out, { recursive: true })
const cam = (y, p, d) => `cam.at=null;cam.yaw=${y};cam.pitch=${p};cam.dist=cam.want=${d};cam.pitchTo=null`
const near = (k) => `const h=s.hud().slice(),b=H.boss+6*[0,1,2].find((q)=>h[H.boss+q*6]===${k}),dx=h[b+3]-h[H.x],dz=h[b+4]-h[H.z];`
const W = {
  regions: { size: [1280, 720], n: 10, js: (i) => `const r=s.catalog().regions[${i}];s.do(10,0,${[.4, .5, .3, 6.6, .4, .5, 3.4, 3.2, .4, .3][i]});s.put(r.x+${[-70, 20, 20, 60, 20, 20, 20, 20, 20, 20][i]},r.z+${[70, 30, 30, 60, 30, 30, 30, 30, 30, 30][i]});D.fill();s.do(12,0,900);s.do(13,0,999);D.step(620);D.fill();${cam([3.6, .9, 3.7, .9, 4.3, .9, 2.6, .9, .9, 2.4][i], .2, 27)}` },
  bosses: { size: [1000, 1000], n: 8, js: (i) => `const r=s.catalog().regions.find((r)=>r.boss===${i + 26})??s.catalog().regions[0];s.do(10,0,.4);s.put(r.x+20,r.z+30);D.fill();s.do(13,0,999);D.step(20);s.do(8,${i + 26},1);D.step(${[150, 170, 330, 170, 150, 170, 170, 200][i]});${near(i + 26)}const g=(x,z)=>s.f32(s.far[0])[Math.round((z+2048)/8)*512+Math.round((x+2048)/8)],bx=h[b+3],bz=h[b+4],a=Math.atan2(-dx,-dz)+.35,R=${[60, 42, 44, 50, 62, 56, 50, 46][i]},ex=bx+Math.sin(a)*R,ez=bz+Math.cos(a)*R,gy=g(bx,bz);D.view={eye:[ex,Math.max(g(ex,ez),gy)+5,ez],at:[bx,gy+${[11, 12, 9, 13, 8, 14, 13, 12][i]},bz],fov:.85}` },
  heroes: { size: [720, 960], n: 8, url: (i) => `/dev/?seed=7&hero=${i}&mode=6`, js: () => `D.move=[.3,.6];D.step(46);const h=s.hud();${cam('h[H.yaw]+.5', .08, 4.4)};D.env={sunCol:[2.5,2.1,1.7]}` },
  wide: { size: [1920, 1080], n: 4, js: (i) => { const boss = (k, r, m, n, R, off, fov = .8, up = 14) => `const r=s.catalog().regions[${r}];s.do(10,0,${m});s.do(12,0,${n});s.put(r.x-40,r.z+70);D.fill();s.do(13,0,999);D.step(520);s.do(8,${k},1);D.step(150);D.fill();${near(k)}const g=(x,z)=>s.f32(s.far[0])[Math.round((z+2048)/8)*512+Math.round((x+2048)/8)],bx=h[b+3],bz=h[b+4],a=Math.atan2(-dx,-dz)+${off},ex=bx+Math.sin(a)*${R},ez=bz+Math.cos(a)*${R};D.view={eye:[ex,Math.max(g(ex,ez),g(bx,bz))+7,ez],at:[bx+Math.cos(a)*-14,g(bx,bz)+${up},bz+Math.sin(a)*14],fov:${fov}}`
    return [boss(26, 0, 7.2, 9000, 78, .34), `s.do(10,0,7.2);s.do(12,0,12000);s.do(13,0,999);s.put(1100,-540);D.fill();D.step(700);s.do(5,33,6);D.step(200);D.fill();${cam(2.6, .3, 40)}`, boss(33, 7, 3, 7000, 70, .2), `s.do(10,0,7.1);s.do(12,0,14000);s.do(13,0,999);s.put(70,-60);D.fill();D.step(800);s.do(5,37,6);s.do(5,41,5);D.step(170);D.fill();${cam(3.9, .22, 40)}`][i] } },
}[what]
let p; for (let i = +from; i < Math.min(W.n, +to); i++) {
  if (p) await p.close(); p = await open(W.url ? W.url(i) : '/dev/?seed=7&mode=5&q=ultra', { width: W.size[0], height: W.size[1] })
  try { await p.until('window.ready||window.failed', 30000); await p.eval(`(()=>{const {s,cam,H}=D;${W.js(i)};D.env={...D.env,solid:1};D.R.nums=[];for(let k=0;k<3;k++)D.draw()})()`); await new Promise((r) => setTimeout(r, 200)); await p.eval('D.R.nums=[];D.draw();0'); await p.shot(`${out}/${what}-${i}.jpg`) } catch (e) { console.log(what, i, String(e.message).slice(0, 300)) }
}
await p?.close()
