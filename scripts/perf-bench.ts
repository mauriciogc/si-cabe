// Perf bench (2026-12-21, optimization stage): the same fixed views every run, so a change can be judged before/after.
// Opens dev.html in headless Chrome WITHOUT vsync (uncapped rAF: fps = real frame cost), walks the World Review places
// below in drive mode (+ el Centro from the air), waits for their tiles, then over SECS s per view reports the mean /
// p95 frame ms, draw calls, triangles, geometries/textures alive and the JS heap. Needs the dev server (npm run dev).
//   node scripts/perf-bench.ts [label] [secs]
// Results are also appended to .perf/bench.txt (label + date) to keep a history.
import { spawn } from 'node:child_process';
import { mkdirSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';

const label = process.argv[2] ?? 'run', secs = +(process.argv[3] ?? 3);
// (VIEWS="name:mode;name:mode" benches only those views, e.g. VIEWS="la vuelta del Lago:air;la vuelta del Lago:drive")
const VIEWS: [string, 'drive' | 'air' | 'low'][] = process.env.VIEWS ? process.env.VIEWS.split(';').map((v) => { const i = v.lastIndexOf(':'); return [v.slice(0, i), v.slice(i + 1) as 'drive']; }) : [
  ['la Salida (arco)', 'drive'], ['la vuelta de el Malecón', 'drive'], ['la vuelta de el Centro', 'drive'],
  ['la vuelta de el Centro', 'air'], ['Estadio (puerta oeste)', 'drive'], ['Plaza Marea (exterior)', 'drive'],
  ['el Mirador', 'drive'], ['el Faro', 'drive'], ['Túnel Marea (boca oeste)', 'drive'], ['el Muelle Grande (inicio)', 'drive'],
];
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9800 + Math.floor(Math.random() * 150);
const prof = resolve('/private/tmp/claude-501/s/901088523521/scratchpad', `chrome-bench-${port}`);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--window-size=1280,720',
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit',
  '--enable-precise-memory-info', '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
// (always close Chrome: a headless one left open keeps running the game and eats the real game's CPU/GPU)
const closeChrome = () => { try { chrome.kill('SIGKILL'); } catch {} };
process.on('exit', closeChrome);
process.on('uncaughtException', (e) => { console.error(e); closeChrome(); process.exit(1); });
process.on('unhandledRejection', (e) => { console.error(e); closeChrome(); process.exit(1); });
process.on('SIGINT', () => { closeChrome(); process.exit(130); });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let wsUrl = '';
for (let i = 0; i < 80 && !wsUrl; i++) {
  try { wsUrl = ((await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as any[]).find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? ''; } catch {}
  if (!wsUrl) await sleep(200);
}
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const waiting = new Map<number, (v: any) => void>();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(String(e.data));
  if (m.id && waiting.has(m.id)) waiting.get(m.id)!(m), waiting.delete(m.id);
  if (m.method === 'Runtime.exceptionThrown') console.error('page error:', m.params.exceptionDetails?.exception?.description?.slice(0, 300));
});
const send = (method: string, params: object = {}) => new Promise<any>((res) => { const i = ++id; waiting.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev1 = async (expr: string) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'eval failed');
  return r.result?.result?.value;
};
// (the dev page reloads itself when someone saves a source file: wait for it to come back and try again)
const ev = async (expr: string): Promise<any> => {
  for (let k = 0; ; k++) {
    try { return await ev1(expr); } catch (e) {
      if (k > 60 || !/is not defined|Cannot read|null/.test(String(e))) throw e;
      await sleep(1000);
    }
  }
};
await send('Runtime.enable');
await send('HeapProfiler.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
const t0 = Date.now();
await send('Page.navigate', { url: `http://localhost:5173/dev.html?play${(process.env.QS ?? '').replace(/^\?/, '&')}` });
while (!(await ev('!!window.review && !!window.game').catch(() => false))) { if (Date.now() - t0 > 180000) throw new Error('page never ready'); await sleep(400); }
const first = (Date.now() - t0) / 1000;
while ((await ev('review.pending()')) > 0 && Date.now() - t0 < 120000) await sleep(500);
const tiles = (Date.now() - t0) / 1000;
await ev(`document.querySelectorAll('#hud,#stats,.lil-gui,.fly-help,.where,#where').forEach(e=>e.style.visibility='hidden');1`);
const sample = (ms: number) => `new Promise(r=>{const d=[];let last=performance.now();const t=last;const f=()=>{const now=performance.now();d.push(now-last);last=now;if(now-t<${ms})requestAnimationFrame(f);else{d.shift();d.sort((a,b)=>a-b);const mean=d.reduce((a,b)=>a+b,0)/d.length;const g=window.game.renderer.info;r({mean:+mean.toFixed(2),p95:+d[Math.floor(d.length*0.95)].toFixed(2),calls:g.render.calls,tris:g.render.triangles,geo:g.memory.geometries,tex:g.memory.textures})}};requestAnimationFrame(f)})`;
const rows: string[] = [];
const out = (s: string) => (console.log(s), rows.push(s));
out(`# ${label}  ${new Date().toISOString()}  ${process.env.QS ?? ''}`);
out(`first frame ${first.toFixed(1)} s · all tiles ${tiles.toFixed(1)} s`);
out(`${'view'.padEnd(36)} ${'ms'.padStart(6)} ${'p95'.padStart(6)} ${'calls'.padStart(6)} ${'ktris'.padStart(6)}`);
let sum = 0, n = 0;
for (const [name, mode] of VIEWS) {
  let s: any, i = -1;
  for (let tries = 0; tries < 4 && !s; tries++) {
    i = await ev(`review.find(${JSON.stringify(name)})`);
    if (i < 0) break;
    await ev(`review.go(${i}, '${mode}')`);
    for (let k = 0; k < 40 && (await ev('review.pending()')) > 0; k++) await sleep(250);
    await sleep(500);
    s = await ev(sample(secs * 1000)); // (undefined when the page reloaded meanwhile)
  }
  if (!s) { out(`${name}: not found / no sample`); continue; }
  sum += s.mean; n++;
  out(`${(name + ' · ' + mode).slice(0, 36).padEnd(36)} ${String(s.mean).padStart(6)} ${String(s.p95).padStart(6)} ${String(s.calls).padStart(6)} ${(s.tris / 1000).toFixed(0).padStart(6)}`);
}
await send('HeapProfiler.collectGarbage');
await sleep(300);
const mem = await ev(`({heap:Math.round(performance.memory.usedJSHeapSize/1048576),geo:game.renderer.info.memory.geometries,tex:game.renderer.info.memory.textures})`);
out(`mean frame ${(sum / n).toFixed(2)} ms · heap ${mem.heap} MB (after GC) · geometries ${mem.geo} · textures ${mem.tex}`);
mkdirSync('.perf', { recursive: true });
appendFileSync('.perf/bench.txt', rows.join('\n') + '\n\n');
ws.close(); closeChrome(); process.exit(0);
