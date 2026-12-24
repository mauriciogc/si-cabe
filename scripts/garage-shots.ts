// (look-shots.ts: a copy of review-shots.ts head + scripted cameras, see the end)
// World Review, headless: opens the dev page in Chrome (the dev server must be running: npm run dev), walks the places
// of src/dev-review.ts and saves a PNG of each into .review/<set>/ (plus stats.txt: draw calls / triangles per view).
//   node scripts/review-shots.ts [set] [filter substring|index list "3,7,9"] [modes drive,low,air] [WxH]
// e.g. node scripts/review-shots.ts before Estadio drive,air 1280x720
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { VAN_IDS } from '../src/sim/vans.ts';
import { UNLOCKS } from '../src/sim/garage.ts';

const [set = 'run', filter = '', modesArg = 'drive,air', size = '1280x720'] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9300 + Math.floor(Math.random() * 500);
const prof = resolve(process.env.TMPDIR ?? '/tmp', `chrome-${port}`);
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, `--window-size=${W},${H}`,
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// (always close Chrome, even when the run fails: left open, a headless Chrome keeps running the game and eats the
// CPU/GPU the real game needs; 2026-12-21 three of them ran for 40 min)
const closeChrome = () => { try { chrome.kill('SIGKILL'); } catch {} };
process.on('exit', closeChrome);
process.on('uncaughtException', (e) => { console.error(e); closeChrome(); process.exit(1); });
process.on('unhandledRejection', (e) => { console.error(e); closeChrome(); process.exit(1); });
process.on('SIGINT', () => { closeChrome(); process.exit(130); });

async function target(): Promise<string> {
  for (let i = 0; i < 50; i++) {
    try {
      const l = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
      const p = l.find((t) => t.type === 'page');
      if (p) return p.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('chrome did not start');
}
const ws = new WebSocket(await target());
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const waiting = new Map<number, (v: any) => void>();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(String(e.data));
  if (m.id && waiting.has(m.id)) waiting.get(m.id)!(m), waiting.delete(m.id);
  if (m.method === 'Runtime.exceptionThrown') console.error('page error:', m.params.exceptionDetails?.exception?.description?.slice(0, 300));
});
const send = (method: string, params: object = {}) => new Promise<any>((res) => {
  const i = ++id;
  waiting.set(i, res);
  ws.send(JSON.stringify({ id: i, method, params }));
});
const evaluate = async (expr: string) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'eval failed');
  return r.result?.result?.value;
};
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
// garage-shots: STATE=ready|owned|covered LOAD=1 (con carga) PAD=1 (the pad's glyphs) node scripts/garage-shots.ts <set> - - [WxH] → .review/<set>/bay<i>.png
const state = process.env.STATE ?? 'peek';
await send('Page.navigate', { url: 'http://localhost:5173/dev.html' });
const ready = async () => {
  const t0 = Date.now();
  while (!(await evaluate(`!!document.querySelector('button[data-a="garage"]') && !document.querySelector('#loader')`).catch(() => false))) {
    if (Date.now() - t0 > 180000) throw new Error('the page never got ready');
    await sleep(500);
  }
};
await ready();
const owned = state === 'owned' ? VAN_IDS : ['chiquita'];
const n = state === 'covered' ? 0 : 99;
const stats = Object.fromEntries(Object.values(UNLOCKS).flatMap((u) => u.need.map((x) => [x.stat, n])));
await evaluate(`localStorage.setItem('jalon.garage.v1', JSON.stringify({stats:${JSON.stringify(stats)},owned:${JSON.stringify(owned)},equipped:'chiquita'}));location.reload();1`);
await sleep(1500);
await ready();
await sleep(3000);
// (the start menu takes clicks only once the van has settled: retry until the garage is up)
for (let k = 0; !(await evaluate(`!!document.querySelector('.ui-garage')`)); k++) {
  if (k > 120) throw new Error('the garage never opened');
  await evaluate(`document.querySelector('button[data-a="garage"]')?.click();1`);
  await sleep(250);
}
const dir = resolve('.review', set);
mkdirSync(dir, { recursive: true });
// the opening shot, early and halfway
for (const [ms, name] of [[50, 'intro-a'], [500, 'intro-b']] as const) {
  await sleep(ms);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(dir, `${name}.png`), Buffer.from(shot.result.data, 'base64'));
}
await sleep(2000);
if (process.env.PAD) await evaluate(`document.body.dataset.input = 'pad';1`);
if (process.env.LOAD) await evaluate(`document.querySelector('[data-g="full"]')?.click();1`);
for (let i = 0; i < VAN_IDS.length; i++) {
  await evaluate(`document.querySelector('[data-g="van${i}"]')?.click();1`);
  await sleep(Number(process.env.WAIT ?? 900));
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(dir, `bay${i}.png`), Buffer.from(shot.result.data, 'base64'));
  console.log('bay', i);
}
closeChrome();
process.exit(0);
