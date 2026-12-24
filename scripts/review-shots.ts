// World Review, headless: opens the dev page in Chrome (the dev server must be running: npm run dev), walks the places
// of src/dev-review.ts and saves a PNG of each into .review/<set>/ (plus stats.txt: draw calls / triangles per view).
//   node scripts/review-shots.ts [set] [filter substring|index list "3,7,9"] [modes drive,low,air] [WxH]
// e.g. node scripts/review-shots.ts before Estadio drive,air 1280x720
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [set = 'run', filter = '', modesArg = 'drive,air', size = '1280x720'] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9300 + Math.floor(Math.random() * 500);
const prof = resolve('/private/tmp/claude-501/s/514191690556/scratchpad', `chrome-${port}`);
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
await send('Page.navigate', { url: `http://localhost:5173/dev.html?play${(process.env.QS ?? '').replace(/^\?/, '&')}` });
// (the page reloads itself when a source file changes: wait for it again)
const ready = async () => {
  const t0 = Date.now();
  while (!(await evaluate('!!window.review').catch(() => false))) {
    if (Date.now() - t0 > 180000) throw new Error('the page never got ready');
    await sleep(500);
  }
  // keep the HUD out of the pictures
  await evaluate(`document.querySelectorAll('#hud,#stats,.lil-gui,.fly-help,.where,#where').forEach(e=>e.style.visibility='hidden');1`);
};
await ready();
// (AT="x,z;x,z": look at these points instead of the list's places)
if (process.env.AT) for (const pt of process.env.AT.split(';')) await evaluate(`review.at(${pt}, 'low')`);
const list: string[] = await evaluate('review.list()');
const idx = process.env.AT ? list.map((_, i) => i).slice(-process.env.AT.split(';').length) : /^[\d,]+$/.test(filter) ? filter.split(',').map(Number) : list.map((s, i) => [s, i] as const).filter(([s]) => filter.toLowerCase().split('|').some((f) => s.toLowerCase().includes(f))).map(([, i]) => i);
const dir = resolve('.review', set);
mkdirSync(dir, { recursive: true });
console.log(`${idx.length} places × ${modesArg} → ${dir}`);
for (const i of idx) for (const m of modesArg.split(',')) {
  await evaluate(`review.go(${i}, '${m}')`).catch(async () => (await ready(), evaluate(`review.go(${i}, '${m}')`)));
  await sleep(+(process.env.WAIT ?? 600));
  const stats = await evaluate('review.stats()');
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  const name = `${list[i].replace(/[\/\\:*?"<>|]/g, '_')}-${m}`.replace(/^(\d+) /, (_, n) => `${n.padStart(3, '0')} `);
  writeFileSync(join(dir, `${name}.png`), Buffer.from(shot.result.data, 'base64'));
  appendFileSync(join(dir, 'stats.txt'), `${name}\t${stats}\n`);
  console.log(name, stats);
}
ws.close();
chrome.kill();
process.exit(0);
