// Dependency-free headless Chrome driver over the DevTools protocol (WebGPU enabled).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve } from './serve.mjs';
const CHROME = process.env.CHROME ?? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
export async function open(urlPath, { width = 1600, height = 900 } = {}) {
  const server = await serve(0);
  const port = server.address().port;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dread-chrome-'));
  // A shell stands between us and Chrome and takes it down when this process goes, even if we are killed outright.
  const leash = 'trap "" HUP; "$@" & c=$!; trap "kill $c" TERM INT; while kill -0 '+process.pid+' 2>/dev/null && kill -0 $c 2>/dev/null; do sleep 1; done; kill $c 2>/dev/null; wait $c 2>/dev/null; rm -rf "'+dir+'"';
  const proc = spawn('/bin/sh', ['-c', leash, 'sh', CHROME, '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--autoplay-policy=no-user-gesture-required', ...(process.env.VSYNC ? [] : ['--disable-frame-rate-limit']), '--mute-audio', `--window-size=${width},${height}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = await new Promise((ok, no) => {
    let buf = '';
    proc.stderr.on('data', (d) => { buf += d; const m = buf.match(/ws:\/\/\S+/); if (m) ok(m[0]); });
    proc.on('exit', () => no(new Error('chrome exited: ' + buf)));
  });
  const http = ws.replace('ws://', 'http://').replace(/\/devtools.*/, '');
  const targets = await (await fetch(http + '/json')).json();
  const sock = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((ok) => (sock.onopen = ok));
  let id = 0; const wait = new Map(); const logs = [];
  sock.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); return; }
    if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    if (m.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION: ' + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
    if (m.method === 'Log.entryAdded') logs.push('log: ' + m.params.entry.text);
  };
  const cdp = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, [ok, no]); sock.send(JSON.stringify({ id, method, params })); });
  await cdp('Runtime.enable'); await cdp('Log.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: `http://127.0.0.1:${port}${urlPath}` });
  const page = {
    logs, cdp,
    async eval(expr) {
      const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async until(expr, ms = 20000) {
      const t = Date.now();
      while (Date.now() - t < ms) { if (await page.eval(expr).catch(() => false)) return true; await new Promise((r) => setTimeout(r, 50)); }
      throw new Error('timeout waiting for ' + expr + '\n' + logs.slice(-20).join('\n'));
    },
    async shot(file) { const r = await cdp('Page.captureScreenshot', { format: file.endsWith('.jpg') ? 'jpeg' : 'png', quality: file.endsWith('.jpg') ? 88 : undefined }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); },
    async key(code, down = true) { await cdp('Input.dispatchKeyEvent', { type: down ? 'keyDown' : 'keyUp', code, key: code.replace(/^Key/, '').toLowerCase() }); },
    async close() { sock.close(); proc.kill(); proc.unref(); proc.stderr.destroy(); server.close(); server.closeAllConnections?.(); await new Promise((r) => setTimeout(r, 200)); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); },
  };
  return page;
}
