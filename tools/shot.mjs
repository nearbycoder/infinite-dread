// node tools/shot.mjs out.png '/dev/?seed=7' 'js to run before the picture' [width height]
import { open } from './browser.mjs'
const [out, url, js = '', w = 1600, h = 900] = process.argv.slice(2)
const p = await open(url, { width: +w, height: +h })
try { await p.until('window.ready||window.failed', 30000); if (js) { const r = await p.eval(`(async()=>{${js}})()`); if (r !== undefined) console.log(JSON.stringify(r)) } await new Promise((r) => setTimeout(r, 120)); await p.shot(out) } catch (e) { console.log(String(e.message).slice(0, 2500)) }
console.log(p.logs.slice(0, 12).join('\n').slice(0, 4000)); await p.close()
