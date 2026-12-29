// Pictures of regions, heroes, colossi and abilities. node tools/gallery.mjs outdir regions|heroes|bosses|abilities [from] [to]
import { open } from './browser.mjs'
import fs from 'node:fs'
const [out, what, from = 0, to = 99] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true }); const pad = (n) => String(n).padStart(2, '0')
const jobs = {
  regions: { n: 10, url: '/dev/?seed=7&mode=5', js: (i) => `const r=s.catalog().regions[${i}];s.do(10,0,3);s.put(r.x+20,r.z+30);D.fill();s.do(12,0,260);s.do(13,0,999);D.step(700);D.fill();cam.at=null;cam.yaw=.9;cam.pitch=.17;cam.dist=cam.want=21;cam.pitchTo=null` },
  heroes: { n: 8, url: (i) => `/dev/?seed=7&hero=${i}&mode=6`, js: () => `D.move=[.3,.6];D.step(40);const h=s.hud();cam.at=null;cam.yaw=h[H.yaw]+.5;D.env={sunCol:[2.6,2.2,1.8]};cam.pitch=.12;cam.dist=cam.want=5.4;cam.pitchTo=null` },
  bosses: { n: 8, url: '/dev/?seed=7&mode=5', js: (i) => `const r=s.catalog().regions.find((r)=>r.boss===${i + 26})??s.catalog().regions[0];s.do(10,0,2);s.put(r.x+20,r.z+30);D.fill();s.do(13,0,999);D.step(20);s.do(8,${i + 26},1);D.step(260);const h=s.hud().slice(),b=H.boss;const dx=h[b+3]-h[H.x],dz=h[b+4]-h[H.z];cam.at=null;cam.yaw=Math.atan2(-dx,-dz)+.35;cam.pitch=.1;cam.dist=cam.want=16;cam.pitchTo=null` },
  abilities: { n: 54, url: '/dev/?seed=7&mode=5', js: (i) => `s.do(10,0,+(new URLSearchParams(location.search).get('m')??1));s.do(12,0,700);s.do(13,0,999);for(let k=0;k<3;k++)s.do(5,${i},4);D.step(420);cam.at=null;cam.yaw=.6;cam.pitch=.6;cam.dist=cam.want=24;cam.pitchTo=null` },
}[what]
const ids = [...Array(jobs.n).keys()].filter((i) => i >= +from && i < +to)
let p, at; for (const i of ids) {
  const url = typeof jobs.url === 'function' ? jobs.url(i) : jobs.url; if (p) await p.close(); p = await open(url, { width: 960, height: 540 })
  try { await p.until('window.ready||window.failed', 30000); await p.eval(`(()=>{const {s,cam,H}=D;${jobs.js(i)};for(let k=0;k<3;k++)D.draw()})()`); await new Promise((r) => setTimeout(r, 150)); await p.eval('D.draw();0'); await p.shot(`${out}/${what}-${pad(i)}.jpg`) } catch (e) { console.log(i, String(e.message).slice(0, 400)) }
  const bad = p.logs.filter((l) => !/404/.test(l)); if (bad.length) console.log(i, bad.slice(0, 3).join(' | ').slice(0, 500))
}
await p.close()
