// node tools/views.mjs DIR name...   quick named views from the dev page
import { open } from './browser.mjs'
const [dir, ...names] = process.argv.slice(2), q = process.env.Q ?? 'high'
const cam = (y, p, d) => `cam.at=null;cam.yaw=${y};cam.pitch=${p};cam.dist=cam.want=${d};cam.pitchTo=null;`
const reg = (i, y, p, d, n = 260, t = 420) => ['/dev/?seed=7&mode=5&q=' + q, `const r=s.catalog().regions[${i}];s.do(10,0,3);s.put(r.x+20,r.z+30);D.fill();s.do(12,0,${n});s.do(13,0,999);D.step(${t});D.fill();${cam(y, p, d)}`]
const hero = (i) => [`/dev/?seed=7&hero=${i}&mode=6&q=${q}`, `D.move=[.3,.6];D.step(46);const h=s.hud();${cam('h[H.yaw]+.5', .08, 4.4)}`, 900, 900]
const V = { town: ['/dev/?seed=7&mode=6&q=' + q, `D.step(60);D.fill();${cam(.9, .25, 14)}`], water: ['/dev/?seed=7&mode=6&q=' + q, `const f=s.f32(s.far[0]);let b=null;for(let j=40;j<470&&!b;j++)for(let i=40;i<470&&!b;i++){const k=(j*37%430+40)*512+(i*53%430+40);if(f[k]>.4&&f[k]<1.6&&f[k+4]<-1&&f[k+10]<-1.5)b=[(k%512)*8-2048,(k/512|0)*8-2048]};s.put(b[0]+6,b[1]);D.fill();D.step(120);D.fill();${cam(-1.57, .16, 15)};window.W=b`],
  plain: reg(0, .9, .17, 21), forest: reg(1, .9, .2, 20), sand: reg(2, .9, .17, 21), fire: reg(3, .9, .17, 21), ice: reg(4, .9, .17, 21), swamp: reg(5, .9, .2, 21), blood: reg(6, .9, .2, 21), star: reg(7, .9, .17, 21), sea: reg(8, .9, .2, 21), clock: reg(9, .9, .17, 21), horde: reg(0, .9, .5, 26, 6000, 700), h0: hero(0), h1: hero(1), h2: hero(2), h3: hero(3), h4: hero(4), h5: hero(5), h6: hero(6), h7: hero(7) }
await Promise.all([0, 1].map(async (w) => { for (let i = w; i < names.length; i += 2) {
  const [url, js, W = 1600, H = 900] = V[names[i]], p = await open(url, { width: W, height: H })
  try { await p.until('window.ready||window.failed', 40000); await p.eval(`(()=>{const {s,cam,H}=D;${js};D.R.nums=[];for(let k=0;k<3;k++)D.draw()})()`); await new Promise((r) => setTimeout(r, 200)); await p.eval('D.draw();0'); await p.shot(`${dir}/${names[i]}.jpg`); for (let k = 0; k < 45; k++) await p.eval('D.draw();new Promise(r=>requestAnimationFrame(r))'); console.log(names[i], JSON.stringify(await p.eval('({...D.R.gpuMs,tris:D.R.stats.tris|0})'), (k, v) => typeof v === 'number' ? +v.toFixed(2) : v)) } catch (e) { console.log(names[i], String(e.message).slice(0, 600)) }
  const l = [...new Set(p.logs.filter((l) => !/404/.test(l)))]; if (l.length) console.log(l.slice(0, 6).join('\n').slice(0, 2500)); await p.close()
} }))
