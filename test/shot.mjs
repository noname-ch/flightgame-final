#!/usr/bin/env node
// Pictures of the page for checking the look: serves this repo, loads it in headless Chrome (muted) and saves
// screenshots of the start screen, the Work in Progress cards and the A320 flying.
//
//   node test/shot.mjs [out-dir]        (default: test/shots, not committed)
//
// It also fails (exit 1) on a script error or a missing file of our own, so it doubles as a quick smoke test.

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'test', 'shots'));
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
  '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  if (file.endsWith('/')) file += 'index.html';
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(data);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    try { return execFileSync('which', [name], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* next */ }
  }
  throw new Error('No Chrome or Chromium found (set CHROME=/path/to/chrome)');
}
const W = Number(process.env.W) || 1440, H = Number(process.env.H) || 900;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'fg-final-shot-'));
const chrome = spawn(findChrome(), [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-sandbox',
  `--window-size=${W},${H}`, '--mute-audio', '--autoplay-policy=no-user-gesture-required',
  ...(!process.env.SOFT3D && (process.env.WAYLAND_DISPLAY || process.env.DISPLAY)
    ? ['--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
  'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, XDG_CONFIG_HOME: profile } });
const wsUrl = await new Promise((resolve, reject) => {
  let buf = '';
  chrome.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\S+)/); if (m) resolve(m[1]); });
  chrome.on('exit', (code) => reject(new Error(`Chrome exited (${code})`)));
});
function finish(code) {
  chrome.kill('SIGKILL'); server.close();
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { /* */ }
  process.exit(code);
}
setTimeout(() => { console.error('✗ took longer than 4 min'); finish(1); }, 4 * 60 * 1000).unref();

const browser = new WebSocket(wsUrl);
await new Promise((r) => browser.addEventListener('open', r, { once: true }));
let nextId = 1;
const pending = new Map();
const handlers = [];
browser.addEventListener('message', (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
  } else if (msg.method) for (const h of handlers) h(msg);
});
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = nextId++; pending.set(id, { resolve, reject });
  browser.send(JSON.stringify({ id, method, params, sessionId }));
});
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const cmd = (method, params) => send(method, params, sessionId);
const ours = (url) => url && url.startsWith(ORIGIN);
handlers.push((msg) => {
  if (msg.sessionId !== sessionId) return;
  const p = msg.params;
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = p.exceptionDetails;
    const text = (d.exception && d.exception.description) || d.text;
    if (ours(d.url || '') || text.includes(ORIGIN)) errors.push(`exception: ${text.split('\n').slice(0, 3).join(' | ')}`);
  } else if (msg.method === 'Network.responseReceived') {
    if (ours(p.response.url) && p.response.status >= 400 && !/\/__(fixes|checks|bugs)\b/.test(p.response.url)) errors.push(`HTTP ${p.response.status}: ${p.response.url.replace(ORIGIN, '')}`);
  }
});
await cmd('Runtime.enable'); await cmd('Network.enable'); await cmd('Page.enable');
await cmd('Emulation.setFocusEmulationEnabled', { enabled: true });
async function evaluate(fn, ...args) {
  const r = await cmd('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`in page: ${(r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text}`);
  return r.result.value;
}
async function waitFor(fn, ms, what) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await evaluate(fn).catch(() => false)) return true; await sleep(250); }
  throw new Error(`timed out waiting for ${what}`);
}
async function shot(name) {
  const { data } = await cmd('Page.captureScreenshot', { format: 'png' });
  const f = path.join(OUT, `${name}.png`);
  fs.writeFileSync(f, Buffer.from(data, 'base64'));
  console.log(`· ${f}`);
}

try {
  await cmd('Page.navigate', { url: `${ORIGIN}/?from=ZRH` });
  await waitFor(() => window.FG && FG.pilot && FG.view3d && FG.view3d.map && document.getElementById('pilot-start'), 120000, 'the start screen');
  await waitFor(() => { const l = document.getElementById('loading'); return !l || l.hidden || l.classList.contains('done'); }, 60000, 'the loading screen to go');
  if (process.env.LOOK) await evaluate((k) => FG.final.setLook(k), process.env.LOOK);
  await sleep(4000);
  await shot('1-start');
  const wip = await evaluate(() => {
    const el = document.getElementById('pilot-start');
    const cards = [...el.querySelectorAll('.fs-plane')];
    const b = el.querySelector('.fs-plane.wip');
    if (b) b.click();
    return { cards: cards.length, wip: cards.filter((c) => c.classList.contains('wip')).length, picked: el.querySelector('.fs-plane.on')?.dataset.type };
  });
  console.log(`· cards ${wip.cards}, work in progress ${wip.wip}, picked after a WIP click: ${wip.picked}`);
  if (wip.picked !== 'A320') errors.push(`a Work in Progress card could be picked (${wip.picked})`);
  if (wip.wip !== wip.cards - 1) errors.push(`expected every card but the A320 to be Work in Progress (${wip.wip}/${wip.cards})`);
  await evaluate(() => { const g = document.querySelector('#fs-gallery'); if (g) g.scrollTop = g.scrollHeight; });
  await sleep(500);
  await shot('2-gallery-scrolled');
  if (process.env.FLY !== '0') {
    await evaluate(() => document.querySelector('#pilot-start [data-ps="go"]').click());
    await waitFor(() => FG.pilot.active, 20000, 'the A320 to start');
    const type = await evaluate(() => FG.pilot.type);
    if (type !== 'A320') errors.push(`flying ${type}, not the A320`);
    await sleep(8000);
    await shot('3-flying');
  }
} catch (e) {
  errors.push(String(e.message || e));
}
if (errors.length) { console.error(errors.map((e) => `✗ ${e}`).join('\n')); finish(1); }
console.log('✓ no errors');
finish(0);
