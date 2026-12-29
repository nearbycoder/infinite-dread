// Contact sheet, for reviewing pictures: node tools/sheet.mjs out.jpg columns a.jpg b.jpg ...      W=640 sets the width of a column.
// The headless browser we already have does the layout, so nothing else needs installing.
import { open } from './browser.mjs'
import fs from 'node:fs'
const [out, cols, ...files] = process.argv.slice(2), w = +(process.env.W ?? 960), width = cols * w; if (!files.length) { console.error('node tools/sheet.mjs out.jpg columns a.jpg b.jpg ...'); process.exit(1) }
const p = await open('/fonts/OFL-Grenze.txt', { width, height: 600 })
try {
  await p.eval(`document.body.innerHTML='';document.body.style.cssText='margin:0;background:#000;display:grid;grid-template-columns:repeat(${cols},${w}px);align-items:start';0`)
  for (const f of files) await p.eval(`(async()=>{const i=new Image();i.style.cssText='width:100%;display:block';i.src='data:image/${/png$/i.test(f) ? 'png' : /webp$/i.test(f) ? 'webp' : 'jpeg'};base64,${fs.readFileSync(f).toString('base64')}';document.body.append(i);await i.decode()})()`)
  const height = await p.eval('document.body.scrollHeight'), r = await p.cdp('Page.captureScreenshot', { format: 'jpeg', quality: 84, captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 } }); fs.writeFileSync(out, Buffer.from(r.data, 'base64')); console.log(out, width + 'x' + height)
} finally { await p.close() }
