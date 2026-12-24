// Load time: opens the game in headless Chrome a few times and reports when the first frame came (main.ts
// `jalonLoad.start`) and when every town tile was built (`jalonLoad.tiles`), cold (empty cache) and warm.
//   npx vite build && npx vite preview --port 4173   then   node scripts/load-time.ts [url] [runs=3]
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';

const url = process.argv[2] ?? 'http://localhost:4173/';
const runs = +(process.argv[3] ?? 3);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const port = 9800 + Math.floor(Math.random() * 100);
const prof = resolve('/private/tmp/claude-501/s/514191690556/scratchpad', `chrome-load-${port}`);
rmSync(prof, { recursive: true, force: true });
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--window-size=1280,720',
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', 'about:blank',
], { stdio: 'ignore' });
let wsUrl = '';
for (let i = 0; i < 50 && !wsUrl; i++) {
  try {
    const l = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
    wsUrl = l.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? '';
  } catch { /* not up yet */ }
  if (!wsUrl) await sleep(200);
}
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const waiting = new Map<number, (v: any) => void>();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(String(e.data));
  if (m.id && waiting.has(m.id)) waiting.get(m.id)!(m), waiting.delete(m.id);
});
const send = (method: string, params: object = {}) => new Promise<any>((res) => {
  const i = ++id;
  waiting.set(i, res);
  ws.send(JSON.stringify({ id: i, method, params }));
});
const evaluate = async (expr: string) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result?.result?.value;
await send('Runtime.enable');
await send('Network.enable');
let bytes = 0;
ws.addEventListener('message', (e) => {
  const m = JSON.parse(String(e.data));
  if (m.method === 'Network.loadingFinished') bytes += m.params.encodedDataLength ?? 0;
});
for (let r = 0; r < runs; r++) {
  bytes = 0;
  // OFFLINE=1: after the first (online) load, wait for the service worker to take over, then cut the network
  if (process.env.OFFLINE && r === 1) {
    const ok = await (async () => { for (let i = 0; i < 100; i++) { if (await evaluate('!!navigator.serviceWorker && !!navigator.serviceWorker.controller')) return true; await sleep(200); } return false; })();
    console.log('service worker in control:', ok, '· network cut');
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  }
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(300);
  if (process.env.PROFILE && r === 0) { await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 500 }); await send('Profiler.start'); }
  await send('Page.navigate', { url });
  const t0 = Date.now();
  let v: { start?: number; tiles?: number } | undefined;
  while (!(v = await evaluate('window.jalonLoad && {...window.jalonLoad}'))?.tiles) {
    if (Date.now() - t0 > 120000) break;
    await sleep(100);
  }
  if (process.env.PROFILE && r === 0) {
    const { profile } = (await send('Profiler.stop')).result;
    const self = new Map<string, number>(), byId = new Map<number, any>();
    for (const n of profile.nodes) byId.set(n.id, n);
    const dts: number[] = profile.timeDeltas;
    profile.samples.forEach((sid: number, i: number) => {
      const n = byId.get(sid), f = n.callFrame, key = `${f.functionName || '(anon)'} ${String(f.url).split('/').pop()}:${f.lineNumber}`;
      self.set(key, (self.get(key) ?? 0) + (dts[i] ?? 0) / 1000);
    });
    // total (inclusive) per function: walk parents
    const parent = new Map<number, number>();
    for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const incl = new Map<string, number>();
    profile.samples.forEach((sid: number, i: number) => {
      const seen = new Set<string>();
      for (let id: number | undefined = sid; id !== undefined; id = parent.get(id)) {
        const f = byId.get(id).callFrame, key = `${f.functionName || '(anon)'} ${String(f.url).split('/').pop()}:${f.lineNumber}`;
        if (seen.has(key)) continue;
        seen.add(key);
        incl.set(key, (incl.get(key) ?? 0) + (dts[i] ?? 0) / 1000);
      }
    });
    // hot lines of the sim chunk (positionTicks), to map back to the source by hand
    const lines = new Map<string, number>();
    for (const n of profile.nodes) if (String(n.callFrame.url).includes(process.env.HOT ?? 'shift')) for (const t of n.positionTicks ?? []) { const k = `${n.callFrame.functionName || '(anon)'}:${t.line}`; lines.set(k, (lines.get(k) ?? 0) + t.ticks * 0.5); }
    console.log('hot lines (ms):'); for (const [k, v] of [...lines].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log('  ' + v.toFixed(0).padStart(6) + ' ' + k);
    console.log('self ms:'); for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log('  ' + v.toFixed(0).padStart(6) + ' ' + k);
    console.log('inclusive ms:'); for (const [k, v] of [...incl].sort((a, b) => b[1] - a[1]).slice(0, 45)) console.log('  ' + v.toFixed(0).padStart(6) + ' ' + k);
  }
  const heap = await evaluate('performance.memory && Math.round(performance.memory.usedJSHeapSize/1048576)');
  console.log(`${r === 0 ? 'cold' : 'warm'}: first frame ${((v?.start ?? NaN) / 1000).toFixed(2)} s · all tiles ${((v?.tiles ?? NaN) / 1000).toFixed(2)} s · downloaded ${(bytes / 1048576).toFixed(1)} MB · heap ${heap} MB`);
}
ws.close();
chrome.kill();
